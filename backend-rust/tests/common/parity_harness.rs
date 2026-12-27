#![allow(dead_code)] // shared helper surface; each test crate uses its subset

//! Live parity harness for the Phase 4 Rust quiz engine.
//!
//! Each scenario builds an app on a temp SQLite DB (migrations + the nine
//! fixture questions), drives it through the real HTTP surface, and compares
//! status/body/headers/DB rows against the Python-oracle snapshots in
//! `tests/fixtures/quiz/`. Timestamps and bcrypt hashes are normalized; pack
//! order is random in the oracle, so pack bodies are compared as sets with
//! their constraints (the manifest says the same), while submit responses are
//! replayed exactly by forcing the fixture question set with `exclude_ids`.

#[path = "quiz_fixtures.rs"]
#[allow(clippy::duplicate_mod)] // also declared at the crate root by the tests
mod quiz_fixtures;

use axum::{
    body::Body,
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app,
    config::Config,
    database,
    rate_limit::RateLimiter,
    schema,
    state::AppState,
    timeutil::{iso_week, month_period, parse_date, week_period},
};
use serde::Serialize;
use serde_json::{json, Value};
use sqlx::{Sqlite, SqlitePool};
use std::collections::HashMap;
use std::sync::Arc;
use tower::ServiceExt;

pub struct Env {
    router: Router,
    pub pool: SqlitePool,
    _dir: tempfile::TempDir,
}

#[allow(dead_code)] // helper surface; each test crate uses its subset
impl Env {
    pub async fn new() -> Self {
        Self::with_rewards_enabled(false).await
    }

    pub async fn with_rewards_enabled(rewards_enabled: bool) -> Self {
        Self::build(rewards_enabled, Vec::new(), true).await
    }

    /// Rewards stay globally off, but the listed user ids (the Stage 6
    /// rollout allowlist) get the full rewards surface.
    pub async fn with_rewards_test_users(test_user_ids: &[i64]) -> Self {
        Self::build(false, test_user_ids.to_vec(), true).await
    }

    /// Build an Env whose connections run with foreign-key enforcement
    /// toggled, to prove reward cleanup does not rely on cascades.
    pub async fn with_foreign_keys_enabled(foreign_keys_enabled: bool) -> Self {
        Self::build(false, Vec::new(), foreign_keys_enabled).await
    }

    /// Rewards flag plus foreign-key enforcement, for combined scenarios.
    pub async fn with_options(rewards_enabled: bool, foreign_keys_enabled: bool) -> Self {
        Self::build(rewards_enabled, Vec::new(), foreign_keys_enabled).await
    }

    async fn build(
        rewards_enabled: bool,
        rewards_test_user_ids: Vec<i64>,
        enforce_foreign_keys: bool,
    ) -> Self {
        let _ = tracing_subscriber::fmt().with_test_writer().try_init();
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("parity.db");
        let pool = database::connect_path(&path, enforce_foreign_keys)
            .await
            .expect("connect database");
        schema::ensure_schema(&pool).await.expect("schema");
        seed_questions(&pool).await;

        let url = format!("sqlite://{}", path.display());
        let config = Config {
            bind_addr: "127.0.0.1:0".parse().expect("localhost"),
            database_url: url,
            jwt_secret: "parity-secret".to_string(),
            allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
            request_timeout_secs: 5,
            max_body_bytes: 64 * 1024,
            enforce_foreign_keys,
            rewards_enabled,
            rewards_test_user_ids: rewards_test_user_ids.into_iter().collect(),
            access_token_ttl_secs: 60 * 60 * 24 * 30,
            admin_token_ttl_secs: 60 * 60 * 2,
            frontend_dist: "frontend/dist".to_string(),
            static_questions: "static/questions".to_string(),
        };
        let state = AppState {
            config: Arc::new(config),
            pool: pool.clone(),
            rate_limiter: RateLimiter::new(),
        };
        Self {
            router: app::build(state),
            pool,
            _dir: dir,
        }
    }

    // -- HTTP -------------------------------------------------------------

    async fn send(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = body.cloned().unwrap_or(Value::Null);
        let request = builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .expect("request");
        let response = self.router.clone().oneshot(request).await.expect("request");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        let value = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes).unwrap_or_else(|err| {
                panic!(
                    "invalid JSON from {method} {uri}: {err}\n{}",
                    String::from_utf8_lossy(&bytes)
                )
            })
        };
        if status == StatusCode::INTERNAL_SERVER_ERROR {
            panic!("internal server error from {method} {uri}: {value}");
        }
        (status, headers, value)
    }

    pub async fn pack(&self, body: Value, token: Option<&str>) -> (StatusCode, HeaderMap, Value) {
        self.send("POST", "/quiz/pack", token, Some(&body)).await
    }

    #[allow(dead_code)] // used by the live parity test binary
    pub async fn offline_pack(
        &self,
        body: Value,
        token: Option<&str>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.send("POST", "/quiz/offline-pack", token, Some(&body))
            .await
    }

    pub async fn submit(&self, body: Value, token: Option<&str>) -> (StatusCode, HeaderMap, Value) {
        self.send("POST", "/quiz/submit", token, Some(&body)).await
    }

    /// Raw request helper for the Phase 6 challenge suite (paths/verbs are
    /// supplied by the caller, including the WebSocket-adjacent HTTP checks).
    #[allow(dead_code)] // used by the Phase 6 test binaries only
    pub async fn call(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.send(method, uri, token, body).await
    }

    /// Send a request with an explicit Cookie header (for the frontend
    /// contract: the HttpOnly `kwizbox_access` cookie must work without a
    /// Bearer header, and must take precedence over a stale Bearer token).
    pub async fn call_cookie(
        &self,
        method: &str,
        uri: &str,
        cookie: Option<&str>,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(cookie) = cookie {
            builder = builder.header(header::COOKIE, cookie);
        }
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = body.cloned().unwrap_or(Value::Null);
        let request = builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .expect("request");
        let response = self.router.clone().oneshot(request).await.expect("request");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        let value = if bytes.is_empty() {
            Value::Null
        } else {
            serde_json::from_slice(&bytes).unwrap_or_else(|err| {
                panic!(
                    "invalid JSON from {method} {uri}: {err}\n{}",
                    String::from_utf8_lossy(&bytes)
                )
            })
        };
        if status == StatusCode::INTERNAL_SERVER_ERROR {
            panic!("internal server error from {method} {uri}: {value}");
        }
        (status, headers, value)
    }

    /// Accessors for the Phase 6 WebSocket relay test (it serves the real app
    /// on a TCP port so a genuine upgrade handshake can be exercised).
    #[allow(dead_code)] // used by the Phase 6 test binaries only
    pub fn router(&self) -> Router {
        self.router.clone()
    }

    #[allow(dead_code)] // used by the Phase 6 test binaries only
    pub fn pool(&self) -> &SqlitePool {
        &self.pool
    }

    #[allow(dead_code)] // used by the live parity test binary
    pub async fn get(&self, uri: &str, token: Option<&str>) -> (StatusCode, HeaderMap, Value) {
        self.send("GET", uri, token, None).await
    }

    /// Mint a user token for a directly seeded user (id 1 in the progress
    /// fixture); the harness config uses "parity-secret".
    #[allow(dead_code)] // used by the live parity test binary
    pub fn token_for(&self, user_id: i64, is_guest: bool) -> String {
        kwizbox_backend::auth::create_token("parity-secret", user_id, is_guest, 3600)
            .expect("create test token")
    }

    pub async fn check(&self, body: Value, token: Option<&str>) -> (StatusCode, HeaderMap, Value) {
        self.send("POST", "/quiz/check", token, Some(&body)).await
    }

    // -- Auth ---------------------------------------------------------------

    pub async fn guest(&self, nickname: &str) -> String {
        let (status, headers, body) = self
            .send(
                "POST",
                "/auth/guest",
                None,
                Some(&json!({ "nickname": nickname, "class_level": "B9" })),
            )
            .await;
        assert_eq!(status, 200, "guest login failed: {body}");
        let token = cookie_token(&headers);
        let id: i64 = sqlx::query_scalar("SELECT id FROM users WHERE nickname = ?1")
            .bind(nickname)
            .fetch_one(&self.pool)
            .await
            .expect("guest user");
        // The Python test client records last_ip; match the captured fixtures.
        sqlx::query("UPDATE users SET last_ip = 'testclient' WHERE id = ?1")
            .bind(id)
            .execute(&self.pool)
            .await
            .expect("last_ip");
        token
    }

    pub async fn register(&self, nickname: &str, password: &str) -> String {
        let (status, headers, body) = self
            .send(
                "POST",
                "/auth/register",
                None,
                Some(&json!({
                    "nickname": nickname,
                    "password": password,
                    "class_level": "B9"
                })),
            )
            .await;
        assert_eq!(status, 200, "register failed: {body}");
        let token = cookie_token(&headers);
        let id: i64 = sqlx::query_scalar("SELECT id FROM users WHERE nickname = ?1")
            .bind(nickname)
            .fetch_one(&self.pool)
            .await
            .expect("registered user");
        sqlx::query("UPDATE users SET last_ip = 'testclient' WHERE id = ?1")
            .bind(id)
            .execute(&self.pool)
            .await
            .expect("last_ip");
        token
    }

    #[allow(dead_code)] // used by the live parity test binary
    pub async fn user_id(&self, nickname: &str) -> i64 {
        sqlx::query_scalar("SELECT id FROM users WHERE nickname = ?1")
            .bind(nickname)
            .fetch_one(&self.pool)
            .await
            .expect("user exists")
    }

    /// Seed seen-question history directly (the offline endpoint must not write
    /// rows, so they have to come from somewhere else).
    #[allow(dead_code)] // used by the live parity test binary
    pub async fn seed_seen(&self, user_id: i64, question_ids: &[i64]) {
        for question_id in question_ids {
            sqlx::query(
                "INSERT INTO user_question_seen (user_id, question_id, seen_at) \
                 VALUES (?1, ?2, ?3)",
            )
            .bind(user_id)
            .bind(question_id)
            .bind(kwizbox_backend::timeutil::utc_now_string())
            .execute(&self.pool)
            .await
            .expect("seed seen row");
        }
    }
}

pub fn cookie_token(headers: &HeaderMap) -> String {
    for value in headers.get_all(header::SET_COOKIE) {
        let value = value.to_str().expect("cookie header");
        if let Some(token) = value
            .split(';')
            .next()
            .and_then(|cookie| cookie.strip_prefix("kwizbox_access="))
        {
            return token.to_string();
        }
    }
    panic!("missing kwizbox_access cookie");
}

pub fn header_lower(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get(name)
        .map(|value| value.to_str().expect("header").to_string())
}

pub fn ids_of(body: &Value) -> Vec<i64> {
    body.as_array()
        .expect("pack body is an array")
        .iter()
        .map(|item| {
            item.get("id")
                .and_then(Value::as_i64)
                .unwrap_or_else(|| panic!("pack item missing id: {item}"))
        })
        .collect()
}

pub fn question_map() -> HashMap<i64, Value> {
    quiz_fixtures::questions_by_key()
        .into_iter()
        .map(|question| (question["id"].as_i64().unwrap(), question))
        .collect()
}

pub fn correct_index(question_id: i64) -> i64 {
    question_map()
        .get(&question_id)
        .unwrap_or_else(|| panic!("unknown fixture question {question_id}"))["answer_index"]
        .as_i64()
        .expect("answer_index")
}

/// Correct answers for `ids`, in the given order, each with a fast timer so
/// the speed bonus applies (15/20/30 base points).
pub fn correct_answers(ids: &[i64]) -> Value {
    json!(ids
        .iter()
        .map(|id| {
            json!({
                "question_id": id,
                "selected_index": correct_index(*id),
                "seconds_taken": 5.0,
            })
        })
        .collect::<Vec<_>>())
}

// -- Fixture-shape assertions ------------------------------------------------

pub fn assert_pack_shape(body: &Value, expected_len: usize) {
    let questions = body.as_array().expect("pack body is an array");
    assert_eq!(questions.len(), expected_len);
    for question in questions {
        let object = question.as_object().expect("pack item is an object");
        for key in [
            "id",
            "class_level",
            "subject",
            "topic",
            "sub_topic",
            "strand",
            "difficulty",
            "question",
            "options",
            "question_type",
            "image_url",
        ] {
            assert!(
                object.contains_key(key),
                "pack item missing key {key}: {question}"
            );
        }
        assert!(
            !object.contains_key("answer_index"),
            "pack leaked answer_index"
        );
        assert!(
            !object.contains_key("explanation"),
            "pack leaked explanation"
        );
        let expected_options = if question["question_type"] == "true_false" {
            2
        } else {
            4
        };
        assert_eq!(
            question["options"].as_array().unwrap().len(),
            expected_options,
            "unexpected option count for {question}"
        );
        assert!(question["difficulty"].is_string());
        assert!(question["question_type"].is_string());
    }
}

// -- DB snapshots -------------------------------------------------------------

#[derive(sqlx::FromRow, Serialize)]
struct DbUser {
    id: i64,
    nickname: String,
    full_name: Option<String>,
    email: Option<String>,
    phone: Option<String>,
    class_level: Option<String>,
    school_code: Option<String>,
    is_guest: bool,
    password_hash: Option<String>,
    is_active: bool,
    lifetime_score: Option<i64>,
    total_questions: Option<i64>,
    total_correct: Option<i64>,
    current_streak: Option<i64>,
    longest_streak: Option<i64>,
    last_played: Option<String>,
    security_question: Option<String>,
    security_answer_hash: Option<String>,
    avatar_skin: Option<String>,
    avatar_hat: Option<String>,
    avatar_accessory: Option<String>,
    avatar_gender: Option<String>,
    last_ip: Option<String>,
    last_login: Option<String>,
    age: Option<i64>,
    gender: Option<String>,
    created_at: Option<String>,
}

#[derive(sqlx::FromRow, Serialize)]
struct DbSession {
    id: i64,
    user_id: i64,
    class_level: String,
    subject: String,
    difficulty: Option<String>,
    topic: Option<String>,
    total: i64,
    correct: i64,
    score: i64,
    accuracy: f64,
    duration_seconds: Option<i64>,
    status: String,
    started_at: Option<String>,
    ended_at: Option<String>,
    school_code: Option<String>,
    is_daily: bool,
    max_streak: i64,
    challenge_code: Option<String>,
    created_at: Option<String>,
}

#[derive(sqlx::FromRow, Serialize)]
struct DbSubjectProgress {
    id: i64,
    user_id: i64,
    class_level: String,
    subject: String,
    questions_answered: i64,
    correct: i64,
}

#[derive(sqlx::FromRow, Serialize)]
struct DbTopicProgress {
    id: i64,
    user_id: i64,
    class_level: String,
    subject: String,
    topic: String,
    questions_answered: i64,
    correct: i64,
    mastery_score: f64,
    mastered: bool,
}

#[derive(sqlx::FromRow, Serialize)]
struct DbLeaderboardPeriod {
    id: i64,
    user_id: i64,
    kind: String,
    period: String,
    points: i64,
}

#[derive(sqlx::FromRow, Serialize)]
struct DbSeen {
    id: i64,
    user_id: i64,
    question_id: i64,
    seen_at: Option<String>,
}

const USER_COLUMNS: &str = "id, nickname, full_name, email, phone, class_level, school_code, \
COALESCE(is_guest, 0) AS is_guest, password_hash, COALESCE(is_active, 1) AS is_active, \
lifetime_score, total_questions, total_correct, current_streak, longest_streak, \
CAST(last_played AS TEXT) AS last_played, security_question, security_answer_hash, \
avatar_skin, avatar_hat, avatar_accessory, avatar_gender, last_ip, \
CAST(last_login AS TEXT) AS last_login, age, gender, CAST(created_at AS TEXT) AS created_at";

const SESSION_COLUMNS: &str =
    "id, user_id, class_level, subject, difficulty, topic, total, correct, \
score, accuracy, duration_seconds, status, CAST(started_at AS TEXT) AS started_at, \
CAST(ended_at AS TEXT) AS ended_at, school_code, is_daily, max_streak, challenge_code, \
CAST(created_at AS TEXT) AS created_at";

async fn fetch_user(pool: &SqlitePool, id: i64) -> Result<Option<DbUser>, sqlx::Error> {
    let mut qb: sqlx::QueryBuilder<Sqlite> = sqlx::QueryBuilder::new("SELECT ");
    qb.push(USER_COLUMNS);
    qb.push(" FROM users WHERE id = ");
    qb.push_bind(id);
    qb.build_query_as::<DbUser>().fetch_optional(pool).await
}

async fn fetch_sessions(pool: &SqlitePool, user_id: i64) -> Result<Vec<DbSession>, sqlx::Error> {
    let mut qb: sqlx::QueryBuilder<Sqlite> = sqlx::QueryBuilder::new("SELECT ");
    qb.push(SESSION_COLUMNS);
    qb.push(" FROM quiz_sessions WHERE user_id = ");
    qb.push_bind(user_id);
    qb.push(" ORDER BY id");
    qb.build_query_as::<DbSession>().fetch_all(pool).await
}

async fn fetch_subject_progress(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<DbSubjectProgress>, sqlx::Error> {
    sqlx::query_as::<_, DbSubjectProgress>(
        "SELECT id, user_id, class_level, subject, questions_answered, correct \
         FROM subject_progress WHERE user_id = ?1 ORDER BY id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

async fn fetch_topic_progress(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<DbTopicProgress>, sqlx::Error> {
    sqlx::query_as::<_, DbTopicProgress>(
        "SELECT id, user_id, class_level, subject, topic, questions_answered, correct, \
         mastery_score, mastered FROM topic_progress WHERE user_id = ?1 ORDER BY id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

async fn fetch_periods(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Vec<DbLeaderboardPeriod>, sqlx::Error> {
    sqlx::query_as::<_, DbLeaderboardPeriod>(
        "SELECT id, user_id, kind, period, points FROM leaderboard_periods \
         WHERE user_id = ?1 ORDER BY id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

async fn fetch_seen(pool: &SqlitePool, user_id: i64) -> Result<Vec<DbSeen>, sqlx::Error> {
    sqlx::query_as::<_, DbSeen>(
        "SELECT id, user_id, question_id, CAST(seen_at AS TEXT) AS seen_at \
         FROM user_question_seen WHERE user_id = ?1 ORDER BY id",
    )
    .bind(user_id)
    .fetch_all(pool)
    .await
}

impl Env {
    pub async fn snapshot_user(&self, user_id: i64) -> Value {
        let user = fetch_user(&self.pool, user_id)
            .await
            .expect("fetch user")
            .expect("user exists");
        let sessions = fetch_sessions(&self.pool, user_id).await.expect("sessions");
        let subjects = fetch_subject_progress(&self.pool, user_id)
            .await
            .expect("subject progress");
        let topics = fetch_topic_progress(&self.pool, user_id)
            .await
            .expect("topic progress");
        let periods = fetch_periods(&self.pool, user_id).await.expect("periods");
        let seen = fetch_seen(&self.pool, user_id).await.expect("seen");
        json!({
            "user": user,
            "quiz_sessions": sessions,
            "subject_progress": subjects,
            "topic_progress": topics,
            "leaderboard_periods": periods,
            "user_question_seen": seen,
        })
    }

    pub async fn sessions_for(&self, user_id: i64) -> Vec<Value> {
        fetch_sessions(&self.pool, user_id)
            .await
            .expect("sessions")
            .into_iter()
            .map(|row| serde_json::to_value(row).expect("serialize session"))
            .collect()
    }

    pub async fn seen_ids(&self, user_id: i64) -> Vec<i64> {
        fetch_seen(&self.pool, user_id)
            .await
            .expect("seen")
            .into_iter()
            .map(|row| row.question_id)
            .collect()
    }

    pub async fn sessions_count(&self) -> i64 {
        sqlx::query_scalar("SELECT COUNT(*) FROM quiz_sessions")
            .fetch_one(&self.pool)
            .await
            .expect("session count")
    }

    pub async fn seen_count(&self) -> i64 {
        sqlx::query_scalar("SELECT COUNT(*) FROM user_question_seen")
            .fetch_one(&self.pool)
            .await
            .expect("seen count")
    }
}

// -- Normalization ------------------------------------------------------------

fn looks_like_timestamp(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() < 19 {
        return false;
    }
    bytes[4] == b'-'
        && bytes[7] == b'-'
        && (bytes[10] == b'T' || bytes[10] == b' ')
        && bytes[13] == b':'
        && bytes[16] == b':'
        && value
            .chars()
            .all(|c| c.is_ascii_digit() || matches!(c, '-' | 'T' | ' ' | ':' | '.'))
}

fn normalize_value(value: &mut Value) {
    match value {
        Value::String(text) => {
            if looks_like_timestamp(text) {
                *text = "<ts>".to_string();
            } else if text.starts_with("$2b$")
                || text.starts_with("$2a$")
                || text.starts_with("$2y$")
            {
                *text = "<hash>".to_string();
            }
        }
        Value::Array(items) => {
            for item in items {
                normalize_value(item);
            }
        }
        Value::Object(object) => {
            for item in object.values_mut() {
                normalize_value(item);
            }
        }
        _ => {}
    }
}

fn normalize_ids(value: &mut Value) {
    match value {
        Value::Object(object) => {
            if let Some(id) = object.get_mut("id") {
                *id = Value::String("<id>".to_string());
            }
            for item in object.values_mut() {
                normalize_ids(item);
            }
        }
        Value::Array(items) => {
            for item in items {
                normalize_ids(item);
            }
        }
        _ => {}
    }
}

pub fn assert_fixture_snapshot(actual: &Value, fixture: &Value) {
    let mut actual = actual.clone();
    let mut expected = fixture.clone();
    // These single-submit snapshots were recorded in December 2026. Check
    // the exact calendar keys for this submission, keeping the fixture's
    // period kinds, points, row counts and user IDs intact.
    let (year, month, day) = actual["quiz_sessions"][0]["ended_at"]
        .as_str()
        .and_then(parse_date)
        .expect("completed quiz date");
    let (iso_year, week) = iso_week(year, month, day);
    for row in expected["leaderboard_periods"].as_array_mut().unwrap() {
        row["period"] = match row["kind"].as_str() {
            Some("weekly") => json!(format!("{iso_year}-W{week:02}")),
            Some("monthly") => json!(format!("{year}-{month:02}")),
            _ => panic!("unexpected leaderboard period kind"),
        };
    }
    normalize_value(&mut actual);
    normalize_value(&mut expected);
    // Isolated harness databases auto-increment from 1, while the fixture
    // snapshots were captured from a shared database; ids are not contract.
    normalize_ids(&mut actual);
    normalize_ids(&mut expected);
    // The ORM defaults users.created_at at insert time; a direct harness insert
    // may leave it NULL, which is not observable through the API.
    if let Some(user) = actual.get_mut("user").and_then(Value::as_object_mut) {
        if user.get("created_at").map(Value::is_null).unwrap_or(false) {
            user.insert("created_at".into(), Value::String("<ts>".into()));
        }
    }
    assert_eq!(
        actual, expected,
        "DB snapshot mismatch\nactual:   {}\nexpected: {}",
        actual, expected
    );
}

// -- Seeding ------------------------------------------------------------------

/// Full question objects as they appear in the captured pack fixtures. The
/// manifest deliberately stores only the grading metadata (no `question`,
/// `strand`, `sub_topic` or `image_url`), while the pack snapshots carry the
/// public question objects; ids 4-9 are covered by those snapshots. The
/// manifest-only Science ids (10-12) fall back to a deterministic placeholder
/// stem because no captured pack contains them and no oracle text exists.
fn pack_question_corpus() -> HashMap<i64, Value> {
    let mut corpus = HashMap::new();
    for name in [
        "pack_anonymous_parity",
        "pack_mixed",
        "pack_difficulty_easy",
        "pack_sub_topic",
        "pack_exclude_ids",
        "pack_daily",
        "pack_guest",
        "pack_user",
        "pack_user_recycle",
    ] {
        let fixture = load_fixture(&format!("{name}.json"));
        if let Some(items) = fixture.get("body").and_then(Value::as_array) {
            for item in items {
                if let Some(id) = item.get("id").and_then(Value::as_i64) {
                    corpus.insert(id, item.clone());
                }
            }
        }
    }
    corpus
}

async fn seed_questions(pool: &SqlitePool) {
    let corpus = pack_question_corpus();
    for question in quiz_fixtures::questions_by_key() {
        let id = question["id"].as_i64().expect("question id");
        // Merge the manifest's grading fields with the pack snapshots' public
        // fields (the pack output omits answer_index/explanation).
        let mut full = question.clone();
        if let Some(corpus_item) = corpus.get(&id) {
            if let Some(object) = full.as_object_mut() {
                for key in ["question", "strand", "sub_topic", "image_url"] {
                    if let Some(value) = corpus_item.get(key) {
                        object.insert(key.to_string(), value.clone());
                    }
                }
            }
        }
        let options = full["options"]
            .as_array()
            .expect("options array")
            .iter()
            .map(|option| option.as_str().expect("option string").to_string())
            .collect::<Vec<_>>();
        let option_a = options.first().cloned().unwrap_or_default();
        let option_b = options.get(1).cloned().unwrap_or_default();
        let option_c = options.get(2).cloned().unwrap_or_default();
        let option_d = options.get(3).cloned().unwrap_or_default();
        let question_text = match full.get("question").and_then(Value::as_str) {
            Some(text) => text.to_string(),
            // No captured pack contains ids 10-12; the manifest has no stem.
            None => format!("Science question {id}"),
        };
        let strand = full
            .get("strand")
            .and_then(Value::as_str)
            .unwrap_or(if full["subject"] == "Science" {
                "Forces and energy"
            } else {
                "Number"
            })
            .to_string();
        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 1, 0, 0)",
        )
        .bind(id)
        .bind(full["class_level"].as_str().unwrap())
        .bind(full["subject"].as_str().unwrap())
        .bind(full["topic"].as_str().unwrap())
        .bind(full.get("sub_topic").and_then(Value::as_str))
        .bind(strand)
        .bind(full["difficulty"].as_str().unwrap())
        .bind(question_text)
        .bind(option_a)
        .bind(option_b)
        .bind(option_c)
        .bind(option_d)
        .bind(full["answer_index"].as_i64().unwrap())
        .bind(full["explanation"].as_str().unwrap())
        .bind(full["question_type"].as_str().unwrap())
        .bind(Option::<String>::None)
        .execute(pool)
        .await
        .expect("insert fixture question");
    }
}

// -- Scenarios -----------------------------------------------------------------

pub async fn scenario_pack_filters(env: &Env) {
    // pack_anonymous_parity: anonymous pack, no headers, no answer key.
    let (status, headers, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mixed", "count": 4}),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 4);
    assert!(header_lower(&headers, "x-session-id").is_none());
    assert!(header_lower(&headers, "x-question-ids").is_none());
    assert_pack_shape(&body, 4);
    assert!(body.as_array().unwrap().iter().all(|question| {
        let id = question["id"].as_i64().unwrap();
        (4..=12).contains(&id) && question["class_level"] == "B9"
    }));

    // pack_mixed: subject Mixed, four questions from the whole B9 pool.
    let (status, _, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mixed", "count": 4}),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 4);
    assert_pack_shape(&body, 4);

    // pack_difficulty_easy: only Easy questions.
    let (_, _, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mixed", "difficulty": "Easy", "count": 3}),
            None,
        )
        .await;
    assert_eq!(body.as_array().unwrap().len(), 3);
    assert!(body
        .as_array()
        .unwrap()
        .iter()
        .all(|q| q["difficulty"] == "Easy"));

    // pack_sub_topic: only q4 has sub_topic "Arithmetic".
    let (_, _, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "sub_topic": "Arithmetic", "count": 1}),
            None,
        )
        .await;
    assert_eq!(ids_of(&body), vec![4]);

    // pack_exclude_ids: exclude q4 from ParityProbe -> the other four.
    let (_, _, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "exclude_ids": [4], "count": 4}),
            None,
        )
        .await;
    let mut ids = ids_of(&body);
    ids.sort_unstable();
    assert_eq!(ids, vec![5, 6, 7, 9]);

    // pack_empty_404: French has no seeded questions.
    let (status, _, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "French", "count": 5}),
            None,
        )
        .await;
    assert_eq!(status, 404);
    assert_eq!(body["detail"], "No questions found for this selection");

    // Daily packs: stable for the date/selection, filter-aware, and independent
    // of seen history (verified in the headers scenario with an authenticated user).
    let daily = json!({"class_level": "B9", "subject": "Mixed", "count": 3, "daily": true});
    let (_, _, first) = env.pack(daily.clone(), None).await;
    let (_, _, second) = env.pack(daily.clone(), None).await;
    assert_eq!(first, second, "daily pack must be stable for the UTC date");
    assert_eq!(first.as_array().unwrap().len(), 3);
    assert!(first
        .as_array()
        .unwrap()
        .iter()
        .all(|q| (4..=12).contains(&q["id"].as_i64().unwrap())));

    let daily_easy = json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 2, "difficulty": "Easy", "daily": true});
    let (_, _, body) = env.pack(daily_easy, None).await;
    assert_eq!(body.as_array().unwrap().len(), 2);
    assert!(body
        .as_array()
        .unwrap()
        .iter()
        .all(|q| q["difficulty"] == "Easy"));
}

pub async fn scenario_pack_headers(env: &Env) {
    let guest_token = env.guest("HeaderGuest").await;

    // pack_guest: authenticated packs open an active session and send both
    // headers; X-Question-Ids is the ascending id list.
    let (status, headers, body) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4}),
            Some(&guest_token),
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 4);
    assert_pack_shape(&body, 4);
    assert_eq!(header_lower(&headers, "x-session-id").as_deref(), Some("1"));
    let header_ids = parse_id_header(&headers, "x-question-ids");
    let mut body_ids = ids_of(&body);
    body_ids.sort_unstable();
    assert_eq!(
        header_ids, body_ids,
        "X-Question-Ids must equal the ascending body ids"
    );

    let sessions = env.sessions_for(1).await;
    assert_eq!(sessions.len(), 1);
    assert_eq!(sessions[0]["status"], "active");
    assert_eq!(sessions[0]["total"], 0);
    assert_eq!(sessions[0]["score"], 0);

    // pack_user: a registered user gets a fresh session and unseen questions.
    let user_token = env.register("HeaderUser", "password123").await;
    let (status, headers, body) = env
        .pack(
            json!({
                "class_level": "B9",
                "subject": "Mathematics",
                "topic": "ParityProbe",
                "count": 4,
                // Force the fixture's first-pack set: q9 plus three others,
                // leaving q6 unseen so the recycle has exactly one unseen.
                "exclude_ids": [6],
            }),
            Some(&user_token),
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 4);
    assert_pack_shape(&body, 4);
    assert_eq!(header_lower(&headers, "x-session-id").as_deref(), Some("2"));
    let user_ids = ids_of(&body);
    assert!(
        user_ids.iter().all(|id| [4, 5, 6, 7, 9].contains(id)),
        "pack left the ParityProbe pool: {user_ids:?}"
    );
    assert!(env.seen_ids(2).await.is_empty(), "pack must not mark seen");

    // Submit in the actual issued order; the server now binds that order to
    // the attempt. The next pack must include unseen q6 and three recycled.
    let submit_order = user_ids.clone();
    let answers = correct_answers(&submit_order);
    let (status, _, body) = env
        .submit(
            json!({
                "attempt_id": header_lower(&headers, "x-quiz-attempt-id").unwrap(),
                "class_level": "B9",
                "subject": "Mathematics",
                "topic": "ParityProbe",
                "question_ids": submit_order,
                "answers": answers,
                "duration_seconds": 20,
            }),
            Some(&user_token),
        )
        .await;
    assert_eq!(status, 200, "submit failed: {body}");
    assert_eq!(body["correct"], 4);

    let (status, headers, recycle) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4}),
            Some(&user_token),
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(recycle.as_array().unwrap().len(), 4);
    assert_eq!(header_lower(&headers, "x-session-id").as_deref(), Some("3"));
    let recycle_ids = ids_of(&recycle);
    assert!(
        recycle_ids.contains(&6),
        "recycle should include unseen q6: {recycle_ids:?}"
    );
    let recycled = recycle_ids
        .iter()
        .filter(|id| user_ids.contains(id))
        .count();
    assert_eq!(
        recycled, 3,
        "recycle should top up with three recycled questions: {recycle_ids:?}"
    );
    let header_ids = parse_id_header(&headers, "x-question-ids");
    let mut sorted_body = recycle_ids.clone();
    sorted_body.sort_unstable();
    assert_eq!(header_ids, sorted_body);

    // Daily packs ignore seen history: the same filters/date give the same ids
    // for the user who just answered four and for a fresh anonymous caller.
    let daily = json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4, "daily": true});
    let (_, _, user_daily) = env.pack(daily.clone(), Some(&user_token)).await;
    let (_, _, anon_daily) = env.pack(daily, None).await;
    let mut user_daily_ids = ids_of(&user_daily);
    let mut anon_daily_ids = ids_of(&anon_daily);
    user_daily_ids.sort_unstable();
    anon_daily_ids.sort_unstable();
    assert_eq!(user_daily_ids, anon_daily_ids);
}

fn parse_id_header(headers: &HeaderMap, name: &str) -> Vec<i64> {
    header_lower(headers, name)
        .expect("missing header")
        .split(", ")
        .map(|part| part.parse().expect("numeric header id"))
        .collect()
}

/// These historical Python scoring vectors assume a fixed question order,
/// whereas /pack shuffles. Pin only the disposable fixture's issued snapshot
/// order before replaying a vector; assert the set and content are unchanged.
/// No production fallback accepts unbound submissions. The independent
/// gameplay_integrity suite tests unmodified HTTP pack -> submit behavior and
/// rejects reordered answers. This helper is solely a scoring-fixture setup.
async fn pin_scoring_fixture_order(env: &Env, headers: &HeaderMap, ids: &[i64]) -> String {
    let attempt = header_lower(headers, "x-quiz-attempt-id").expect("attempt header");
    let raw: String = sqlx::query_scalar(
        "SELECT questions_json FROM quiz_attempts WHERE attempt_id=?1 AND completed_at IS NULL",
    )
    .bind(&attempt)
    .fetch_one(&env.pool)
    .await
    .expect("pending fixture attempt");
    let rows: Vec<Value> = serde_json::from_str(&raw).expect("snapshot");
    let mut by_id: HashMap<i64, Value> = rows
        .into_iter()
        .map(|row| (row["id"].as_i64().unwrap(), row))
        .collect();
    assert_eq!(by_id.len(), ids.len());
    let ordered: Vec<Value> = ids
        .iter()
        .map(|id| by_id.remove(id).expect("same fixture question set"))
        .collect();
    assert!(by_id.is_empty());
    sqlx::query(
        "UPDATE quiz_attempts SET questions_json=?1 WHERE attempt_id=?2 AND completed_at IS NULL",
    )
    .bind(serde_json::to_string(&ordered).unwrap())
    .bind(&attempt)
    .execute(&env.pool)
    .await
    .expect("pin fixture order");
    attempt
}

pub async fn scenario_submit_guest(env: &Env) {
    let token = env.guest("FixtureGuest").await;

    // Force the fixture pack set {4,5,7,9} (ParityProbe minus q6); the pack
    // body order is random, but the header and set match pack_guest.json.
    let (status, headers, pack) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4, "exclude_ids": [6]}),
            Some(&token),
        )
        .await;
    assert_eq!(status, 200);
    let mut pack_ids = ids_of(&pack);
    pack_ids.sort_unstable();
    assert_eq!(pack_ids, vec![4, 5, 7, 9]);
    assert_eq!(header_lower(&headers, "x-session-id").as_deref(), Some("1"));
    assert_eq!(
        header_lower(&headers, "x-question-ids").as_deref(),
        Some("4, 5, 7, 9")
    );

    // Replay the fixture submission order [9,7,4,5] with the fixture answers.
    let attempt = pin_scoring_fixture_order(env, &headers, &[9, 7, 4, 5]).await;
    let submit = json!({
        "attempt_id": attempt,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": [9, 7, 4, 5],
        "answers": [
            {"question_id": 9, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 7, "selected_index": 3, "seconds_taken": 5.0},
            {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 5, "selected_index": 2, "seconds_taken": 5.0}
        ],
        "duration_seconds": 20
    });
    let (status, _, body) = env.submit(submit, Some(&token)).await;
    assert_eq!(status, 200);
    assert_eq!(body, load_fixture("submit_guest.json")["body"]);

    assert_fixture_snapshot(&env.snapshot_user(1).await, &load_fixture("db_guest.json"));
}

pub async fn scenario_submit_user(env: &Env) {
    // Give guest user 1 a session so the registered user's pack session is 2,
    // mirroring the captured DB (db_user.json contains user 2 / session 2).
    let guest_token = env.guest("FixtureGuest").await;
    let (_, _, _) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 2}),
            Some(&guest_token),
        )
        .await;

    let token = env.register("FixtureUser", "password123").await;
    let (status, headers, pack) = env
        .pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4, "exclude_ids": [9]}),
            Some(&token),
        )
        .await;
    assert_eq!(status, 200);
    let mut pack_ids = ids_of(&pack);
    pack_ids.sort_unstable();
    assert_eq!(pack_ids, vec![4, 5, 6, 7]);
    assert_eq!(header_lower(&headers, "x-session-id").as_deref(), Some("2"));
    assert_eq!(
        header_lower(&headers, "x-question-ids").as_deref(),
        Some("4, 5, 6, 7")
    );

    // Replay the fixture submission order [5,6,4,7].
    let attempt = pin_scoring_fixture_order(env, &headers, &[5, 6, 4, 7]).await;
    let submit = json!({
        "attempt_id": attempt,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": [5, 6, 4, 7],
        "answers": [
            {"question_id": 5, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 6, "selected_index": 3, "seconds_taken": 5.0},
            {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 7, "selected_index": 3, "seconds_taken": 5.0}
        ],
        "duration_seconds": 20
    });
    let (status, _, body) = env.submit(submit, Some(&token)).await;
    assert_eq!(status, 200);
    assert_eq!(body, load_fixture("submit_user.json")["body"]);

    assert_fixture_snapshot(&env.snapshot_user(2).await, &load_fixture("db_user.json"));
}

pub async fn scenario_submit_missing(env: &Env) {
    let token = env.guest("FixtureGuest2").await;
    let (status,headers,_) = env.pack(json!({"class_level":"B9","subject":"Mathematics","topic":"ParityProbe","count":1,"exclude_ids":[5,6,7,9]}),Some(&token)).await;
    assert_eq!(status, 200);
    let submit = json!({
        "attempt_id":header_lower(&headers,"x-quiz-attempt-id").unwrap(),
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": [4, 999],
        "answers": [
            {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 999, "selected_index": 0, "seconds_taken": 5.0}
        ],
        "duration_seconds": 20
    });
    let (status, _, body) = env.submit(submit, Some(&token)).await;
    // Intentional security divergence from the old Python oracle: a caller
    // cannot append a nonexistent ID to an issued pack and get any credit.
    assert_eq!(status, 400, "{body}");
    assert_eq!(env.sessions_for(1).await[0]["status"], "active");
    assert!(env.seen_ids(1).await.is_empty());
    let answered: i64 = sqlx::query_scalar("SELECT SUM(times_answered) FROM questions")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(answered, 0);
}

pub async fn scenario_submit_anonymous(env: &Env) {
    let (status,headers,_) = env.pack(json!({"class_level":"B9","subject":"Mathematics","topic":"ParityProbe","count":3,"exclude_ids":[5,9]}),None).await;
    assert_eq!(status, 200);
    let attempt = pin_scoring_fixture_order(env, &headers, &[4, 6, 7]).await;
    let submit = json!({
        "attempt_id":attempt,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": [4, 6, 7],
        "answers": [
            {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
            {"question_id": 6, "selected_index": 3, "seconds_taken": 5.0},
            {"question_id": 7, "selected_index": 2, "seconds_taken": 5.0}
        ],
        "duration_seconds": 20
    });
    let (status, _, body) = env.submit(submit, None).await;
    assert_eq!(status, 200);
    assert_eq!(body, load_fixture("submit_anonymous.json")["body"]);
    assert_eq!(
        env.sessions_count().await,
        0,
        "anonymous submit must not open a session"
    );
    assert_eq!(
        env.seen_count().await,
        0,
        "anonymous submit must not write seen rows"
    );
}

pub async fn scenario_guards_and_check(env: &Env) {
    let base = json!({
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "duration_seconds": 10
    });

    // Duplicate ids.
    let mut duplicate_ids = base.clone();
    duplicate_ids["question_ids"] = json!([4, 4]);
    duplicate_ids["answers"] = json!([
        {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
        {"question_id": 4, "selected_index": 2, "seconds_taken": 5.0}
    ]);
    let (status, _, body) = env.submit(duplicate_ids, None).await;
    assert_eq!(status, 400);
    assert_eq!(body, load_fixture("submit_duplicate_ids.json")["body"]);

    // Duplicate answers (same question twice).
    let mut duplicate_answers = base.clone();
    duplicate_answers["question_ids"] = json!([4, 4]);
    duplicate_answers["answers"] = json!([
        {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
        {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0}
    ]);
    let (status, _, body) = env.submit(duplicate_answers, None).await;
    assert_eq!(status, 400);
    assert_eq!(body, load_fixture("submit_duplicate_answers.json")["body"]);

    // Mismatched id sets.
    let mut mismatch = base.clone();
    mismatch["question_ids"] = json!([4, 5]);
    mismatch["answers"] = json!([
        {"question_id": 4, "selected_index": 1, "seconds_taken": 5.0},
        {"question_id": 6, "selected_index": 3, "seconds_taken": 5.0}
    ]);
    let (status, _, body) = env.submit(mismatch, None).await;
    assert_eq!(status, 400);
    assert_eq!(body, load_fixture("submit_mismatch.json")["body"]);

    // /quiz/check 200/200/404.
    let (status, _, body) = env
        .check(json!({"question_id": 4, "selected_index": 1}), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body, load_fixture("check_correct.json")["body"]);

    let (status, _, body) = env
        .check(json!({"question_id": 4, "selected_index": 0}), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body, load_fixture("check_wrong.json")["body"]);

    let (status, _, body) = env
        .check(json!({"question_id": 999, "selected_index": 0}), None)
        .await;
    assert_eq!(status, 404);
    assert_eq!(body, load_fixture("check_missing_404.json")["body"]);

    assert_eq!(
        env.sessions_count().await,
        0,
        "guards/check must not write sessions"
    );
}

// -- Offline practice (/quiz/offline-pack) -----------------------------------

/// The offline body as an id-keyed map: pack order is random in Python and Rust,
/// so parity compares the set of items (all fields, including the answer key).
#[allow(dead_code)] // exercised by the offline scenario in the live binary
fn offline_map(body: &Value) -> HashMap<i64, Value> {
    body.as_array()
        .expect("offline pack body is an array")
        .iter()
        .map(|item| {
            let id = item["id"].as_i64().expect("offline item missing id");
            (id, item.clone())
        })
        .collect()
}

#[allow(dead_code)] // exercised by the offline scenario in the live binary
fn assert_offline_matches_fixture(body: &Value, fixture: &str) {
    let expected = load_fixture(fixture);
    assert_eq!(expected["status"], 200, "{fixture} must be a 200 fixture");
    let expected_map = offline_map(&expected["body"]);
    let actual_map = offline_map(body);
    assert_eq!(
        actual_map.len(),
        expected_map.len(),
        "offline pack item count diverges from {fixture}\nactual:   {body}\nexpected: {}",
        expected["body"]
    );
    for (id, expected_item) in &expected_map {
        let actual = actual_map
            .get(id)
            .unwrap_or_else(|| panic!("offline pack is missing id {id}; actual: {body}"));
        assert_eq!(
            actual, expected_item,
            "offline item {id} diverges from the Python oracle in {fixture}"
        );
    }
    // The key is present on every item, as a non-null integer/string.
    for item in body.as_array().expect("offline body is an array") {
        assert!(
            item.get("answer_index").and_then(Value::as_i64).is_some(),
            "offline item lacks an answer_index: {item}"
        );
        assert!(
            item.get("explanation")
                .map(|value| !value.is_null())
                .unwrap_or(false),
            "offline item lacks a string explanation: {item}"
        );
    }
}

#[allow(dead_code)] // used by the live parity test binary
pub async fn scenario_offline_pack(env: &Env) {
    // Anonymous, forced set {4,5,7,9}: the pool is exactly those four, so the
    // body is order-independent; compared field-for-field with the oracle.
    let selection = json!({
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "count": 4,
        "exclude_ids": [6],
    });
    let (status, headers, body) = env.offline_pack(selection.clone(), None).await;
    assert_eq!(status, 200, "offline pack failed: {body}");
    assert!(
        header_lower(&headers, "x-session-id").is_none(),
        "offline pack must not open a session"
    );
    assert_offline_matches_fixture(&body, "offline_pack_parity_probe.json");

    // The public pack for the same selection must still hide the key.
    let (_, _, pack) = env.pack(selection, None).await;
    assert_pack_shape(&pack, 4);

    // Daily challenge packs are refused with the exact Python 400 detail.
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 4, "daily": true}),
            None,
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(body, load_fixture("offline_daily_400.json")["body"]);

    // Empty selections are 404 with the same detail as /quiz/pack.
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "French", "count": 5}),
            None,
        )
        .await;
    assert_eq!(status, 404);
    assert_eq!(body, load_fixture("offline_empty_404.json")["body"]);

    // Anonymous downloads write nothing at all.
    assert_eq!(
        env.sessions_count().await,
        0,
        "offline pack must not create a session"
    );
    assert_eq!(env.seen_count().await, 0, "offline pack must not mark seen");

    // count above the pool returns the whole pool (min(count, len)), with keys.
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 20}),
            None,
        )
        .await;
    assert_eq!(status, 200, "oversize offline pack failed: {body}");
    let mut ids = ids_of(&body);
    ids.sort_unstable();
    assert_eq!(ids, vec![4, 5, 6, 7, 9]);

    // Offline packs may request up to 36 questions (the library pack size);
    // beyond that the request is rejected like other invalid pack counts.
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 36}),
            None,
        )
        .await;
    assert_eq!(status, 200, "36-question offline pack failed: {body}");
    assert_eq!(ids_of(&body).len(), 5);

    let (status, _, _) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 37}),
            None,
        )
        .await;
    assert_eq!(
        status, 422,
        "offline pack above 36 questions must be rejected"
    );

    // sub_topic filter is applied to the offline pool too.
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "sub_topic": "Arithmetic", "count": 5}),
            None,
        )
        .await;
    assert_eq!(status, 200, "sub_topic offline pack failed: {body}");
    assert_eq!(ids_of(&body), vec![4]);
    assert_eq!(body[0]["answer_index"], 1);
    assert_eq!(body[0]["explanation"], "Two plus three is five.");

    // Authenticated: the caller's seen history drives the selection (unseen
    // preferred, seen recycled), but the download still writes nothing.
    let token = env.register("OfflineUser", "password123").await;
    let user_id = env.user_id("OfflineUser").await;
    env.seed_seen(user_id, &[4, 5]).await;

    let before = env.snapshot_user(user_id).await;
    let (status, headers, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 5}),
            Some(&token),
        )
        .await;
    assert_eq!(status, 200, "authenticated offline pack failed: {body}");
    assert!(
        header_lower(&headers, "x-session-id").is_none(),
        "offline pack must not return X-Session-Id"
    );
    // Seen 4,5 + unseen 6,7,9 => all five come back, key included.
    assert_offline_matches_fixture(&body, "offline_user_seen.json");
    let after = env.snapshot_user(user_id).await;
    assert_eq!(
        before, after,
        "offline download must not write sessions/progress/seen rows"
    );
    assert_eq!(
        env.sessions_count().await,
        0,
        "offline pack must not create a session"
    );

    // text_only (low-data downloads) excludes questions whose stem needs a
    // diagram; a normal download still returns them.
    sqlx::query("UPDATE questions SET image_url = '/media/questions/parity.svg' WHERE id = 9")
        .execute(&env.pool)
        .await
        .expect("give one pool question a diagram");
    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 36, "text_only": true}),
            None,
        )
        .await;
    assert_eq!(status, 200, "text-only offline pack failed: {body}");
    let mut ids = ids_of(&body);
    ids.sort_unstable();
    assert_eq!(ids, vec![4, 5, 6, 7]);

    let (status, _, body) = env
        .offline_pack(
            json!({"class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe", "count": 36}),
            None,
        )
        .await;
    assert_eq!(status, 200, "full offline pack failed: {body}");
    assert!(
        ids_of(&body).contains(&9),
        "normal packs keep diagram questions"
    );
}

// -- Fixtures -------------------------------------------------------------------

/// Seed the Python-generated progress fixture (user 1, subject/topic rows,
/// leaderboard periods and quiz sessions) and return a token for that user.
///
/// The fixture's current week/month rows are re-labelled with the *test's*
/// current period so the payload stays correct across week/month rollovers;
/// older rows keep their labels and must not contribute.
#[allow(dead_code)] // used by the live parity test binary
pub async fn seed_progress_fixture(env: &Env, golden: &Value) -> String {
    let seed = &golden["seed"];
    let user = &seed["user"];
    sqlx::query(
        "INSERT INTO users \
         (id, nickname, class_level, is_guest, is_active, lifetime_score, \
          total_questions, total_correct, current_streak, longest_streak, \
          last_played, avatar_skin, avatar_hat, avatar_accessory, avatar_gender) \
         VALUES (?1, ?2, ?3, 0, 1, ?4, ?5, ?6, ?7, ?8, ?9, 'warm', 'none', 'none', 'male')",
    )
    .bind(user["id"].as_i64().expect("user id"))
    .bind(user["nickname"].as_str().expect("nickname"))
    .bind(user["class_level"].as_str().expect("class_level"))
    .bind(user["lifetime_score"].as_i64().expect("lifetime_score"))
    .bind(user["total_questions"].as_i64().expect("total_questions"))
    .bind(user["total_correct"].as_i64().expect("total_correct"))
    .bind(user["current_streak"].as_i64().expect("current_streak"))
    .bind(user["longest_streak"].as_i64().expect("longest_streak"))
    .bind(user["last_played"].as_str().expect("last_played"))
    .execute(&env.pool)
    .await
    .expect("seed user");

    for subject in seed["subjects"].as_array().expect("subjects") {
        sqlx::query(
            "INSERT INTO subject_progress \
             (user_id, class_level, subject, questions_answered, correct) \
             VALUES (1, ?1, ?2, ?3, ?4)",
        )
        .bind(subject["class_level"].as_str().expect("class_level"))
        .bind(subject["subject"].as_str().expect("subject"))
        .bind(subject["questions_answered"].as_i64().expect("answered"))
        .bind(subject["correct"].as_i64().expect("correct"))
        .execute(&env.pool)
        .await
        .expect("seed subject");
    }

    for topic in seed["topics"].as_array().expect("topics") {
        sqlx::query(
            "INSERT INTO topic_progress \
             (user_id, class_level, subject, topic, questions_answered, correct, \
              mastery_score, mastered) \
             VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .bind(topic["class_level"].as_str().expect("class_level"))
        .bind(topic["subject"].as_str().expect("subject"))
        .bind(topic["topic"].as_str().expect("topic"))
        .bind(topic["questions_answered"].as_i64().expect("answered"))
        .bind(topic["correct"].as_i64().expect("correct"))
        .bind(topic["mastery_score"].as_f64().expect("mastery_score"))
        .bind(topic["mastered"].as_bool().expect("mastered"))
        .execute(&env.pool)
        .await
        .expect("seed topic");
    }

    for period in seed["periods"].as_array().expect("periods") {
        let kind = period["kind"].as_str().expect("kind");
        let label: String = if period["current"].as_bool().expect("current") {
            if kind == "weekly" {
                week_period()
            } else {
                month_period()
            }
        } else {
            period["period"].as_str().expect("period").to_string()
        };
        sqlx::query(
            "INSERT INTO leaderboard_periods (user_id, kind, period, points) \
             VALUES (1, ?1, ?2, ?3)",
        )
        .bind(kind)
        .bind(label)
        .bind(period["points"].as_i64().expect("points"))
        .execute(&env.pool)
        .await
        .expect("seed period");
    }

    for session in seed["sessions"].as_array().expect("sessions") {
        sqlx::query(
            "INSERT INTO quiz_sessions \
             (user_id, class_level, subject, difficulty, topic, total, correct, score, accuracy, \
              status, started_at, created_at, max_streak, is_daily) \
             VALUES (1, ?1, ?2, NULL, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10, ?11)",
        )
        .bind(session["class_level"].as_str().expect("class_level"))
        .bind(session["subject"].as_str().expect("subject"))
        .bind(session["topic"].as_str().expect("topic"))
        .bind(session["total"].as_i64().expect("total"))
        .bind(session["correct"].as_i64().expect("correct"))
        .bind(session["score"].as_i64().expect("score"))
        .bind(session["accuracy"].as_f64().expect("accuracy"))
        .bind(session["status"].as_str().expect("status"))
        .bind(session["created_at"].as_str().expect("created_at"))
        .bind(session["max_streak"].as_i64().expect("max_streak"))
        .bind(session["is_daily"].as_bool().expect("is_daily"))
        .execute(&env.pool)
        .await
        .expect("seed session");
    }

    env.token_for(1, false)
}

pub fn load_fixture(name: &str) -> Value {
    quiz_fixtures::load(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn fixture_manifest_has_nine_questions() {
        assert_eq!(quiz_fixtures::questions_by_key().len(), 9);
        assert_eq!(correct_index(4), 1);
        assert_eq!(correct_index(12), 1);
    }
}
