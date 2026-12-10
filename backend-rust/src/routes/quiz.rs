//! Quiz engine: `/quiz/pack`, `/quiz/check` and `/quiz/submit`.
//!
//! The contract mirrors the Python backend (`backend/src/routes/quiz.py`,
//! `scoring.py`, `mastery.py`, `periods.py`, `progress.py`) and the captured
//! oracle fixtures in `tests/fixtures/quiz/`. Key behaviours:
//!
//! - `/pack` filters the active question pool (class level, subject "Mixed",
//!   difficulty, topic, sub-topic, count 1-20, excluded ids) and returns
//!   questions without the answer key. Anonymous callers get a plain random
//!   pack; authenticated callers prefer unseen questions and recycle the
//!   least-recently-seen ones when the unseen pool is too small. Daily packs
//!   are a hash-based stable selection seeded by the UTC date.
//! - Authenticated packs open a `quiz_sessions` row in `active` state and
//!   return `X-Session-Id` / `X-Question-Ids` headers (the latter is the
//!   ascending id list, matching the Python query order).
//! - `/quiz/check` grades a single answer without scoring or side effects.
//! - `/quiz/submit` guards duplicates/mismatches, scores with the Easy 10 /
//!   Medium 15 / Hard 25 base plus a speed bonus and streak multiplier,
//!   completes the active session (or opens one), updates subject/topic
//!   progress with mastery, weekly/monthly leaderboard periods and the
//!   user_question_seen rows (existing questions only).

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};

use axum::{
    extract::{FromRequestParts, State},
    http::{request::Parts, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json as JsonExt, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use sqlx::{QueryBuilder, Sqlite, SqlitePool};

use crate::auth::{self, UserRow};
use crate::error::AppError;
use crate::state::AppState;

const VALID_CLASSES: &[&str] = &["B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"];
const VALID_DIFFICULTIES: &[&str] = &["Easy", "Medium", "Hard"];

const MIN_ATTEMPTS: i64 = 5;
const REQUIRED_ATTEMPTS: i64 = 10;
const MASTERY_THRESHOLD: f64 = 0.80;

const SPEED_BONUS_MAX: f64 = 5.0;
const SPEED_THRESHOLD_SECS: f64 = 12.0;

// ---------------------------------------------------------------------------
// Request/response shapes
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct PackRequest {
    pub class_level: String,
    pub subject: String,
    #[serde(default)]
    pub difficulty: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
    #[serde(default)]
    pub sub_topic: Option<String>,
    #[serde(default = "default_count")]
    pub count: i64,
    #[serde(default)]
    pub exclude_ids: Option<Vec<i64>>,
    #[serde(default)]
    pub daily: bool,
}

fn default_count() -> i64 {
    12
}

#[derive(Deserialize)]
pub struct CheckRequest {
    pub question_id: i64,
    pub selected_index: i64,
}

#[derive(Deserialize)]
pub struct SubmitRequest {
    pub class_level: String,
    pub subject: String,
    #[serde(default)]
    pub difficulty: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
    pub question_ids: Vec<i64>,
    pub answers: Vec<AnswerSubmission>,
    #[serde(default)]
    pub duration_seconds: Option<i64>,
    #[serde(default)]
    pub daily: Option<bool>,
}

#[derive(Deserialize)]
pub struct AnswerSubmission {
    pub question_id: i64,
    pub selected_index: i64,
    #[serde(default)]
    pub seconds_taken: Option<f64>,
    #[serde(default)]
    #[allow(dead_code)]
    pub max_streak: Option<i64>,
}

#[derive(Serialize)]
pub struct QuestionOut {
    pub id: i64,
    pub class_level: String,
    pub subject: String,
    pub topic: String,
    pub sub_topic: Option<String>,
    pub strand: String,
    pub difficulty: String,
    pub question: String,
    pub options: Vec<String>,
    pub question_type: String,
    pub image_url: Option<String>,
}

#[derive(Serialize)]
pub struct AnswerFeedback {
    pub question_id: i64,
    pub selected_index: i64,
    pub correct_index: i64,
    pub is_correct: bool,
    pub explanation: Option<String>,
    pub question: String,
    pub options: Vec<String>,
    pub points: i64,
}

#[derive(Serialize)]
pub struct PointEntry {
    pub question_id: i64,
    pub points: i64,
}

// ---------------------------------------------------------------------------
// Question rows / serialization
// ---------------------------------------------------------------------------

#[derive(sqlx::FromRow, Clone)]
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
    explanation: Option<String>,
    question_type: String,
    image_url: Option<String>,
}

const QUESTION_COLUMNS: &str = "id, class_level, subject, topic, sub_topic, strand, \
difficulty, question, option_a, option_b, option_c, option_d, answer_index, \
explanation, question_type, image_url";

impl QuestionRow {
    fn options(&self) -> Vec<String> {
        if self.question_type == "true_false" {
            let a = self
                .option_a
                .as_deref()
                .filter(|value| !value.is_empty())
                .unwrap_or("True");
            let b = self
                .option_b
                .as_deref()
                .filter(|value| !value.is_empty())
                .unwrap_or("False");
            vec![a.to_string(), b.to_string()]
        } else {
            vec![
                self.option_a.clone().unwrap_or_default(),
                self.option_b.clone().unwrap_or_default(),
                self.option_c.clone().unwrap_or_default(),
                self.option_d.clone().unwrap_or_default(),
            ]
        }
    }

    fn out(&self) -> QuestionOut {
        QuestionOut {
            id: self.id,
            class_level: self.class_level.clone(),
            subject: self.subject.clone(),
            topic: self.topic.clone(),
            sub_topic: self.sub_topic.clone(),
            strand: self.strand.clone(),
            difficulty: self.difficulty.clone(),
            question: self.question.clone(),
            options: self.options(),
            question_type: self.question_type.clone(),
            image_url: self.image_url.clone(),
        }
    }
}

async fn fetch_question(pool: &SqlitePool, id: i64) -> Result<Option<QuestionRow>, AppError> {
    let row = sqlx::query_as::<_, QuestionRow>(
        "SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
         option_a, option_b, option_c, option_d, answer_index, explanation, question_type, \
         image_url FROM questions WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

async fn fetch_questions_by_ids(
    pool: &SqlitePool,
    ids: &[i64],
) -> Result<Vec<QuestionRow>, AppError> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(format!(
        "SELECT {QUESTION_COLUMNS} FROM questions WHERE id IN ("
    ));
    for (index, id) in ids.iter().enumerate() {
        if index > 0 {
            qb.push(", ");
        }
        qb.push_bind(*id);
    }
    qb.push(")");
    let rows: Vec<QuestionRow> = qb.build_query_as().fetch_all(pool).await?;
    Ok(rows)
}

// ---------------------------------------------------------------------------
// Time helpers (UTC dates, ISO weeks, Python-style rounding)
// ---------------------------------------------------------------------------

/// Howard Hinnant's civil-from-days algorithm.
fn civil_from_days(z: i64) -> (i32, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365; // [0, 399]
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y } as i32;
    (y, m, d)
}

/// Days since 1970-01-01 for a civil date.
fn days_from_civil(y: i32, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y } as i64;
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400; // [0, 399]
    let mp = if m > 2 { m as i64 - 3 } else { m as i64 + 9 };
    let doy = (153 * mp + 2) / 5 + d as i64 - 1; // [0, 365]
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn utc_now_date() -> (i32, u32, u32) {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0);
    civil_from_days(secs.div_euclid(86_400))
}

fn now_utc_string() -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let secs = duration.as_secs() as i64;
    let micros = duration.subsec_micros();
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    // Microseconds: the ORM timestamps are microsecond-precision, and the
    // least-recently-seen tie-break depends on it when rows share a second.
    format!(
        "{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}.{:06}",
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60,
        micros
    )
}

fn parse_date(value: &str) -> Option<(i32, u32, u32)> {
    let y = value.get(0..4)?.parse().ok()?;
    let m = value.get(5..7)?.parse().ok()?;
    let d = value.get(8..10)?.parse().ok()?;
    Some((y, m, d))
}

fn days_between(start: (i32, u32, u32), end: (i32, u32, u32)) -> i64 {
    days_from_civil(end.0, end.1, end.2) - days_from_civil(start.0, start.1, start.2)
}

/// ISO-8601 week number (Monday-based weeks, Thursday-based year).
fn iso_week(y: i32, m: u32, d: u32) -> (i32, u32) {
    let ordinal = days_from_civil(y, m, d);
    let weekday_sunday = (ordinal + 4).rem_euclid(7); // 1970-01-01 was a Thursday
    let monday = (weekday_sunday + 6) % 7; // 0 = Monday
    let thursday_ordinal = ordinal + 3 - monday;
    let iso_year = civil_from_days(thursday_ordinal).0;
    let year_start = days_from_civil(iso_year, 1, 1);
    let week = ((thursday_ordinal - year_start) / 7 + 1) as u32;
    (iso_year, week)
}

fn week_period() -> String {
    let (y, m, d) = utc_now_date();
    let (iso_year, week) = iso_week(y, m, d);
    format!("{iso_year}-W{week:02}")
}

fn month_period() -> String {
    let (y, m, _) = utc_now_date();
    format!("{y}-{m:02}")
}

fn to_hex(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push(HEX[(byte >> 4) as usize] as char);
        out.push(HEX[(byte & 0x0f) as usize] as char);
    }
    out
}

/// Python's `round()` for the values this engine produces: nearest integer,
/// ties to even. Rust's f64::round rounds halves away from zero, which would
/// diverge on scores such as 15 * 1.1 = 16.5 (Python 16, Rust 17).
fn round_half_even(value: f64) -> f64 {
    if !value.is_finite() {
        return value;
    }
    let floor = value.floor();
    let fraction = value - floor;
    if fraction > 0.5 {
        floor + 1.0
    } else if fraction < 0.5 {
        floor
    } else if (floor as i64).rem_euclid(2) != 0 {
        floor + 1.0
    } else {
        floor
    }
}

fn round_to(value: f64, decimals: u32) -> f64 {
    let factor = 10f64.powi(decimals as i32);
    round_half_even(value * factor) / factor
}

// ---------------------------------------------------------------------------
// Scoring / mastery (mirror backend/src/scoring.py and mastery.py)
// ---------------------------------------------------------------------------

fn question_points(difficulty: &str, seconds_taken: Option<f64>, streak: i64) -> i64 {
    let base = match difficulty {
        "Easy" => 10.0,
        "Medium" => 15.0,
        "Hard" => 25.0,
        _ => 0.0,
    };

    let mut bonus = 0.0;
    if let Some(seconds) = seconds_taken {
        if seconds > 0.0 {
            let ratio = ((SPEED_THRESHOLD_SECS * 3.0 - seconds) / (SPEED_THRESHOLD_SECS * 2.0))
                .clamp(0.0, 1.0);
            bonus = round_half_even(SPEED_BONUS_MAX * ratio);
        }
    }

    let multiplier = match streak {
        0 | 1 => 1.0,
        2 => 1.1,
        3 => 1.25,
        4 => 1.5,
        _ => 2.0,
    };

    round_half_even((base + bonus) * multiplier) as i64
}

fn calculate_mastery(accuracy: f64, attempts: i64) -> f64 {
    if attempts < MIN_ATTEMPTS {
        return 0.0;
    }
    let confidence = (attempts as f64 / REQUIRED_ATTEMPTS as f64).min(1.0);
    accuracy * confidence
}

fn is_mastered(accuracy: f64, attempts: i64) -> bool {
    attempts >= MIN_ATTEMPTS && calculate_mastery(accuracy, attempts) >= MASTERY_THRESHOLD
}

// ---------------------------------------------------------------------------
// Deterministic selection (daily hash, RNG shuffle)
// ---------------------------------------------------------------------------

struct Rng {
    state: u64,
}

static RNG_COUNTER: AtomicU64 = AtomicU64::new(0);

impl Rng {
    fn new() -> Self {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_nanos() as u64)
            .unwrap_or(0x9e37_79b9_7f4a_7c15);
        let counter = RNG_COUNTER.fetch_add(1, Ordering::Relaxed);
        let mut state = nanos ^ (counter << 20) ^ (std::process::id() as u64);
        if state == 0 {
            state = 0x9e37_79b9_7f4a_7c15;
        }
        Self { state }
    }

    fn next_u64(&mut self) -> u64 {
        // xorshift64*
        let mut x = self.state;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.state = x;
        x.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
}

fn shuffle<T>(rng: &mut Rng, values: &mut [T]) {
    for index in (1..values.len()).rev() {
        let swap_with = (rng.next_u64() as usize) % (index + 1);
        values.swap(index, swap_with);
    }
}

/// Stable hash-based daily selection: SHA-256("<YYYYMMDD>:<question_id>"),
/// sorted ascending. Same date + same pool => same ids/order on every machine.
fn daily_pack_ids(pool: &[i64], count: usize, date: (i32, u32, u32)) -> Vec<i64> {
    let seed = format!("{:04}{:02}{:02}", date.0, date.1, date.2);
    let mut keyed: Vec<(String, i64)> = pool
        .iter()
        .map(|id| {
            let mut hasher = Sha256::new();
            hasher.update(seed.as_bytes());
            hasher.update(b":");
            hasher.update(id.to_string());
            (to_hex(&hasher.finalize()), *id)
        })
        .collect();
    keyed.sort_by(|left, right| left.0.cmp(&right.0).then(left.1.cmp(&right.1)));
    keyed.truncate(count);
    keyed.into_iter().map(|(_, id)| id).collect()
}

// ---------------------------------------------------------------------------
// Pack pool / selection
// ---------------------------------------------------------------------------

async fn pool_ids(state: &AppState, body: &PackRequest) -> Result<Vec<i64>, AppError> {
    let mut qb: QueryBuilder<Sqlite> =
        QueryBuilder::new("SELECT id FROM questions WHERE class_level = ");
    qb.push_bind(&body.class_level);
    qb.push(" AND is_active = 1");
    if body.subject != "Mixed" {
        qb.push(" AND subject = ");
        qb.push_bind(&body.subject);
    }
    if let Some(difficulty) = &body.difficulty {
        qb.push(" AND difficulty = ");
        qb.push_bind(difficulty);
    }
    if let Some(topic) = &body.topic {
        qb.push(" AND topic = ");
        qb.push_bind(topic);
    }
    if let Some(sub_topic) = &body.sub_topic {
        qb.push(" AND sub_topic = ");
        qb.push_bind(sub_topic);
    }
    // Legacy bulk-import sentinel range is excluded, matching the Python pool.
    qb.push(" AND (id >= 100000 OR id < 130570)");
    if let Some(exclude) = &body.exclude_ids {
        if !exclude.is_empty() {
            qb.push(" AND id NOT IN (");
            for (index, id) in exclude.iter().enumerate() {
                if index > 0 {
                    qb.push(", ");
                }
                qb.push_bind(id);
            }
            qb.push(")");
        }
    }
    qb.push(" ORDER BY id");
    let ids: Vec<i64> = qb.build_query_scalar().fetch_all(&state.pool).await?;
    Ok(ids)
}

async fn select_pack_ids(
    pool: &SqlitePool,
    user: Option<&UserRow>,
    pool_ids: &[i64],
    count: i64,
    daily: bool,
) -> Result<Vec<i64>, AppError> {
    let count = count as usize;
    if daily {
        return Ok(daily_pack_ids(pool_ids, count, utc_now_date()));
    }

    let mut rng = Rng::new();
    let mut candidates = pool_ids.to_vec();

    let Some(user) = user else {
        shuffle(&mut rng, &mut candidates);
        candidates.truncate(count);
        return Ok(candidates);
    };

    let mut qb: QueryBuilder<Sqlite> =
        QueryBuilder::new("SELECT question_id FROM user_question_seen WHERE user_id = ");
    qb.push_bind(user.id);
    qb.push(" AND question_id IN (");
    for (index, id) in pool_ids.iter().enumerate() {
        if index > 0 {
            qb.push(", ");
        }
        qb.push_bind(id);
    }
    qb.push(") ORDER BY seen_at ASC, id ASC");
    let seen: Vec<i64> = qb.build_query_scalar().fetch_all(pool).await?;

    let seen_ids: HashSet<i64> = seen.iter().copied().collect();
    let mut unseen: Vec<i64> = pool_ids
        .iter()
        .copied()
        .filter(|id| !seen_ids.contains(id))
        .collect();
    shuffle(&mut rng, &mut unseen);
    let mut chosen: Vec<i64> = unseen.into_iter().take(count).collect();

    if chosen.len() < count {
        // Recycle least-recently-seen first (the SELECT is ordered oldest-first).
        let recycle: Vec<i64> = seen.into_iter().filter(|id| !chosen.contains(id)).collect();
        let needed = count - chosen.len();
        chosen.extend(recycle.into_iter().take(needed));
    }

    shuffle(&mut rng, &mut chosen);
    Ok(chosen)
}

// ---------------------------------------------------------------------------
// Auth extractor (optional user, never rejects)
// ---------------------------------------------------------------------------

struct OptionalUser(Option<UserRow>);

impl FromRequestParts<AppState> for OptionalUser {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        Ok(OptionalUser(
            auth::optional_user(&state.pool, &state.config.jwt_secret, &parts.headers).await,
        ))
    }
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

fn validate_pack(body: &PackRequest) -> Result<(), AppError> {
    if !VALID_CLASSES.contains(&body.class_level.as_str()) {
        return Err(AppError::UnprocessableDetail(format!(
            "class_level must be one of {}",
            VALID_CLASSES.join(", ")
        )));
    }
    if !(1..=20).contains(&body.count) {
        return Err(AppError::UnprocessableDetail(
            "count must be between 1 and 20".to_string(),
        ));
    }
    if let Some(difficulty) = &body.difficulty {
        if !VALID_DIFFICULTIES.contains(&difficulty.as_str()) {
            return Err(AppError::UnprocessableDetail(format!(
                "difficulty must be one of {}",
                VALID_DIFFICULTIES.join(", ")
            )));
        }
    }
    Ok(())
}

fn validate_submit(body: &SubmitRequest) -> Result<(), AppError> {
    if !VALID_CLASSES.contains(&body.class_level.as_str()) {
        return Err(AppError::UnprocessableDetail(format!(
            "class_level must be one of {}",
            VALID_CLASSES.join(", ")
        )));
    }
    if let Some(difficulty) = &body.difficulty {
        if !VALID_DIFFICULTIES.contains(&difficulty.as_str()) {
            return Err(AppError::UnprocessableDetail(format!(
                "difficulty must be one of {}",
                VALID_DIFFICULTIES.join(", ")
            )));
        }
    }
    Ok(())
}

async fn pack(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    JsonExt(body): JsonExt<PackRequest>,
) -> Result<Response, AppError> {
    validate_pack(&body)?;

    let pool = pool_ids(&state, &body).await?;
    if pool.is_empty() {
        return Err(AppError::NotFoundDetail(
            "No questions found for this selection".to_string(),
        ));
    }

    let chosen = select_pack_ids(&state.pool, user.as_ref(), &pool, body.count, body.daily).await?;
    let rows = fetch_questions_by_ids(&state.pool, &chosen).await?;
    let by_id: HashMap<i64, QuestionRow> = rows.into_iter().map(|row| (row.id, row)).collect();
    let out: Vec<QuestionOut> = chosen
        .iter()
        .filter_map(|id| by_id.get(id).map(|row| row.out()))
        .collect();

    if let Some(user) = &user {
        let session_id: i64 = sqlx::query_scalar(
            "INSERT INTO quiz_sessions \
             (user_id, class_level, subject, difficulty, topic, total, correct, score, \
              accuracy, status, started_at, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, 0.0, 'active', ?6, ?6) \
             RETURNING id",
        )
        .bind(user.id)
        .bind(&body.class_level)
        .bind(&body.subject)
        .bind(&body.difficulty)
        .bind(&body.topic)
        .bind(now_utc_string())
        .fetch_one(&state.pool)
        .await?;

        // The Python query returns rows in ascending id order; the header
        // mirrors that even though the body keeps the randomized pack order.
        let mut header_ids = chosen.clone();
        header_ids.sort_unstable();
        let header = header_ids
            .iter()
            .map(|id| id.to_string())
            .collect::<Vec<_>>()
            .join(", ");

        let mut headers = HeaderMap::new();
        headers.insert(
            "x-session-id",
            HeaderValue::from_str(&session_id.to_string())
                .expect("numeric session id is a valid header value"),
        );
        headers.insert(
            "x-question-ids",
            HeaderValue::from_str(&header).expect("question id list is a valid header value"),
        );
        return Ok((headers, JsonExt(out)).into_response());
    }

    Ok((StatusCode::OK, JsonExt(out)).into_response())
}

async fn check(
    State(state): State<AppState>,
    _user: OptionalUser,
    JsonExt(body): JsonExt<CheckRequest>,
) -> Result<Response, AppError> {
    let question = fetch_question(&state.pool, body.question_id)
        .await?
        .ok_or_else(|| AppError::NotFoundDetail("Question not found".to_string()))?;

    Ok(JsonExt(json!({
        "question_id": question.id,
        "selected_index": body.selected_index,
        "correct_index": question.answer_index,
        "is_correct": body.selected_index == question.answer_index,
        "explanation": question.explanation,
    }))
    .into_response())
}

async fn submit(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    JsonExt(body): JsonExt<SubmitRequest>,
) -> Result<Response, AppError> {
    validate_submit(&body)?;

    // Guards: matching sets first, then uniqueness/length (Python order).
    let question_id_set: HashSet<i64> = body.question_ids.iter().copied().collect();
    let answer_id_set: HashSet<i64> = body
        .answers
        .iter()
        .map(|answer| answer.question_id)
        .collect();
    if question_id_set != answer_id_set {
        return Err(AppError::BadRequestDetail(
            "question_ids must match answer question_ids".to_string(),
        ));
    }
    if question_id_set.len() != body.question_ids.len()
        || body.answers.len() != body.question_ids.len()
        || answer_id_set.len() != body.answers.len()
    {
        return Err(AppError::BadRequestDetail(
            "question_ids and answers must be unique and the same length".to_string(),
        ));
    }

    let rows = fetch_questions_by_ids(&state.pool, &body.question_ids).await?;
    let by_id: HashMap<i64, QuestionRow> = rows.into_iter().map(|row| (row.id, row)).collect();

    let total = body.answers.len() as i64;
    let mut correct = 0i64;
    let mut score = 0i64;
    let mut running_streak = 0i64;
    let mut best_streak = 0i64;
    let mut per_difficulty: BTreeMap<String, i64> = BTreeMap::new();
    let mut feedback: Vec<AnswerFeedback> = Vec::new();
    let mut points_breakdown_list: Vec<PointEntry> = Vec::new();

    for answer in &body.answers {
        let Some(question) = by_id.get(&answer.question_id) else {
            // Missing ids count in total but produce no feedback/points.
            continue;
        };
        let is_correct = answer.selected_index == question.answer_index;
        let mut points = 0i64;
        if is_correct {
            correct += 1;
            running_streak += 1;
            best_streak = best_streak.max(running_streak);
            points = question_points(&question.difficulty, answer.seconds_taken, running_streak);
            score += points;
            *per_difficulty
                .entry(question.difficulty.clone())
                .or_insert(0) += points;
        } else {
            running_streak = 0;
        }

        // Per-question usage statistics.
        sqlx::query(
            "UPDATE questions SET \
             times_answered = COALESCE(times_answered, 0) + 1, \
             times_correct = COALESCE(times_correct, 0) + ?1 \
             WHERE id = ?2",
        )
        .bind(if is_correct { 1 } else { 0 })
        .bind(question.id)
        .execute(&state.pool)
        .await?;

        feedback.push(AnswerFeedback {
            question_id: question.id,
            selected_index: answer.selected_index,
            correct_index: question.answer_index,
            is_correct,
            explanation: question.explanation.clone(),
            question: question.question.clone(),
            options: question.options(),
            points,
        });
        points_breakdown_list.push(PointEntry {
            question_id: question.id,
            points,
        });
    }

    let accuracy = if total == 0 {
        0.0
    } else {
        round_to(correct as f64 / total as f64, 4)
    };

    let (session_id, streak, daily_streak, lifetime_score) = match &user {
        Some(user) => {
            let mut user = auth::find_user(&state.pool, user.id)
                .await?
                .ok_or_else(|| AppError::NotFoundDetail("User not found".to_string()))?;

            let active_session: Option<i64> = sqlx::query_scalar(
                "SELECT id FROM quiz_sessions WHERE user_id = ?1 AND status = 'active' \
                 ORDER BY started_at DESC, id DESC LIMIT 1",
            )
            .bind(user.id)
            .fetch_optional(&state.pool)
            .await?;

            let now = now_utc_string();
            let session_id = match active_session {
                Some(id) => id,
                None => {
                    sqlx::query_scalar(
                        "INSERT INTO quiz_sessions \
                     (user_id, class_level, subject, difficulty, topic, total, correct, score, \
                      accuracy, status, started_at, created_at) \
                     VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, 0, 0.0, 'active', ?6, ?6) \
                     RETURNING id",
                    )
                    .bind(user.id)
                    .bind(&body.class_level)
                    .bind(&body.subject)
                    .bind(&body.difficulty)
                    .bind(&body.topic)
                    .bind(&now)
                    .fetch_one(&state.pool)
                    .await?
                }
            };

            sqlx::query(
                "UPDATE quiz_sessions SET \
                 class_level = ?1, subject = ?2, difficulty = ?3, topic = ?4, \
                 total = ?5, correct = ?6, score = ?7, accuracy = ?8, \
                 duration_seconds = ?9, status = 'completed', max_streak = ?10, \
                 ended_at = ?11, school_code = ?12, is_daily = ?13 \
                 WHERE id = ?14",
            )
            .bind(&body.class_level)
            .bind(&body.subject)
            .bind(&body.difficulty)
            .bind(&body.topic)
            .bind(total)
            .bind(correct)
            .bind(score)
            .bind(accuracy)
            .bind(body.duration_seconds)
            .bind(best_streak)
            .bind(&now)
            .bind(user.school_code.clone())
            .bind(body.daily.unwrap_or(false))
            .bind(session_id)
            .execute(&state.pool)
            .await?;

            update_progress(&state, &mut user, &body, &by_id, score).await?;
            mark_seen(&state.pool, user.id, &body.question_ids, &by_id).await?;

            let streak = user.current_streak.unwrap_or(0);
            (session_id, streak, streak, user.lifetime_score.unwrap_or(0))
        }
        None => (0, 0, 0, 0),
    };

    let mut points_breakdown = Map::new();
    for (difficulty, points) in per_difficulty {
        points_breakdown.insert(difficulty, Value::from(points));
    }

    Ok(JsonExt(json!({
        "session_id": session_id,
        "total": total,
        "correct": correct,
        "accuracy": accuracy,
        "score": score,
        "streak": streak,
        "points_breakdown": points_breakdown,
        "feedback": feedback,
        "points_breakdown_list": points_breakdown_list,
        "best_streak": best_streak,
        "daily_streak": daily_streak,
        "lifetime_score": lifetime_score,
    }))
    .into_response())
}

// ---------------------------------------------------------------------------
// Progress / periods / seen
// ---------------------------------------------------------------------------

async fn add_period_points(
    pool: &SqlitePool,
    user_id: i64,
    kind: &str,
    period: &str,
    delta: i64,
) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO leaderboard_periods (user_id, kind, period, points) VALUES (?1, ?2, ?3, ?4) \
         ON CONFLICT(user_id, kind, period) DO UPDATE SET \
         points = leaderboard_periods.points + excluded.points",
    )
    .bind(user_id)
    .bind(kind)
    .bind(period)
    .bind(delta)
    .execute(pool)
    .await?;
    Ok(())
}

async fn update_progress(
    state: &AppState,
    user: &mut UserRow,
    body: &SubmitRequest,
    questions: &HashMap<i64, QuestionRow>,
    score: i64,
) -> Result<(), AppError> {
    let class_level = body.class_level.clone();

    // Overall totals (total_questions counts every submitted answer, including
    // ids that no longer exist; total_correct only counts existing questions).
    user.lifetime_score = Some(user.lifetime_score.unwrap_or(0) + score);
    user.total_questions = Some(user.total_questions.unwrap_or(0) + body.answers.len() as i64);
    let new_correct = body
        .answers
        .iter()
        .filter(|answer| {
            questions
                .get(&answer.question_id)
                .map(|question| answer.selected_index == question.answer_index)
                .unwrap_or(false)
        })
        .count() as i64;
    user.total_correct = Some(user.total_correct.unwrap_or(0) + new_correct);

    // Daily streak: count a session once per new UTC day.
    let today = utc_now_date();
    let last_played = user.last_played.as_deref().and_then(parse_date);
    if last_played.is_none() || last_played.map(|date| date < today).unwrap_or(true) {
        let new_streak = match last_played {
            Some(date) if days_between(date, today) == 1 => user.current_streak.unwrap_or(0) + 1,
            _ => 1,
        };
        user.current_streak = Some(new_streak);
        user.longest_streak = Some(user.longest_streak.unwrap_or(0).max(new_streak));
        user.last_played = Some(now_utc_string());
    }

    // Subject / topic aggregates from existing questions only.
    let mut subject_counts: HashMap<String, (i64, i64)> = HashMap::new();
    let mut topic_counts: HashMap<(String, String), (i64, i64)> = HashMap::new();
    for answer in &body.answers {
        let Some(question) = questions.get(&answer.question_id) else {
            continue;
        };
        let is_correct = answer.selected_index == question.answer_index;
        let subject = subject_counts
            .entry(question.subject.clone())
            .or_insert((0, 0));
        subject.0 += 1;
        if is_correct {
            subject.1 += 1;
        }
        let topic = topic_counts
            .entry((question.subject.clone(), question.topic.clone()))
            .or_insert((0, 0));
        topic.0 += 1;
        if is_correct {
            topic.1 += 1;
        }
    }

    for (subject, (answered, correct)) in &subject_counts {
        sqlx::query(
            "INSERT INTO subject_progress \
             (user_id, class_level, subject, questions_answered, correct) \
             VALUES (?1, ?2, ?3, ?4, ?5) \
             ON CONFLICT(user_id, class_level, subject) DO UPDATE SET \
             questions_answered = subject_progress.questions_answered + excluded.questions_answered, \
             correct = subject_progress.correct + excluded.correct",
        )
        .bind(user.id)
        .bind(&class_level)
        .bind(subject)
        .bind(answered)
        .bind(correct)
        .execute(&state.pool)
        .await?;
    }

    for ((subject, topic), (answered, correct)) in &topic_counts {
        sqlx::query(
            "INSERT INTO topic_progress \
             (user_id, class_level, subject, topic, questions_answered, correct, mastery_score, mastered) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0.0, 0) \
             ON CONFLICT(user_id, class_level, subject, topic) DO UPDATE SET \
             questions_answered = topic_progress.questions_answered + excluded.questions_answered, \
             correct = topic_progress.correct + excluded.correct",
        )
        .bind(user.id)
        .bind(&class_level)
        .bind(subject)
        .bind(topic)
        .bind(answered)
        .bind(correct)
        .execute(&state.pool)
        .await?;

        let (attempts, topic_correct): (i64, i64) = sqlx::query_as(
            "SELECT questions_answered, correct FROM topic_progress \
             WHERE user_id = ?1 AND class_level = ?2 AND subject = ?3 AND topic = ?4",
        )
        .bind(user.id)
        .bind(&class_level)
        .bind(subject)
        .bind(topic)
        .fetch_one(&state.pool)
        .await?;

        let accuracy = if attempts == 0 {
            0.0
        } else {
            topic_correct as f64 / attempts as f64
        };
        let mastery = round_to(calculate_mastery(accuracy, attempts), 4);
        let mastered = i64::from(is_mastered(accuracy, attempts));

        sqlx::query(
            "UPDATE topic_progress SET mastery_score = ?1, mastered = ?2 \
             WHERE user_id = ?3 AND class_level = ?4 AND subject = ?5 AND topic = ?6",
        )
        .bind(mastery)
        .bind(mastered)
        .bind(user.id)
        .bind(&class_level)
        .bind(subject)
        .bind(topic)
        .execute(&state.pool)
        .await?;
    }

    add_period_points(&state.pool, user.id, "weekly", &week_period(), score).await?;
    add_period_points(&state.pool, user.id, "monthly", &month_period(), score).await?;

    sqlx::query(
        "UPDATE users SET \
         lifetime_score = ?1, total_questions = ?2, total_correct = ?3, \
         current_streak = ?4, longest_streak = ?5, \
         last_played = COALESCE(?6, last_played) \
         WHERE id = ?7",
    )
    .bind(user.lifetime_score)
    .bind(user.total_questions)
    .bind(user.total_correct)
    .bind(user.current_streak)
    .bind(user.longest_streak)
    .bind(user.last_played.as_deref())
    .bind(user.id)
    .execute(&state.pool)
    .await?;

    Ok(())
}

async fn mark_seen(
    pool: &SqlitePool,
    user_id: i64,
    question_ids: &[i64],
    questions: &HashMap<i64, QuestionRow>,
) -> Result<(), AppError> {
    let mut existing: HashSet<i64> = sqlx::query_scalar::<_, i64>(
        "SELECT question_id FROM user_question_seen WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?
    .into_iter()
    .collect();

    for question_id in question_ids {
        // Never create a dangling seen row for a question that does not exist.
        if !questions.contains_key(question_id) || existing.contains(question_id) {
            continue;
        }
        sqlx::query(
            "INSERT INTO user_question_seen (user_id, question_id, seen_at) VALUES (?1, ?2, ?3)",
        )
        .bind(user_id)
        .bind(question_id)
        .bind(now_utc_string())
        .execute(pool)
        .await?;
        existing.insert(*question_id);
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/pack", post(pack))
        .route("/check", post(check))
        .route("/submit", post(submit))
}

// ---------------------------------------------------------------------------
// Unit tests for the pure helpers (rounding / dates / daily hash)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn python_round_half_even_matches_examples() {
        assert_eq!(round_half_even(16.5), 16.0);
        assert_eq!(round_half_even(27.5), 28.0);
        assert_eq!(round_half_even(12.5), 12.0);
        assert_eq!(round_half_even(37.5), 38.0);
        assert_eq!(round_half_even(16.4), 16.0);
        assert_eq!(round_half_even(16.6), 17.0);
    }

    #[test]
    fn scoring_matches_python_bonus_and_streaks() {
        assert_eq!(question_points("Easy", None, 1), 10);
        assert_eq!(question_points("Easy", Some(5.0), 1), 15);
        assert_eq!(question_points("Medium", Some(5.0), 1), 20);
        assert_eq!(question_points("Hard", Some(5.0), 1), 30);
        assert_eq!(question_points("Easy", Some(5.0), 2), 16); // 15 * 1.1 -> 16.5 -> 16
        assert_eq!(question_points("Easy", Some(5.0), 3), 19); // 15 * 1.25 = 18.75 -> 19
        assert_eq!(question_points("Easy", Some(5.0), 5), 30);
    }

    #[test]
    fn iso_week_matches_fixture_period() {
        assert_eq!(iso_week(2026, 12, 10), (2026, 50));
        assert_eq!(iso_week(2024, 1, 1), (2024, 1));
        assert_eq!(iso_week(2020, 3, 8), (2020, 10));
    }

    #[test]
    fn civil_round_trip() {
        for days in [-100_000i64, -1, 0, 1, 19700, 20_000] {
            let (y, m, d) = civil_from_days(days);
            assert_eq!(days_from_civil(y, m, d), days);
        }
    }

    #[test]
    fn daily_pack_is_stable_and_deterministic() {
        let pool = vec![4, 5, 6, 7, 8, 9, 10, 11, 12];
        let first = daily_pack_ids(&pool, 4, (2026, 12, 10));
        let second = daily_pack_ids(&pool, 4, (2026, 12, 10));
        assert_eq!(first, second);
        assert_eq!(first.len(), 4);
        assert!(first.iter().all(|id| pool.contains(id)));
        assert_ne!(first, daily_pack_ids(&pool, 4, (2026, 12, 11)));
    }
}
