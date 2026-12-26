use axum::{body::Body, body::Bytes, http::Request, Router};
use kwizbox_backend::{app, config::Config, database, rate_limit::RateLimiter, state::AppState};
use serde_json::{json, Value};
use std::sync::Arc;
use tower::ServiceExt;

fn config_for(database_url: &str) -> Config {
    Config {
        bind_addr: "127.0.0.1:0".parse().expect("localhost socket addr"),
        database_url: database_url.to_string(),
        jwt_secret: "test-secret".to_string(),
        allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
        request_timeout_secs: 2,
        max_body_bytes: 1024,
        enforce_foreign_keys: false,
        rewards_enabled: false,
        rewards_test_user_ids: std::collections::HashSet::new(),
        access_token_ttl_secs: 60 * 60 * 24 * 30,
        admin_token_ttl_secs: 60 * 60 * 2,
        frontend_dist: "frontend/dist".to_string(),
        static_questions: "static/questions".to_string(),
    }
}

async fn app_with_db() -> (Router, tempfile::TempDir, sqlx::SqlitePool) {
    let dir = tempfile::tempdir().expect("temp dir");
    let path = dir.path().join("test.db");
    let url = format!("sqlite://{}", path.display());
    let pool = database::connect_path(&path, false)
        .await
        .expect("database");
    let state = AppState {
        config: Arc::new(config_for(&url)),
        pool: pool.clone(),
        rate_limiter: RateLimiter::new(),
    };
    (app::build(state), dir, pool)
}

async fn send(router: &Router, request: Request<Body>) -> (axum::http::StatusCode, Bytes) {
    let response = router.clone().oneshot(request).await.expect("request");
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .expect("body");
    (status, body)
}

fn get(uri: &str) -> Request<axum::body::Body> {
    Request::builder()
        .uri(uri)
        .body(axum::body::Body::empty())
        .expect("request")
}

#[tokio::test]
async fn health_returns_exact_contract_payload() {
    let (router, _dir, _pool) = app_with_db().await;
    let (status, body) = send(&router, get("/health")).await;
    assert_eq!(status, 200);
    let value: Value = serde_json::from_slice(&body).expect("json");
    assert_eq!(value, json!({ "status": "ok", "service": "KwizBox" }));
}

#[tokio::test]
async fn ready_reports_ready_when_database_responds() {
    let (router, _dir, _pool) = app_with_db().await;
    let (status, body) = send(&router, get("/ready")).await;
    assert_eq!(status, 200);
    let value: Value = serde_json::from_slice(&body).expect("json");
    assert_eq!(value, json!({ "status": "ready", "service": "KwizBox" }));
}

#[tokio::test]
async fn unknown_route_returns_json_404() {
    let (router, _dir, _pool) = app_with_db().await;
    let (status, body) = send(&router, get("/does-not-exist")).await;
    assert_eq!(status, 404);
    let value: Value = serde_json::from_slice(&body).expect("json");
    assert_eq!(value["detail"], "Not Found");
}

#[tokio::test]
async fn cors_preflight_allows_configured_origin() {
    let (router, _dir, _pool) = app_with_db().await;
    let request = Request::builder()
        .method("OPTIONS")
        .uri("/health")
        .header("Origin", "http://localhost:5173")
        .header("Access-Control-Request-Method", "GET")
        .body(axum::body::Body::empty())
        .expect("request");
    let (status, _body) = send(&router, request).await;
    assert_eq!(status, 200);
}

#[tokio::test]
async fn readiness_returns_503_when_database_is_closed() {
    let (router, _dir, pool) = app_with_db().await;
    pool.close().await;
    let (status, body) = send(&router, get("/ready")).await;
    assert_eq!(status, 503);
    let value: Value = serde_json::from_slice(&body).expect("json");
    assert_eq!(value["detail"], "Service unavailable");
}
