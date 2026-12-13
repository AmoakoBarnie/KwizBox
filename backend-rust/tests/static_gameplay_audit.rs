use axum::{
    body::{to_bytes, Body},
    http::{HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app, config::Config, database, rate_limit::RateLimiter, schema, state::AppState,
};
use std::sync::Arc;
use tower::ServiceExt;

async fn fixture() -> (Router, tempfile::TempDir) {
    let dir = tempfile::tempdir().unwrap();
    let dist = dir.path().join("frontend/dist");
    std::fs::create_dir_all(dist.join("assets")).unwrap();
    std::fs::write(
        dist.join("index.html"),
        "<html><head><script src=\"/assets/app.js\"></script></head><body>Quiz shell</body></html>",
    )
    .unwrap();
    std::fs::write(dist.join("assets/app.js"), "console.log('fixture');").unwrap();
    std::fs::write(dir.path().join("marker.txt"), "ISOLATED_TEST_MARKER").unwrap();
    let db = dir.path().join("fixture.db");
    let pool = database::connect_path(&db, true).await.unwrap();
    schema::ensure_schema(&pool).await.unwrap();
    let config = Config {
        bind_addr: "127.0.0.1:0".parse().unwrap(),
        database_url: format!("sqlite://{}", db.display()),
        jwt_secret: "isolated-static-fixture".to_string(),
        allowed_origins: vec!["http://localhost:5174".parse().unwrap()],
        request_timeout_secs: 5,
        max_body_bytes: 4096,
        enforce_foreign_keys: true,
        access_token_ttl_secs: 3600,
        admin_token_ttl_secs: 600,
        frontend_dist: dist.to_string_lossy().to_string(),
        static_questions: dir.path().join("media").to_string_lossy().to_string(),
    };
    (
        app::build(AppState {
            config: Arc::new(config),
            pool,
            rate_limiter: RateLimiter::new(),
        }),
        dir,
    )
}

async fn get(app: &Router, path: &str) -> (StatusCode, HeaderMap, String) {
    let request = Request::builder()
        .uri(path)
        .header("origin", "http://localhost:5174")
        .body(Body::empty())
        .unwrap();
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let headers = response.headers().clone();
    let body = to_bytes(response.into_body(), 1024 * 1024).await.unwrap();
    (status, headers, String::from_utf8(body.to_vec()).unwrap())
}

#[tokio::test]
async fn direct_pages_and_assets_have_security_headers() {
    let (app, _dir) = fixture().await;
    for path in [
        "/",
        "/quiz?class_level=B9&subject=Mathematics",
        "/admin",
        "/profile",
        "/index.html",
    ] {
        let (status, headers, body) = get(&app, path).await;
        assert_eq!(status, 200, "{path}: {body}");
        assert!(body.contains("Quiz shell"));
        assert!(body.contains("/assets/app.js?v="));
        assert!(body.contains("navigator.serviceWorker"));
        assert!(headers
            .get("content-type")
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("text/html"));
        assert!(headers
            .get("content-security-policy")
            .unwrap()
            .to_str()
            .unwrap()
            .contains("frame-ancestors 'none'"));
        assert_eq!(headers.get("x-content-type-options").unwrap(), "nosniff");
        assert_eq!(headers.get("x-frame-options").unwrap(), "DENY");
    }
    let (status, headers, body) = get(&app, "/assets/app.js").await;
    assert_eq!(status, 200);
    assert_eq!(body, "console.log('fixture');");
    assert!(headers.contains_key("content-security-policy"));
    assert!(headers
        .get("access-control-expose-headers")
        .unwrap()
        .to_str()
        .unwrap()
        .contains("x-quiz-attempt-id"));
}

#[tokio::test]
async fn unknown_api_routes_and_missing_assets_keep_json_errors() {
    let (app, _dir) = fixture().await;
    for path in [
        "/quiz/not-a-route",
        "/admin/not-a-route",
        "/api/not-a-route",
        "/auth/not-a-route",
        "/assets/missing.js",
    ] {
        let (status, headers, body) = get(&app, path).await;
        assert_eq!(status, 404, "{path}: {body}");
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&body).unwrap()["detail"],
            "Not Found"
        );
        assert!(headers.contains_key("content-security-policy"));
    }
}

#[tokio::test]
async fn requested_files_stay_inside_the_fixture_document_root() {
    let (app, dir) = fixture().await;
    // Only this test's disposable marker is outside its document root.
    for path in [
        "/../../marker.txt",
        "/%2e%2e/%2e%2e/marker.txt",
        "/%2e%2e%2f%2e%2e%2fmarker.txt",
        "/%2Fmarker.txt",
        "/%5c..%5cmarker.txt",
        "/bad%00path",
        "/bad%GGpath",
    ] {
        let (status, _, body) = get(&app, path).await;
        assert_eq!(status, 404, "{path}: {body}");
        assert!(!body.contains("ISOLATED_TEST_MARKER"));
    }
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(
            dir.path().join("marker.txt"),
            dir.path().join("frontend/dist/alias.txt"),
        )
        .unwrap();
        let (status, _, body) = get(&app, "/alias.txt").await;
        assert_eq!(status, 404);
        assert!(!body.contains("ISOLATED_TEST_MARKER"));
    }
}
