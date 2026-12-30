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
        rewards_enabled: false,
        rewards_test_user_ids: std::collections::HashSet::new(),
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
    send(app, "GET", path).await
}

async fn send(app: &Router, method: &str, path: &str) -> (StatusCode, HeaderMap, String) {
    let request = Request::builder()
        .method(method)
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
        assert!(body.contains("/assets/app.js\""));
        assert!(!body.contains("?v="));
        assert!(!body.contains("navigator.serviceWorker"));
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
        "/curriculum/not-a-route",
        "/media/not-a-route",
        "/ws/not-a-route",
        "/ws",
        "/health/not-a-route",
        "/ready/not-a-route",
        "/%61uth/not-a-route",
        "/%61pi/not-a-route",
        "/%71uiz/not-a-route",
        "/./admin/not-a-route",
        "/assets/missing.js",
        "/workbox-missing.js",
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
async fn theme_has_an_audio_mime_type_and_missing_music_never_returns_the_spa() {
    let (app, dir) = fixture().await;
    let audio = dir.path().join("frontend/dist/audio");
    std::fs::create_dir_all(&audio).unwrap();
    std::fs::write(audio.join("theme.mp3"), "ID3 audio fixture").unwrap();
    let (status, headers, body) = get(&app, "/audio/theme.mp3").await;
    assert_eq!(status, 200);
    assert_eq!(headers["content-type"], "audio/mpeg");
    assert_eq!(body, "ID3 audio fixture");
    assert_eq!(get(&app, "/audio/missing.mp3").await.0, 404);
}

#[tokio::test]
async fn pwa_files_are_exact_dist_bytes_with_worker_scope_and_security_headers() {
    let (app, dir) = fixture().await;
    let dist = dir.path().join("frontend/dist");
    let worker = "/* build v1 */\nself.addEventListener('fetch', () => {});\n";
    let manifest = r#"{"name":"KwizBox fixture","id":"/","scope":"/","start_url":"/"}"#;
    std::fs::write(dist.join("sw.js"), worker).unwrap();
    std::fs::write(dist.join("manifest.webmanifest"), manifest).unwrap();

    for (path, expected, mime) in [
        ("/sw.js", worker, "application/javascript; charset=utf-8"),
        (
            "/sw.js?probe=1",
            worker,
            "application/javascript; charset=utf-8",
        ),
        (
            "/manifest.webmanifest",
            manifest,
            "application/manifest+json",
        ),
    ] {
        let (status, headers, body) = get(&app, path).await;
        assert_eq!(status, 200, "{path}");
        assert_eq!(body, expected, "must serve emitted build bytes for {path}");
        assert_eq!(headers.get("content-type").unwrap(), mime);
        assert!(headers
            .get("cache-control")
            .unwrap()
            .to_str()
            .unwrap()
            .contains("no-store"));
        assert_eq!(headers.get("pragma").unwrap(), "no-cache");
        assert_eq!(headers.get("expires").unwrap(), "0");
        assert_eq!(headers.get("x-content-type-options").unwrap(), "nosniff");
        let csp = headers
            .get("content-security-policy")
            .unwrap()
            .to_str()
            .unwrap();
        assert!(csp.contains("worker-src 'self' blob:"));
        assert!(csp.contains("frame-ancestors 'none'"));
        let script_src = csp
            .split(';')
            .find(|directive| directive.trim_start().starts_with("script-src "))
            .unwrap();
        assert!(!script_src.contains("unsafe-inline"));
        assert!(!script_src.contains("sha256-"));
        assert!(!headers.contains_key("set-cookie"));
        if path.starts_with("/sw.js") {
            assert_eq!(headers.get("service-worker-allowed").unwrap(), "/");
        } else {
            assert!(!headers.contains_key("service-worker-allowed"));
        }
    }

    // A deployment must expose the newly emitted worker, not an old no-op or
    // a transformed response accidentally shared across different releases.
    let next_worker = "/* build v2 */ self.addEventListener('install', () => {});";
    std::fs::write(dist.join("sw.js"), next_worker).unwrap();
    assert_eq!(get(&app, "/sw.js").await.2, next_worker);
}

#[tokio::test]
async fn missing_pwa_files_are_json_404_not_fake_workers_or_html() {
    let (app, _dir) = fixture().await;
    for path in ["/sw.js", "/manifest.webmanifest", "/workbox-old.js"] {
        let (status, headers, body) = get(&app, path).await;
        assert_eq!(status, 404, "{path}: {body}");
        assert_eq!(headers.get("content-type").unwrap(), "application/json");
        assert_eq!(
            serde_json::from_str::<serde_json::Value>(&body).unwrap()["detail"],
            "Not Found"
        );
        assert!(!body.contains("Quiz shell"));
    }
}

#[tokio::test]
async fn spa_html_is_stable_across_routes_queries_and_requests() {
    let (app, dir) = fixture().await;
    let expected = std::fs::read_to_string(dir.path().join("frontend/dist/index.html")).unwrap();
    for path in [
        "/",
        "/index.html",
        "/quiz?offline=true&topic=Fractions&v=legacy",
        "/choose-quiz?class_level=B4&subject=Mathematics",
        "/summary?offline=true",
        "/",
    ] {
        let (status, headers, body) = get(&app, path).await;
        assert_eq!(status, 200, "{path}");
        assert_eq!(
            body, expected,
            "never inject a worker removal or asset timestamp"
        );
        assert!(headers
            .get("cache-control")
            .unwrap()
            .to_str()
            .unwrap()
            .contains("no-store"));
        assert!(!headers.contains_key("set-cookie"));
    }
}

#[tokio::test]
async fn static_fallback_accepts_only_reads_and_head_keeps_get_headers() {
    let (app, dir) = fixture().await;
    std::fs::write(dir.path().join("frontend/dist/sw.js"), "/* worker */").unwrap();
    for method in ["POST", "PUT", "PATCH", "DELETE"] {
        for path in [
            "/",
            "/quiz?offline=true",
            "/profile",
            "/sw.js",
            "/assets/app.js",
        ] {
            let (status, headers, body) = send(&app, method, path).await;
            assert_eq!(status, 405, "{method} {path}: {body}");
            assert_eq!(headers.get("allow").unwrap(), "GET, HEAD");
            assert_eq!(
                serde_json::from_str::<serde_json::Value>(&body).unwrap()["detail"],
                "Method Not Allowed"
            );
            assert!(!body.contains("Quiz shell"));
        }
        let (status, _, body) = send(&app, method, "/api/unknown").await;
        assert_eq!(status, 404, "{method} /api/unknown: {body}");
    }
    for path in ["/", "/quiz?offline=true", "/assets/app.js", "/sw.js"] {
        let (get_status, get_headers, get_body) = get(&app, path).await;
        let (head_status, head_headers, head_body) = send(&app, "HEAD", path).await;
        assert_eq!(head_status, get_status, "HEAD {path}");
        assert!(head_body.is_empty());
        for name in [
            "content-type",
            "cache-control",
            "content-security-policy",
            "service-worker-allowed",
        ] {
            assert_eq!(
                head_headers.get(name),
                get_headers.get(name),
                "{name}: {path}"
            );
        }
        assert_eq!(
            head_headers
                .get("content-length")
                .unwrap()
                .to_str()
                .unwrap()
                .parse::<usize>()
                .unwrap(),
            get_body.len()
        );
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

#[tokio::test]
async fn listening_assets_support_cache_head_ranges_and_safe_misses() {
    let (app, dir) = fixture().await;
    let dist = dir.path().join("frontend/dist/listening");
    std::fs::create_dir(&dist).unwrap();
    std::fs::write(dist.join("u6-01.mp3"), "fixture-audio").unwrap();
    let path = "/listening/u6-01.mp3";
    for method in ["GET", "HEAD"] {
        let (status, headers, body) = send(&app, method, path).await;
        assert_eq!(status, 200);
        assert_eq!(headers["content-type"], "audio/mpeg");
        assert_eq!(headers["content-length"], "13");
        assert_eq!(headers["cache-control"], "public, max-age=86400");
        assert_eq!(headers["accept-ranges"], "bytes");
        assert_eq!(
            body,
            if method == "HEAD" {
                ""
            } else {
                "fixture-audio"
            }
        );
    }
    let range = |value| {
        app.clone().oneshot(
            Request::builder()
                .uri(path)
                .header("range", value)
                .body(Body::empty())
                .unwrap(),
        )
    };
    let response = range("bytes=8-12").await.unwrap();
    assert_eq!(response.status(), 206);
    assert_eq!(response.headers()["content-range"], "bytes 8-12/13");
    assert_eq!(response.headers()["content-type"], "audio/mpeg");
    assert_eq!(response.headers()["cache-control"], "public, max-age=86400");
    assert_eq!(to_bytes(response.into_body(), 64).await.unwrap(), "audio");
    assert_eq!(range("bytes=500-").await.unwrap().status(), 416);
    assert_eq!(send(&app, "POST", path).await.0, 405);
    assert_eq!(get(&app, "/listening/missing.mp3").await.0, 404);
    assert_eq!(
        get(&app, "/listening/%2e%2e/listening/u6-01.mp3").await.0,
        404
    );
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(dir.path().join("marker.txt"), dist.join("leak.mp3")).unwrap();
        assert_eq!(get(&app, "/listening/leak.mp3").await.0, 404);
    }
}
