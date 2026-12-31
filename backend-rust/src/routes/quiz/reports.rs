//! A question report is about the issued material, never the learner's answer.
use super::{interactive, internal_json, AppError, AppState, QuestionRow};
use crate::auth::{AdminUser, AuthError, AuthUser};
use axum::{
    extract::{rejection::JsonRejection, Path, Query, State},
    http::header,
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Report {
    attempt_id: String,
    question_id: i64,
    reason: String,
}

pub(crate) async fn report(
    State(state): State<AppState>,
    player: AuthUser,
    body: Result<Json<Report>, JsonRejection>,
) -> Result<Json<Value>, AppError> {
    let Json(body) = body.map_err(|_| AppError::UnprocessableDetail("Invalid report".into()))?;
    if !matches!(
        body.reason.as_str(),
        "answer" | "wording" | "explanation" | "level" | "media"
    ) {
        return Err(AppError::UnprocessableDetail("Choose a reason".into()));
    }

    // Never accept a question or key supplied by a client. Use the same
    // response for a missing, foreign, unfinished or unrelated attempt.
    let frozen: String = sqlx::query_scalar(
        "SELECT questions_json FROM quiz_attempts
         WHERE attempt_id = ? AND user_id = ? AND completed_at IS NOT NULL",
    )
    .bind(&body.attempt_id)
    .bind(player.user.id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or(AppError::NotFound)?;
    let questions: Vec<QuestionRow> = serde_json::from_str(&frozen).map_err(internal_json)?;
    let q = questions
        .into_iter()
        .find(|q| q.id == body.question_id)
        .ok_or(AppError::NotFound)?;
    let mut snapshot = serde_json::to_value(q.out()?).map_err(internal_json)?;
    snapshot["correct_index"] = json!(q.answer_index);
    snapshot["correct_indices"] = json!(interactive::decode(&q.question_type, q.answer_index));
    snapshot["explanation"] = json!(q.explanation);
    snapshot["evidence"] = json!(q.reading.map(|r| r.evidence));
    sqlx::query(
        "INSERT INTO question_reports(question_id, reason, snapshot_json) VALUES (?, ?, ?)
         ON CONFLICT(question_id, reason, snapshot_json) DO NOTHING",
    )
    .bind(q.id)
    .bind(&body.reason)
    .bind(snapshot.to_string())
    .execute(&state.pool)
    .await?;
    Ok(Json(json!({"received": true})))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Queue {
    status: String,
    #[serde(default)]
    after: i64,
    question_id: Option<i64>,
}

#[derive(sqlx::FromRow)]
struct Case {
    id: i64,
    reason: String,
    snapshot_json: String,
    reported_on: String,
    status: String,
    revision: i64,
    reviewed_by: Option<String>,
    reviewed_at: Option<String>,
    correction_pr: Option<i64>,
}

fn storage_error(_: sqlx::Error) -> AuthError {
    AuthError::Internal("Could not process question report")
}

pub(crate) async fn list(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<Queue>,
) -> Result<Response, AuthError> {
    admin.admin.require_permission("questions")?;
    if !matches!(
        query.status.as_str(),
        "open" | "verified" | "needs_fix" | "retested"
    ) || query.after < 0
    {
        return Err(AuthError::BadRequest("Invalid report filter".into()));
    }
    let rows = sqlx::query_as::<_, Case>(
        "SELECT id, reason, snapshot_json, reported_on, status, revision,
                reviewed_by, reviewed_at, correction_pr
         FROM question_reports WHERE status = ?1 AND id > ?2
           AND (?3 IS NULL OR question_id = ?3) ORDER BY id LIMIT 21",
    )
    .bind(query.status)
    .bind(query.after)
    .bind(query.question_id)
    .fetch_all(&state.pool)
    .await
    .map_err(storage_error)?;
    let more = rows.len() > 20;
    let mut cases = Vec::new();
    for row in rows.into_iter().take(20) {
        let question: Value = serde_json::from_str(&row.snapshot_json)
            .map_err(|_| AuthError::Internal("Could not read question snapshot"))?;
        cases.push(json!({
            "id": row.id, "reason": row.reason, "question": question,
            "reported_on": row.reported_on, "status": row.status, "revision": row.revision,
            "reviewed_by": row.reviewed_by, "reviewed_at": row.reviewed_at,
            "correction_pr": row.correction_pr
        }));
    }
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(json!({"cases": cases, "more": more})),
    )
        .into_response())
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Decision {
    revision: i64,
    status: String,
    checked: bool,
    correction_pr: Option<i64>,
}

pub(crate) async fn decide(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(id): Path<i64>,
    body: Result<Json<Decision>, JsonRejection>,
) -> Result<Json<Value>, AuthError> {
    let admin = admin.admin;
    admin.require_permission("questions")?;
    let Json(body) = body.map_err(|_| AuthError::BadRequest("Invalid decision".into()))?;
    let valid = match body.status.as_str() {
        "verified" | "needs_fix" => body.checked && body.correction_pr.is_none(),
        "retested" => body.checked && matches!(body.correction_pr, Some(1..=2147483647)),
        "open" => body.correction_pr.is_none(),
        _ => false,
    };
    if !valid {
        return Err(AuthError::BadRequest("Check the review details".into()));
    }

    // A stale tab must not overwrite another teacher's decision. The update
    // and its history commit together, including when a case is reopened.
    let mut tx = state.pool.begin().await.map_err(storage_error)?;
    let question_id: i64 = sqlx::query_scalar(
        "UPDATE question_reports
         SET status = ?1, reviewed_by = ?2, reviewed_at = CURRENT_TIMESTAMP,
             revision = revision + 1, correction_pr = ?3
         WHERE id = ?4 AND revision = ?5 AND (
           (status = 'open' AND ?1 IN ('verified','needs_fix')) OR
           (status = 'needs_fix' AND ?1 = 'retested') OR
           (status <> 'open' AND ?1 = 'open'))
         RETURNING question_id",
    )
    .bind(&body.status)
    .bind(&admin.username)
    .bind(body.correction_pr)
    .bind(id)
    .bind(body.revision)
    .fetch_optional(&mut *tx)
    .await
    .map_err(storage_error)?
    .ok_or(AuthError::Conflict("Refresh this report before deciding"))?;
    let detail = json!({
        "question_id": question_id, "status": body.status,
        "revision": body.revision + 1, "correction_pr": body.correction_pr
    });
    sqlx::query(
        "INSERT INTO audit_logs(admin_id, admin_username, action, target, detail, created_at)
         VALUES (?, ?, 'question.review', ?, ?, CURRENT_TIMESTAMP)",
    )
    .bind(admin.id)
    .bind(&admin.username)
    .bind(format!("report:{id}"))
    .bind(detail.to_string())
    .execute(&mut *tx)
    .await
    .map_err(storage_error)?;
    tx.commit().await.map_err(storage_error)?;
    Ok(Json(json!({"saved": true})))
}
