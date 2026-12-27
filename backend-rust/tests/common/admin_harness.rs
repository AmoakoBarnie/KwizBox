//! Harness for the Phase 9 admin parity/security suites.
//!
//! Builds the Rust app on a temp SQLite DB seeded with the deterministic
//! `tests/fixtures/admin/seed.sql` (the same seed the Python oracle uses) and
//! provides raw HTTP helpers so CSV responses can be compared byte-for-byte.
//! Admin tokens are cached per username; each `Env` has a fresh rate limiter.

use axum::{
    body::Body,
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app, config::Config, database, rate_limit::RateLimiter, schema, state::AppState,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use tower::ServiceExt;

const SEED_SQL: &str = include_str!("../fixtures/admin/seed.sql");
const CREDENTIALS: &str = include_str!("../fixtures/admin/credentials.json");

pub struct AdminEnv {
    router: Router,
    pub pool: SqlitePool,
    _dir: tempfile::TempDir,
    tokens: Arc<Mutex<HashMap<String, String>>>,
    credentials: Value,
}

#[allow(dead_code)] // helper surface; each test crate uses its subset
impl AdminEnv {
    pub async fn new() -> Self {
        let _ = tracing_subscriber::fmt().with_test_writer().try_init();
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("admin.db");
        let pool = database::connect_path(&path, true)
            .await
            .expect("connect database");
        schema::ensure_schema(&pool).await.expect("schema");

        // The seed has one INSERT per statement; no fixture value contains ';'.
        // Strip SQL comments first so semicolons in comments cannot split statements.
        let cleaned_seed: String = SEED_SQL
            .lines()
            .filter(|line| !line.trim_start().starts_with("--"))
            .collect::<Vec<_>>()
            .join("\n");
        for statement in cleaned_seed.split(';') {
            let cleaned = statement.trim();
            if cleaned.is_empty() {
                continue;
            }
            sqlx::query(sqlx::AssertSqlSafe(cleaned.to_string()))
                .execute(&pool)
                .await
                .unwrap_or_else(|error| panic!("seed statement failed: {error}\n{cleaned}"));
        }

        let credentials: Value = serde_json::from_str(CREDENTIALS).expect("parse credentials");
        let url = format!("sqlite://{}", path.display());
        let config = Config {
            bind_addr: "127.0.0.1:0".parse().expect("localhost"),
            database_url: url,
            jwt_secret: "admin-test-secret".to_string(),
            allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
            request_timeout_secs: 5,
            max_body_bytes: 64 * 1024,
            enforce_foreign_keys: true,
            rewards_enabled: false,
            rewards_test_user_ids: std::collections::HashSet::new(),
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
            tokens: Arc::new(Mutex::new(HashMap::new())),
            credentials,
        }
    }

    // -- HTTP ---------------------------------------------------------------

    async fn send(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, String) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = body.cloned().unwrap_or(Value::Null);
        let payload = if body.is_null() {
            String::new()
        } else {
            body.to_string()
        };
        let request = builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(payload))
            .expect("request");
        let response = self.router.clone().oneshot(request).await.expect("request");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
            .await
            .expect("body");
        (
            status,
            headers,
            String::from_utf8(bytes.to_vec()).expect("utf-8 response"),
        )
    }

    pub async fn call(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        let (status, headers, text) = self.send(method, uri, token, body).await;
        let value = if text.trim().is_empty() {
            Value::Null
        } else {
            serde_json::from_str(&text).unwrap_or_else(|error| {
                panic!("invalid JSON from {method} {uri} ({status}): {error}\n{text}")
            })
        };
        (status, headers, value)
    }

    /// Send a request with an explicit Cookie header (frontend contract: the
    /// HttpOnly `kwizbox_access` cookie must not authenticate an admin route).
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

    /// Raw request that returns the body as text (for CSV exports).
    pub async fn raw(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, String) {
        self.send(method, uri, token, body).await
    }

    // Convenience wrappers returning the parsed JSON body.
    pub async fn post_json(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.call(method, uri, token, body).await
    }

    pub async fn put_json(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.call(method, uri, token, body).await
    }

    /// PATCH (used by `/admin/school-codes/{id}`).
    pub async fn patch_json(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.call(method, uri, token, body).await
    }

    pub async fn delete_json(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.call(method, uri, token, body).await
    }

    /// DELETE with no JSON body (e.g. `/admin/cleanup/guests`).
    pub async fn delete(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        _body: Option<&Value>,
    ) -> (StatusCode, HeaderMap, Value) {
        self.call(method, uri, token, None).await
    }

    // -- Auth ---------------------------------------------------------------

    pub fn credentials(&self) -> &Value {
        &self.credentials
    }

    pub async fn login(&self, username: &str) -> String {
        if let Some(token) = self.tokens.lock().expect("token mutex").get(username) {
            return token.clone();
        }
        let password = self
            .credentials
            .pointer(&format!("/admins/{username}"))
            .and_then(Value::as_str)
            .unwrap_or_else(|| panic!("no credentials for admin {username}"));
        let (status, _, body) = self
            .raw(
                "POST",
                "/admin/token",
                None,
                Some(&json!({ "username": username, "password": password })),
            )
            .await;
        assert_eq!(
            status,
            StatusCode::OK,
            "admin login failed for {username}: {body}"
        );
        let parsed: Value = serde_json::from_str(&body).expect("parse login response");
        let token = parsed
            .get("access_token")
            .and_then(Value::as_str)
            .unwrap_or_else(|| panic!("login response missing access_token: {body}"))
            .to_string();
        self.tokens
            .lock()
            .expect("token mutex")
            .insert(username.to_string(), token.clone());
        token
    }

    pub async fn super_token(&self) -> String {
        self.login("superadmin").await
    }

    pub async fn moderator_token(&self) -> String {
        self.login("moderator").await
    }

    pub async fn qmanager_token(&self) -> String {
        self.login("qmanager").await
    }

    pub async fn smanager_token(&self) -> String {
        self.login("smanager").await
    }

    /// Mint a regular user token directly (the admin routes must reject it).
    pub fn user_token(&self, user_id: i64) -> String {
        kwizbox_backend::auth::create_token("admin-test-secret", user_id, false, 3600)
            .expect("create user token")
    }

    // -- DB helpers ---------------------------------------------------------

    pub async fn audit_count(&self) -> i64 {
        sqlx::query_scalar("SELECT COUNT(*) FROM audit_logs")
            .fetch_one(&self.pool)
            .await
            .expect("audit count")
    }

    pub async fn audit_actions(&self) -> Vec<(String, Option<String>, Option<String>)> {
        let rows: Vec<(String, Option<String>, Option<String>)> =
            sqlx::query_as("SELECT action, target, detail FROM audit_logs ORDER BY id")
                .fetch_all(&self.pool)
                .await
                .expect("audit rows");
        rows
    }

    pub async fn user_is_active(&self, nickname: &str) -> bool {
        let value: i64 =
            sqlx::query_scalar("SELECT COALESCE(is_active, 1) FROM users WHERE nickname = ?1")
                .bind(nickname)
                .fetch_one(&self.pool)
                .await
                .expect("user");
        value != 0
    }

    pub async fn question_exists(&self, id: i64) -> bool {
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM questions WHERE id = ?1")
            .bind(id)
            .fetch_one(&self.pool)
            .await
            .expect("question count");
        count > 0
    }

    pub async fn school_code_exists(&self, code: &str) -> bool {
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM school_codes WHERE code = ?1")
            .bind(code)
            .fetch_one(&self.pool)
            .await
            .expect("school code count");
        count > 0
    }

    pub async fn user_nicknames(&self) -> Vec<String> {
        let rows: Vec<(String,)> = sqlx::query_as("SELECT nickname FROM users ORDER BY id")
            .fetch_all(&self.pool)
            .await
            .expect("nicknames");
        rows.into_iter().map(|(row,)| row).collect()
    }
}

/// Convenience: a `json!` body from a serde_json::Map/Value.
#[allow(dead_code)] // shared body helper
pub fn body(value: impl serde::Serialize) -> Value {
    json!(value)
}
