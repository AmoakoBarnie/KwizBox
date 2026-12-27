//! Phase 8 live parity: `/curriculum/manifest` and `/curriculum/topics`.
//!
//! The topics fixture (`tests/fixtures/curriculum/topics_golden.json`, produced
//! by `tests/fixtures/generate_curriculum_golden.py`) carries the question rows
//! plus the exact JSON the Python `/curriculum/topics` route returns for each
//! query (`backend/src/routes/curriculum.py:get_topics`). The app is built on a
//! temp migrated SQLite DB seeded with only those rows, so the "all" case is
//! not polluted by the quiz fixtures.
//!
//! The manifest endpoint is compared with the served artifact, and the Python
//! route's missing/invalid-file branches are exercised through
//! `curriculum::manifest_response` (absent -> `{"subjects": []}`, unreadable
//! or invalid JSON -> 500 `{"detail": "Failed to load manifest: ..."}`).

use axum::{
    body::Body,
    http::{HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app, config::Config, database, rate_limit::RateLimiter, routes::curriculum, schema,
    state::AppState,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::Arc;
use tower::ServiceExt;

struct Env {
    router: Router,
    pool: SqlitePool,
    _dir: tempfile::TempDir,
}

impl Env {
    async fn new() -> Self {
        let _ = tracing_subscriber::fmt().with_test_writer().try_init();
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("curriculum.db");
        let pool = database::connect_path(&path, true)
            .await
            .expect("connect database");
        schema::ensure_schema(&pool).await.expect("schema");

        let config = Config {
            bind_addr: "127.0.0.1:0".parse().expect("localhost socket addr"),
            database_url: format!("sqlite://{}", path.display()),
            jwt_secret: "curriculum-secret".to_string(),
            allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
            request_timeout_secs: 5,
            max_body_bytes: 64 * 1024,
            enforce_foreign_keys: true,
            rewards_enabled: false,
            rewards_test_user_ids: std::collections::HashSet::new(),
            access_token_ttl_secs: 3600,
            admin_token_ttl_secs: 120,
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

    async fn get(&self, uri: &str) -> (StatusCode, HeaderMap, Value) {
        let request = Request::builder()
            .uri(uri)
            .body(Body::empty())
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
            serde_json::from_slice(&bytes)
                .unwrap_or_else(|err| panic!("invalid JSON from GET {uri}: {err}"))
        };
        (status, headers, value)
    }
}

fn load_fixture() -> Value {
    let path = format!(
        "{}/tests/fixtures/curriculum/topics_golden.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let raw = std::fs::read_to_string(path).expect("read curriculum fixture");
    serde_json::from_str(&raw).expect("parse curriculum fixture")
}

fn encode(value: &str) -> String {
    let mut encoded = String::new();
    for byte in value.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(byte as char)
            }
            _ => encoded.push_str(&format!("%{byte:02X}")),
        }
    }
    encoded
}

fn case_path(case: &Value) -> String {
    let mut params = Vec::new();
    if let Some(subject) = case["subject"].as_str() {
        params.push(format!("subject={}", encode(subject)));
    }
    if let Some(class_level) = case["class_level"].as_str() {
        params.push(format!("class_level={}", encode(class_level)));
    }
    if params.is_empty() {
        "/curriculum/topics".to_string()
    } else {
        format!("/curriculum/topics?{}", params.join("&"))
    }
}

async fn seed_rows(pool: &SqlitePool, rows: &[Value]) {
    for row in rows {
        let options = row["options"].as_array().expect("row options array");
        let option = |index: usize| options[index].as_str().expect("option string").to_string();

        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 0, 0)",
        )
        .bind(row["id"].as_i64().expect("row id"))
        .bind(row["class_level"].as_str().expect("class_level"))
        .bind(row["subject"].as_str().expect("subject"))
        .bind(row["topic"].as_str().expect("topic"))
        .bind(row["sub_topic"].as_str())
        .bind(row["strand"].as_str().expect("strand"))
        .bind(row["difficulty"].as_str().expect("difficulty"))
        .bind(row["question"].as_str().expect("question"))
        .bind(option(0))
        .bind(option(1))
        .bind(option(2))
        .bind(option(3))
        .bind(row["answer_index"].as_i64().expect("answer_index"))
        .bind(row["explanation"].as_str().expect("explanation"))
        .bind(row["question_type"].as_str().expect("question_type"))
        .bind(Option::<String>::None)
        .bind(row["is_active"].as_bool().expect("is_active"))
        .execute(pool)
        .await
        .expect("insert curriculum question");
    }
}

#[tokio::test]
async fn live_topics_match_python_oracle() {
    let env = Env::new().await;
    let fixture = load_fixture();
    seed_rows(&env.pool, fixture["rows"].as_array().expect("rows")).await;

    for case in fixture["cases"].as_array().expect("cases") {
        let name = case["name"].as_str().expect("case name");
        let (status, _, body) = env.get(&case_path(case)).await;
        assert_eq!(status, 200, "{name} failed: {body}");
        assert_eq!(
            body, case["expected"],
            "case {name} diverged from the Python /curriculum/topics oracle"
        );
    }
}

#[tokio::test]
async fn empty_topics_returns_empty_object() {
    let env = Env::new().await;
    let (status, _, body) = env.get("/curriculum/topics").await;
    assert_eq!(status, 200);
    assert_eq!(body, json!({}));
}

#[tokio::test]
async fn live_manifest_matches_python_served_artifact() {
    let env = Env::new().await;
    let artifact = format!(
        "{}/../backend/curriculum/output/nacca_manifest.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let raw = std::fs::read_to_string(&artifact).expect("read manifest artifact");
    let expected: Value = serde_json::from_str(&raw).expect("parse manifest artifact");

    let (status, _, body) = env.get("/curriculum/manifest").await;
    assert_eq!(status, 200);
    assert_eq!(
        body, expected,
        "/curriculum/manifest diverged from the Python-served artifact"
    );
    assert_eq!(
        body["subjects"].as_array().expect("subjects").len(),
        13,
        "manifest should be the full NaCCA artifact, not the empty fallback"
    );
}

#[tokio::test]
async fn manifest_missing_and_invalid_match_python_branches() {
    let dir = tempfile::tempdir().expect("temp dir");

    // Python: a missing manifest path yields {"subjects": []}.
    let missing = dir.path().join("missing.json");
    let body = curriculum::manifest_response(&missing)
        .await
        .expect("missing manifest must not be an error");
    assert_eq!(*body, json!({ "subjects": [] }));

    // Python: unreadable/invalid JSON is a 500 with the detail prefix.
    let invalid = dir.path().join("invalid.json");
    std::fs::write(&invalid, "{ not json").expect("write invalid manifest");
    let (status, body) = curriculum::manifest_response(&invalid)
        .await
        .expect_err("invalid manifest must be an error");
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
    let detail = body["detail"].as_str().expect("detail");
    assert!(
        detail.starts_with("Failed to load manifest:"),
        "unexpected detail: {detail}"
    );
}
