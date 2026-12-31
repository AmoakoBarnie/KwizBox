//! Administrator system parity.
//!
//! Mirrors the Python admin API (`backend/src/routes/admin.py`,
//! `backend/src/schemas_admin.py`, `backend/src/models.py`):
//!
//! - `/admin/dashboard`: counts, 24h activity and a 15-row recent-activity feed.
//! - `/admin/users` (search / school / status / pagination),
//!   `/admin/users/{id}` (profile, last 20 games, subject accuracy, mastered
//!   topics) and `/admin/users/{id}/status`.
//! - `/admin/questions` CRUD + toggle with the Python question-type rules
//!   (`mcq` / `true_false` / `image_mcq`), option padding and validation.
//! - `/admin/school-codes` bulk creation (`GH-XXXXXX`), listing, patching.
//! - `/admin/leaderboard` for global / class / school / daily / weekly /
//!   monthly scopes. Daily aggregates today's session scores and, like the
//!   Python route, does not apply class/school filters.
//! - `/admin/monitor` live in-progress games.
//! - `/admin/settings`: stored settings merged with the Python defaults; only
//!   known keys are writable.
//! - `/admin/audit`: newest-first log page.
//! - `/admin/export/*`: CSV with the spreadsheet-formula guard (a leading
//!   `= + - @ TAB CR is prefixed with an apostrophe) and one audit row per
//!   export.
//! - `/admin/cleanup/guests`: dry-run-by-default stale-guest removal.
//!
//! Every mutating action writes an `audit_logs` row. Authorization mirrors
//! `ROLE_PERMISSIONS`: super_admin has all scopes; question_manager has
//! questions/leaderboard/monitor; school_manager has
//! schools/users/leaderboard/monitor; moderator has users/leaderboard/monitor.
//!
//! The Python route's `status=active` user filter is reproduced verbatim
//! (password hash present) and `status=disabled` is a no-op; that quirk is in
//! the Python contract and is noted here rather than silently "fixed".

use super::quiz::reports;
use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post, put},
    Json, Router,
};
use serde::Deserialize;
use serde::Serialize;
use serde_json::{json, Map, Value};
use sqlx::SqlitePool;

use crate::auth::{AdminUser, AuthError};
use crate::scoring::round_to;
use crate::state::AppState;
use crate::timeutil::{
    month_period, sqlite_timestamp_to_iso, utc_now_date, utc_now_string, week_period,
};

type AuditRow = (Option<String>, String, Option<String>, Option<String>);
type SessionRow = (i64, Option<String>, i64, i64, i64, String, String, f64);
type ExportUserRow = (
    i64,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    i64,
    i64,
    i64,
);
type GameHistoryRow = (i64, i64, Option<String>, String, i64, i64, i64, String);

const DEFAULT_SETTINGS: &[(&str, &str)] = &[
    ("game_duration_seconds", "600"),
    ("questions_per_game", "12"),
    ("scoring_base_easy", "5"),
    ("scoring_base_medium", "10"),
    ("scoring_base_hard", "15"),
    ("maintenance_mode", "false"),
    ("registration_open", "true"),
    ("max_class_level", "B9"),
];

const VALID_CLASSES: &[&str] = &["B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"];
const VALID_SUBJECTS: &[&str] = &[
    "Mathematics",
    "Science",
    "Computing",
    "English",
    "Social Studies",
    "French",
    "Ghanaian Language",
    "History",
    "Our World and Our People",
    "Creative Arts",
    "Physical Education",
    "Religious and Moral Education",
    "Career Technology",
    "Arabic",
    "Mixed",
];
const VALID_DIFFICULTIES: &[&str] = &["Easy", "Medium", "Hard"];
const VALID_QUESTION_TYPES: &[&str] = &[
    "mcq",
    "true_false",
    "image_mcq",
    "fill_blank",
    "blank_choice",
    "picture_id",
    "multi_select",
    "ordering",
    "matching",
    "diagram_label",
];
const CODE_CHARS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Pydantic pattern constraints on QuestionCreate (kept in sync with the
// Python schemas_admin.py validators; used for 422 responses).
const CLASS_LEVEL_PATTERN: &str = "^(B4|B5|B6|B7|B8|B9|S1|S2|S3)$";
const SUBJECT_PATTERN: &str = "^(Mathematics|Science|Computing|English|Social Studies|French|Ghanaian Language|History|Our World and Our People|Creative Arts|Physical Education|Religious and Moral Education|Career Technology|Arabic|Mixed)$";
const DIFFICULTY_PATTERN: &str = "^(Easy|Medium|Hard)$";

/// Pydantic v2 `string_pattern_mismatch` response, matching FastAPI/Starlette.
fn pattern_rejection(field: &str, value: &str, pattern: &str) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({
            "detail": [{
                "type": "string_pattern_mismatch",
                "loc": ["body", field],
                "msg": format!("String should match pattern '{pattern}'"),
                "input": value,
                "ctx": { "pattern": pattern },
            }]
        })),
    )
        .into_response()
}

fn days_old_rejection(days_old: i64) -> Response {
    let (error_type, message, bound) = if days_old < 1 {
        (
            "greater_than_equal",
            "Input should be greater than or equal to 1",
            json!({ "ge": 1 }),
        )
    } else {
        (
            "less_than_or_equal_to",
            "Input should be less than or equal to 365",
            json!({ "le": 365 }),
        )
    };
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({
            "detail": [{
                "type": error_type,
                "loc": ["query", "days_old"],
                "msg": message,
                "input": days_old.to_string(),
                "ctx": bound,
            }]
        })),
    )
        .into_response()
}

/// Full `QuestionCreate` validation, including Pydantic's 422 pattern bodies.
fn validate_create_question(body: &CreateQuestionRequest) -> Result<(), Response> {
    if !VALID_CLASSES.contains(&body.class_level.as_str()) {
        return Err(pattern_rejection(
            "class_level",
            &body.class_level,
            CLASS_LEVEL_PATTERN,
        ));
    }
    if !VALID_SUBJECTS.contains(&body.subject.as_str()) {
        return Err(pattern_rejection("subject", &body.subject, SUBJECT_PATTERN));
    }
    if !VALID_DIFFICULTIES.contains(&body.difficulty.as_str()) {
        return Err(pattern_rejection(
            "difficulty",
            &body.difficulty,
            DIFFICULTY_PATTERN,
        ));
    }
    let question_type = body.question_type.trim().to_string();
    validate_blank(&question_type, &body.subject, &body.question, &body.options)
        .map_err(|error| error.into_response())?;
    validate_question(
        &question_type,
        &body.options,
        body.answer_index,
        body.image_url.as_deref(),
    )
    .map_err(|error| error.into_response())
}

// ---------------------------------------------------------------------------
// Response shapes (field names mirror the Python Pydantic models)
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct RecentActivity {
    time: Option<String>,
    text: String,
}

#[derive(Serialize)]
struct DashboardStats {
    registered_users: i64,
    active_players: i64,
    online_players: i64,
    total_questions: i64,
    active_questions: i64,
    schools: i64,
    games_played: i64,
    avg_accuracy: f64,
    total_school_codes: i64,
    recent_activity: Vec<RecentActivity>,
}

#[derive(Serialize)]
struct UserOut {
    id: i64,
    nickname: String,
    class_level: Option<String>,
    school_code: Option<String>,
    is_guest: bool,
    created_at: Option<String>,
    last_played: Option<String>,
    lifetime_score: i64,
    total_questions: i64,
    total_correct: i64,
    accuracy: f64,
    account_status: String,
    is_online: bool,
}

#[derive(Serialize)]
struct SessionRecord {
    id: i64,
    date: String,
    score: i64,
    total: i64,
    correct: i64,
    subject: String,
    status: String,
    accuracy: f64,
}

#[derive(Serialize)]
struct SubjectAccuracy {
    subject: String,
    accuracy: f64,
    questions: i64,
}

#[derive(Serialize)]
struct UserDetailOut {
    id: i64,
    nickname: String,
    class_level: Option<String>,
    school_code: Option<String>,
    school: Option<String>,
    is_guest: bool,
    created_at: Option<String>,
    last_played: Option<String>,
    lifetime_score: i64,
    total_questions: i64,
    total_correct: i64,
    accuracy: f64,
    current_streak: i64,
    longest_streak: i64,
    account_status: String,
    games_played: i64,
    games: Vec<SessionRecord>,
    subject_accuracy: Vec<SubjectAccuracy>,
    mastered_count: i64,
}

#[derive(Serialize)]
struct QuestionOut {
    id: i64,
    class_level: String,
    subject: String,
    topic: String,
    sub_topic: Option<String>,
    strand: String,
    difficulty: String,
    question: String,
    options: Vec<String>,
    answer_index: i64,
    explanation: String,
    is_active: bool,
    times_answered: i64,
    times_correct: i64,
    correct_rate: Option<f64>,
    question_type: String,
    image_url: Option<String>,
}

#[derive(Serialize)]
struct SchoolCodeOut {
    id: i64,
    code: String,
    name: String,
    school: Option<String>,
    created_at: Option<String>,
    expires_at: Option<String>,
    is_active: bool,
    max_uses: Option<i64>,
    used_count: i64,
    users_using: i64,
}

#[derive(Serialize, sqlx::FromRow)]
struct AuditLogOut {
    id: i64,
    admin_username: Option<String>,
    action: String,
    target: Option<String>,
    detail: Option<String>,
    created_at: Option<String>,
}

#[derive(Serialize)]
struct LivePlayer {
    nickname: String,
    school: String,
    score: i64,
    status: String,
    started_at: Option<String>,
}

#[derive(Serialize)]
struct GameActivityOut {
    active_games: i64,
    completed_games: i64,
    abandoned_games: i64,
    players_currently_playing: i64,
    live_players: Vec<LivePlayer>,
}

// ---------------------------------------------------------------------------
// Rows and small helpers
// ---------------------------------------------------------------------------

#[derive(sqlx::FromRow)]
struct UserRow {
    id: i64,
    nickname: String,
    class_level: Option<String>,
    school_code: Option<String>,
    is_guest: bool,
    created_at: Option<String>,
    last_played: Option<String>,
    lifetime_score: i64,
    total_questions: i64,
    total_correct: i64,
    current_streak: i64,
    longest_streak: i64,
    is_active: bool,
}

const USER_COLUMNS: &str = "id, nickname, class_level, school_code, \
COALESCE(is_guest, 0) AS is_guest, CAST(created_at AS TEXT) AS created_at, \
CAST(last_played AS TEXT) AS last_played, \
COALESCE(lifetime_score, 0) AS lifetime_score, \
COALESCE(total_questions, 0) AS total_questions, \
COALESCE(total_correct, 0) AS total_correct, \
COALESCE(current_streak, 0) AS current_streak, \
COALESCE(longest_streak, 0) AS longest_streak, \
COALESCE(is_active, 1) AS is_active";

fn iso(value: Option<&str>) -> Option<String> {
    value.map(sqlite_timestamp_to_iso)
}

fn date_part(value: Option<&str>) -> String {
    match value {
        Some(raw) if raw.len() >= 10 => raw[..10].to_string(),
        _ => String::new(),
    }
}

fn accuracy(total_correct: i64, total_questions: i64) -> f64 {
    if total_questions == 0 {
        0.0
    } else {
        round_to(total_correct as f64 / total_questions as f64, 4)
    }
}

fn question_options(
    question_type: &str,
    a: Option<&str>,
    b: Option<&str>,
    c: Option<&str>,
    d: Option<&str>,
) -> Vec<String> {
    if question_type == "true_false" {
        vec![
            a.filter(|value| !value.is_empty())
                .unwrap_or("True")
                .to_string(),
            b.filter(|value| !value.is_empty())
                .unwrap_or("False")
                .to_string(),
        ]
    } else {
        vec![
            a.unwrap_or("").to_string(),
            b.unwrap_or("").to_string(),
            c.unwrap_or("").to_string(),
            d.unwrap_or("").to_string(),
        ]
    }
}

#[derive(sqlx::FromRow)]
struct QuestionRow {
    id: i64,
    class_level: String,
    subject: String,
    topic: String,
    sub_topic: Option<String>,
    strand: String,
    difficulty: String,
    question: String,
    option_a: Option<String>,
    option_b: Option<String>,
    option_c: Option<String>,
    option_d: Option<String>,
    answer_index: i64,
    explanation: String,
    question_type: String,
    image_url: Option<String>,
    is_active: bool,
    times_answered: i64,
    times_correct: i64,
}

const QUESTION_COLUMNS: &str = "id, class_level, subject, topic, sub_topic, \
COALESCE(strand, '') AS strand, difficulty, question, option_a, option_b, \
option_c, option_d, answer_index, COALESCE(explanation, '') AS explanation, \
COALESCE(question_type, 'mcq') AS question_type, image_url, \
COALESCE(is_active, 1) AS is_active, \
COALESCE(times_answered, 0) AS times_answered, \
COALESCE(times_correct, 0) AS times_correct";

fn question_out(row: &QuestionRow) -> QuestionOut {
    let rate = if row.times_answered > 0 && row.times_correct > 0 {
        Some(round_to(
            row.times_correct as f64 / row.times_answered as f64,
            4,
        ))
    } else {
        None
    };
    QuestionOut {
        id: row.id,
        class_level: row.class_level.clone(),
        subject: row.subject.clone(),
        topic: row.topic.clone(),
        sub_topic: row.sub_topic.clone(),
        strand: row.strand.clone(),
        difficulty: row.difficulty.clone(),
        question: row.question.clone(),
        options: question_options(
            &row.question_type,
            row.option_a.as_deref(),
            row.option_b.as_deref(),
            row.option_c.as_deref(),
            row.option_d.as_deref(),
        ),
        answer_index: row.answer_index,
        explanation: row.explanation.clone(),
        is_active: row.is_active,
        times_answered: row.times_answered,
        times_correct: row.times_correct,
        correct_rate: rate,
        question_type: row.question_type.clone(),
        image_url: row.image_url.clone(),
    }
}

#[derive(sqlx::FromRow)]
struct SchoolCodeRow {
    id: i64,
    code: String,
    name: String,
    school: Option<String>,
    created_at: Option<String>,
    expires_at: Option<String>,
    is_active: bool,
    max_uses: Option<i64>,
    used_count: i64,
}

const SCHOOL_COLUMNS: &str = "id, code, name, school, \
CAST(created_at AS TEXT) AS created_at, CAST(expires_at AS TEXT) AS expires_at, \
COALESCE(is_active, 1) AS is_active, max_uses, \
COALESCE(used_count, 0) AS used_count";

async fn fetch_school_code(
    pool: &SqlitePool,
    code_id: i64,
) -> Result<Option<SchoolCodeRow>, AuthError> {
    let sql = format!("SELECT {SCHOOL_COLUMNS} FROM school_codes WHERE id = ?1");
    sqlx::query_as::<_, SchoolCodeRow>(sqlx::AssertSqlSafe(sql))
        .bind(code_id)
        .fetch_optional(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not load school code"))
}

async fn school_code_out(
    pool: &SqlitePool,
    row: &SchoolCodeRow,
) -> Result<SchoolCodeOut, AuthError> {
    let users_using: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE school_code = ?1")
        .bind(&row.code)
        .fetch_one(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not count school-code users"))?;
    Ok(SchoolCodeOut {
        id: row.id,
        code: row.code.clone(),
        name: row.name.clone(),
        school: row.school.clone(),
        created_at: iso(row.created_at.as_deref()),
        expires_at: iso(row.expires_at.as_deref()),
        is_active: row.is_active,
        max_uses: row.max_uses,
        used_count: row.used_count,
        users_using,
    })
}

// ---------------------------------------------------------------------------
// CSV (Python csv.writer defaults + formula-injection guard)
// ---------------------------------------------------------------------------

fn csv_safe(value: &str) -> String {
    if value.starts_with('=')
        || value.starts_with('+')
        || value.starts_with('-')
        || value.starts_with('@')
        || value.starts_with('\t')
        || value.starts_with('\r')
    {
        format!("'{value}")
    } else {
        value.to_string()
    }
}

fn csv_escape(field: &str) -> String {
    if field.contains([',', '"', '\r', '\n']) {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

fn csv_row(fields: &[String]) -> String {
    let mut line = fields
        .iter()
        .map(|field| csv_escape(field))
        .collect::<Vec<_>>()
        .join(",");
    line.push_str("\r\n");
    line
}

fn csv_document(headers: &[String], rows: &[Vec<String>]) -> String {
    let mut out = csv_row(headers);
    for row in rows {
        out.push_str(&csv_row(row));
    }
    out
}

/// Python `str(float)` keeps a decimal point for integral values ("1.0"),
/// which matters for byte-exact CSV exports.
fn python_float(value: f64) -> String {
    let text = value.to_string();
    if text.contains('.') || text.contains('e') || text.contains('E') {
        text
    } else {
        format!("{text}.0")
    }
}

fn csv_response(filename: &str, csvdata: String) -> Response {
    let mut response = csvdata.into_response();
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/csv; charset=utf-8"),
    );
    response.headers_mut().insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&format!("attachment; filename={filename}"))
            .expect("valid content-disposition header"),
    );
    response
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

async fn write_audit(
    pool: &SqlitePool,
    admin_id: i64,
    admin_username: &str,
    action: &str,
    target: Option<&str>,
    detail: Option<&str>,
) -> Result<(), AuthError> {
    sqlx::query(
        "INSERT INTO audit_logs (admin_id, admin_username, action, target, detail, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP)",
    )
    .bind(admin_id)
    .bind(admin_username)
    .bind(action)
    .bind(target)
    .bind(detail)
    .execute(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not write audit log"))?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

async fn dashboard(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<DashboardStats>, AuthError> {
    admin.admin.require_permission("users")?;
    let pool = &state.pool;

    let registered_users: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE COALESCE(is_guest, 0) = 0")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count users"))?;
    let active_players: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM users \
         WHERE COALESCE(is_guest, 0) = 0 AND last_played IS NOT NULL \
         AND julianday(last_played) >= julianday('now', '-1 day')",
    )
    .fetch_one(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not count active players"))?;
    let online_players: i64 = sqlx::query_scalar(
        "SELECT COUNT(DISTINCT user_id) FROM quiz_sessions WHERE status = 'active'",
    )
    .fetch_one(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not count online players"))?;
    let total_questions: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM questions")
        .fetch_one(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not count questions"))?;
    let active_questions: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM questions WHERE COALESCE(is_active, 1) = 1")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count active questions"))?;
    let schools: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM school_codes")
        .fetch_one(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not count schools"))?;
    let games_played: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions")
        .fetch_one(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not count games"))?;

    let (tot, cor): (Option<i64>, Option<i64>) =
        sqlx::query_as("SELECT SUM(total_questions), SUM(total_correct) FROM users")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not sum user totals"))?;
    let (tot, cor) = (tot.unwrap_or(0), cor.unwrap_or(0));
    let avg_accuracy = if tot == 0 {
        0.0
    } else {
        round_to(cor as f64 / tot as f64, 4)
    };
    let total_school_codes: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM school_codes")
        .fetch_one(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not count school codes"))?;

    let audit_rows: Vec<AuditRow> = sqlx::query_as(
        "SELECT admin_username, action, target, CAST(created_at AS TEXT) \
         FROM audit_logs ORDER BY created_at DESC LIMIT 15",
    )
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load recent activity"))?;
    let mut recent: Vec<RecentActivity> = audit_rows
        .into_iter()
        .map(|(admin_username, action, target, created_at)| {
            let prefix = admin_username.unwrap_or_else(|| "system".to_string());
            let text = match target {
                Some(target) if !target.is_empty() => {
                    format!("{prefix}: {action} ({target})")
                }
                _ => format!("{prefix}: {action}"),
            };
            RecentActivity {
                time: iso(created_at.as_deref()),
                text,
            }
        })
        .collect();

    let registrations: Vec<(String, Option<String>)> = sqlx::query_as(
        "SELECT nickname, CAST(created_at AS TEXT) FROM users \
         WHERE COALESCE(is_guest, 0) = 0 ORDER BY created_at DESC LIMIT 5",
    )
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load recent registrations"))?;
    for (nickname, created_at) in registrations {
        recent.push(RecentActivity {
            time: iso(created_at.as_deref()),
            text: format!("{nickname} registered"),
        });
    }
    // Python sorts by the timestamp string descending (stable), then trims.
    recent.sort_by(|left, right| right.time.cmp(&left.time));
    recent.truncate(15);

    Ok(Json(DashboardStats {
        registered_users,
        active_players,
        online_players,
        total_questions,
        active_questions,
        schools,
        games_played,
        avg_accuracy,
        total_school_codes,
        recent_activity: recent,
    }))
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct UserListQuery {
    search: Option<String>,
    school_code: Option<String>,
    status: Option<String>,
    limit: Option<i64>,
    offset: Option<i64>,
}

async fn list_users(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<UserListQuery>,
) -> Result<Json<Vec<UserOut>>, AuthError> {
    admin.admin.require_permission("users")?;
    let pool = &state.pool;

    // Mirrors the Python filter: "active" requires a password hash
    // (registered accounts) and "disabled" is a no-op (the Python contract,
    // quirk kept for parity; see the module docs).
    let active_filter: Option<i64> = if query.status.as_deref() == Some("active") {
        Some(1)
    } else {
        None
    };
    let search = query
        .search
        .as_deref()
        .filter(|value| !value.is_empty())
        .map(|value| format!("%{value}%"));
    let school_code = query
        .school_code
        .as_deref()
        .filter(|value| !value.is_empty());

    let rows: Vec<UserRow> = sqlx::query_as::<_, UserRow>(
        "SELECT id, nickname, class_level, school_code, COALESCE(is_guest, 0) AS is_guest, \
         CAST(created_at AS TEXT) AS created_at, CAST(last_played AS TEXT) AS last_played, \
         COALESCE(lifetime_score, 0) AS lifetime_score, \
         COALESCE(total_questions, 0) AS total_questions, \
         COALESCE(total_correct, 0) AS total_correct, \
         COALESCE(current_streak, 0) AS current_streak, \
         COALESCE(longest_streak, 0) AS longest_streak, \
         COALESCE(is_active, 1) AS is_active \
         FROM users WHERE COALESCE(is_guest, 0) = 0 \
           AND (?1 IS NULL OR nickname LIKE ?1) \
           AND (?2 IS NULL OR school_code = ?2) \
           AND (?3 IS NULL OR password_hash IS NOT NULL) \
         ORDER BY created_at DESC LIMIT ?4 OFFSET ?5",
    )
    .bind(search)
    .bind(school_code)
    .bind(active_filter)
    .bind(query.limit.unwrap_or(100))
    .bind(query.offset.unwrap_or(0))
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not list users"))?;

    let active_ids: Vec<i64> =
        sqlx::query_scalar("SELECT DISTINCT user_id FROM quiz_sessions WHERE status = 'active'")
            .fetch_all(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load active sessions"))?
            .into_iter()
            .collect();

    let out = rows
        .into_iter()
        .map(|row| {
            let total_questions = row.total_questions;
            UserOut {
                id: row.id,
                nickname: row.nickname,
                class_level: row.class_level,
                school_code: row.school_code,
                is_guest: row.is_guest,
                created_at: iso(row.created_at.as_deref()),
                last_played: iso(row.last_played.as_deref()),
                lifetime_score: row.lifetime_score,
                total_questions,
                total_correct: row.total_correct,
                accuracy: accuracy(row.total_correct, total_questions),
                account_status: if row.is_active { "active" } else { "disabled" }.to_string(),
                is_online: active_ids.contains(&row.id),
            }
        })
        .collect();

    Ok(Json(out))
}

async fn user_detail(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(user_id): Path<i64>,
) -> Result<Json<UserDetailOut>, AuthError> {
    admin.admin.require_permission("users")?;
    let pool = &state.pool;

    let sql =
        format!("SELECT {USER_COLUMNS} FROM users WHERE id = ?1 AND COALESCE(is_guest, 0) = 0");
    let user = sqlx::query_as::<_, UserRow>(sqlx::AssertSqlSafe(sql))
        .bind(user_id)
        .fetch_optional(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not load user"))?;
    let Some(user) = user else {
        return Err(AuthError::NotFound("user not found".to_string()));
    };

    let school: Option<(String,)> = match user.school_code.as_deref() {
        Some(code) => sqlx::query_as("SELECT school FROM school_codes WHERE code = ?1")
            .bind(code)
            .fetch_optional(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load school"))?,
        None => None,
    };

    let sessions: Vec<SessionRow> = sqlx::query_as(
        "SELECT id, CAST(COALESCE(ended_at, created_at) AS TEXT), score, total, correct, \
         subject, status, accuracy \
         FROM quiz_sessions WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 20",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load user games"))?;
    let games: Vec<SessionRecord> = sessions
        .into_iter()
        .map(
            |(id, date, score, total, correct, subject, status, accuracy)| SessionRecord {
                id,
                // Python `record_from_session` uses the full ISO timestamp of
                // `ended_at or created_at`, not the date part.
                date: iso(date.as_deref()).unwrap_or_default(),
                score,
                total,
                correct,
                subject,
                status,
                accuracy: round_to(accuracy, 3),
            },
        )
        .collect();

    let subject_rows: Vec<(String, i64, i64)> = sqlx::query_as(
        "SELECT subject, COALESCE(questions_answered, 0), COALESCE(correct, 0) \
         FROM subject_progress WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load subject progress"))?;
    let subject_accuracy: Vec<SubjectAccuracy> = subject_rows
        .into_iter()
        .map(|(subject, questions, correct)| SubjectAccuracy {
            accuracy: accuracy(correct, questions),
            questions,
            subject,
        })
        .collect();

    let mastered_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM topic_progress WHERE user_id = ?1 AND COALESCE(mastered, 0) = 1",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not count mastered topics"))?;
    let games_played: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions WHERE user_id = ?1")
            .bind(user_id)
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count games"))?;

    Ok(Json(UserDetailOut {
        id: user.id,
        nickname: user.nickname,
        class_level: user.class_level,
        school_code: user.school_code,
        school: school.map(|value| value.0),
        is_guest: user.is_guest,
        created_at: iso(user.created_at.as_deref()),
        last_played: iso(user.last_played.as_deref()),
        lifetime_score: user.lifetime_score,
        total_questions: user.total_questions,
        total_correct: user.total_correct,
        accuracy: accuracy(user.total_correct, user.total_questions),
        current_streak: user.current_streak,
        longest_streak: user.longest_streak,
        account_status: if user.is_active { "active" } else { "disabled" }.to_string(),
        games_played,
        games,
        subject_accuracy,
        mastered_count,
    }))
}

async fn set_user_status(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(user_id): Path<i64>,
    Json(body): Json<StatusRequest>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("users")?;
    let existing: Option<(i64,)> =
        sqlx::query_as("SELECT id FROM users WHERE id = ?1 AND COALESCE(is_guest, 0) = 0")
            .bind(user_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load user"))?;
    if existing.is_none() {
        return Err(AuthError::NotFound("user not found".to_string()));
    }
    sqlx::query("UPDATE users SET is_active = ?1 WHERE id = ?2")
        .bind(body.is_active)
        .bind(user_id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update user"))?;
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "user.status",
        Some(&format!("user:{user_id}")),
        Some(&format!(
            "active={}",
            if body.is_active { "True" } else { "False" }
        )),
    )
    .await?;
    Ok(Json(json!({
        "detail": "ok",
        "account_status": if body.is_active { "active" } else { "disabled" },
    })))
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct QuestionListQuery {
    search: Option<String>,
    class_level: Option<String>,
    subject: Option<String>,
    difficulty: Option<String>,
    question_type: Option<String>,
    is_active: Option<bool>,
    limit: Option<i64>,
    offset: Option<i64>,
}

async fn list_questions(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<QuestionListQuery>,
) -> Result<Json<Vec<QuestionOut>>, AuthError> {
    admin.admin.require_permission("questions")?;
    let pool = &state.pool;

    let search = query
        .search
        .as_deref()
        .filter(|value| !value.is_empty())
        .map(|value| format!("%{value}%"));
    let is_active = query.is_active.map(|value| if value { 1 } else { 0 });

    let sql = format!(
        "SELECT {QUESTION_COLUMNS} FROM questions \
         WHERE (?1 IS NULL OR question LIKE ?1) \
         AND (?2 IS NULL OR class_level = ?2) \
         AND (?3 IS NULL OR subject = ?3) \
         AND (?4 IS NULL OR difficulty = ?4) \
         AND (?5 IS NULL OR COALESCE(question_type, 'mcq') = ?5) \
         AND (?6 IS NULL OR COALESCE(is_active, 1) = ?6) \
         ORDER BY id LIMIT ?7 OFFSET ?8"
    );
    let rows: Vec<QuestionRow> = sqlx::query_as::<_, QuestionRow>(sqlx::AssertSqlSafe(sql))
        .bind(search)
        .bind(
            query
                .class_level
                .as_deref()
                .filter(|value| !value.is_empty()),
        )
        .bind(query.subject.as_deref().filter(|value| !value.is_empty()))
        .bind(
            query
                .difficulty
                .as_deref()
                .filter(|value| !value.is_empty()),
        )
        .bind(
            query
                .question_type
                .as_deref()
                .filter(|value| !value.is_empty()),
        )
        .bind(is_active)
        .bind(query.limit.unwrap_or(100))
        .bind(query.offset.unwrap_or(0))
        .fetch_all(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not list questions"))?;

    Ok(Json(rows.iter().map(question_out).collect()))
}

fn pad_options(question_type: &str, options: &[String]) -> [String; 4] {
    let opts: Vec<String> = options
        .iter()
        .map(|option| option.trim().to_string())
        .collect();
    if question_type == "true_false" {
        let filled: Vec<&str> = opts
            .iter()
            .map(String::as_str)
            .filter(|value| !value.is_empty())
            .collect();
        let (a, b) = if filled.len() >= 2 {
            (filled[0].to_string(), filled[1].to_string())
        } else if opts.len() >= 2 {
            (
                if opts[0].is_empty() {
                    "True".to_string()
                } else {
                    opts[0].clone()
                },
                if opts[1].is_empty() {
                    "False".to_string()
                } else {
                    opts[1].clone()
                },
            )
        } else {
            ("True".to_string(), "False".to_string())
        };
        [a, b, String::new(), String::new()]
    } else {
        let mut opts = opts;
        while opts.len() < 4 {
            opts.push(String::new());
        }
        opts.truncate(4);
        [
            opts[0].clone(),
            opts[1].clone(),
            opts[2].clone(),
            opts[3].clone(),
        ]
    }
}

fn validate_blank(
    kind: &str,
    subject: &str,
    stem: &str,
    options: &[String],
) -> Result<(), AuthError> {
    if matches!(kind, "fill_blank" | "blank_choice") && stem.matches("___").count() != 1 {
        return Err(AuthError::BadRequest("Use one ___ blank".into()));
    }
    if kind == "fill_blank" {
        let mut seen = std::collections::HashSet::new();
        for option in options {
            let value = option.trim();
            let valid = if subject == "Mathematics" {
                value.bytes().all(|b| b.is_ascii_digit())
                    && (value == "0" || !value.starts_with('0'))
            } else {
                value.bytes().all(|b| b.is_ascii_alphabetic())
            };
            if !valid || value.len() > 32 || !seen.insert(value.to_ascii_lowercase()) {
                return Err(AuthError::BadRequest(
                    "Use distinct whole numbers for Mathematics or single words for other blanks"
                        .into(),
                ));
            }
        }
    }
    Ok(())
}

fn validate_question(
    question_type: &str,
    options: &[String],
    answer_index: i64,
    image_url: Option<&str>,
) -> Result<(), AuthError> {
    if !VALID_QUESTION_TYPES.contains(&question_type) {
        return Err(AuthError::BadRequest(format!(
            "question_type must be one of {}",
            VALID_QUESTION_TYPES.join(", ")
        )));
    }
    if question_type == "true_false" {
        let filled = options.iter().filter(|option| !option.is_empty()).count();
        if options.len() == 2 {
            if options[0].is_empty() || options[1].is_empty() {
                return Err(AuthError::BadRequest(
                    "true_false requires two non-empty options".into(),
                ));
            }
        } else if filled != 2 {
            return Err(AuthError::BadRequest(
                "true_false requires exactly 2 options (True/False)".into(),
            ));
        }
        if answer_index != 0 && answer_index != 1 {
            return Err(AuthError::BadRequest(
                "true_false answer_index must be 0 (True) or 1 (False)".into(),
            ));
        }
    } else {
        let non_empty = options.iter().filter(|option| !option.is_empty()).count();
        if options.len() != 4 || non_empty != 4 {
            return Err(AuthError::BadRequest(format!(
                "{question_type} requires exactly 4 non-empty options"
            )));
        }
        if super::quiz::interactive::paired(question_type) {
            if super::quiz::interactive::pair_columns(options).is_none() {
                return Err(AuthError::BadRequest(
                    "Use four distinct prompts and four distinct answers.".into(),
                ));
            }
            if !super::quiz::interactive::valid_pair_image(question_type, image_url) {
                let message = if question_type == "matching" {
                    "Matching questions use text only."
                } else {
                    "Choose a supported illustration for diagram labels."
                };
                return Err(AuthError::BadRequest(message.into()));
            }
        }
        if super::quiz::interactive::supported(question_type) {
            let labels: std::collections::HashSet<_> = options
                .iter()
                .map(|item| item.trim().to_lowercase())
                .collect();
            if labels.len() != 4 || labels.contains("") {
                return Err(AuthError::BadRequest(
                    "Use four distinct, non-empty options".into(),
                ));
            }
            if super::quiz::interactive::decode(question_type, answer_index).is_none() {
                return Err(AuthError::BadRequest(
                    "Choose two or three correct options, or use all four exactly once".into(),
                ));
            }
        } else if !(0..=3).contains(&answer_index) {
            return Err(AuthError::BadRequest("answer_index must be 0-3".into()));
        }
        if matches!(question_type, "image_mcq" | "picture_id")
            && image_url
                .map(|value| value.trim().is_empty())
                .unwrap_or(true)
        {
            return Err(AuthError::BadRequest(format!(
                "{question_type} requires image_url"
            )));
        }
    }
    Ok(())
}

#[derive(Deserialize)]
struct CreateQuestionRequest {
    class_level: String,
    subject: String,
    topic: String,
    #[serde(default)]
    sub_topic: Option<String>,
    #[serde(default)]
    strand: Option<String>,
    difficulty: String,
    question: String,
    options: Vec<String>,
    answer_index: i64,
    #[serde(default)]
    explanation: Option<String>,
    #[serde(default = "default_question_type")]
    question_type: String,
    #[serde(default)]
    image_url: Option<String>,
}

fn default_question_type() -> String {
    "mcq".to_string()
}

async fn fetch_question(
    pool: &SqlitePool,
    question_id: i64,
) -> Result<Option<QuestionRow>, AuthError> {
    let sql = format!("SELECT {QUESTION_COLUMNS} FROM questions WHERE id = ?1");
    sqlx::query_as::<_, QuestionRow>(sqlx::AssertSqlSafe(sql))
        .bind(question_id)
        .fetch_optional(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not load question"))
}

async fn create_question(
    State(state): State<AppState>,
    admin: AdminUser,
    Json(body): Json<CreateQuestionRequest>,
) -> Result<Json<QuestionOut>, Response> {
    validate_create_question(&body)?;
    create_question_inner(State(state), admin, body)
        .await
        .map_err(|error| error.into_response())
}

async fn create_question_inner(
    State(state): State<AppState>,
    admin: AdminUser,
    body: CreateQuestionRequest,
) -> Result<Json<QuestionOut>, AuthError> {
    admin.admin.require_permission("questions")?;
    let question_type = body.question_type.trim().to_string();

    let padded = pad_options(&question_type, &body.options);
    let image_url = body.image_url.as_deref().filter(|value| !value.is_empty());
    let question_id: i64 = sqlx::query_scalar(
        "INSERT INTO questions \
         (class_level, subject, topic, sub_topic, strand, difficulty, question, \
          option_a, option_b, option_c, option_d, answer_index, explanation, \
          question_type, image_url, is_active, times_answered, times_correct) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 1, 0, 0) \
         RETURNING id",
    )
    .bind(&body.class_level)
    .bind(&body.subject)
    .bind(&body.topic)
    .bind(&body.sub_topic)
    .bind(body.strand.as_deref().unwrap_or(""))
    .bind(&body.difficulty)
    .bind(&body.question)
    .bind(&padded[0])
    .bind(&padded[1])
    .bind(&padded[2])
    .bind(&padded[3])
    .bind(body.answer_index)
    .bind(body.explanation.as_deref().unwrap_or(""))
    .bind(&question_type)
    .bind(image_url)
    .fetch_one(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not create question"))?;

    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "question.create",
        Some(&format!("question:{question_id}")),
        None,
    )
    .await?;

    let saved = fetch_question(&state.pool, question_id)
        .await?
        .ok_or(AuthError::Internal("Created question disappeared"))?;
    Ok(Json(question_out(&saved)))
}

#[derive(Deserialize)]
struct UpdateQuestionRequest {
    class_level: Option<String>,
    subject: Option<String>,
    topic: Option<String>,
    sub_topic: Option<String>,
    strand: Option<String>,
    difficulty: Option<String>,
    question: Option<String>,
    options: Option<Option<Vec<String>>>,
    answer_index: Option<Option<i64>>,
    explanation: Option<String>,
    is_active: Option<bool>,
    question_type: Option<String>,
    image_url: Option<Option<String>>,
}

/// Append a `column = ?` assignment and its JSON bind value.
fn push_set(assignments: &mut Vec<String>, binds: &mut Vec<Value>, column: &str, value: Value) {
    assignments.push(format!("{column} = ?"));
    binds.push(value);
}

/// Bind every JSON value in order to a query built with `?` placeholders.
macro_rules! bind_all {
    ($query:expr, $values:expr) => {{
        let mut query = $query;
        for value in &$values {
            query = match value {
                Value::String(text) => query.bind(text),
                Value::Bool(flag) => query.bind(*flag),
                Value::Number(number) => {
                    if let Some(integer) = number.as_i64() {
                        query.bind(integer)
                    } else if let Some(float) = number.as_f64() {
                        query.bind(float)
                    } else {
                        query.bind(number.to_string())
                    }
                }
                _ => query.bind(value.to_string()),
            };
        }
        query
    }};
}

async fn update_question(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(question_id): Path<i64>,
    Json(body): Json<UpdateQuestionRequest>,
) -> Result<Json<QuestionOut>, AuthError> {
    admin.admin.require_permission("questions")?;
    let current = fetch_question(&state.pool, question_id)
        .await?
        .ok_or_else(|| AuthError::NotFound("question not found".to_string()))?;

    // Keep the dedicated activation route for withdrawals. The question and
    // its companion passage, recording or calculation rules must be reviewed together.
    if matches!(
        current.question_type.as_str(),
        "reading" | "calculation" | "listening" | "dictation"
    ) {
        return Err(AuthError::BadRequest(
            "This question must be updated with its reviewed learning material.".into(),
        ));
    }
    let new_type = body
        .question_type
        .clone()
        .unwrap_or_else(|| current.question_type.clone());
    let new_options: Vec<String> = match body.options.clone() {
        Some(Some(options)) => options,
        _ => vec![
            current.option_a.clone().unwrap_or_default(),
            current.option_b.clone().unwrap_or_default(),
            current.option_c.clone().unwrap_or_default(),
            current.option_d.clone().unwrap_or_default(),
        ],
    };
    let new_answer = body.answer_index.flatten().unwrap_or(current.answer_index);
    let new_image: Option<String> = match body.image_url.clone() {
        Some(Some(image)) => {
            if image.is_empty() {
                None
            } else {
                Some(image)
            }
        }
        _ => current.image_url.clone(),
    };
    let new_type = new_type.trim().to_string();
    validate_blank(
        &new_type,
        body.subject.as_deref().unwrap_or(&current.subject),
        body.question.as_deref().unwrap_or(&current.question),
        &new_options,
    )?;
    validate_question(&new_type, &new_options, new_answer, new_image.as_deref())?;

    let padded = pad_options(&new_type, &new_options);
    let mut assignments: Vec<String> = Vec::new();
    let mut binds: Vec<Value> = Vec::new();
    if let Some(value) = body.class_level.as_deref() {
        push_set(&mut assignments, &mut binds, "class_level", json!(value));
    }
    if let Some(value) = body.subject.as_deref() {
        push_set(&mut assignments, &mut binds, "subject", json!(value));
    }
    if let Some(value) = body.topic.as_deref() {
        push_set(&mut assignments, &mut binds, "topic", json!(value));
    }
    if let Some(value) = body.sub_topic.as_deref() {
        push_set(&mut assignments, &mut binds, "sub_topic", json!(value));
    }
    if let Some(value) = body.strand.as_deref() {
        push_set(&mut assignments, &mut binds, "strand", json!(value));
    }
    if let Some(value) = body.difficulty.as_deref() {
        push_set(&mut assignments, &mut binds, "difficulty", json!(value));
    }
    if let Some(value) = body.question.as_deref() {
        push_set(&mut assignments, &mut binds, "question", json!(value));
    }
    if let Some(value) = body.explanation.as_deref() {
        push_set(&mut assignments, &mut binds, "explanation", json!(value));
    }
    if let Some(value) = body.is_active {
        push_set(&mut assignments, &mut binds, "is_active", json!(value));
    }
    // Options/answer/type/image are always rewritten consistently (the Python
    // code pads current options when only the type changes).
    push_set(&mut assignments, &mut binds, "option_a", json!(padded[0]));
    push_set(&mut assignments, &mut binds, "option_b", json!(padded[1]));
    push_set(&mut assignments, &mut binds, "option_c", json!(padded[2]));
    push_set(&mut assignments, &mut binds, "option_d", json!(padded[3]));
    push_set(
        &mut assignments,
        &mut binds,
        "answer_index",
        json!(new_answer),
    );
    push_set(
        &mut assignments,
        &mut binds,
        "question_type",
        json!(new_type),
    );
    match new_image {
        Some(image) => push_set(&mut assignments, &mut binds, "image_url", json!(image)),
        None => assignments.push("image_url = NULL".to_string()),
    }

    let sql = format!(
        "UPDATE questions SET {} WHERE id = ?",
        assignments.join(", ")
    );
    // Bind the row id last: `?` placeholders are positional, so the id must be
    // appended rather than referenced as ?1 (which would steal the first field).
    let mut all_binds = binds;
    all_binds.push(Value::Number(question_id.into()));
    let query = bind_all!(sqlx::query(sqlx::AssertSqlSafe(sql)), all_binds);
    query
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update question"))?;

    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "question.update",
        Some(&format!("question:{question_id}")),
        None,
    )
    .await?;

    let saved = fetch_question(&state.pool, question_id)
        .await?
        .ok_or(AuthError::Internal("Updated question disappeared"))?;
    Ok(Json(question_out(&saved)))
}

async fn delete_question(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(question_id): Path<i64>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("questions")?;
    let current = fetch_question(&state.pool, question_id)
        .await?
        .ok_or_else(|| AuthError::NotFound("question not found".to_string()))?;
    if matches!(
        current.question_type.as_str(),
        "reading" | "calculation" | "listening" | "dictation"
    ) {
        return Err(AuthError::BadRequest(
            "Withdraw this reviewed question using the active switch.".into(),
        ));
    }
    sqlx::query("DELETE FROM questions WHERE id = ?1")
        .bind(question_id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not delete question"))?;
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "question.delete",
        Some(&format!("question:{question_id}")),
        None,
    )
    .await?;
    Ok(Json(json!({ "detail": "deleted" })))
}

#[derive(Deserialize)]
struct StatusRequest {
    is_active: bool,
}

async fn set_question_active(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(question_id): Path<i64>,
    Json(body): Json<StatusRequest>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("questions")?;
    if fetch_question(&state.pool, question_id).await?.is_none() {
        return Err(AuthError::NotFound("question not found".to_string()));
    }
    sqlx::query("UPDATE questions SET is_active = ?1 WHERE id = ?2")
        .bind(body.is_active)
        .bind(question_id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update question"))?;
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "question.active",
        Some(&format!("question:{question_id}")),
        Some(&format!(
            "active={}",
            if body.is_active { "True" } else { "False" }
        )),
    )
    .await?;
    Ok(Json(json!({ "detail": "ok" })))
}

// ---------------------------------------------------------------------------
// School codes
// ---------------------------------------------------------------------------

async fn generate_school_code(pool: &SqlitePool) -> Result<String, AuthError> {
    let mut bytes = [0u8; 5];
    // Non-blocking entropy: /dev/urandom can block in restricted containers,
    // so derive from the clock instead. Codes only need uniqueness, not CSPRNG.
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    for (index, byte) in bytes.iter_mut().enumerate() {
        *byte = (nanos >> (index * 5)) as u8 ^ (index as u8).wrapping_mul(0x9e);
    }
    let code: String = format!(
        "GH-{}",
        bytes
            .iter()
            .map(|byte| CODE_CHARS[*byte as usize % CODE_CHARS.len()] as char)
            .collect::<String>()
    );
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM school_codes WHERE code = ?1")
        .bind(&code)
        .fetch_optional(pool)
        .await
        .map_err(|_| AuthError::Internal("Could not check school code"))?;
    if exists.is_some() {
        return Err(AuthError::Conflict(
            "could not generate a unique school code",
        ));
    }
    Ok(code)
}

#[derive(Deserialize)]
struct CreateSchoolCodesRequest {
    name: String,
    #[serde(default)]
    school: Option<String>,
    #[serde(default)]
    code: Option<String>,
    expires_at: Option<String>,
    max_uses: Option<i64>,
    #[serde(default = "default_one")]
    count: i64,
}

fn default_one() -> i64 {
    1
}

async fn create_school_codes(
    State(state): State<AppState>,
    admin: AdminUser,
    Json(body): Json<CreateSchoolCodesRequest>,
) -> Result<Json<Vec<SchoolCodeOut>>, AuthError> {
    admin.admin.require_permission("schools")?;
    // Python clamps with max(1, body.count) and has no upper bound.
    let count = body.count.max(1);
    let expires_at = body.expires_at.as_deref().filter(|value| !value.is_empty());
    let custom = if count == 1 {
        body.code.as_deref().filter(|value| !value.is_empty())
    } else {
        None
    };

    let mut rows: Vec<SchoolCodeRow> = Vec::new();
    for _index in 0..count {
        let code = match custom {
            Some(code) => code.to_string(),
            None => generate_school_code(&state.pool).await?,
        };
        let id: i64 = sqlx::query_scalar(
            "INSERT INTO school_codes \
             (code, name, school, created_at, expires_at, is_active, max_uses, used_count) \
             VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, 0) \
             RETURNING id",
        )
        .bind(&code)
        .bind(&body.name)
        .bind(&body.school)
        .bind(utc_now_string())
        .bind(expires_at)
        .bind(body.max_uses)
        .fetch_one(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not create school code"))?;
        let row = fetch_school_code(&state.pool, id)
            .await?
            .ok_or(AuthError::Internal("Created school code disappeared"))?;
        write_audit(
            &state.pool,
            admin.admin.id,
            &admin.admin.username,
            "schoolcode.create",
            Some(&format!("code:{code}")),
            None,
        )
        .await?;
        rows.push(row);
    }

    let mut out = Vec::with_capacity(rows.len());
    for row in &rows {
        out.push(school_code_out(&state.pool, row).await?);
    }
    Ok(Json(out))
}

#[derive(Deserialize)]
struct UpdateSchoolCodeRequest {
    is_active: Option<bool>,
    expires_at: Option<String>,
    name: Option<String>,
    school: Option<String>,
}

async fn list_school_codes(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<Vec<SchoolCodeOut>>, AuthError> {
    admin.admin.require_permission("schools")?;
    let rows: Vec<SchoolCodeRow> = sqlx::query_as::<_, SchoolCodeRow>(sqlx::AssertSqlSafe(
        format!("SELECT {SCHOOL_COLUMNS} FROM school_codes ORDER BY created_at DESC"),
    ))
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not list school codes"))?;
    let mut out = Vec::with_capacity(rows.len());
    for row in &rows {
        out.push(school_code_out(&state.pool, row).await?);
    }
    Ok(Json(out))
}

async fn update_school_code(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(code_id): Path<i64>,
    Json(body): Json<UpdateSchoolCodeRequest>,
) -> Result<Json<SchoolCodeOut>, AuthError> {
    admin.admin.require_permission("schools")?;
    if fetch_school_code(&state.pool, code_id).await?.is_none() {
        return Err(AuthError::NotFound("code not found".to_string()));
    }

    let mut assignments: Vec<String> = Vec::new();
    let mut binds: Vec<Value> = Vec::new();
    macro_rules! set {
        ($column:expr, $value:expr) => {
            assignments.push(format!("{} = ?", $column));
            binds.push($value);
        };
    }
    if let Some(value) = body.is_active {
        set!("is_active", json!(value));
    }
    if let Some(value) = body.expires_at.as_deref() {
        set!(
            "expires_at",
            json!(if value.is_empty() { None } else { Some(value) })
        );
    }
    if let Some(value) = body.name.as_deref() {
        set!("name", json!(value));
    }
    if let Some(value) = body.school.as_deref() {
        set!("school", json!(value));
    }
    if !assignments.is_empty() {
        let sql = format!(
            "UPDATE school_codes SET {} WHERE id = ?",
            assignments.join(", ")
        );
        // Bind the row id last (see update_question: ?1 would capture the first field).
        let mut all_binds = binds;
        all_binds.push(Value::Number(code_id.into()));
        let query = bind_all!(sqlx::query(sqlx::AssertSqlSafe(sql)), all_binds);
        query
            .execute(&state.pool)
            .await
            .map_err(|_| AuthError::Internal("Could not update school code"))?;
    }

    let row = fetch_school_code(&state.pool, code_id)
        .await?
        .ok_or_else(|| AuthError::NotFound("code not found".to_string()))?;
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "schoolcode.update",
        Some(&format!("code:{}", row.code)),
        None,
    )
    .await?;
    Ok(Json(school_code_out(&state.pool, &row).await?))
}

// ---------------------------------------------------------------------------
// Leaderboard
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct LeaderboardQuery {
    scope: Option<String>,
    class_level: Option<String>,
    school_code: Option<String>,
    limit: Option<i64>,
}

async fn leaderboard_inner(
    pool: &SqlitePool,
    scope: &str,
    class_level: Option<&str>,
    school_code: Option<&str>,
    limit: i64,
) -> Result<Value, AuthError> {
    let entries: Vec<Value> = match scope {
        "weekly" | "monthly" => {
            let kind = if scope == "weekly" {
                "weekly"
            } else {
                "monthly"
            };
            let period = if scope == "weekly" {
                week_period()
            } else {
                month_period()
            };
            let rows: Vec<(String, Option<String>, i64, i64, i64)> = sqlx::query_as(
                "SELECT u.nickname, u.class_level, lp.points, \
                 COALESCE(u.total_questions, 0), COALESCE(u.total_correct, 0) \
                 FROM leaderboard_periods lp \
                 JOIN users u ON u.id = lp.user_id \
                 WHERE lp.kind = ?1 AND lp.period = ?2 AND COALESCE(u.is_guest, 0) = 0 \
                   AND (?3 IS NULL OR u.class_level = ?3) \
                 ORDER BY lp.points DESC LIMIT ?4",
            )
            .bind(kind)
            .bind(period)
            .bind(class_level)
            .bind(limit)
            .fetch_all(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load leaderboard"))?;
            rows.into_iter()
                .enumerate()
                .map(
                    |(index, (nickname, class_level, points, total_questions, total_correct))| {
                        json!({
                            "rank": index + 1,
                            "nickname": nickname,
                            "class_level": class_level,
                            "lifetime_score": points,
                            "total_questions": total_questions,
                            "accuracy": accuracy(total_correct, total_questions),
                            "is_guest": false,
                        })
                    },
                )
                .collect()
        }
        "daily" => {
            let (year, month, day) = utc_now_date();
            let today = format!("{year:04}-{month:02}-{day:02}");
            let rows: Vec<(i64, i64)> = sqlx::query_as(
                "SELECT user_id, SUM(score) FROM quiz_sessions \
                 WHERE date(created_at) = ?1 GROUP BY user_id \
                 ORDER BY SUM(score) DESC LIMIT ?2",
            )
            .bind(today)
            .bind(limit)
            .fetch_all(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load daily leaderboard"))?;
            let mut ranked = Vec::with_capacity(rows.len());
            for (index, (user_id, points)) in rows.into_iter().enumerate() {
                let row: Option<(String, Option<String>, i64, i64)> = sqlx::query_as(
                    "SELECT nickname, class_level, COALESCE(total_questions, 0), \
                     COALESCE(total_correct, 0) FROM users WHERE id = ?1",
                )
                .bind(user_id)
                .fetch_optional(pool)
                .await
                .map_err(|_| AuthError::Internal("Could not load daily leaderboard user"))?;
                if let Some((nickname, class_level, total_questions, total_correct)) = row {
                    ranked.push(json!({
                        "rank": index + 1,
                        "nickname": nickname,
                        "class_level": class_level,
                        "lifetime_score": points,
                        "accuracy": accuracy(total_correct, total_questions),
                    }));
                }
            }
            ranked
        }
        _ => {
            let rows: Vec<(String, Option<String>, i64, i64, i64)> =
                match (class_level, school_code) {
                    (Some(class_level), Some(school_code)) => {
                        sqlx::query_as(
                            "SELECT nickname, class_level, lifetime_score, \
                     COALESCE(total_questions, 0), COALESCE(total_correct, 0) \
                     FROM users WHERE COALESCE(is_guest, 0) = 0 AND lifetime_score > 0 \
                     AND class_level = ?1 AND school_code = ?2 \
                     ORDER BY lifetime_score DESC LIMIT ?3",
                        )
                        .bind(class_level)
                        .bind(school_code)
                        .bind(limit)
                        .fetch_all(pool)
                        .await
                    }
                    (Some(class_level), None) => {
                        sqlx::query_as(
                            "SELECT nickname, class_level, lifetime_score, \
                     COALESCE(total_questions, 0), COALESCE(total_correct, 0) \
                     FROM users WHERE COALESCE(is_guest, 0) = 0 AND lifetime_score > 0 \
                     AND class_level = ?1 ORDER BY lifetime_score DESC LIMIT ?2",
                        )
                        .bind(class_level)
                        .bind(limit)
                        .fetch_all(pool)
                        .await
                    }
                    (None, Some(school_code)) => {
                        sqlx::query_as(
                            "SELECT nickname, class_level, lifetime_score, \
                     COALESCE(total_questions, 0), COALESCE(total_correct, 0) \
                     FROM users WHERE COALESCE(is_guest, 0) = 0 AND lifetime_score > 0 \
                     AND school_code = ?1 ORDER BY lifetime_score DESC LIMIT ?2",
                        )
                        .bind(school_code)
                        .bind(limit)
                        .fetch_all(pool)
                        .await
                    }
                    (None, None) => {
                        sqlx::query_as(
                            "SELECT nickname, class_level, lifetime_score, \
                     COALESCE(total_questions, 0), COALESCE(total_correct, 0) \
                     FROM users WHERE COALESCE(is_guest, 0) = 0 AND lifetime_score > 0 \
                     ORDER BY lifetime_score DESC LIMIT ?1",
                        )
                        .bind(limit)
                        .fetch_all(pool)
                        .await
                    }
                }
                .map_err(|_| AuthError::Internal("Could not load leaderboard"))?;
            rows.into_iter()
                .enumerate()
                .map(
                    |(
                        index,
                        (nickname, class_level, lifetime_score, total_questions, total_correct),
                    )| {
                        json!({
                            "rank": index + 1,
                            "nickname": nickname,
                            "class_level": class_level,
                            "lifetime_score": lifetime_score,
                            "accuracy": accuracy(total_correct, total_questions),
                        })
                    },
                )
                .collect()
        }
    };
    Ok(Value::Array(entries))
}

async fn leaderboard(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<LeaderboardQuery>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("leaderboard")?;
    let data = leaderboard_inner(
        &state.pool,
        query.scope.as_deref().unwrap_or("global"),
        query.class_level.as_deref(),
        query.school_code.as_deref(),
        query.limit.unwrap_or(50),
    )
    .await?;
    Ok(Json(data))
}

// ---------------------------------------------------------------------------
// Monitoring
// ---------------------------------------------------------------------------

async fn monitor(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<GameActivityOut>, AuthError> {
    admin.admin.require_permission("monitor")?;
    let pool = &state.pool;

    let active_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions WHERE status = 'active'")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count active games"))?;
    let completed_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions WHERE status = 'completed'")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count completed games"))?;
    let abandoned_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions WHERE status = 'abandoned'")
            .fetch_one(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not count abandoned games"))?;

    #[derive(sqlx::FromRow)]
    struct LiveRow {
        nickname: Option<String>,
        school: Option<String>,
        school_code: Option<String>,
        score: i64,
        status: String,
        started_at: Option<String>,
    }
    let rows: Vec<LiveRow> = sqlx::query_as(
        "SELECT u.nickname, sc.school AS school, s.school_code, s.score, s.status, \
         CAST(s.started_at AS TEXT) AS started_at \
         FROM quiz_sessions s \
         LEFT JOIN users u ON u.id = s.user_id \
         LEFT JOIN school_codes sc ON sc.code = s.school_code \
         WHERE s.status = 'active' \
         ORDER BY s.started_at DESC LIMIT 20",
    )
    .fetch_all(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load live games"))?;

    let live_players = rows
        .into_iter()
        .map(|row| LivePlayer {
            nickname: row.nickname.unwrap_or_else(|| "?".into()),
            school: row.school.or(row.school_code).unwrap_or_else(|| "-".into()),
            score: row.score,
            status: row.status,
            started_at: iso(row.started_at.as_deref()),
        })
        .collect();

    Ok(Json(GameActivityOut {
        active_games,
        completed_games,
        abandoned_games,
        players_currently_playing: active_games,
        live_players,
    }))
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

async fn get_settings(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("settings")?;
    let rows: Vec<(String, String)> = sqlx::query_as("SELECT \"key\", value FROM system_settings")
        .fetch_all(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not load settings"))?;
    let mut map = Map::new();
    for (key, value) in rows {
        map.insert(key, json!(value));
    }
    for (key, value) in DEFAULT_SETTINGS {
        map.entry((*key).to_string()).or_insert(json!(value));
    }
    Ok(Json(Value::Object(map)))
}

#[derive(Deserialize)]
struct SettingUpdate {
    value: String,
}

async fn update_setting(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(key): Path<String>,
    Json(body): Json<SettingUpdate>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("settings")?;
    if !DEFAULT_SETTINGS
        .iter()
        .any(|(candidate, _)| *candidate == key)
    {
        return Err(AuthError::BadRequest("unknown setting".into()));
    }
    let existing: Option<(String,)> =
        sqlx::query_as("SELECT \"key\" FROM system_settings WHERE \"key\" = ?1")
            .bind(&key)
            .fetch_optional(&state.pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load setting"))?;
    if existing.is_none() {
        sqlx::query(
            "INSERT INTO system_settings (\"key\", value, updated_at, updated_by) \
             VALUES (?1, ?2, CURRENT_TIMESTAMP, ?3)",
        )
        .bind(&key)
        .bind(&body.value)
        .bind(admin.admin.id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not create setting"))?;
    } else {
        sqlx::query(
            "UPDATE system_settings SET value = ?1, updated_at = CURRENT_TIMESTAMP, updated_by = ?2 \
             WHERE \"key\" = ?3",
        )
        .bind(&body.value)
        .bind(admin.admin.id)
        .bind(&key)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update setting"))?;
    }
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "settings.update",
        Some(&format!("setting:{key}")),
        Some(&body.value),
    )
    .await?;
    Ok(Json(json!({
        "detail": "ok",
        "key": key,
        "value": body.value,
    })))
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct AuditQuery {
    limit: Option<i64>,
}

// Review counts by reported account. Do not expose reporters or messages.
async fn chat_reports(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<Vec<serde_json::Value>>, AuthError> {
    admin.admin.require_permission("users")?;
    let rows: Vec<(i64, i64, i64, bool)> = sqlx::query_as(
        "SELECT blocked_id, COUNT(*), MAX(reported_at), COALESCE(u.is_guest,0)
         FROM duel_chat_blocks JOIN users u ON u.id = blocked_id
         WHERE reported_at IS NOT NULL GROUP BY blocked_id ORDER BY MAX(reported_at) DESC, blocked_id",
    ).fetch_all(&state.pool).await.map_err(|_| AuthError::Internal("Could not load chat reports"))?;
    Ok(Json(rows.into_iter().map(|(player, reports, latest, guest)|
        serde_json::json!({"player":player,"reports":reports,"latest":latest,"guest":guest})).collect()))
}

async fn audit_log(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<AuditQuery>,
) -> Result<Json<Vec<AuditLogOut>>, AuthError> {
    admin.admin.require_permission("audit")?;
    let limit = query.limit.unwrap_or(100);
    let rows: Vec<AuditLogOut> = sqlx::query_as(
        "SELECT id, admin_username, action, target, detail, CAST(created_at AS TEXT) AS created_at \
         FROM audit_logs ORDER BY id DESC LIMIT ?1",
    )
    .bind(limit)
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load audit log"))?;
    Ok(Json(
        rows.into_iter()
            .map(|mut row| {
                row.created_at = iso(row.created_at.as_deref());
                row
            })
            .collect(),
    ))
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

async fn export_users(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Response, AuthError> {
    admin.admin.require_permission("export")?;
    let rows: Vec<ExportUserRow> = sqlx::query_as(
        "SELECT id, nickname, class_level, school_code, \
             CAST(created_at AS TEXT), CAST(last_played AS TEXT), \
             COALESCE(lifetime_score, 0), COALESCE(total_questions, 0), COALESCE(total_correct, 0) \
             FROM users WHERE COALESCE(is_guest, 0) = 0 ORDER BY id",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not export users"))?;

    // Reward balances join the export only while the wallet is enabled, so
    // the disabled output stays byte-identical to earlier versions.
    let balances: std::collections::HashMap<i64, i64> = if state.config.any_rewards_enabled() {
        sqlx::query_as::<_, (i64, i64)>(
            "SELECT user_id, COALESCE(SUM(amount), 0) FROM reward_transactions GROUP BY user_id",
        )
        .fetch_all(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not export rewards"))?
        .into_iter()
        .collect()
    } else {
        std::collections::HashMap::new()
    };

    let mut csv_rows: Vec<Vec<String>> = Vec::with_capacity(rows.len());
    for (
        id,
        nickname,
        class_level,
        school_code,
        created_at,
        last_played,
        score,
        questions,
        correct,
    ) in rows
    {
        let mut row = vec![
            id.to_string(),
            csv_safe(&nickname),
            csv_safe(class_level.as_deref().unwrap_or("")),
            csv_safe(school_code.as_deref().unwrap_or("")),
            csv_safe(&date_part(created_at.as_deref())),
            csv_safe(&date_part(last_played.as_deref())),
            score.to_string(),
            questions.to_string(),
            correct.to_string(),
        ];
        if state.config.any_rewards_enabled() {
            row.push(balances.get(&id).copied().unwrap_or(0).to_string());
        }
        csv_rows.push(row);
    }
    let mut headers: Vec<String> = vec![
        "id".into(),
        "nickname".into(),
        "class".into(),
        "school_code".into(),
        "registered".into(),
        "last_active".into(),
        "score".into(),
        "questions".into(),
        "correct".into(),
    ];
    if state.config.any_rewards_enabled() {
        headers.push("kwizcoins".into());
    }
    let csvdata = csv_document(&headers, &csv_rows);
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "export.users",
        None,
        None,
    )
    .await?;
    Ok(csv_response("users.csv", csvdata))
}

async fn export_leaderboard(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<LeaderboardQuery>,
) -> Result<Response, AuthError> {
    admin.admin.require_permission("export")?;
    let scope = query.scope.as_deref().unwrap_or("global");
    let data = leaderboard_inner(
        &state.pool,
        scope,
        query.class_level.as_deref(),
        query.school_code.as_deref(),
        query.limit.unwrap_or(50),
    )
    .await?;
    let rows: Vec<Vec<String>> = data
        .as_array()
        .map(|entries| {
            entries
                .iter()
                .map(|entry| {
                    vec![
                        entry
                            .get("rank")
                            .and_then(Value::as_i64)
                            .map(|value| value.to_string())
                            .unwrap_or_default(),
                        csv_safe(entry.get("nickname").and_then(Value::as_str).unwrap_or("")),
                        csv_safe(
                            entry
                                .get("class_level")
                                .and_then(Value::as_str)
                                .unwrap_or(""),
                        ),
                        entry
                            .get("lifetime_score")
                            .and_then(Value::as_i64)
                            .map(|value| value.to_string())
                            .unwrap_or_default(),
                        entry
                            .get("accuracy")
                            .and_then(Value::as_f64)
                            .map(python_float)
                            .unwrap_or_default(),
                    ]
                })
                .collect()
        })
        .unwrap_or_default();
    let csvdata = csv_document(
        &[
            "rank".into(),
            "nickname".into(),
            "class".into(),
            "score".into(),
            "accuracy".into(),
        ],
        &rows,
    );
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "export.leaderboard",
        Some(scope),
        None,
    )
    .await?;
    Ok(csv_response("leaderboard.csv", csvdata))
}

async fn export_game_history(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Response, AuthError> {
    admin.admin.require_permission("export")?;
    let rows: Vec<GameHistoryRow> = sqlx::query_as(
        "SELECT id, user_id, CAST(COALESCE(ended_at, created_at) AS TEXT), subject, \
         total, correct, score, status \
         FROM quiz_sessions ORDER BY created_at DESC",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not export game history"))?;

    let csv_rows: Vec<Vec<String>> = rows
        .into_iter()
        .map(
            |(id, user_id, date, subject, total, correct, score, status)| {
                vec![
                    id.to_string(),
                    user_id.to_string(),
                    csv_safe(&date_part(date.as_deref())),
                    csv_safe(&subject),
                    total.to_string(),
                    correct.to_string(),
                    score.to_string(),
                    csv_safe(&status),
                ]
            },
        )
        .collect();
    let csvdata = csv_document(
        &[
            "session_id".into(),
            "user_id".into(),
            "date".into(),
            "subject".into(),
            "total".into(),
            "correct".into(),
            "score".into(),
            "status".into(),
        ],
        &csv_rows,
    );
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "export.game_history",
        None,
        None,
    )
    .await?;
    Ok(csv_response("game_history.csv", csvdata))
}

async fn export_questions(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Response, AuthError> {
    admin.admin.require_permission("export")?;
    let rows: Vec<(i64, String, String, String, String, i64, i64)> = sqlx::query_as(
        "SELECT id, class_level, subject, topic, difficulty, \
         COALESCE(times_answered, 0), COALESCE(times_correct, 0) \
         FROM questions ORDER BY id",
    )
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not export questions"))?;

    let csv_rows: Vec<Vec<String>> = rows
        .into_iter()
        .map(
            |(id, class_level, subject, topic, difficulty, answered, correct)| {
                let rate = if answered > 0 {
                    python_float(round_to(correct as f64 / answered as f64, 3))
                } else {
                    String::new()
                };
                vec![
                    id.to_string(),
                    csv_safe(&class_level),
                    csv_safe(&subject),
                    csv_safe(&topic),
                    csv_safe(&difficulty),
                    answered.to_string(),
                    correct.to_string(),
                    rate,
                ]
            },
        )
        .collect();
    let csvdata = csv_document(
        &[
            "id".into(),
            "class".into(),
            "subject".into(),
            "topic".into(),
            "difficulty".into(),
            "answered".into(),
            "correct".into(),
            "correct_rate".into(),
        ],
        &csv_rows,
    );
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "export.questions",
        None,
        None,
    )
    .await?;
    Ok(csv_response("questions.csv", csvdata))
}

// ---------------------------------------------------------------------------
// Guest cleanup
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct CleanupQuery {
    days_old: Option<i64>,
    dry_run: Option<bool>,
}

async fn cleanup_guests(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<CleanupQuery>,
) -> Result<Json<Value>, Response> {
    let days_old = query.days_old.unwrap_or(7);
    if !(1..=365).contains(&days_old) {
        return Err(days_old_rejection(days_old));
    }
    cleanup_guests_inner(State(state), admin, Query(query))
        .await
        .map_err(|error| error.into_response())
}

async fn cleanup_guests_inner(
    State(state): State<AppState>,
    admin: AdminUser,
    Query(query): Query<CleanupQuery>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("users")?;
    let days_old = query.days_old.unwrap_or(7);
    let dry_run = query.dry_run.unwrap_or(true);

    let removable: Vec<i64> = sqlx::query_scalar(
        "SELECT u.id FROM users u \
         WHERE COALESCE(u.is_guest, 0) = 1 \
         AND u.created_at IS NOT NULL \
         AND julianday(u.created_at) <= julianday('now', ?1) \
         AND NOT EXISTS (SELECT 1 FROM quiz_sessions s WHERE s.user_id = u.id) \
         AND NOT EXISTS (SELECT 1 FROM challenge_sessions d WHERE d.player_id = u.id) \
         AND NOT EXISTS (SELECT 1 FROM challenges c WHERE c.creator_id = u.id) \
         ORDER BY u.id",
    )
    .bind(format!("-{days_old} days"))
    .fetch_all(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not load stale guests"))?;

    if dry_run {
        return Ok(Json(json!({
            "guest_count": removable.len(),
            "threshold_days": days_old,
            "dry_run": true,
            "ids": removable,
        })));
    }

    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|_| AuthError::Internal("Could not begin cleanup"))?;
    for user_id in &removable {
        // Foreign keys may be disabled on legacy production databases.
        sqlx::query("DELETE FROM reward_transactions WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest rewards"))?;
        sqlx::query("DELETE FROM user_question_correct WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest correct answers"))?;
        sqlx::query("DELETE FROM user_missions WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest missions"))?;
        sqlx::query("DELETE FROM mission_question_progress WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest mission progress"))?;
        sqlx::query("DELETE FROM user_question_missed WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest missed questions"))?;
        sqlx::query("DELETE FROM user_active_days WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest active days"))?;
        sqlx::query("DELETE FROM user_achievements WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest achievements"))?;
        sqlx::query("DELETE FROM user_cosmetics WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest cosmetics"))?;
        sqlx::query("DELETE FROM user_theme_selection WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest theme selection"))?;
        sqlx::query("DELETE FROM user_avatar_style WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest avatar"))?;
        sqlx::query("DELETE FROM duel_chat_blocks WHERE blocker_id = ?1 OR blocked_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest chat preferences"))?;
        sqlx::query("DELETE FROM quiz_attempts WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest quiz attempts"))?;
        sqlx::query("DELETE FROM user_question_seen WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest questions"))?;
        sqlx::query("DELETE FROM topic_progress WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest progress"))?;
        sqlx::query("DELETE FROM subject_progress WHERE user_id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not clean guest subject progress"))?;
        sqlx::query("DELETE FROM users WHERE id = ?1")
            .bind(user_id)
            .execute(&mut *tx)
            .await
            .map_err(|_| AuthError::Internal("Could not delete stale guest"))?;
    }
    tx.commit()
        .await
        .map_err(|_| AuthError::Internal("Could not commit cleanup"))?;

    let detail = if removable.is_empty() {
        "No stale guests to remove".to_string()
    } else {
        format!(
            "Removed {} stale guests (>{}d old)",
            removable.len(),
            days_old
        )
    };
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "cleanup.guests",
        None,
        Some(&detail),
    )
    .await?;

    Ok(Json(json!({
        "guest_count": removable.len(),
        "threshold_days": days_old,
        "dry_run": false,
        "ids": Value::Null,
    })))
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

pub fn router() -> Router<AppState> {
    // Mounted at the root by `app::build`; the Python API serves these under
    // `/admin/...`, so the module carries its own prefix.
    Router::new().nest(
        "/admin",
        Router::new()
            .route("/dashboard", get(dashboard))
            .route("/users", get(list_users))
            .route("/chat-reports", get(chat_reports))
            .route("/users/{user_id}", get(user_detail))
            .route("/users/{user_id}/status", post(set_user_status))
            .route("/question-reports", get(reports::list))
            .route("/question-reports/{id}", post(reports::decide))
            .route("/questions", get(list_questions))
            .route("/questions", post(create_question))
            .route("/questions/{question_id}", put(update_question))
            .route("/questions/{question_id}", delete(delete_question))
            .route("/questions/{question_id}/active", post(set_question_active))
            .route(
                "/school-codes",
                post(create_school_codes).get(list_school_codes),
            )
            .route("/school-codes/{code_id}", patch(update_school_code))
            .route("/leaderboard", get(leaderboard))
            .route("/monitor", get(monitor))
            .route("/settings", get(get_settings))
            .route("/settings/{key}", put(update_setting))
            .route("/audit", get(audit_log))
            .route("/export/users", get(export_users))
            .route("/export/leaderboard", get(export_leaderboard))
            .route("/export/game-history", get(export_game_history))
            .route("/export/questions", get(export_questions))
            .route("/cleanup/guests", delete(cleanup_guests)),
    )
}
