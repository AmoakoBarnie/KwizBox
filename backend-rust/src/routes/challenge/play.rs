//! Durable, private progress for one player. The WebSocket stays display-only.
use super::*;
use axum::{http::header, response::IntoResponse};
use sqlx::types::Json as DbJson;

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case")]
pub(super) enum Play {
    Resume,
    Answer(SubmitAnswer),
}

#[derive(serde::Serialize, Deserialize)]
struct Choice {
    #[serde(flatten)]
    answer: SubmitAnswer,
    elapsed_ms: i64,
}

impl Choice {
    fn feedback(&self, question: &QuestionRow) -> Value {
        json!({
            "question_id": question.id,
            "selected_index": self.answer.selected_index,
            "is_correct": self.answer.selected_index == question.answer_index,
            "correct_index": question.answer_index,
            "explanation": question.explanation,
            "elapsed_ms": self.elapsed_ms,
        })
    }
}

fn stale() -> AppError {
    AppError::ConflictDetail("Your duel has moved on. Reload to resume your saved answers.".into())
}

pub(super) async fn play(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Path(code): Path<String>,
    headers: HeaderMap,
    Json(action): Json<Play>,
) -> Result<impl IntoResponse, AppError> {
    check_player(&headers, auth.user.id)?;
    let code = code.trim().to_uppercase();
    // Serialize resume, the first choice from competing tabs, and final submission.
    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let challenge = fetch_challenge(&mut *tx, &code)
        .await?
        .ok_or(AppError::NotFound)?;
    ensure_open(&challenge)?;
    check_seat(&mut tx, &challenge, auth.user.id).await?;
    let ids = parse_question_ids(&challenge.question_ids);
    let questions = versioned_questions(&mut tx, &code, &ids).await?;
    if ids.is_empty() || questions.len() != ids.len() {
        return Err(question_change_error());
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    if matches!(action, Play::Resume) {
        join(&mut tx, &code, auth.user.id).await?;
    }
    let (session, status): (i64, String) = sqlx::query_as(
        "SELECT id, status FROM challenge_sessions WHERE challenge_code = ? AND player_id = ?",
    )
    .bind(&code)
    .bind(auth.user.id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(stale)?;
    if status != "pending" {
        return Err(AppError::ConflictDetail(
            "You have already finished this duel.".into(),
        ));
    }
    if matches!(action, Play::Resume) {
        // Opening a lobby doesn't start the player's clock. Reopening a quiz
        // must never replace a row, even when no answers have been saved yet.
        let expiry = challenge
            .expires_at
            .as_deref()
            .and_then(parse_sqlite_timestamp)
            .map_or(i64::MAX, |(seconds, _)| seconds);
        sqlx::query("DELETE FROM duel_progress WHERE expires_at < ?")
            .bind(now / 1000)
            .execute(&mut *tx)
            .await?;
        sqlx::query(
            "INSERT INTO duel_progress(session_id, question_started_ms, expires_at)
             VALUES (?, ?, ?) ON CONFLICT(session_id) DO NOTHING",
        )
        .bind(session)
        .bind(now)
        .bind(expiry)
        .execute(&mut *tx)
        .await?;
    }
    let (DbJson(mut saved), start): (DbJson<Vec<Choice>>, i64) = sqlx::query_as(
        "SELECT answers_json, question_started_ms FROM duel_progress WHERE session_id = ?",
    )
    .bind(session)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(stale)?;
    if saved
        .iter()
        .enumerate()
        .any(|(i, c)| ids.get(i) != Some(&c.answer.question_id))
    {
        return Err(question_change_error());
    }
    let elapsed = (now - start).max(0);
    let reply = match action {
        Play::Resume => {
            let pack = ids
                .iter()
                .map(|id| questions[id].out())
                .collect::<Result<Vec<_>, _>>()?;
            let history: Vec<_> = saved
                .iter()
                .map(|c| c.feedback(&questions[&c.answer.question_id]))
                .collect();
            json!({
                "code": code, "class_level": challenge.class_level, "subject": challenge.subject,
                "questions": pack, "answers": history, "elapsed_ms": elapsed,
            })
        }
        Play::Answer(answer) => {
            let question = questions.get(&answer.question_id).ok_or_else(stale)?;
            let next = ids.get(saved.len()) == Some(&answer.question_id);
            if next {
                if !(0..question.options().len() as i64).contains(&answer.selected_index) {
                    return Err(AppError::BadRequestDetail("Invalid answer option".into()));
                }
                saved.push(Choice {
                    answer,
                    elapsed_ms: elapsed,
                });
                sqlx::query(
                    "UPDATE duel_progress SET answers_json = ?, question_started_ms = ?
                     WHERE session_id = ?",
                )
                .bind(DbJson(&saved))
                .bind(now)
                .bind(session)
                .execute(&mut *tx)
                .await?;
            } else if saved.last().is_none_or(|c| c.answer != answer) {
                return Err(stale());
            }
            // Only an exact retry of the latest choice may repeat feedback.
            let mut feedback = saved.last().ok_or_else(stale)?.feedback(question);
            feedback["next_elapsed_ms"] = json!(if next { 0 } else { elapsed });
            feedback
        }
    };
    tx.commit().await?;
    Ok(([(header::CACHE_CONTROL, "private, no-store")], Json(reply)))
}

// Legacy submissions without a play session keep the existing full-set contract.
// Once play has started, even an older client must honour every saved choice.
pub(super) async fn verify_submission(
    conn: &mut sqlx::SqliteConnection,
    session: i64,
    submitted: &[SubmitAnswer],
    questions: &HashMap<i64, QuestionRow>,
) -> Result<i64, AppError> {
    let mut best = 0;
    let saved: Option<DbJson<Vec<Choice>>> =
        sqlx::query_scalar("SELECT answers_json FROM duel_progress WHERE session_id = ?")
            .bind(session)
            .fetch_optional(&mut *conn)
            .await?;
    if let Some(DbJson(choices)) = saved {
        if choices.len() != submitted.len()
            || choices.iter().any(|c| !submitted.contains(&c.answer))
        {
            return Err(stale());
        }
        // A recovered receipt must show the same best streak as the player
        // saw. Use the saved order even if a client reordered its final POST.
        let mut streak = 0;
        for choice in choices {
            let a = choice.answer;
            if a.selected_index == questions[&a.question_id].answer_index {
                streak += 1;
                best = best.max(streak);
            } else {
                streak = 0;
            }
        }
        // Rolled back with the rest of the submission on any grading/write failure.
        sqlx::query("DELETE FROM duel_progress WHERE session_id = ?")
            .bind(session)
            .execute(conn)
            .await?;
    }
    Ok(best)
}
