//! Phase 10 test harness.
//!
//! Builds the Rust app on a temp SQLite DB seeded with the deterministic
//! `tests/fixtures/admin/seed.sql` plus `security_extras.sql` (formula/quoting
//! payloads used by the CSV parity fixtures). Requests can be sent with an
//! explicit TCP peer and extra headers so proxy-trust tests exercise the real
//! `ConnectInfo`/header path rather than a unit stub.

use axum::{
    body::Body,
    extract::ConnectInfo,
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app, config::Config, database, rate_limit::RateLimiter, schema, state::AppState,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tower::ServiceExt;

const SEED_SQL: &str = include_str!("../fixtures/admin/seed.sql");
const SECURITY_EXTRAS_SQL: &str = include_str!("../fixtures/admin/security_extras.sql");
const CREDENTIALS: &str = include_str!("../fixtures/admin/credentials.json");

pub struct SecurityEnv {
    router: Router,
    pub pool: SqlitePool,
    _dir: tempfile::TempDir,
    tokens: Arc<Mutex<HashMap<String, String>>>,
    credentials: Value,
}

/// Execute a SQL fixture file (one statement per ';', comments stripped).
async fn execute_sql(pool: &SqlitePool, sql: &str) {
    let cleaned: String = sql
        .lines()
        .filter(|line| !line.trim_start().starts_with("--"))
        .collect::<Vec<_>>()
        .join("\n");
    for statement in cleaned.split(';') {
        let cleaned = statement.trim();
        if cleaned.is_empty() {
            continue;
        }
        sqlx::query(sqlx::AssertSqlSafe(cleaned.to_string()))
            .execute(pool)
            .await
            .unwrap_or_else(|error| panic!("fixture statement failed: {error}\n{cleaned}"));
    }
}

#[allow(dead_code)] // helper surface beyond the current security tests
impl SecurityEnv {
    /// Seed only (Phase 9-style DB), 64 KB body limit, 5 s timeout.
    pub async fn new() -> Self {
        Self::build(
            false,
            vec!["http://localhost:5173".to_string()],
            64 * 1024,
            5,
        )
        .await
    }

    /// Seed + security_extras.sql, matching the Python capture inputs.
    pub async fn with_security_fixtures() -> Self {
        Self::build(
            true,
            vec!["http://localhost:5173".to_string()],
            64 * 1024,
            5,
        )
        .await
    }

    /// Seed only with custom CORS origins and production-like limits.
    pub async fn with_origins(origins: &[&str]) -> Self {
        Self::build(
            false,
            origins.iter().map(|origin| origin.to_string()).collect(),
            2 * 1024 * 1024,
            15,
        )
        .await
    }

    /// Seed + extras with custom CORS origins and production-like limits.
    pub async fn with_security_fixtures_and_origins(origins: &[&str]) -> Self {
        Self::build(
            true,
            origins.iter().map(|origin| origin.to_string()).collect(),
            2 * 1024 * 1024,
            15,
        )
        .await
    }

    async fn build(
        load_extras: bool,
        origins: Vec<String>,
        max_body_bytes: usize,
        request_timeout_secs: u64,
    ) -> Self {
        let _ = tracing_subscriber::fmt().with_test_writer().try_init();
        let dir = tempfile::tempdir().expect("temp dir");
        let path = dir.path().join("security.db");
        let pool = database::connect_path(&path, true)
            .await
            .expect("connect database");
        schema::ensure_schema(&pool).await.expect("schema");

        execute_sql(&pool, SEED_SQL).await;
        if load_extras {
            execute_sql(&pool, SECURITY_EXTRAS_SQL).await;
        }

        let credentials: Value = serde_json::from_str(CREDENTIALS).expect("parse credentials");
        let url = format!("sqlite://{}", path.display());
        let config = Config {
            bind_addr: "127.0.0.1:0".parse().expect("localhost"),
            database_url: url,
            jwt_secret: "admin-test-secret".to_string(),
            allowed_origins: origins
                .into_iter()
                .map(|origin| origin.parse().expect("origin"))
                .collect(),
            request_timeout_secs,
            max_body_bytes,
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

    async fn send_peer(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
        peer: Option<SocketAddr>,
        extra: &[(&str, &str)],
    ) -> (StatusCode, HeaderMap, String) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let payload = match body.cloned().unwrap_or(Value::Null) {
            value if value.is_null() => String::new(),
            value => value.to_string(),
        };
        let mut request = builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(payload))
            .expect("request");
        if let Some(peer) = peer {
            request.extensions_mut().insert(ConnectInfo(peer));
        }
        for (name, value) in extra {
            let name: header::HeaderName = (*name).parse().expect("header name");
            request
                .headers_mut()
                .insert(name, (*value).parse().expect("header value"));
        }
        let response = self.router.clone().oneshot(request).await.expect("request");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = axum::body::to_bytes(response.into_body(), 4 * 1024 * 1024)
            .await
            .expect("body");
        (
            status,
            headers,
            String::from_utf8(bytes.to_vec()).expect("utf-8 response"),
        )
    }

    pub async fn send(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
        extra: &[(&str, &str)],
    ) -> (StatusCode, HeaderMap, String) {
        self.send_peer(method, uri, token, body, None, extra).await
    }

    pub async fn send_peer_addr(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        body: Option<&Value>,
        peer: SocketAddr,
        extra: &[(&str, &str)],
    ) -> (StatusCode, HeaderMap, String) {
        self.send_peer(method, uri, token, body, Some(peer), extra)
            .await
    }

    /// Raw (non-JSON) request body, e.g. for the body-limit test.
    pub async fn send_raw(
        &self,
        method: &str,
        uri: &str,
        token: Option<&str>,
        raw_body: &str,
        peer: Option<SocketAddr>,
        extra: &[(&str, &str)],
    ) -> (StatusCode, HeaderMap, String) {
        let mut builder = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let mut request = builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(raw_body.to_string()))
            .expect("request");
        if let Some(peer) = peer {
            request.extensions_mut().insert(ConnectInfo(peer));
        }
        for (name, value) in extra {
            let name: header::HeaderName = (*name).parse().expect("header name");
            request
                .headers_mut()
                .insert(name, (*value).parse().expect("header value"));
        }
        let response = self.router.clone().oneshot(request).await.expect("request");
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = axum::body::to_bytes(response.into_body(), 16 * 1024 * 1024)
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
        extra: &[(&str, &str)],
    ) -> (StatusCode, HeaderMap, Value) {
        let (status, headers, text) = self.send(method, uri, token, body, extra).await;
        let value = if text.trim().is_empty() {
            Value::Null
        } else {
            serde_json::from_str(&text).unwrap_or_else(|error| {
                panic!("invalid JSON from {method} {uri} ({status}): {error}\n{text}")
            })
        };
        (status, headers, value)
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
            .send(
                "POST",
                "/admin/token",
                None,
                Some(&json!({ "username": username, "password": password })),
                &[],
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

    pub async fn scalar_i64(&self, sql: &str) -> i64 {
        sqlx::query_scalar(sqlx::AssertSqlSafe(sql.to_string()))
            .fetch_one(&self.pool)
            .await
            .expect("scalar query")
    }

    pub async fn question_exists(&self, id: i64) -> bool {
        self.scalar_i64(&format!("SELECT COUNT(*) FROM questions WHERE id = {id}"))
            .await
            > 0
    }

    pub async fn question_count(&self) -> i64 {
        self.scalar_i64("SELECT COUNT(*) FROM questions").await
    }
}
