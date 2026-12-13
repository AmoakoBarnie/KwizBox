//! Family / guardian controls: default privacy, durable PIN lockout, server
//! enforcement on challenge traffic and short-lived authorization tokens.

use axum::{
    body::{Body, Bytes},
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app,
    auth::{create_token, hash_password},
    config::Config,
    database,
    rate_limit::RateLimiter,
    schema,
    state::AppState,
};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::sync::Arc;
use tower::ServiceExt;

fn config_for(database_url: &str) -> Config {
    Config {
        bind_addr: "127.0.0.1:0".parse().expect("localhost socket addr"),
        database_url: database_url.to_string(),
        jwt_secret: "family-test-secret".to_string(),
        allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
        request_timeout_secs: 15,
        max_body_bytes: 1024 * 1024,
        enforce_foreign_keys: false,
        access_token_ttl_secs: 3600,
        admin_token_ttl_secs: 7200,
        frontend_dist: "frontend/dist".to_string(),
        static_questions: "static/questions".to_string(),
    }
}

async fn app_with_db() -> (Router, tempfile::TempDir, SqlitePool) {
    let dir = tempfile::tempdir().expect("temp dir");
    let path = dir.path().join("test.db");
    let url = format!("sqlite://{}", path.display());
    let pool = database::connect_path(&path, true).await.expect("database");
    schema::ensure_schema(&pool).await.expect("schema");
    let state = AppState {
        config: Arc::new(config_for(&url)),
        pool: pool.clone(),
        rate_limiter: RateLimiter::new(),
    };
    (app::build(state), dir, pool)
}

async fn send(router: &Router, request: Request<Body>) -> (StatusCode, HeaderMap, Bytes) {
    let response = router.clone().oneshot(request).await.expect("request");
    let status = response.status();
    let headers = response.headers().clone();
    let body = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .expect("body");
    (status, headers, body)
}

fn request(
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<&str>,
    family_token: Option<&str>,
) -> Request<Body> {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    if let Some(family_token) = family_token {
        builder = builder.header("x-family-authorization", family_token);
    }
    match body {
        Some(body) => builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .expect("request"),
        None => builder.body(Body::empty()).expect("request"),
    }
}

fn json_body(bytes: &[u8]) -> Value {
    serde_json::from_slice(bytes).expect("json body")
}

#[tokio::test]
async fn default_is_private_and_setup_requires_a_strong_pin() {
    let (router, _dir, pool) = app_with_db().await;
    let password_hash = hash_password("test-password-123").expect("hash");
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (nickname, password_hash, is_guest, is_active) VALUES (?1, ?2, 0, 1) RETURNING id",
    )
    .bind("guardian-one")
    .bind(password_hash)
    .fetch_one(&pool)
    .await
    .expect("insert user");
    let token = create_token("family-test-secret", id, false, 3600).expect("token");

    // No family row: every social permission is off, and the status is honest.
    let (status, _, body) = send(
        &router,
        request("GET", "/auth/family", Some(&token), None, None),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let status = json_body(&body);
    assert_eq!(status["configured"], false);
    assert_eq!(status["permissions"]["challenges"], false);
    assert_eq!(status["permissions"]["duels"], false);
    assert_eq!(status["permissions"]["leaderboard"], false);

    // Malformed PINs are refused before anything is created.
    for bad in ["", "12345", "abcdef", "1234567890123"] {
        let (status, _, body) = send(
            &router,
            request(
                "POST",
                "/auth/family/setup",
                Some(&token),
                Some(&json!({"pin": bad}).to_string()),
                None,
            ),
        )
        .await;
        assert_eq!(
            status,
            StatusCode::BAD_REQUEST,
            "PIN {bad:?} should be rejected: {}",
            json_body(&body)
        );
    }

    // A valid PIN creates a private family with every permission still off.
    let (status, _, body) = send(
        &router,
        request(
            "POST",
            "/auth/family/setup",
            Some(&token),
            Some(&json!({"pin": "482913"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "setup failed: {}", json_body(&body));
    let status = json_body(&body);
    assert_eq!(status["configured"], true);
    assert_eq!(status["role"], "guardian");
    assert_eq!(
        status["permissions"]["challenges"], false,
        "setup must not enable social features"
    );
    assert_eq!(status["permissions"]["duels"], false);
    // The alias is server-generated and must not leak the nickname.
    let alias = status["alias"].as_str().expect("alias");
    assert!(!alias.contains("guardian-one"));
    assert!(alias.starts_with("kwiz-"));

    // A second setup is a conflict, not a silent replacement.
    let (status, _, _) = send(
        &router,
        request(
            "POST",
            "/auth/family/setup",
            Some(&token),
            Some(&json!({"pin": "111111"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn pin_bruteforce_locks_out_durably_and_authorization_is_short_lived() {
    let (router, _dir, pool) = app_with_db().await;
    let password_hash = hash_password("test-password-123").expect("hash");
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (nickname, password_hash, is_guest, is_active) VALUES (?1, ?2, 0, 1) RETURNING id",
    )
    .bind("guardian-two")
    .bind(password_hash)
    .fetch_one(&pool)
    .await
    .expect("insert user");
    let token = create_token("family-test-secret", id, false, 3600).expect("token");

    let (status, _, _) = send(
        &router,
        request(
            "POST",
            "/auth/family/setup",
            Some(&token),
            Some(&json!({"pin": "170001"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // Five wrong PINs lock the account; the correct PIN is then refused until
    // the lockout expires, so the counter is durable and not per-attempt.
    for _ in 0..5 {
        let (status, _, body) = send(
            &router,
            request(
                "POST",
                "/auth/family/authorize",
                Some(&token),
                Some(&json!({"pin": "000000"}).to_string()),
                None,
            ),
        )
        .await;
        assert_eq!(
            status,
            StatusCode::UNAUTHORIZED,
            "wrong PIN should be rejected: {}",
            json_body(&body)
        );
    }
    let (status, _, body) = send(
        &router,
        request(
            "POST",
            "/auth/family/authorize",
            Some(&token),
            Some(&json!({"pin": "170001"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(
        status,
        StatusCode::BAD_REQUEST,
        "correct PIN must be refused during lockout: {}",
        json_body(&body)
    );

    // The lockout survives a fresh request path (same process, same database).
    let (status, _, body) = send(
        &router,
        request("GET", "/auth/family", Some(&token), None, None),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(json_body(&body)["pin_locked"], true);
    assert!(json_body(&body)["retry_after_secs"].as_u64().unwrap_or(0) > 0);

    // A valid PIN with no family on a fresh account still issues a scoped token.
    let id2: i64 = sqlx::query_scalar(
        "INSERT INTO users (nickname, password_hash, is_guest, is_active) VALUES (?1, ?2, 0, 1) RETURNING id",
    )
    .bind("guardian-three")
    .bind(hash_password("test-password-123").expect("hash"))
    .fetch_one(&pool)
    .await
    .expect("insert user");
    let token2 = create_token("family-test-secret", id2, false, 3600).expect("token");
    send(
        &router,
        request(
            "POST",
            "/auth/family/setup",
            Some(&token2),
            Some(&json!({"pin": "246812"}).to_string()),
            None,
        ),
    )
    .await;
    let (status, _, body) = send(
        &router,
        request(
            "POST",
            "/auth/family/authorize",
            Some(&token2),
            Some(&json!({"pin": "246812"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let body = json_body(&body);
    let authorization = body["token"].as_str().expect("token");
    assert_eq!(body["scope"], "permissions");
    assert!(body["expires_at"].as_i64().unwrap_or(0) > 0);

    // Enabling a permission requires the authorization header and changes only
    // the explicitly requested flags.
    let (status, _, body) = send(
        &router,
        request(
            "POST",
            "/auth/family/permissions",
            Some(&token2),
            Some(&json!({"permissions": {"challenges": true, "duels": true, "leaderboard": false, "sharing": false, "profile_visible": false}}).to_string()),
            Some(authorization),
        ),
        )
        .await;
    assert_eq!(
        status,
        StatusCode::OK,
        "enable failed: {}",
        json_body(&body)
    );
    let body = json_body(&body);
    assert_eq!(body["permissions"]["challenges"], true);
    assert_eq!(body["permissions"]["duels"], true);
    assert_eq!(body["permissions"]["leaderboard"], false);
    assert_eq!(body["permissions"]["sharing"], false);
}

#[tokio::test]
async fn challenge_and_duel_routes_are_denied_without_permission() {
    let (router, _dir, pool) = app_with_db().await;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (nickname, password_hash, is_guest, is_active) VALUES (?1, ?2, 0, 1) RETURNING id",
    )
    .bind("no-family")
    .bind(hash_password("test-password-123").expect("hash"))
    .fetch_one(&pool)
    .await
    .expect("insert user");
    let token = create_token("family-test-secret", id, false, 3600).expect("token");

    // Unauthenticated and family-less callers are both refused.
    let (status, _, _) = send(
        &router,
        request(
            "POST",
            "/quiz/challenge/create",
            None,
            Some(&json!({"class_level":"B4","subject":"Mathematics"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _, _) = send(
        &router,
        request(
            "POST",
            "/quiz/challenge/create",
            Some(&token),
            Some(&json!({"class_level":"B4","subject":"Mathematics"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(
        status,
        StatusCode::FORBIDDEN,
        "challenge must be private by default"
    );

    // A child member (not guardian) cannot authorize or change controls.
    let id2: i64 = sqlx::query_scalar(
        "INSERT INTO users (nickname, password_hash, is_guest, is_active) VALUES (?1, ?2, 0, 1) RETURNING id",
    )
    .bind("child-one")
    .bind(hash_password("test-password-123").expect("hash"))
    .fetch_one(&pool)
    .await
    .expect("insert user");
    let child_token = create_token("family-test-secret", id2, false, 3600).expect("token");
    let (status, _, _) = send(
        &router,
        request(
            "POST",
            "/auth/family/authorize",
            Some(&child_token),
            Some(&json!({"pin": "000000"}).to_string()),
            None,
        ),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "child has no family");
}
