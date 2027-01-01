//! Challenge / head-to-head endpoints.
//!
//! Mirrors the Python oracle (`backend/src/routes/challenge.py`):
//!
//! - `POST /quiz/challenge/create` picks 12 deterministic questions for a
//!   class/subject pair (SHA-256-seeded Mersenne Twister shuffle, identical to
//!   Python's `random.Random(seed).shuffle`), stores an open 24h challenge and
//!   returns its share code.
//! - `GET /quiz/challenge/{code}/questions` returns the public question pack
//!   (no answer key), binds a logged-in player to the challenge with a
//!   `pending` challenge session and 410s expired/finished codes.
//! - `POST /quiz/challenge/{code}/play` resumes the player or locks one answer.
//! - `POST /quiz/challenge/{code}/submit` grades server-side, writes a
//!   `quiz_sessions` row, marks the player's challenge session completed and
//!   flips the challenge to `completed` once two distinct players finished.
//!   It never accepts a client score.
//! - `GET /quiz/challenge/{code}/compare` returns the challenge leaderboard
//!   over completed quiz sessions for the code.
//!
//! Quirks intentionally kept for parity (see the fixture notes): the compare
//! endpoint's `my_rank` is the *creator's* rank for every authenticated caller,
//! `challenge_sessions` rows never carry score columns, and a submission
//! without a prior join is treated as join + complete.

mod play;

use std::collections::{HashMap, HashSet};

use axum::{
    extract::{FromRequestParts, Path, State},
    http::{header, request::Parts, HeaderMap},
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{Sqlite, SqlitePool};

use crate::auth::{self, UserRow};
use crate::error::AppError;
use crate::routes::quiz::{fetch_questions_by_ids, QuestionRow};
use crate::scoring::round_to;
use crate::state::AppState;
use crate::timeutil::{
    now_unix, parse_sqlite_timestamp, sqlite_timestamp_to_iso, utc_now_plus_secs, utc_now_string,
};

const CHALLENGE_LIFETIME_SECS: i64 = 24 * 60 * 60;
const CHALLENGE_QUESTION_COUNT: usize = 12;
const CODE_CHARS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVALID_IDS_MESSAGE: &str = "Invalid question IDs for this challenge: ";

// ---------------------------------------------------------------------------
// Request/response shapes
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct CreateChallengeRequest {
    pub class_level: String,
    pub subject: String,
}

#[derive(Deserialize, serde::Serialize, PartialEq)]
pub struct SubmitAnswer {
    pub question_id: i64,
    pub selected_index: i64,
}

#[derive(sqlx::FromRow)]
struct ChallengeRow {
    code: String,
    creator_id: i64,
    class_level: String,
    subject: String,
    question_ids: String,
    created_at: String,
    expires_at: Option<String>,
    status: String,
}

// ---------------------------------------------------------------------------
// Question selection: Python-compatible Mersenne Twister
// ---------------------------------------------------------------------------

/// MT19937 with the seeding and `shuffle` semantics of CPython's `random.Random`.
///
/// `pick_questions` seeds a `random.Random` with the first 8 hex digits of
/// SHA-256("{class_level}:{subject}") and shuffles the question ids, so
/// reproducing the generator is the only way to reproduce the pack draw.
struct PythonRandom {
    mt: [u32; 624],
    mti: usize,
}

impl PythonRandom {
    fn new(seed: u32) -> Self {
        let mut rng = Self {
            mt: [0; 624],
            mti: 624,
        };
        rng.init_by_array(&[seed]);
        rng
    }

    /// Reference MT19937 `init_by_array` (CPython seeds a 32-bit int with a
    /// single-word key).
    fn init_by_array(&mut self, key: &[u32]) {
        const N: usize = 624;

        // init_genrand(19650218).
        self.mt[0] = 19650218;
        for i in 1..N {
            self.mt[i] = 1812433253u32
                .wrapping_mul(self.mt[i - 1] ^ (self.mt[i - 1] >> 30))
                .wrapping_add(i as u32);
        }

        let mut i = 1usize;
        let mut j = 0usize;
        let mut k = N.max(key.len());
        while k > 0 {
            let t = self.mt[i - 1] ^ (self.mt[i - 1] >> 30);
            self.mt[i] = (self.mt[i] ^ t.wrapping_mul(1664525))
                .wrapping_add(key[j])
                .wrapping_add(j as u32);
            i += 1;
            j += 1;
            if i >= N {
                self.mt[0] = self.mt[N - 1];
                i = 1;
            }
            if j >= key.len() {
                j = 0;
            }
            k -= 1;
        }
        for _ in 0..N - 1 {
            let t = self.mt[i - 1] ^ (self.mt[i - 1] >> 30);
            self.mt[i] = (self.mt[i] ^ t.wrapping_mul(1566083941)).wrapping_sub(i as u32);
            i += 1;
            if i >= N {
                self.mt[0] = self.mt[N - 1];
                i = 1;
            }
        }
        self.mt[0] = 0x80000000;
        self.mti = N;
    }

    fn next_u32(&mut self) -> u32 {
        const N: usize = 624;
        const MAGIC: u32 = 0x9908B0DF;

        if self.mti >= N {
            for i in 0..N {
                let y = (self.mt[i] & 0x8000_0000) | (self.mt[(i + 1) % N] & 0x7FFF_FFFF);
                self.mt[i] = self.mt[(i + 397) % N] ^ (y >> 1) ^ if y & 1 != 0 { MAGIC } else { 0 };
            }
            self.mti = 0;
        }

        let mut y = self.mt[self.mti];
        self.mti += 1;
        y ^= y >> 11;
        y ^= (y << 7) & 0x9D2C_5680;
        y ^= (y << 15) & 0xEFC6_0000;
        y ^ (y >> 18)
    }

    /// `getrandbits(k)` for k <= 32: the top k bits of one 32-bit output.
    fn genrand_bits(&mut self, bits: u32) -> u32 {
        self.next_u32() >> (32 - bits)
    }

    /// CPython's `_randbelow_with_getrandbits` (rejection sampling).
    fn randbelow(&mut self, n: u32) -> u32 {
        let bits = 32 - n.leading_zeros();
        let mut value = self.genrand_bits(bits);
        while value >= n {
            value = self.genrand_bits(bits);
        }
        value
    }

    fn shuffle<T>(&mut self, values: &mut [T]) {
        for i in (1..values.len()).rev() {
            let j = self.randbelow((i + 1) as u32) as usize;
            values.swap(i, j);
        }
    }
}

/// Deterministic pick: the same ids as the Python endpoint.
///
/// The Python query has no `ORDER BY` but uses the `ix_q_class_subject_diff`
/// index, so rows come back in `(class_level, subject, difficulty, rowid)`
/// order; `ORDER BY difficulty, id` reproduces that order exactly (the shuffle
/// is order-dependent). The oracle then re-reads the chosen rows by id, so the
/// stored pack is ascending even though the draw is shuffled.
async fn pick_questions(
    pool: &SqlitePool,
    class_level: &str,
    subject: &str,
    count: usize,
) -> Result<Vec<i64>, AppError> {
    let ids: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM classic_questions \
         WHERE class_level = ?1 AND subject = ?2 AND is_active = 1 \
         ORDER BY difficulty, id",
    )
    .bind(class_level)
    .bind(subject)
    .fetch_all(pool)
    .await?;

    if ids.len() < count {
        return Err(AppError::BadRequestDetail(format!(
            "Only {} questions for {} {} — need {}",
            ids.len(),
            class_level,
            subject,
            count
        )));
    }

    let digest = Sha256::digest(format!("{class_level}:{subject}").as_bytes());
    let seed = u32::from_be_bytes(digest[..4].try_into().expect("4-byte seed"));
    let mut ids = ids;
    PythonRandom::new(seed).shuffle(&mut ids);
    ids.truncate(count);
    ids.sort_unstable();
    Ok(ids)
}

/// Read-only menu, using the same active learner rows and minimum as Create.
async fn available_subjects(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    let rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT class_level, subject FROM classic_questions
         WHERE is_active = 1 AND subject <> 'Mixed'
         GROUP BY class_level, subject HAVING COUNT(*) >= ?1
         ORDER BY class_level, subject",
    )
    .bind(CHALLENGE_QUESTION_COUNT as i64)
    .fetch_all(&state.pool)
    .await?;
    let mut classes: std::collections::BTreeMap<String, Vec<String>> =
        std::collections::BTreeMap::new();
    for (class_level, subject) in rows {
        classes.entry(class_level).or_default().push(subject);
    }
    Ok(Json(json!(classes)))
}

async fn generate_code(pool: &SqlitePool) -> Result<String, AppError> {
    // The oracle uses `random.choices` (non-cryptographic); uniqueness is the
    // only contract, so a CSPRNG is strictly better here.
    fn random_code() -> String {
        let mut bytes = [0u8; 6];
        let mut entropy = false;
        if let Ok(mut file) = std::fs::File::open("/dev/urandom") {
            // read_exact, not fs::read: the device never returns EOF, so a
            // full read would block forever.
            entropy = std::io::Read::read_exact(&mut file, &mut bytes).is_ok();
        }
        if !entropy {
            // Fallback for platforms without /dev/urandom; the database
            // uniqueness check below still guards collisions.
            let nanos = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|duration| duration.as_nanos() as u32)
                .unwrap_or(0);
            for (index, byte) in bytes.iter_mut().enumerate() {
                *byte = (nanos >> (index * 5)) as u8 ^ (index as u8).wrapping_mul(0x9e);
            }
        }
        bytes
            .iter()
            .map(|byte| CODE_CHARS[*byte as usize % CODE_CHARS.len()] as char)
            .collect()
    }

    let mut attempts = 0;
    loop {
        let code = random_code();
        let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM challenges WHERE code = ?1")
            .bind(&code)
            .fetch_optional(pool)
            .await?;
        if exists.is_none() {
            return Ok(code);
        }

        attempts += 1;
        if attempts >= 100 {
            return Err(AppError::Internal(sqlx::Error::Protocol(
                "could not generate a unique challenge code".into(),
            )));
        }
    }
}

// ---------------------------------------------------------------------------
// Rows / serialization helpers
// ---------------------------------------------------------------------------

fn parse_question_ids(raw: &str) -> Vec<i64> {
    raw.split(',')
        .filter_map(|part| part.trim().parse::<i64>().ok())
        .collect()
}

// Bind an open code to the exact payload it was created with. Do not store
// a second playable copy of unvetted content or reread old answers for scoring.
fn question_version(ids: &[i64], rows: &HashMap<i64, QuestionRow>) -> Option<String> {
    if ids.is_empty() || ids.len() != rows.len() {
        return None;
    }
    let ordered = ids
        .iter()
        .map(|id| rows.get(id))
        .collect::<Option<Vec<_>>>()?;
    let json = serde_json::to_vec(&ordered).ok()?;
    Some(
        Sha256::digest(json)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect(),
    )
}

fn question_change_error() -> AppError {
    AppError::GoneDetail("Challenge questions changed. Create a new challenge.".to_string())
}

// Unprefixed digests were issued against the original reviewed payload.
// Resolve exactly one version. Never retry with another payload on mismatch.
async fn versioned_questions(
    conn: &mut sqlx::SqliteConnection,
    code: &str,
    ids: &[i64],
) -> Result<HashMap<i64, QuestionRow>, AppError> {
    let stored = if crate::database::reviewed_only() {
        let version: String = sqlx::query_scalar(
            "SELECT pack_digest FROM challenge_question_versions WHERE challenge_code = ?1",
        )
        .bind(code)
        .fetch_optional(&mut *conn)
        .await?
        .ok_or_else(question_change_error)?;
        Some(version)
    } else {
        None
    };
    let legacy = stored.as_ref().is_some_and(|s| !s.starts_with("v2:"));
    let rows = fetch_questions_by_ids(&mut *conn, ids, legacy).await?;
    let by_id = rows.into_iter().map(|q| (q.id, q)).collect();
    if let Some(version) = stored {
        let expected = version.strip_prefix("v2:").unwrap_or(&version);
        if question_version(ids, &by_id).as_deref() != Some(expected) {
            return Err(question_change_error());
        }
    }
    Ok(by_id)
}

async fn fetch_challenge<'e, E>(executor: E, code: &str) -> Result<Option<ChallengeRow>, AppError>
where
    E: sqlx::Executor<'e, Database = Sqlite>,
{
    let challenge = sqlx::query_as::<_, ChallengeRow>(
        "SELECT code, creator_id, class_level, subject, question_ids, created_at, \
         expires_at, status FROM challenges WHERE code = ?1",
    )
    .bind(code)
    .fetch_optional(executor)
    .await?;
    Ok(challenge)
}

fn ensure_open(challenge: &ChallengeRow) -> Result<(), AppError> {
    if let Some(expires_at) = challenge.expires_at.as_deref() {
        if let Some((expires_at, _)) = parse_sqlite_timestamp(expires_at) {
            if expires_at < now_unix() {
                return Err(AppError::GoneDetail("Challenge has expired".to_string()));
            }
        }
    }
    if challenge.status == "completed" {
        return Err(AppError::GoneDetail(
            "Challenge is already finished".to_string(),
        ));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Optional user extractor (never rejects, like the Python `optional_user`)
// ---------------------------------------------------------------------------

struct OptionalUser(Option<UserRow>);

impl FromRequestParts<AppState> for OptionalUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, AppError> {
        Ok(OptionalUser(
            auth::optional_user(&state.pool, &state.config.jwt_secret, &parts.headers).await,
        ))
    }
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async fn create_challenge(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Json(body): Json<CreateChallengeRequest>,
) -> Result<Json<Value>, AppError> {
    let question_ids = pick_questions(
        &state.pool,
        &body.class_level,
        &body.subject,
        CHALLENGE_QUESTION_COUNT,
    )
    .await?;

    let code = generate_code(&state.pool).await?;

    let created_at = utc_now_string();
    let expires_at = utc_now_plus_secs(CHALLENGE_LIFETIME_SECS);
    let question_ids_csv = question_ids
        .iter()
        .map(i64::to_string)
        .collect::<Vec<_>>()
        .join(",");

    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let version = if crate::database::reviewed_only() {
        let rows = fetch_questions_by_ids(&mut *tx, &question_ids, false).await?;
        let by_id = rows.into_iter().map(|row| (row.id, row)).collect();
        Some(format!(
            "v2:{}",
            question_version(&question_ids, &by_id).ok_or_else(question_change_error)?
        ))
    } else {
        None
    };
    sqlx::query(
        "INSERT INTO challenges \
         (code, creator_id, class_level, subject, question_ids, created_at, expires_at, status) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'open')",
    )
    .bind(&code)
    .bind(auth.user.id)
    .bind(&body.class_level)
    .bind(&body.subject)
    .bind(&question_ids_csv)
    .bind(&created_at)
    .bind(&expires_at)
    .execute(&mut *tx)
    .await?;
    if let Some(version) = version {
        sqlx::query(
            "INSERT INTO challenge_question_versions (challenge_code, pack_digest) VALUES (?1, ?2)",
        )
        .bind(&code)
        .bind(version)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    Ok(Json(json!({
        "code": code,
        "class_level": body.class_level,
        "subject": body.subject,
        "question_count": CHALLENGE_QUESTION_COUNT,
        "expires_at": sqlite_timestamp_to_iso(&expires_at),
        "message": format!(
            "Share code {code} with your friend! Same 12 {} questions for {}.",
            body.subject, body.class_level
        ),
    })))
}

async fn join(conn: &mut sqlx::SqliteConnection, code: &str, player: i64) -> Result<(), AppError> {
    sqlx::query(
        "INSERT INTO challenge_sessions
         (challenge_code, player_id, score, correct, wrong, total, accuracy, status, started_at)
         VALUES (?, ?, 0, 0, 0, 0, 0.0, 'pending', ?)
         ON CONFLICT(challenge_code, player_id) DO NOTHING",
    )
    .bind(code)
    .bind(player)
    .bind(utc_now_string())
    .execute(conn)
    .await?;
    Ok(())
}

async fn challenge_questions(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    Path(code): Path<String>,
    headers: HeaderMap,
) -> Result<Json<Value>, AppError> {
    if headers.contains_key("x-duel-player") {
        let player = user.as_ref().ok_or_else(|| {
            AppError::ConflictDetail(
                "Reconnect with your original player to join this duel.".into(),
            )
        })?;
        check_player(&headers, player.id)?;
    }
    let code = code.trim().to_uppercase();
    let challenge = fetch_challenge(&state.pool, &code)
        .await?
        .ok_or_else(|| AppError::NotFoundDetail("Challenge not found".to_string()))?;
    ensure_open(&challenge)?;

    let qids = parse_question_ids(&challenge.question_ids);
    let mut conn = state.pool.acquire().await?;
    let by_id = versioned_questions(&mut conn, &code, &qids).await?;
    if let Some(user) = &user {
        join(&mut conn, &code, user.id).await?;
    }

    // Preserve the order chosen when the challenge was created.
    let questions = qids
        .iter()
        .filter_map(|id| by_id.get(id))
        .map(QuestionRow::out)
        .collect::<Result<Vec<_>, _>>()?;

    Ok(Json(json!({
        "code": challenge.code,
        "class_level": challenge.class_level,
        "subject": challenge.subject,
        "question_count": questions.len(),
        "questions": questions,
        "creator_id": challenge.creator_id,
        "created_at": sqlite_timestamp_to_iso(&challenge.created_at),
        "expires_at": challenge.expires_at.as_deref().map(sqlite_timestamp_to_iso),
    })))
}

// Two tabs can share a cookie but display different accounts. The header is
// only a precondition. The authenticated session still determines the player.
fn check_player(headers: &HeaderMap, player: i64) -> Result<(), AppError> {
    if let Some(expected) = headers.get("x-duel-player") {
        if expected.as_bytes() != player.to_string().as_bytes() {
            return Err(AppError::ConflictDetail(
                "Your player changed. Reload to continue.".into(),
            ));
        }
    }
    Ok(())
}

// Use the same seats as duel chat. A replacement guest must not start over
// or submit in place of the original opponent. Caller holds the writer lock.
async fn check_seat(
    conn: &mut sqlx::SqliteConnection,
    challenge: &ChallengeRow,
    player: i64,
) -> Result<(), AppError> {
    if player != challenge.creator_id {
        let rival: Option<i64> = sqlx::query_scalar(
            "SELECT player_id FROM challenge_sessions
             WHERE challenge_code = ? AND player_id <> ? ORDER BY id LIMIT 1",
        )
        .bind(&challenge.code)
        .bind(challenge.creator_id)
        .fetch_optional(conn)
        .await?;
        if rival.is_some_and(|id| id != player) {
            return Err(AppError::ConflictDetail(
                "Both places in this duel are taken. Rejoin with your original player.".into(),
            ));
        }
    }
    Ok(())
}

async fn submit_challenge_score(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Path(code): Path<String>,
    headers: HeaderMap,
    Json(answers): Json<Vec<SubmitAnswer>>,
) -> Result<Json<Value>, AppError> {
    check_player(&headers, auth.user.id)?;
    let code = code.trim().to_uppercase();
    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let challenge = fetch_challenge(&mut *tx, &code)
        .await?
        .ok_or_else(|| AppError::NotFoundDetail("Challenge not found".to_string()))?;
    ensure_open(&challenge)?;

    check_seat(&mut tx, &challenge, auth.user.id).await?;
    let existing_session: Option<i64> = sqlx::query_scalar(
        "SELECT id FROM challenge_sessions \
         WHERE challenge_code = ?1 AND player_id = ?2 LIMIT 1",
    )
    .bind(&code)
    .bind(auth.user.id)
    .fetch_optional(&mut *tx)
    .await?;
    if let Some(session_id) = existing_session {
        let status: String =
            sqlx::query_scalar("SELECT status FROM challenge_sessions WHERE id = ?1")
                .bind(session_id)
                .fetch_one(&mut *tx)
                .await?;
        if status == "completed" {
            return Err(AppError::ConflictDetail(
                "Already submitted for this challenge".to_string(),
            ));
        }
    }

    let challenge_qids = parse_question_ids(&challenge.question_ids);
    let challenge_qid_set: HashSet<i64> = challenge_qids.iter().copied().collect();
    let invalid: Vec<i64> = answers
        .iter()
        .map(|answer| answer.question_id)
        .filter(|question_id| !challenge_qid_set.contains(question_id))
        .collect::<HashSet<i64>>()
        .into_iter()
        .collect::<Vec<_>>();
    if !invalid.is_empty() {
        // Python prints a set; the fixtures use a single invalid id, so the
        // ascending order is stable and matches for that case.
        let rendered = invalid
            .iter()
            .map(i64::to_string)
            .collect::<Vec<_>>()
            .join(", ");
        return Err(AppError::BadRequestDetail(format!(
            "{INVALID_IDS_MESSAGE}{{{rendered}}}"
        )));
    }

    // Every challenge question must be answered once. Membership alone lets a
    // repeated correct answer inflate the score or an empty array finish play.
    let submitted_ids: HashSet<i64> = answers.iter().map(|answer| answer.question_id).collect();
    if challenge_qids.is_empty() || challenge_qid_set.len() != challenge_qids.len() {
        return Err(AppError::GoneDetail(
            "Challenge questions are unavailable. Create a new challenge.".to_string(),
        ));
    }
    if answers.len() != challenge_qids.len()
        || submitted_ids.len() != answers.len()
        || submitted_ids != challenge_qid_set
    {
        return Err(AppError::BadRequestDetail(
            "Submit exactly one answer for every challenge question".to_string(),
        ));
    }

    let questions = versioned_questions(&mut tx, &code, &challenge_qids).await?;
    if questions.len() != challenge_qids.len() {
        return Err(AppError::GoneDetail(
            "Challenge questions changed. Create a new challenge.".to_string(),
        ));
    }
    for answer in &answers {
        let question = &questions[&answer.question_id];
        if answer.selected_index < 0 || answer.selected_index as usize >= question.options().len() {
            return Err(AppError::BadRequestDetail(
                "Invalid answer option".to_string(),
            ));
        }
    }

    let mut max_streak = 0;
    if let Some(session_id) = existing_session {
        max_streak = play::verify_submission(&mut tx, session_id, &answers, &questions).await?;
    }

    let total = answers.len() as i64;
    let mut correct_count = 0i64;
    let mut score = 0i64;
    for answer in &answers {
        let Some(question) = questions.get(&answer.question_id) else {
            continue;
        };
        if answer.selected_index == question.answer_index {
            correct_count += 1;
            score += match question.difficulty.as_str() {
                "Hard" => 25,
                "Medium" => 15,
                _ => 10,
            };
        }
    }
    let accuracy = if total == 0 {
        0.0
    } else {
        correct_count as f64 / total as f64
    };

    let now = utc_now_string();
    let duration_seconds = parse_sqlite_timestamp(&challenge.created_at)
        .map(|(created_at, _)| (now_unix() - created_at).max(0))
        .unwrap_or(0);

    let session_id: i64 = sqlx::query_scalar(
        "INSERT INTO quiz_sessions \
         (user_id, class_level, subject, total, correct, score, accuracy, duration_seconds, \
          status, started_at, created_at, challenge_code, max_streak, is_daily) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'completed', ?9, ?9, ?10, ?11, 0) \
         RETURNING id",
    )
    .bind(auth.user.id)
    .bind(&challenge.class_level)
    .bind(&challenge.subject)
    .bind(total)
    .bind(correct_count)
    .bind(score)
    .bind(accuracy)
    .bind(duration_seconds)
    .bind(&now)
    .bind(&code)
    .bind(max_streak)
    .fetch_one(&mut *tx)
    .await?;

    match existing_session {
        Some(session_id) => {
            sqlx::query(
                "UPDATE challenge_sessions SET status = 'completed', completed_at = ?1 WHERE id = ?2",
            )
            .bind(&now)
            .bind(session_id)
            .execute(&mut *tx)
            .await?;
        }
        None => {
            // No prior join (restored tab): treat the submission as join + complete.
            sqlx::query(
                "INSERT INTO challenge_sessions \
                 (challenge_code, player_id, score, correct, wrong, total, accuracy, \
                  status, started_at, completed_at) \
                 VALUES (?1, ?2, 0, 0, 0, 0, 0.0, 'completed', ?3, ?3)",
            )
            .bind(&code)
            .bind(auth.user.id)
            .bind(&now)
            .execute(&mut *tx)
            .await?;
        }
    }

    // The challenge flips to completed once two distinct players finished.
    let completed_players: i64 = sqlx::query_scalar(
        "SELECT COUNT(DISTINCT player_id) FROM challenge_sessions \
         WHERE challenge_code = ?1 AND status = 'completed'",
    )
    .bind(&code)
    .fetch_one(&mut *tx)
    .await?;
    if completed_players >= 2 {
        sqlx::query("UPDATE challenges SET status = 'completed' WHERE code = ?1")
            .bind(&code)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;
    // A missing HTTP reply cannot suppress a confirmed finish. The relay
    // carries no player data here. Clients read the official board.
    super::duel::broadcast_to(&code, &json!({"type":"score_saved"}), None).await;
    Ok(Json(json!({
        "score": score,
        "correct": correct_count,
        "total": total,
        "accuracy": round_to(accuracy, 4),
        "session_id": session_id,
        "max_streak": max_streak,
        "rank": "pending",
    })))
}

#[derive(sqlx::FromRow)]
struct LeaderboardRow {
    session_id: i64,
    user_id: i64,
    nickname: String,
    class_level: String,
    score: i64,
    correct: i64,
    total: i64,
    accuracy: f64,
    max_streak: i64,
}

async fn compare_challenge_scores(
    State(state): State<AppState>,
    OptionalUser(user): OptionalUser,
    Path(code): Path<String>,
    headers: HeaderMap,
) -> Result<impl IntoResponse, AppError> {
    // A normal leaderboard remains public. A reconciliation request must
    // still belong to the player who submitted the locked answers.
    let player = if headers.contains_key("x-duel-player") {
        let id = user
            .as_ref()
            .ok_or_else(|| {
                AppError::ConflictDetail(
                    "Reconnect with the original player to check this result.".into(),
                )
            })?
            .id;
        check_player(&headers, id)?;
        Some(id)
    } else {
        None
    };
    let code = code.trim().to_uppercase();
    let mut tx = state.pool.begin().await?;
    let challenge = fetch_challenge(&mut *tx, &code)
        .await?
        .ok_or_else(|| AppError::NotFoundDetail("Challenge not found".to_string()))?;

    let window_end = utc_now_plus_secs(10 * 60);
    let rows: Vec<LeaderboardRow> = sqlx::query_as(
        "SELECT qs.id AS session_id, qs.user_id, u.nickname, qs.class_level, qs.score, \
                qs.correct, qs.total, qs.accuracy, qs.max_streak \
         FROM quiz_sessions qs JOIN users u ON u.id = qs.user_id \
         WHERE qs.challenge_code = ?1 AND qs.status = 'completed' AND qs.is_daily = 0 \
           AND qs.created_at <= ?2 \
         ORDER BY qs.score DESC, qs.id ASC",
    )
    .bind(&code)
    .bind(&window_end)
    .fetch_all(&mut *tx)
    .await?;

    let leaderboard: Vec<Value> = rows
        .iter()
        .enumerate()
        .map(|(index, row)| {
            // Python emits the integer 0 for a zero accuracy (`if accuracy`),
            // not 0.0 — keep that quirk in the payload.
            let accuracy = if row.accuracy == 0.0 {
                json!(0)
            } else {
                json!(round_to(row.accuracy * 100.0, 1))
            };
            json!({
                "rank": index + 1,
                "session_id": row.session_id,
                "user_id": row.user_id,
                "nickname": row.nickname,
                "class_level": row.class_level,
                "score": row.score,
                "correct": row.correct,
                "total": row.total,
                "accuracy": accuracy,
                "max_streak": row.max_streak,
                "is_creator": row.user_id == challenge.creator_id,
            })
        })
        .collect();

    let creator: Option<String> = sqlx::query_scalar("SELECT nickname FROM users WHERE id = ?1")
        .bind(challenge.creator_id)
        .fetch_optional(&mut *tx)
        .await?;

    // Parity quirk: the Python resolves the *creator's* rank, not the caller's.
    let my_rank = if user.is_some() {
        leaderboard
            .iter()
            .find(|entry| entry["is_creator"] == true)
            .and_then(|entry| entry["rank"].as_i64())
    } else {
        None
    };

    let mut board = json!({
        "code": code,
        "class_level": challenge.class_level,
        "subject": challenge.subject,
        "creator": creator.unwrap_or_else(|| "?".to_string()),
        "created_at": sqlite_timestamp_to_iso(&challenge.created_at),
        "expires_at": challenge
            .expires_at
            .as_deref()
            .map(sqlite_timestamp_to_iso),
        "status": challenge.status,
        "leaderboard": leaderboard,
        "player_count": leaderboard.len(),
        "my_rank": my_rank,
    });
    if let Some(id) = player {
        // Use the same snapshot for the score and the pending answers.
        // A saved score remains readable even if the room has since closed.
        let mut retry = false;
        if !rows.iter().any(|row| row.user_id == id) && ensure_open(&challenge).is_ok() {
            check_seat(&mut tx, &challenge, id).await?;
            let ids = parse_question_ids(&challenge.question_ids);
            let locked: Option<i64> = sqlx::query_scalar(
                "SELECT json_array_length(p.answers_json)
                 FROM duel_progress p JOIN challenge_sessions s ON s.id = p.session_id
                 WHERE s.challenge_code = ? AND s.player_id = ? AND s.status = 'pending'",
            )
            .bind(&code)
            .bind(id)
            .fetch_optional(&mut *tx)
            .await?;
            if !ids.is_empty() && locked == Some(ids.len() as i64) {
                retry = versioned_questions(&mut tx, &code, &ids).await?.len() == ids.len();
            }
        }
        board["retry_available"] = json!(retry);
    }
    tx.commit().await?;
    Ok(([(header::CACHE_CONTROL, "private, no-store")], Json(board)))
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

pub fn router() -> Router<AppState> {
    Router::new()
        .merge(super::duel_chat::router())
        .route("/challenge/create", post(create_challenge))
        .route("/challenge/subjects", get(available_subjects))
        .route("/challenge/{code}/questions", get(challenge_questions))
        .route("/challenge/{code}/play", post(play::play))
        .route("/challenge/{code}/submit", post(submit_challenge_score))
        .route("/challenge/{code}/compare", get(compare_challenge_scores))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mt19937_matches_cpython_raw_outputs() {
        // First 32-bit outputs of random.Random(seed) for the two corpus seeds.
        let cases: [(u32, [u32; 8]); 2] = [
            (
                1_108_853_398, // B9:Mathematics
                [
                    2_646_995_561,
                    4_262_504_168,
                    2_515_172_698,
                    3_902_740_050,
                    237_358_113,
                    366_796_846,
                    4_236_592_024,
                    3_479_292_179,
                ],
            ),
            (
                3_720_712_575, // B9:Science
                [
                    1_543_056_191,
                    3_988_957_852,
                    2_200_482_741,
                    2_160_065_546,
                    366_536_706,
                    935_615_342,
                    539_081_771,
                    473_515_359,
                ],
            ),
        ];

        for (seed, expected) in cases {
            let mut rng = PythonRandom::new(seed);
            let actual: Vec<u32> = (0..8).map(|_| rng.next_u32()).collect();
            assert_eq!(actual, expected, "MT19937 stream mismatch for seed {seed}");
        }
    }

    #[test]
    fn pick_set_matches_python_for_fixture_pool() {
        // B9 Mathematics ids in the oracle's index order (difficulty, id).
        let ids: Vec<i64> = vec![
            4, 7, 8, 9, 100, 101, 105, 106, 110, 111, 118, 119, 123, 6, 104, 109, 114, 116, 117,
            121, 5, 102, 103, 107, 108, 112, 113, 115, 120, 122,
        ];
        let mut shuffled = ids.clone();
        PythonRandom::new(1_108_853_398).shuffle(&mut shuffled);
        shuffled.truncate(12);
        shuffled.sort_unstable();
        assert_eq!(
            shuffled,
            vec![4, 5, 6, 9, 101, 108, 110, 113, 115, 116, 118, 122],
            "challenge pack must match the Python draw"
        );
    }

    #[test]
    fn shuffle_three_elements_matches_python() {
        let mut ids = vec![10i64, 11, 12];
        PythonRandom::new(3_720_712_575).shuffle(&mut ids);
        assert_eq!(ids, vec![12, 10, 11]);
    }

    #[test]
    fn code_characters_exclude_ambiguous_letters() {
        assert!(!CODE_CHARS.contains(&b'O'));
        assert!(!CODE_CHARS.contains(&b'0'));
        assert_eq!(CODE_CHARS.len(), 32);
    }
}
