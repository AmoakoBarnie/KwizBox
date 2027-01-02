//! Quiz engine: `/quiz/pack`, `/quiz/check`, `/quiz/submit` and `/quiz/progress`.
//!
//! The contract mirrors the Python backend (`backend/src/routes/quiz.py`,
//! `scoring.py`, `mastery.py`, `periods.py`, `progress.py`) and the captured
//! oracle fixtures in `tests/fixtures/quiz/`. Key behaviours:
//!
//! - `/pack` filters the active question pool (class level, subject "Mixed",
//!   difficulty, topic, sub-topic, count 1-20, excluded ids) and returns
//!   questions without the answer key. Anonymous callers get a plain random
//!   pack. Free Play reserves room for due reviews and related new questions
//!   before filling from unseen and then older seen items. Reading sets
//!   select whole passages and keep the three authored questions together.
//!   Listening sets use at most one question per recording. Daily packs
//!   use a shared UTC selection, independent of personal history.
//! - Every online pack issues an owner-bound, 24-hour `X-Quiz-Attempt-Id`
//!   with a frozen question/key/options/config snapshot. Authenticated packs
//!   also open an active `quiz_sessions` row and return `X-Session-Id` /
//!   `X-Question-Ids` (ascending). The public response remains an array.
//! - `/quiz/offline-pack` uses the original unseen-first selection
//!   (including the caller's seen-history recycle) plus the answer key
//!   (`answer_index`, `explanation`) for device-local grading. It writes
//!   nothing: no `quiz_sessions` row, no progress, no `user_question_seen`
//!   rows. `daily: true` is refused with 400 so a live challenge key cannot be
//!   downloaded ahead of play. See `docs/adr/0003-offline-practice-answer-keys.md`.
//! - `/quiz/check` uses the frozen key when attempt_id is supplied. Legacy
//!   challenge/practice checks still read the current question bank.
//! - `/quiz/submit` requires the issued attempt and original question order,
//!   scores its snapshot, and atomically completes exactly its own session,
//!   progress, periods, usage and seen rows. An exact retry returns the stored
//!   outcome; a changed replay is rejected. Anonymous results remain uncredited.
//! - `/quiz/progress` returns the same payload as the Python
//!   `progress.build_progress`, including the XP level and weekly league.

mod calculation;
pub(crate) mod interactive;
mod learning;
mod listening;
mod practice;
mod reading;
pub(crate) mod reports;

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};

use axum::{
    extract::{FromRequestParts, State},
    http::{request::Parts, HeaderMap, HeaderValue},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json as JsonExt, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use sqlx::{QueryBuilder, Sqlite, SqliteConnection, SqlitePool};

use crate::auth::{self, UserRow};
use crate::error::AppError;
use crate::scoring::{calculate_mastery, is_mastered, question_points, round_to};
use crate::state::AppState;
use crate::timeutil::{
    days_between, month_period, now_unix, parse_date, utc_now_date, utc_now_string, week_period,
};

mod rotation;

const VALID_CLASSES: &[&str] = &["B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"];
const VALID_DIFFICULTIES: &[&str] = &["Easy", "Medium", "Hard"];
const ATTEMPT_LIFETIME_SECONDS: i64 = 24 * 60 * 60;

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
    // Format opt-in for Free Play. Every new pack uses reviewed curriculum paths.
    #[serde(default)]
    pub practice_catalogue: bool,
    // Offline low-data downloads only: exclude questions whose stem needs a
    // diagram, so the saved pack needs no downloaded images to play.
    #[serde(default)]
    pub text_only: bool,
    #[serde(default)]
    pub mixed_formats: bool,
    #[serde(default)]
    pub interactive_formats: bool,
    #[serde(default)]
    pub pair_formats: bool,
    // Explicit reading-only selection, never mixed into standard packs.
    #[serde(default)]
    pub reading_passages: bool,
    #[serde(default)]
    pub calculations: bool,
    #[serde(default)]
    pub listening: bool,
    #[serde(default)]
    pub transcript_assist: bool,
}

#[derive(Default, Serialize)]
pub(super) struct ActivitySizes {
    pub reading: usize,
    pub listening: usize,
    pub assisted: usize,
    pub calculations: usize,
}

// Count active rows only. A partial story and two questions on one clip
// must never inflate the length of a round.
pub(super) fn activity_sizes(class: &str, rows: Vec<(i64, String, String)>) -> ActivitySizes {
    let mut stories = Vec::new();
    let mut clips = Vec::new();
    let mut assisted = Vec::new();
    let mut sums = Vec::new();
    let primary = matches!(class, "B4" | "B5" | "B6");
    for (id, subject, kind) in rows {
        match (subject.as_str(), kind.as_str()) {
            ("English", "reading") => stories.push(id),
            ("English", "listening") if primary => {
                clips.push(id);
                assisted.push(id);
            }
            ("English", "dictation") if primary => clips.push(id),
            ("Mathematics", "calculation") if primary => sums.push(id),
            _ => {}
        }
    }
    ActivitySizes {
        reading: reading::available(class, &stories),
        listening: listening::available(&clips),
        assisted: listening::available(&assisted),
        calculations: calculation::available(&sums),
    }
}

fn default_count() -> i64 {
    12
}

#[derive(Deserialize)]
pub struct CheckRequest {
    pub question_id: i64,
    pub selected_index: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub answer_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub selected_indices: Option<Vec<i64>>,
    #[serde(default)]
    pub attempt_id: Option<String>,
}

#[derive(Deserialize, Serialize)]
pub struct SubmitRequest {
    #[serde(default)]
    pub attempt_id: Option<String>,
    pub class_level: String,
    pub subject: String,
    #[serde(default)]
    pub difficulty: Option<String>,
    #[serde(default)]
    pub topic: Option<String>,
    #[serde(default)]
    pub sub_topic: Option<String>,
    pub question_ids: Vec<i64>,
    pub answers: Vec<AnswerSubmission>,
    #[serde(default)]
    pub duration_seconds: Option<i64>,
    #[serde(default)]
    pub daily: Option<bool>,
}

#[derive(Deserialize, Serialize)]
pub struct AnswerSubmission {
    pub question_id: i64,
    pub selected_index: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub answer_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub selected_indices: Option<Vec<i64>>,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub prompts: Option<Vec<String>>,
    pub question_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub required_count: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    passage: Option<reading::Passage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    calculation: Option<calculation::Calculation>,
    #[serde(skip_serializing_if = "Option::is_none")]
    audio: Option<listening::Audio>,
    pub image_url: Option<String>,
}

#[derive(Serialize)]
pub struct AnswerFeedback {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub question_type: Option<String>,
    pub question_id: i64,
    pub selected_index: i64,
    pub correct_index: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selected_indices: Option<Vec<i64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub correct_indices: Option<Vec<i64>>,
    pub is_correct: bool,
    pub explanation: Option<String>,
    pub question: String,
    pub options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub prompts: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub matched_count: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    passage: Option<reading::Passage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    evidence: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    calculation: Option<calculation::Calculation>,
    #[serde(skip_serializing_if = "Option::is_none")]
    audio: Option<listening::Audio>,
    pub points: i64,
}

#[derive(Serialize)]
pub struct PointEntry {
    pub question_id: i64,
    pub points: i64,
}

/// `/quiz/offline-pack` item: the public question plus the device-side answer
/// key (ADR 0003). The public half is exactly `/quiz/pack`'s `QuestionOut`;
/// only this endpoint adds `answer_index` and `explanation`, and only for this
/// route. `explanation` is always a string (Python coerces NULL to "").
#[derive(Serialize)]
pub struct OfflineQuestionOut {
    #[serde(flatten)]
    pub question: QuestionOut,
    pub answer_index: i64,
    pub explanation: String,
}

// ---------------------------------------------------------------------------
// Question rows / serialization
// ---------------------------------------------------------------------------

#[derive(sqlx::FromRow, Clone, Deserialize, Serialize)]
pub struct QuestionRow {
    pub id: i64,
    pub(crate) class_level: String,
    subject: String,
    topic: String,
    sub_topic: Option<String>,
    strand: String,
    pub difficulty: String,
    question: String,
    option_a: Option<String>,
    option_b: Option<String>,
    option_c: Option<String>,
    option_d: Option<String>,
    pub answer_index: i64,
    pub(crate) explanation: Option<String>,
    question_type: String,
    image_url: Option<String>,
    #[sqlx(skip)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    reading: Option<reading::Reading>,
    #[sqlx(skip)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    calculation: Option<calculation::Calculation>,
    #[sqlx(skip)]
    #[serde(default, skip_serializing_if = "Option::is_none")]
    audio: Option<listening::Audio>,
}

const QUESTION_COLUMNS: &str = "id, class_level, subject, topic, sub_topic, strand, \
difficulty, question, option_a, option_b, option_c, option_d, answer_index, \
explanation, question_type, image_url";

impl QuestionRow {
    fn typed(&self) -> bool {
        matches!(
            self.question_type.as_str(),
            "fill_blank" | "calculation" | "dictation"
        )
    }

    // Map the submitted response to the frozen answer space. Never store
    // free-form learner text. -1 represents a miss outside the review choices.
    fn response_index(&self, index: i64, text: Option<&str>) -> Result<i64, AppError> {
        let options = self.options();
        if self.question_type == "dictation" {
            return listening::grade(index, text, &options);
        }
        if self.question_type == "calculation" {
            if index != -1 {
                return Err(AppError::BadRequestDetail("Type a numeric answer.".into()));
            }
            return self
                .calculation
                .as_ref()
                .ok_or(AppError::Unavailable)?
                .grade(text, &options);
        }
        if self.question_type != "fill_blank" {
            return if text.is_none() && (0..options.len() as i64).contains(&index) {
                Ok(index)
            } else {
                Err(AppError::BadRequestDetail("Invalid answer option".into()))
            };
        }
        let value = text.unwrap_or_default().trim();
        if index != -1
            || value.is_empty()
            || value.len() > 32
            || (self.subject != "Mathematics" && !value.bytes().all(|b| b.is_ascii_alphabetic()))
        {
            return Err(AppError::BadRequestDetail("Enter a short answer".into()));
        }
        let normalized = if self.subject == "Mathematics" {
            if !value.bytes().all(|b| b.is_ascii_digit()) {
                return Err(AppError::BadRequestDetail(
                    "Use whole numbers in digits".into(),
                ));
            }
            let digits = value.trim_start_matches('0');
            if digits.is_empty() {
                "0"
            } else {
                digits
            }
        } else {
            value
        };
        Ok(options
            .iter()
            .position(|o| o.eq_ignore_ascii_case(normalized))
            .map_or(-1, |i| i as i64))
    }

    pub(crate) fn options(&self) -> Vec<String> {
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

    pub fn out(&self) -> Result<QuestionOut, AppError> {
        let mut options = self.options();
        let mut prompts = None;
        if interactive::paired(&self.question_type) {
            if !interactive::valid_pair_image(&self.question_type, self.image_url.as_deref())
                || interactive::decode(&self.question_type, self.answer_index).is_none()
            {
                return Err(AppError::Unavailable);
            }
            let (left, right) = interactive::pair_columns(&options).ok_or(AppError::Unavailable)?;
            prompts = Some(left);
            options = right;
        }
        if (self.question_type == "reading" && self.reading.is_none())
            || (self.question_type == "calculation" && self.calculation.is_none())
            || (listening::supported(&self.question_type) && self.audio.is_none())
        {
            return Err(AppError::Unavailable);
        }
        Ok(QuestionOut {
            passage: self.reading.as_ref().map(|r| r.passage.clone()),
            calculation: self.calculation.clone(),
            audio: self.audio.clone(),
            id: self.id,
            class_level: self.class_level.clone(),
            subject: self.subject.clone(),
            topic: self.topic.clone(),
            sub_topic: self.sub_topic.clone(),
            strand: self.strand.clone(),
            difficulty: self.difficulty.clone(),
            question: self.question.clone(),
            options,
            prompts,
            question_type: self.question_type.clone(),
            required_count: (self.question_type == "multi_select")
                .then(|| self.answer_index.count_ones()),
            image_url: self.image_url.clone(),
        })
    }
}

async fn fetch_question(pool: &SqlitePool, id: i64) -> Result<Option<QuestionRow>, AppError> {
    let row = sqlx::query_as::<_, QuestionRow>(
        "SELECT id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
         option_a, option_b, option_c, option_d, answer_index, explanation, question_type, \
         image_url FROM practice_questions WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

// Preserve the payload used by challenge creation, retrieval and grading.
pub async fn fetch_questions_by_ids<'e, E>(
    executor: E,
    ids: &[i64],
    legacy: bool,
) -> Result<Vec<QuestionRow>, AppError>
where
    E: sqlx::Executor<'e, Database = Sqlite>,
{
    fetch_rows(
        executor,
        ids,
        if legacy {
            QuestionPool::LegacyDuel
        } else {
            QuestionPool::Practice
        },
    )
    .await
}

enum QuestionPool {
    LegacyDuel,
    Practice,
}

impl QuestionPool {
    fn view(&self) -> &'static str {
        match self {
            Self::LegacyDuel => "learner_questions",
            Self::Practice => "practice_questions",
        }
    }
}

async fn fetch_rows<'e, E>(
    executor: E,
    ids: &[i64],
    pool: QuestionPool,
) -> Result<Vec<QuestionRow>, AppError>
where
    E: sqlx::Executor<'e, Database = Sqlite>,
{
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let view = pool.view();
    let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(format!(
        "SELECT {QUESTION_COLUMNS} FROM {view} WHERE id IN ("
    ));
    for (index, id) in ids.iter().enumerate() {
        if index > 0 {
            qb.push(", ");
        }
        qb.push_bind(*id);
    }
    qb.push(")");
    let rows: Vec<QuestionRow> = qb.build_query_as().fetch_all(executor).await?;
    Ok(rows)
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

#[derive(Deserialize, Serialize, PartialEq)]
struct AttemptConfig {
    class_level: String,
    subject: String,
    difficulty: Option<String>,
    topic: Option<String>,
    sub_topic: Option<String>,
    daily: bool,
}

#[derive(sqlx::FromRow)]
struct AttemptRow {
    user_id: Option<i64>,
    session_id: Option<i64>,
    config_json: String,
    questions_json: String,
    created_at: i64,
    expires_at: i64,
    request_json: Option<String>,
    response_json: Option<String>,
}

const ATTEMPT_QUERY: &str = "SELECT user_id, session_id, config_json, questions_json, \
    created_at, expires_at, request_json, response_json FROM quiz_attempts WHERE attempt_id = ?1";

fn internal_json(error: serde_json::Error) -> AppError {
    AppError::Internal(sqlx::Error::Protocol(format!(
        "quiz attempt serialization: {error}"
    )))
}

fn new_attempt_id() -> Result<String, AppError> {
    use std::io::Read;
    let mut bytes = [0u8; 32];
    // The server's supported deployment is Linux. Fail closed if OS entropy
    // is unavailable: an anonymous attempt id is a bearer capability.
    std::fs::File::open("/dev/urandom")
        .and_then(|mut file| file.read_exact(&mut bytes))
        .map_err(|error| AppError::Internal(sqlx::Error::Io(error)))?;
    Ok(to_hex(&bytes))
}

fn ensure_attempt_owner(attempt: &AttemptRow, user: Option<&UserRow>) -> Result<(), AppError> {
    if attempt.user_id != user.map(|user| user.id) {
        return Err(AppError::NotFoundDetail(
            "Quiz attempt not found".to_string(),
        ));
    }
    Ok(())
}

fn ensure_attempt_fresh(attempt: &AttemptRow) -> Result<(), AppError> {
    if attempt.expires_at <= now_unix() {
        return Err(AppError::GoneDetail(
            "This quiz has expired. Start a new quiz to continue.".to_string(),
        ));
    }
    Ok(())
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

// Newly released, reviewed questions are available for practice immediately.
// Keep the existing UTC day's competition pool unchanged on additive rollouts.
fn reviewed_daily_start_dates() -> &'static HashMap<i64, i64> {
    static DATES: std::sync::OnceLock<HashMap<i64, i64>> = std::sync::OnceLock::new();
    DATES.get_or_init(|| {
        serde_json::from_str(include_str!("reviewed_daily_start_dates.json"))
            .expect("reviewed daily activation catalogue must be valid JSON")
    })
}

#[derive(Deserialize)]
struct NamedDailyLaunch {
    class_level: String,
    subject: String,
    named_date: i64,
    shared_date: i64,
    ids: HashSet<i64>,
}

fn reviewed_daily_named_launches() -> &'static [NamedDailyLaunch] {
    static LAUNCHES: std::sync::OnceLock<Vec<NamedDailyLaunch>> = std::sync::OnceLock::new();
    LAUNCHES.get_or_init(|| {
        serde_json::from_str(include_str!("reviewed_daily_named_launches.json"))
            .expect("reviewed Daily named launch catalogue must be valid JSON")
    })
}

/// The exception opens only a previously empty named selector. It operates on
/// the screened DB pool, never injects IDs, and cannot admit them into Mixed.
fn daily_eligible_pool(
    pool: &[i64],
    start_dates: &HashMap<i64, i64>,
    date: (i32, u32, u32),
    class_level: &str,
    subject: &str,
    named_launches: &[NamedDailyLaunch],
) -> Vec<i64> {
    let day = i64::from(date.0) * 10_000 + i64::from(date.1) * 100 + i64::from(date.2);
    let named_launch = (subject != "Mixed")
        .then(|| {
            named_launches.iter().find(|entry| {
                entry.class_level == class_level
                    && entry.subject == subject
                    && entry.named_date == day
                    && entry.shared_date > day
            })
        })
        .flatten();
    pool.iter()
        .copied()
        .filter(|id| {
            start_dates.get(id).is_none_or(|start| {
                *start <= day
                    || named_launch
                        .is_some_and(|entry| entry.shared_date == *start && entry.ids.contains(id))
            })
        })
        .collect()
}

pub(super) fn daily_available(
    id: i64,
    class_level: &str,
    subject: &str,
    date: (i32, u32, u32),
) -> bool {
    !crate::database::reviewed_only()
        || !daily_eligible_pool(
            &[id],
            reviewed_daily_start_dates(),
            date,
            class_level,
            subject,
            reviewed_daily_named_launches(),
        )
        .is_empty()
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

// Low-data discovery and downloads must use the same effective image field.
pub(super) const TEXT_ONLY: &str = " AND COALESCE(image_url, '') = ''";

async fn pool_ids(
    state: &AppState,
    body: &PackRequest,
    online: bool,
) -> Result<Vec<i64>, AppError> {
    let view = QuestionPool::Practice.view();
    let mut qb: QueryBuilder<Sqlite> =
        QueryBuilder::new(format!("SELECT id FROM {view} WHERE class_level = "));
    qb.push_bind(&body.class_level);
    qb.push(" AND is_active = 1");
    // Filter the reviewed image field before selecting a low-data pack.
    if !online && body.text_only {
        qb.push(TEXT_ONLY);
    }
    if body.reading_passages {
        qb.push(" AND question_type = 'reading'");
    } else if body.listening {
        // A transcript is an answer key for dictation. Exclude those
        // questions before applying counts, history or any other filters.
        if body.transcript_assist {
            qb.push(" AND question_type = 'listening'");
        } else {
            qb.push(" AND question_type IN ('listening','dictation')");
        }
    } else if body.calculations {
        qb.push(" AND question_type = 'calculation'");
    } else if !(online && body.mixed_formats && body.practice_catalogue && !body.daily) {
        qb.push(" AND id IN (SELECT id FROM classic_questions)");
    } else {
        interactive::restrict_pool(&mut qb, body.interactive_formats, body.pair_formats);
    }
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
    // Daily is a common competition pool. Per-browser history must never
    // alter it, even when an older client still sends exclude_ids.
    if let Some(exclude) = body.exclude_ids.as_ref().filter(|_| !body.daily) {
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
    body: &PackRequest,
    adaptive: bool,
    issued_at: i64,
) -> Result<Vec<i64>, AppError> {
    let count = body.count as usize;
    if body.daily {
        let date = crate::timeutil::civil_from_days(issued_at.div_euclid(86_400));
        let start = rotation::configured_start()?;
        if crate::database::reviewed_only() {
            let eligible = daily_eligible_pool(
                pool_ids,
                reviewed_daily_start_dates(),
                date,
                &body.class_level,
                &body.subject,
                reviewed_daily_named_launches(),
            );
            return Ok(rotation::select(&eligible, body, date, start));
        }
        // Local parity fixtures have no reviewed view. Never enable the
        // rotation against the editable questions table.
        if start.is_some() {
            return Err(AppError::Unavailable);
        }
        return Ok(daily_pack_ids(pool_ids, count, date));
    }

    let mut rng = Rng::new();
    let Some(user) = user else {
        if body.reading_passages {
            return Ok(reading::select(body, pool_ids, &[]));
        }
        if body.listening {
            return Ok(listening::select(body, pool_ids, &[]));
        }
        let mut candidates = pool_ids.to_vec();
        shuffle(&mut rng, &mut candidates);
        if practice::general_maths(body) {
            let mut chosen = practice::varied_pack(&candidates, &[], count);
            shuffle(&mut rng, &mut chosen);
            return Ok(chosen);
        }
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

    if body.reading_passages {
        return Ok(reading::select(body, pool_ids, &seen));
    }
    if body.listening {
        return Ok(listening::select(body, pool_ids, &seen));
    }
    let seen_ids: HashSet<i64> = seen.iter().copied().collect();
    let mut unseen: Vec<i64> = pool_ids
        .iter()
        .copied()
        .filter(|id| !seen_ids.contains(id))
        .collect();
    shuffle(&mut rng, &mut unseen);
    let mut chosen = if adaptive {
        practice::priorities(pool, user.id, body, &unseen, &seen).await?
    } else {
        Vec::new()
    };
    if practice::general_maths(body) {
        chosen.extend(unseen);
        chosen = practice::varied_pack(&chosen, &seen, count);
    } else {
        for id in unseen.into_iter().chain(seen) {
            if chosen.len() == count {
                break;
            }
            if !chosen.contains(&id) {
                chosen.push(id);
            }
        }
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

/// Largest pack an offline download may request. Offline packs are saved in
/// the device library (up to 36 questions per subject pack); live online
/// packs keep the tighter cap of 20.
const OFFLINE_PACK_MAX_COUNT: i64 = 36;

fn validate_pack(body: &PackRequest) -> Result<(), AppError> {
    validate_pack_request(body, 20)?;
    reading::validate(body, true)?;
    calculation::validate(body, true)?;
    listening::validate(body, true)
}

fn validate_offline_pack(body: &PackRequest) -> Result<(), AppError> {
    validate_pack_request(body, OFFLINE_PACK_MAX_COUNT)?;
    reading::validate(body, false)?;
    calculation::validate(body, false)?;
    listening::validate(body, false)
}

fn validate_pack_request(body: &PackRequest, max_count: i64) -> Result<(), AppError> {
    if !VALID_CLASSES.contains(&body.class_level.as_str()) {
        return Err(AppError::UnprocessableDetail(format!(
            "class_level must be one of {}",
            VALID_CLASSES.join(", ")
        )));
    }
    if !(1..=max_count).contains(&body.count) {
        return Err(AppError::UnprocessableDetail(format!(
            "count must be between 1 and {}",
            max_count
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
    if body.duration_seconds.is_some_and(|duration| duration < 0)
        || body.answers.iter().any(|answer| {
            answer
                .seconds_taken
                .is_some_and(|seconds| !seconds.is_finite() || seconds < 0.0)
        })
    {
        return Err(AppError::BadRequestDetail(
            "Answer times must be finite and non-negative".to_string(),
        ));
    }
    Ok(())
}

// A preview at issuance is advisory. At completion the same query runs
// under BEGIN IMMEDIATE, after exact-retry handling, before any scoring.
// Only server-issued selection fields define a slot. Count, exclusions,
// answer order and the time of submission cannot create a second one.
async fn daily_already_scored(
    conn: &mut SqliteConnection,
    user_id: i64,
    issued_at: i64,
    config: &str,
) -> Result<bool, AppError> {
    let start = issued_at.div_euclid(86_400) * 86_400;
    Ok(sqlx::query_scalar(
        "SELECT EXISTS(
            SELECT 1 FROM quiz_attempts
            WHERE user_id = ?1 AND created_at >= ?2 AND created_at < ?3
              AND completed_at IS NOT NULL AND config_json = ?4
        )",
    )
    .bind(user_id)
    .bind(start)
    .bind(start + 86_400)
    .bind(config)
    .fetch_one(conn)
    .await?)
}

async fn pack(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    headers: HeaderMap,
    JsonExt(body): JsonExt<PackRequest>,
) -> Result<Response, AppError> {
    // The cookie determines ownership. The displayed identity can veto
    // issuance, including a transition to or from anonymous practice.
    let player = user
        .as_ref()
        .map_or_else(|| "anonymous".to_owned(), |u| u.id.to_string());
    if headers
        .get_all("x-quiz-player")
        .iter()
        .any(|v| v.as_bytes() != player.as_bytes())
    {
        return Err(AppError::ConflictDetail(
            "Your account changed. Check who is signed in before starting a quiz.".into(),
        ));
    }
    validate_pack(&body)?;

    let pool = pool_ids(&state, &body, true).await?;
    if pool.is_empty() {
        return Err(AppError::NotFoundDetail(
            "No questions found for this selection".to_string(),
        ));
    }

    // Use the same instant for the UTC draw and the scoring slot.
    let now = now_unix();
    let chosen = select_pack_ids(
        &state.pool,
        user.as_ref(),
        &pool,
        &body,
        body.practice_catalogue,
        now,
    )
    .await?;
    let rows = fetch_rows(&state.pool, &chosen, QuestionPool::Practice).await?;
    let mut by_id: HashMap<i64, QuestionRow> = rows.into_iter().map(|row| (row.id, row)).collect();
    if body.reading_passages {
        reading::attach(&body.class_level, &mut by_id);
        if by_id.len() != chosen.len() || by_id.values().any(|q| q.reading.is_none()) {
            return Err(AppError::Unavailable);
        }
    }
    if body.listening {
        for row in by_id.values_mut() {
            if body.transcript_assist && row.question_type == "dictation" {
                return Err(AppError::Unavailable);
            }
            listening::attach(row)?;
        }
    }
    if body.calculations {
        for row in by_id.values_mut() {
            calculation::attach(row)?;
        }
    }
    let snapshot: Vec<QuestionRow> = chosen
        .iter()
        .filter_map(|id| by_id.get(id).cloned())
        .collect();
    if snapshot.is_empty() {
        return Err(AppError::NotFoundDetail(
            "No questions found for this selection".to_string(),
        ));
    }
    let out: Vec<QuestionOut> = snapshot
        .iter()
        .map(|row| {
            let mut item = row.out()?;
            if let Some(audio) = item.audio.as_mut().filter(|_| !body.transcript_assist) {
                audio.transcript = None;
            }
            if row.typed() {
                item.options.clear();
            }
            Ok(item)
        })
        .collect::<Result<_, AppError>>()?;
    let config = AttemptConfig {
        class_level: body.class_level.clone(),
        subject: body.subject.clone(),
        difficulty: body.difficulty.clone(),
        topic: body.topic.clone(),
        sub_topic: body.sub_topic.clone(),
        daily: body.daily,
    };
    let attempt_id = new_attempt_id()?;
    let config_json = serde_json::to_string(&config).map_err(internal_json)?;
    let mut tx = state.pool.begin().await?;

    let session_id = if let Some(user) = &user {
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
        .bind(utc_now_string())
        .fetch_one(&mut *tx)
        .await?;
        Some(session_id)
    } else {
        None
    };
    sqlx::query(
        "INSERT INTO quiz_attempts (attempt_id, user_id, session_id, config_json, \
         questions_json, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    )
    .bind(&attempt_id)
    .bind(user.as_ref().map(|user| user.id))
    .bind(session_id)
    .bind(&config_json)
    .bind(serde_json::to_string(&snapshot).map_err(internal_json)?)
    .bind(now)
    .bind(now + ATTEMPT_LIFETIME_SECONDS)
    .execute(&mut *tx)
    .await?;
    let practice = match &user {
        Some(user) if body.daily => {
            daily_already_scored(&mut tx, user.id, now, &config_json).await?
        }
        _ => false,
    };
    tx.commit().await?;

    let mut headers = HeaderMap::new();
    headers.insert(
        "cache-control",
        HeaderValue::from_static("private, no-store"),
    );
    headers.insert(
        "x-quiz-player",
        HeaderValue::from_str(&player).expect("valid player id"),
    );
    if practice {
        headers.insert("x-daily-practice", HeaderValue::from_static("true"));
    }
    headers.insert(
        "x-quiz-attempt-id",
        HeaderValue::from_str(&attempt_id).expect("hex attempt id is a valid header value"),
    );
    if let Some(session_id) = session_id {
        // The Python query returns rows in ascending id order; the header
        // mirrors that even though the body keeps the randomized pack order.
        let mut header_ids: Vec<i64> = snapshot.iter().map(|question| question.id).collect();
        header_ids.sort_unstable();
        let header = header_ids
            .iter()
            .map(|id| id.to_string())
            .collect::<Vec<_>>()
            .join(", ");

        headers.insert(
            "x-session-id",
            HeaderValue::from_str(&session_id.to_string())
                .expect("numeric session id is a valid header value"),
        );
        headers.insert(
            "x-question-ids",
            HeaderValue::from_str(&header).expect("question id list is a valid header value"),
        );
    }
    Ok((headers, JsonExt(out)).into_response())
}

async fn offline_pack(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    JsonExt(body): JsonExt<PackRequest>,
) -> Result<Response, AppError> {
    validate_offline_pack(&body)?;

    // Daily challenges are live competitions: refusing the key keeps answers
    // from being downloaded ahead of play (ADR 0003, decision 3).
    if body.daily {
        return Err(AppError::BadRequestDetail(
            "Daily challenge packs cannot be downloaded for offline practice".to_string(),
        ));
    }

    let pool = pool_ids(&state, &body, false).await?;
    if pool.is_empty() {
        return Err(AppError::NotFoundDetail(
            "No questions found for this selection".to_string(),
        ));
    }

    // Keep the original download selection rules. An authenticated
    // caller's seen history is honoured (unseen preferred, least-recently-seen
    // recycled), but nothing is written here.
    let chosen =
        select_pack_ids(&state.pool, user.as_ref(), &pool, &body, false, now_unix()).await?;
    let rows = fetch_rows(&state.pool, &chosen, QuestionPool::Practice).await?;
    let by_id: HashMap<i64, QuestionRow> = rows.into_iter().map(|row| (row.id, row)).collect();
    let out: Vec<OfflineQuestionOut> = chosen
        .iter()
        .filter_map(|id| by_id.get(id))
        .map(|row| {
            Ok(OfflineQuestionOut {
                question: row.out()?,
                answer_index: row.answer_index,
                explanation: row.explanation.clone().unwrap_or_default(),
            })
        })
        .collect::<Result<_, AppError>>()?;

    Ok(JsonExt(out).into_response())
}

async fn check(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    JsonExt(body): JsonExt<CheckRequest>,
) -> Result<Response, AppError> {
    let question = if let Some(attempt_id) = body.attempt_id.as_deref() {
        let attempt = sqlx::query_as::<_, AttemptRow>(ATTEMPT_QUERY)
            .bind(attempt_id)
            .fetch_optional(&state.pool)
            .await?
            .ok_or_else(|| AppError::NotFoundDetail("Quiz attempt not found".to_string()))?;
        ensure_attempt_owner(&attempt, user.as_ref())?;
        ensure_attempt_fresh(&attempt)?;
        let snapshot: Vec<QuestionRow> =
            serde_json::from_str(&attempt.questions_json).map_err(internal_json)?;
        snapshot
            .into_iter()
            .find(|question| question.id == body.question_id)
            .ok_or_else(|| {
                AppError::BadRequestDetail("Question is not in this quiz attempt".to_string())
            })?
    } else {
        // Challenge feedback and older practice clients retain the existing
        // check API. Official normal submissions always require an attempt.
        fetch_question(&state.pool, body.question_id)
            .await?
            .ok_or_else(|| AppError::NotFoundDetail("Question not found".to_string()))?
    };
    if (question.interactive()
        || listening::supported(&question.question_type)
        || matches!(question.question_type.as_str(), "reading" | "calculation"))
        && body.attempt_id.is_none()
    {
        return Err(AppError::BadRequestDetail(
            "This question requires an active quiz attempt".into(),
        ));
    }
    let selected = question.grade_response(
        body.selected_index,
        body.answer_text.as_deref(),
        body.selected_indices.as_deref(),
    )?;
    let mut feedback = json!({
        "question_id": question.id,
        "selected_index": selected,
        "correct_index": question.answer_index,
        "is_correct": selected == question.answer_index,
        "explanation": question.explanation,
    });
    if let Some(calculation) = &question.calculation {
        feedback["format_mismatch"] =
            json!(calculation.format_mismatch(body.answer_text.as_deref()));
        feedback["question_type"] = json!("calculation");
    }
    if let Some(audio) = &question.audio {
        feedback["question_type"] = json!(question.question_type);
        feedback["audio"] = json!(audio);
    }
    if question.typed() || question.audio.is_some() {
        feedback["review_options"] = json!(question.options());
    }
    if interactive::paired(&question.question_type) {
        let item = question.out()?;
        feedback["prompts"] = json!(item.prompts);
        feedback["options"] = json!(item.options);
        feedback["image_url"] = json!(item.image_url);
    }
    if let Some(reading) = &question.reading {
        feedback["passage"] = json!(reading.passage);
        feedback["evidence"] = json!(reading.evidence);
        feedback["question_type"] = json!("reading");
    }
    question.add_interactive_feedback(&mut feedback, selected);
    Ok(JsonExt(feedback).into_response())
}

async fn submit(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    JsonExt(mut body): JsonExt<SubmitRequest>,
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

    let attempt_id = body
        .attempt_id
        .as_deref()
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequestDetail(
                "This quiz cannot be saved. Reload the page and start a new quiz.".to_string(),
            )
        })?;
    // Reserve the SQLite writer before reading the completion flag. Concurrent
    // retries wait here, then read the committed result instead of both grading.
    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let attempt = sqlx::query_as::<_, AttemptRow>(ATTEMPT_QUERY)
        .bind(attempt_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::NotFoundDetail("Quiz attempt not found".to_string()))?;
    ensure_attempt_owner(&attempt, user.as_ref())?;
    let snapshot: Vec<QuestionRow> =
        serde_json::from_str(&attempt.questions_json).map_err(internal_json)?;
    // Canonicalize typed and interactive answers again on submit, including retries.
    for (answer, question) in body.answers.iter_mut().zip(&snapshot) {
        // Listening and calculations are untimed.
        // Ignore caller-supplied timing for both scoring and retry identity.
        if question.calculation.is_some() || question.audio.is_some() {
            answer.seconds_taken = None;
        }
        if question.typed()
            || question.interactive()
            || answer.answer_text.is_some()
            || answer.selected_indices.is_some()
        {
            answer.selected_index = question.grade_response(
                answer.selected_index,
                answer.answer_text.take().as_deref(),
                answer.selected_indices.take().as_deref(),
            )?;
        }
    }
    let request_json = serde_json::to_string(&body).map_err(internal_json)?;
    if let Some(response_json) = &attempt.response_json {
        if attempt.request_json.as_deref() != Some(request_json.as_str()) {
            return Err(AppError::ConflictDetail(
                "This quiz was already submitted with different answers".to_string(),
            ));
        }
        let response: Value = serde_json::from_str(response_json).map_err(internal_json)?;
        tx.commit().await?;
        return Ok(JsonExt(response).into_response());
    }
    ensure_attempt_fresh(&attempt)?;
    let expected_config: AttemptConfig =
        serde_json::from_str(&attempt.config_json).map_err(internal_json)?;
    let actual_config = AttemptConfig {
        class_level: body.class_level.clone(),
        subject: body.subject.clone(),
        difficulty: body.difficulty.clone(),
        topic: body.topic.clone(),
        sub_topic: body.sub_topic.clone(),
        daily: body.daily.unwrap_or(false),
    };
    if actual_config != expected_config {
        return Err(AppError::BadRequestDetail(
            "Quiz selection does not match its server attempt".to_string(),
        ));
    }
    let expected_ids: Vec<i64> = snapshot.iter().map(|question| question.id).collect();
    let answer_ids: Vec<i64> = body
        .answers
        .iter()
        .map(|answer| answer.question_id)
        .collect();
    if expected_ids.is_empty() || body.question_ids != expected_ids || answer_ids != expected_ids {
        return Err(AppError::BadRequestDetail(
            "Answers must match every question in the original quiz order".to_string(),
        ));
    }
    for (answer, question) in body.answers.iter().zip(&snapshot) {
        if !question.typed()
            && !question.interactive()
            && (answer.selected_index < 0
                || answer.selected_index as usize >= question.options().len())
        {
            return Err(AppError::BadRequestDetail(
                "Invalid answer option".to_string(),
            ));
        }
    }
    let by_id: HashMap<i64, QuestionRow> = snapshot.into_iter().map(|row| (row.id, row)).collect();

    let daily_practice = match attempt.user_id {
        Some(id) if expected_config.daily => {
            daily_already_scored(&mut tx, id, attempt.created_at, &attempt.config_json).await?
        }
        _ => false,
    };
    let total = body.answers.len() as i64;
    let mut correct = 0i64;
    let mut score = 0i64;
    let mut running_streak = 0i64;
    let mut best_streak = 0i64;
    let mut per_difficulty: BTreeMap<String, i64> = BTreeMap::new();
    let mut feedback: Vec<AnswerFeedback> = Vec::new();
    let mut points_breakdown_list: Vec<PointEntry> = Vec::new();
    let mut correct_questions: Vec<(i64, String)> = Vec::new();

    for answer in &body.answers {
        let Some(question) = by_id.get(&answer.question_id) else {
            // Missing ids count in total but produce no feedback/points.
            continue;
        };
        let is_correct = answer.selected_index == question.answer_index;
        let mut points = 0i64;
        if is_correct {
            correct += 1;
            correct_questions.push((question.id, question.subject.clone()));
            running_streak += 1;
            best_streak = best_streak.max(running_streak);
            if !daily_practice {
                points =
                    question_points(&question.difficulty, answer.seconds_taken, running_streak);
                score += points;
                *per_difficulty
                    .entry(question.difficulty.clone())
                    .or_insert(0) += points;
            }
        } else {
            running_streak = 0;
        }

        // Practice replays keep feedback without inflating the scored sample.
        if !daily_practice {
            sqlx::query(
                "UPDATE questions SET \
             times_answered = COALESCE(times_answered, 0) + 1, \
             times_correct = COALESCE(times_correct, 0) + ?1 \
             WHERE id = ?2",
            )
            .bind(if is_correct { 1 } else { 0 })
            .bind(question.id)
            .execute(&mut *tx)
            .await?;
        }

        let item = question.out()?;
        feedback.push(AnswerFeedback {
            correct_indices: interactive::decode(&question.question_type, question.answer_index),
            selected_indices: interactive::decode(&question.question_type, answer.selected_index),
            question_type: (question.typed()
                || question.interactive()
                || question.audio.is_some()
                || question.reading.is_some())
            .then(|| question.question_type.clone()),
            question_id: question.id,
            selected_index: answer.selected_index,
            correct_index: question.answer_index,
            is_correct,
            explanation: question.explanation.clone(),
            question: item.question,
            options: item.options,
            prompts: item.prompts,
            image_url: item
                .image_url
                .filter(|_| question.question_type == "diagram_label"),
            passage: item.passage,
            calculation: item.calculation,
            audio: item.audio,
            evidence: question.reading.as_ref().map(|r| r.evidence.clone()),
            matched_count: question.matched_count(answer.selected_index),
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

    let (session_id, streak, daily_streak, lifetime_score, rewards) = match &user {
        Some(user) => {
            let mut user = sqlx::query_as::<_, UserRow>(auth::USER_BY_ID)
                .bind(user.id)
                .fetch_optional(&mut *tx)
                .await?
                .filter(|user| user.is_active)
                .ok_or_else(|| AppError::NotFoundDetail("User not found".to_string()))?;
            let now = utc_now_string();
            let session_id = attempt.session_id.ok_or_else(|| {
                AppError::ConflictDetail("Quiz session is unavailable".to_string())
            })?;

            let updated = sqlx::query(
                "UPDATE quiz_sessions SET \
                 class_level = ?1, subject = ?2, difficulty = ?3, topic = ?4, \
                 total = ?5, correct = ?6, score = ?7, accuracy = ?8, \
                 duration_seconds = ?9, status = ?16, max_streak = ?10, \
                 ended_at = ?11, school_code = ?12, is_daily = ?13 \
                 WHERE id = ?14 AND user_id = ?15 AND status = 'active'",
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
            .bind(user.id)
            .bind(if daily_practice {
                "practice"
            } else {
                "completed"
            })
            .execute(&mut *tx)
            .await?;

            if updated.rows_affected() != 1 {
                return Err(AppError::ConflictDetail(
                    "Quiz session is no longer active".to_string(),
                ));
            }
            if !daily_practice {
                update_progress(&mut tx, &mut user, &body, &by_id, score).await?;
                mark_seen(&mut tx, user.id, &body.question_ids, &by_id).await?;
            }

            // Stage 1 wallet + Stage 2 missions: award inside this
            // transaction, after grading and progress, so the stored
            // response, ledger and mission progress commit together.
            // Guests and friend-challenge sessions never earn.
            let earns =
                !daily_practice && !user.is_guest && state.config.rewards_enabled_for(user.id);
            let rewards = if earns {
                let challenge_code: Option<String> = sqlx::query_scalar::<_, Option<String>>(
                    "SELECT challenge_code FROM quiz_sessions WHERE id = ?1",
                )
                .bind(session_id)
                .fetch_optional(&mut *tx)
                .await?
                .flatten();
                match challenge_code {
                    Some(_) => None,
                    None => {
                        let reward_time = now_unix();
                        let award = crate::rewards::award_first_correct(
                            &mut tx,
                            user.id,
                            attempt_id,
                            &correct_questions,
                            reward_time,
                        )
                        .await?;
                        let class_level = user.class_level.clone();
                        let correct_ids: std::collections::HashSet<i64> =
                            correct_questions.iter().map(|(id, _)| *id).collect();
                        let graded_answers: Vec<(i64, String, bool)> = body
                            .answers
                            .iter()
                            .filter_map(|answer| {
                                let question = by_id.get(&answer.question_id)?;
                                let is_correct = correct_ids.contains(&answer.question_id);
                                Some((answer.question_id, question.subject.clone(), is_correct))
                            })
                            .collect();
                        let completed_missions = crate::missions::record_submit(
                            &mut tx,
                            user.id,
                            class_level.as_deref(),
                            attempt_id,
                            &graded_answers,
                            reward_time,
                        )
                        .await?;
                        // Stage 3 trophies: evaluate from server evidence
                        // (this session is already marked completed above).
                        let new_badges = crate::achievements::evaluate_achievements(
                            &mut tx,
                            user.id,
                            reward_time,
                        )
                        .await?;
                        Some(
                            crate::rewards::merge_mission_earnings(
                                &mut tx,
                                user.id,
                                award,
                                &completed_missions,
                                new_badges,
                            )
                            .await?,
                        )
                    }
                }
            } else {
                None
            };

            let streak = user.current_streak.unwrap_or(0);
            (
                session_id,
                streak,
                streak,
                user.lifetime_score.unwrap_or(0),
                rewards,
            )
        }
        None => (0, 0, 0, 0, None),
    };

    let mut points_breakdown = Map::new();
    for (difficulty, points) in per_difficulty {
        points_breakdown.insert(difficulty, Value::from(points));
    }

    let mut response = json!({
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
    });
    if expected_config.daily {
        response["daily_practice"] = json!(daily_practice);
    }
    if let Some(rewards) = rewards {
        response["rewards"] = crate::rewards::merged_award_json(&rewards);
    }
    let stored = sqlx::query(
        "UPDATE quiz_attempts SET request_json = ?1, response_json = ?2, completed_at = ?3 \
         WHERE attempt_id = ?4 AND completed_at IS NULL",
    )
    .bind(request_json)
    .bind(serde_json::to_string(&response).map_err(internal_json)?)
    .bind(now_unix())
    .bind(attempt_id)
    .execute(&mut *tx)
    .await?;
    if stored.rows_affected() != 1 {
        return Err(AppError::ConflictDetail(
            "Quiz was already finalized".to_string(),
        ));
    }
    tx.commit().await?;
    Ok(JsonExt(response).into_response())
}

// ---------------------------------------------------------------------------
// Progress / periods / seen
// ---------------------------------------------------------------------------

async fn add_period_points(
    connection: &mut SqliteConnection,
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
    .execute(&mut *connection)
    .await?;
    Ok(())
}

async fn update_progress(
    connection: &mut SqliteConnection,
    user: &mut UserRow,
    body: &SubmitRequest,
    questions: &HashMap<i64, QuestionRow>,
    score: i64,
) -> Result<(), AppError> {
    let class_level = body.class_level.clone();

    // Totals and mastery use the issued snapshot, even if a question changes
    // or is removed while the learner is playing.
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
        user.last_played = Some(utc_now_string());
    }

    // Subject / topic aggregates from the same frozen questions used to grade.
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
        .execute(&mut *connection)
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
        .execute(&mut *connection)
        .await?;

        let (attempts, topic_correct): (i64, i64) = sqlx::query_as(
            "SELECT questions_answered, correct FROM topic_progress \
             WHERE user_id = ?1 AND class_level = ?2 AND subject = ?3 AND topic = ?4",
        )
        .bind(user.id)
        .bind(&class_level)
        .bind(subject)
        .bind(topic)
        .fetch_one(&mut *connection)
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
        .execute(&mut *connection)
        .await?;
    }

    add_period_points(connection, user.id, "weekly", &week_period(), score).await?;
    add_period_points(connection, user.id, "monthly", &month_period(), score).await?;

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
    .execute(&mut *connection)
    .await?;

    Ok(())
}

async fn mark_seen(
    connection: &mut SqliteConnection,
    user_id: i64,
    question_ids: &[i64],
    questions: &HashMap<i64, QuestionRow>,
) -> Result<(), AppError> {
    let mut existing: HashSet<i64> = sqlx::query_scalar::<_, i64>(
        "SELECT question_id FROM user_question_seen WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?
    .into_iter()
    .collect();

    for question_id in question_ids {
        // Never create a dangling seen row for a question that does not exist.
        let Some(question) = questions.get(question_id) else {
            continue;
        };
        // The opt-in libraries recycle least recently answered items once
        // exhausted. Keep the first-seen contract elsewhere.
        let refresh = question.reading.is_some()
            || question.calculation.is_some()
            || question.audio.is_some();
        if existing.contains(question_id) && !refresh {
            continue;
        }
        sqlx::query(
            "INSERT INTO user_question_seen (user_id, question_id, seen_at)
             SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT id FROM questions WHERE id = ?2)
             ON CONFLICT(user_id, question_id) DO UPDATE SET seen_at = excluded.seen_at WHERE ?4",
        )
        .bind(user_id)
        .bind(question_id)
        .bind(utc_now_string())
        .bind(refresh)
        .execute(&mut *connection)
        .await?;
        existing.insert(*question_id);
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

async fn progress(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
) -> Result<JsonExt<Value>, AppError> {
    let value = crate::progress::build_progress(
        &state.pool,
        auth.user.id,
        state.config.rewards_enabled_for(auth.user.id),
    )
    .await?;
    Ok(JsonExt(value))
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

pub fn router() -> Router<AppState> {
    Router::new()
        .merge(super::leaderboard::router())
        .route("/pack", post(pack))
        .route("/offline-pack", post(offline_pack))
        .route("/check", post(check))
        .route("/submit", post(submit))
        .route("/question-reports", post(reports::report))
        .route("/progress", get(progress))
        .route("/learning", get(learning::get_learning))
}

// ---------------------------------------------------------------------------
// Unit tests for the pure helpers (daily hash)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn typed_responses_require_text_and_match_the_issued_key() {
        let rows: Vec<QuestionRow> =
            serde_json::from_str(include_str!("../reviewed_questions.json")).unwrap();
        let mut count = 0;
        for q in rows.iter().filter(|q| q.question_type == "fill_blank") {
            count += 1;
            let options = q.options();
            let key = &options[q.answer_index as usize];
            let formatted = if q.subject == "Mathematics" {
                format!(" 00{key} ")
            } else {
                format!(" {} ", key.to_uppercase())
            };
            assert_eq!(
                q.response_index(-1, Some(&formatted)).unwrap(),
                q.answer_index
            );
            assert!(q.response_index(q.answer_index, None).is_err());
            assert!(q.response_index(q.answer_index, Some(key)).is_err());
            for invalid in [
                "",
                "   ",
                "a b",
                "3.0",
                "9e3",
                "1,000",
                "123456789012345678901234567890123",
            ] {
                assert!(q.response_index(-1, Some(invalid)).is_err());
            }
            let miss = if q.subject == "Mathematics" {
                "999999"
            } else {
                "different"
            };
            assert_eq!(q.response_index(-1, Some(miss)).unwrap(), -1);
        }
        assert_eq!(count, 27);
    }

    #[test]
    fn archived_duel_payload_is_separate_from_new_packs() {
        assert_eq!(QuestionPool::LegacyDuel.view(), "learner_questions");
        assert_eq!(QuestionPool::Practice.view(), "practice_questions");
    }

    #[test]
    fn additive_release_does_not_change_the_in_progress_daily_selection() {
        let prior = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        let with_additions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 53, 54];
        let starts = HashMap::from([(53, 20261217), (54, 20261217)]);
        let today = (2026, 12, 16);
        let tomorrow = (2026, 12, 17);
        let today_available =
            daily_eligible_pool(&with_additions, &starts, today, "S1", "Mixed", &[]);
        assert_eq!(today_available, prior);
        assert_eq!(
            daily_pack_ids(&today_available, 12, today),
            daily_pack_ids(&prior, 12, today)
        );
        assert_eq!(
            daily_eligible_pool(&with_additions, &starts, tomorrow, "S1", "Mixed", &[]),
            with_additions
        );
        // Withdrawn rows cannot be injected by the date filter.
        assert!(
            !daily_eligible_pool(&with_additions, &starts, tomorrow, "S1", "Mixed", &[])
                .contains(&999)
        );
        assert!(!reviewed_daily_start_dates().is_empty());
    }

    #[test]
    fn shs1_core_maths_batch_is_held_from_daily_until_separately_activated() {
        let ids: Vec<i64> = (-1146060..=-1146001).collect();
        let dates = reviewed_daily_start_dates();
        let launches = reviewed_daily_named_launches();
        assert!(ids.iter().all(|id| dates.get(id) == Some(&99991231)));
        for date in [(2026, 12, 31), (2027, 1, 4), (2027, 1, 31), (2099, 12, 31)] {
            for subject in ["Mathematics", "Mixed"] {
                assert!(daily_eligible_pool(&ids, dates, date, "S1", subject, launches).is_empty());
            }
        }
    }

    #[test]
    fn named_launch_cannot_change_mixed_other_named_scopes_or_withdrawals() {
        let launches = reviewed_daily_named_launches();
        let starts = reviewed_daily_start_dates();
        assert_eq!(launches.len(), 2);
        let mut added = HashSet::new();
        for entry in launches {
            assert_eq!(entry.class_level, "S1");
            assert_eq!(
                entry.ids.len(),
                match entry.subject.as_str() {
                    "Economics" => 12,
                    "French" => 15,
                    subject => panic!("unexpected {subject}"),
                }
            );
            assert!(entry.ids.iter().all(|id| added.insert(*id)));
            assert!(entry
                .ids
                .iter()
                .all(|id| starts.get(id) == Some(&entry.shared_date)));
        }
        let start = (2026, 12, 17);
        let mut starts = starts.clone();
        let unrelated = -1;
        starts.insert(unrelated, 20261218);
        let mut pool = added.iter().copied().collect::<Vec<_>>();
        pool.push(unrelated);
        let select = |date, class, subject, ids: &[i64]| {
            daily_eligible_pool(ids, &starts, date, class, subject, launches)
                .into_iter()
                .collect::<HashSet<_>>()
        };
        for entry in launches {
            assert_eq!(entry.named_date, 20261217);
            assert_eq!(entry.shared_date, 20261218);
            let available = select(start, "S1", &entry.subject, &pool);
            assert_eq!(available, entry.ids);
            assert!(select((2026, 12, 16), "S1", &entry.subject, &pool).is_empty());
            assert!(select(start, "S2", &entry.subject, &pool).is_empty());
            assert!(select(start, "S1", &entry.subject, &[]).is_empty());
        }
        assert!(select(start, "S1", "Mixed", &pool).is_empty());
        assert!(select(start, "S1", "Physics", &pool).is_empty());
        assert_eq!(select((2026, 12, 18), "S1", "Mixed", &pool).len(), 28);
    }

    #[test]
    fn computing_opens_at_utc_midnight_without_changing_prior_draws() {
        let start = reviewed_daily_start_dates();
        let launches = reviewed_daily_named_launches();
        let pool = [-1133701];
        for subject in ["Computing", "Mixed"] {
            assert!(
                daily_eligible_pool(&pool, start, (2026, 12, 28), "S1", subject, launches)
                    .is_empty()
            );
            assert_eq!(
                daily_eligible_pool(&pool, start, (2026, 12, 29), "S1", subject, launches),
                pool
            );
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
