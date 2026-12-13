//! Phase 10 security parity tests.
//!
//! Acceptance (docs/04-development/RUST_MIGRATION_INVESTIGATION.md §13.11):
//! authz, injection, CSRF/cookie posture, CORS/WS origins, body/timeouts,
//! rate limits/429, secrets redaction, dependency audit (manual `cargo audit`
//! gate) — plus the CSV/authz/FK surfaces that share the security boundary.
//!
//! CSV expectations are captured from the Python oracle by
//! `tests/fixtures/capture_admin_csv_fixtures.py`; rate-limit 429 bodies are
//! captured the same way, so the assertions are byte-level, not invented.

#[path = "common/security_harness.rs"]
mod security_harness;

use security_harness::SecurityEnv;
use serde_json::{json, Value};
use std::net::SocketAddr;

/// Exact CORS defaults from `backend/src/main.py` (ALLOWED_ORIGINS appends to
/// these in both deployments).
const PYTHON_DEFAULT_ORIGINS: &[&str] = &[
    "https://kwizbox.infinityfree.io",
    "https://www.kwizbox.infinityfree.io",
    "https://localhost",
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:5174",
    "capacitor://localhost",
];

// The Rust recovery script now preserves quiz parameters and awaits cleanup.
// Keep every policy directive exact; staticRecovery.test.js independently
// hashes the emitted script bytes and verifies this new permitted hash.
const CSP: &str = "default-src 'self'; script-src 'self' 'unsafe-eval' \
'sha256-Mum2TI0M0Am/7FIGfSYCucmf5CkjZd/F52AarZiL0OM='; \
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
img-src 'self' data: blob:; font-src 'self' data: https://fonts.gstatic.com; \
connect-src 'self' blob: https://fonts.googleapis.com https://fonts.gstatic.com; \
worker-src 'self' blob:; frame-ancestors 'none'";

fn fixture(name: &str) -> Value {
    let path = format!(
        "{}/tests/fixtures/admin/{}",
        env!("CARGO_MANIFEST_DIR"),
        name
    );
    let raw = std::fs::read_to_string(path).unwrap_or_else(|error| panic!("read {name}: {error}"));
    serde_json::from_str(&raw).unwrap_or_else(|error| panic!("parse {name}: {error}"))
}

fn header<'a>(headers: &'a axum::http::HeaderMap, name: &str) -> Option<&'a str> {
    headers.get(name).and_then(|value| value.to_str().ok())
}

// ---------------------------------------------------------------------------
// CSV export parity (Phase 9/10 shared boundary)
// ---------------------------------------------------------------------------

#[tokio::test]
async fn csv_exports_match_python_fixtures_byte_for_byte() {
    let env = SecurityEnv::with_security_fixtures().await;
    let token = env.super_token().await;

    let cases: &[(&str, &str)] = &[
        ("csv_users.json", "/admin/export/users"),
        ("csv_leaderboard.json", "/admin/export/leaderboard"),
        ("csv_game_history.json", "/admin/export/game-history"),
        ("csv_questions.json", "/admin/export/questions"),
    ];

    for (name, path) in cases {
        let expected = fixture(name);
        let (status, headers, body) = env.send("GET", path, Some(&token), None, &[]).await;
        assert_eq!(status, 200, "{name}: {body}");
        assert_eq!(
            header(&headers, "content-type"),
            Some(expected["headers"]["content-type"].as_str().unwrap()),
            "{name} content-type"
        );
        assert_eq!(
            header(&headers, "content-disposition"),
            Some(expected["headers"]["content-disposition"].as_str().unwrap()),
            "{name} content-disposition"
        );
        assert_eq!(
            body, expected["body"],
            "{name} differs from the Python oracle"
        );

        // Exports are admin data but must never carry credentials or answer keys.
        assert!(
            !body.contains("password_hash"),
            "{name} leaked password_hash"
        );
        assert!(!body.contains("$2b$"), "{name} leaked a password hash");
        assert!(!body.contains("answer_index"), "{name} leaked answer keys");
    }
}

// ---------------------------------------------------------------------------
// Rate limits / 429 / proxy trust
// ---------------------------------------------------------------------------

#[tokio::test]
async fn rate_limit_429_matches_slowapi_body_and_headers() {
    let env = SecurityEnv::with_security_fixtures().await;
    let password = env
        .credentials()
        .pointer("/admins/superadmin")
        .and_then(Value::as_str)
        .expect("superadmin password")
        .to_string();
    let login = json!({ "username": "superadmin", "password": password });

    // slowapi's 5/minute bucket: five allowed, the sixth is throttled.
    for _ in 0..5 {
        let (status, _, body) = env
            .send("POST", "/admin/token", None, Some(&login), &[])
            .await;
        assert_eq!(status, 200, "warmup login: {body}");
    }

    let expected = fixture("rate_limit_429.json");
    let (status, headers, body) = env
        .send("POST", "/admin/token", None, Some(&login), &[])
        .await;
    assert_eq!(status, expected["status"].as_u64().unwrap() as u16);
    assert_eq!(body, expected["body"].as_str().unwrap());
    assert_eq!(
        header(&headers, "content-type"),
        Some(expected["headers"]["content-type"].as_str().unwrap())
    );
    assert_eq!(
        headers.contains_key(axum::http::header::RETRY_AFTER),
        !expected["headers"]["retry-after"].is_null(),
        "429 Retry-After mismatch (Python slowapi sends none)"
    );

    // A distinct Fly-Client-IP gets its own bucket: the edge really does
    // split clients instead of collapsing everyone into one proxy bucket.
    let (status, _, body) = env
        .send(
            "POST",
            "/admin/token",
            None,
            Some(&login),
            &[("fly-client-ip", "203.0.113.7")],
        )
        .await;
    assert_eq!(status, 200, "Fly-Client-IP bucket isolation: {body}");
}

#[tokio::test]
async fn spoofed_forwarded_for_from_untrusted_peer_does_not_bypass_rate_limit() {
    let env = SecurityEnv::with_security_fixtures().await;
    let peer_a: SocketAddr = "203.0.113.10:5000".parse().expect("peer a");
    let peer_b: SocketAddr = "203.0.113.11:5000".parse().expect("peer b");
    let login = json!({ "username": "superadmin", "password": "admin-super-123" });

    // Fill the bucket for the real peer A. The XFF value must be ignored.
    for _ in 0..5 {
        let (status, _, body) = env
            .send_peer_addr(
                "POST",
                "/admin/token",
                None,
                Some(&login),
                peer_a,
                &[("x-forwarded-for", "198.51.100.66")],
            )
            .await;
        assert_eq!(status, 200, "fill peer A bucket: {body}");
    }

    // Peer B presenting the same spoofed XFF must NOT inherit A's bucket.
    let (status, _, body) = env
        .send_peer_addr(
            "POST",
            "/admin/token",
            None,
            Some(&login),
            peer_b,
            &[("x-forwarded-for", "198.51.100.66")],
        )
        .await;
    assert_eq!(
        status, 200,
        "spoofed XFF was trusted from an untrusted peer: {body}"
    );
}

#[tokio::test]
async fn trusted_proxy_uses_rightmost_untrusted_hop() {
    let env = SecurityEnv::with_security_fixtures().await;
    let proxy: SocketAddr = "10.0.2.2:5000".parse().expect("proxy");
    let login = json!({ "username": "superadmin", "password": "admin-super-123" });

    // uvicorn rule: walk right-to-left, skip trusted proxies, take the first
    // untrusted hop. 203.0.113.77 is the client; the appended 10.0.2.2 is the proxy.
    for _ in 0..5 {
        let (status, _, body) = env
            .send_peer_addr(
                "POST",
                "/admin/token",
                None,
                Some(&login),
                proxy,
                &[("x-forwarded-for", "203.0.113.77, 10.0.2.2")],
            )
            .await;
        assert_eq!(status, 200, "trusted proxy client bucket: {body}");
    }
    let (status, _, body) = env
        .send_peer_addr(
            "POST",
            "/admin/token",
            None,
            Some(&login),
            proxy,
            &[("x-forwarded-for", "203.0.113.77, 10.0.2.2")],
        )
        .await;
    assert_eq!(status, 429, "expected 429 for 203.0.113.77: {body}");

    // A different real client behind the same proxy keeps its own bucket.
    let (status, _, body) = env
        .send_peer_addr(
            "POST",
            "/admin/token",
            None,
            Some(&login),
            proxy,
            &[("x-forwarded-for", "203.0.113.78, 10.0.2.2")],
        )
        .await;
    assert_eq!(status, 200, "different client behind proxy: {body}");
}

// ---------------------------------------------------------------------------
// Authz matrix
// ---------------------------------------------------------------------------

#[tokio::test]
async fn admin_authz_matrix_matches_python_roles() {
    let env = SecurityEnv::with_security_fixtures().await;
    let superadmin = env.super_token().await;
    let qmanager = env.qmanager_token().await;
    let smanager = env.smanager_token().await;
    let moderator = env.moderator_token().await;
    let user = env.user_token(1);

    let cases: &[(&str, &str, Option<&String>, u16)] = &[
        ("GET", "/admin/users", None, 401),
        ("GET", "/admin/users", Some(&user), 401),
        ("GET", "/admin/users", Some(&qmanager), 403),
        ("GET", "/admin/users", Some(&smanager), 200),
        ("GET", "/admin/users", Some(&moderator), 200),
        ("GET", "/admin/users", Some(&superadmin), 200),
        ("GET", "/admin/questions", Some(&qmanager), 200),
        ("GET", "/admin/questions", Some(&smanager), 403),
        ("GET", "/admin/questions", Some(&moderator), 403),
        ("GET", "/admin/school-codes", Some(&smanager), 200),
        ("GET", "/admin/school-codes", Some(&qmanager), 403),
        ("GET", "/admin/school-codes", Some(&moderator), 403),
        ("GET", "/admin/export/users", Some(&superadmin), 200),
        ("GET", "/admin/export/users", Some(&qmanager), 403),
        ("GET", "/admin/export/users", Some(&smanager), 403),
        ("GET", "/admin/export/users", Some(&moderator), 403),
        ("GET", "/admin/audit", Some(&superadmin), 200),
        ("GET", "/admin/audit", Some(&smanager), 403),
        ("GET", "/admin/admins", Some(&smanager), 200),
        ("GET", "/admin/admins", Some(&qmanager), 403),
        ("GET", "/admin/admins", Some(&moderator), 200),
        ("GET", "/admin/me", Some(&user), 401),
        ("GET", "/admin/me", Some(&qmanager), 200),
    ];

    for (method, path, token, expected) in cases {
        let label = token
            .map(|token| {
                if token == &superadmin {
                    "superadmin"
                } else if token == &qmanager {
                    "qmanager"
                } else if token == &smanager {
                    "smanager"
                } else if token == &moderator {
                    "moderator"
                } else {
                    "user"
                }
            })
            .unwrap_or("anonymous");
        let (status, _, body) = env
            .send(method, path, token.map(String::as_str), None, &[])
            .await;
        assert_eq!(status, *expected, "{method} {path} as {label}: {body}");
    }

    // 403 detail text mirrors Python's require_permission exactly.
    let (status, _, body) = env
        .send("GET", "/admin/questions", Some(&smanager), None, &[])
        .await;
    assert_eq!(status, 403);
    let body: Value = serde_json::from_str(&body).expect("json body");
    assert_eq!(
        body["detail"],
        "Your role (school_manager) cannot access 'questions'."
    );

    // /admin/me exposes the same permission sets as ROLE_PERMISSIONS.
    let (status, _, body) = env
        .send("GET", "/admin/me", Some(&qmanager), None, &[])
        .await;
    assert_eq!(status, 200);
    let body: Value = serde_json::from_str(&body).expect("json body");
    let mut permissions: Vec<String> = body["permissions"]
        .as_array()
        .expect("permissions array")
        .iter()
        .map(|value| value.as_str().expect("permission string").to_string())
        .collect();
    permissions.sort();
    let mut expected = vec![
        "leaderboard".to_string(),
        "monitor".to_string(),
        "questions".to_string(),
    ];
    expected.sort();
    assert_eq!(permissions, expected);
}

#[tokio::test]
async fn inactive_admin_and_inactive_user_are_rejected() {
    let env = SecurityEnv::with_security_fixtures().await;

    let (status, _, body) = env
        .send(
            "POST",
            "/admin/token",
            None,
            Some(&json!({ "username": "retired", "password": "admin-old-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 401, "inactive admin login: {body}");
    let body: Value = serde_json::from_str(&body).expect("json body");
    assert_eq!(body["detail"], "Invalid admin credentials");

    let (status, _, body) = env
        .send(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "dave", "password": "user-dave-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 401, "inactive user login: {body}");

    // An active user works, and deactivating the account invalidates its
    // existing token server-side (no stale access after a status change).
    let (status, _, body) = env
        .send(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "user-alice-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 200, "active user login: {body}");

    let token = env.user_token(1);
    let (status, _, body) = env
        .send("GET", "/quiz/progress", Some(&token), None, &[])
        .await;
    assert_eq!(status, 200, "active token before deactivation: {body}");

    sqlx::query("UPDATE users SET is_active = 0 WHERE id = 1")
        .execute(&env.pool)
        .await
        .expect("deactivate alice");
    let (status, _, body) = env
        .send("GET", "/quiz/progress", Some(&token), None, &[])
        .await;
    assert_eq!(status, 401, "token after deactivation: {body}");
}

// ---------------------------------------------------------------------------
// Injection
// ---------------------------------------------------------------------------

#[tokio::test]
async fn sql_injection_cannot_authenticate_or_destroy_data() {
    let env = SecurityEnv::with_security_fixtures().await;

    for username in ["' OR 1=1 --", "admin' --", "' OR 1=1/*"] {
        let (status, _, body) = env
            .send(
                "POST",
                "/auth/login",
                None,
                Some(&json!({ "nickname": username, "password": "x" })),
                &[],
            )
            .await;
        assert_eq!(status, 401, "user login injection {username}: {body}");
        let body: Value = serde_json::from_str(&body).expect("json body");
        assert!(
            body.get("access_token").is_none(),
            "login injection {username} returned a token"
        );

        let (status, _, body) = env
            .send(
                "POST",
                "/admin/token",
                None,
                Some(&json!({ "username": username, "password": "x" })),
                &[],
            )
            .await;
        assert_eq!(status, 401, "admin login injection {username}: {body}");
    }

    // Parameterized writes: a SQL metacharacter payload is stored literally
    // and the questions table survives.
    let before = env.question_count().await;
    let token = env.super_token().await;
    let payload = "'; DROP TABLE questions; --";
    let (status, _, body) = env
        .send(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4",
                "subject": "Mathematics",
                "topic": "Injection",
                "difficulty": "Easy",
                "question": payload,
                "options": ["a", "b", "c", "d"],
                "answer_index": 0,
                "question_type": "mcq"
            })),
            &[],
        )
        .await;
    assert_eq!(status, 200, "create question: {body}");
    let body: Value = serde_json::from_str(&body).expect("json body");
    let id = body["id"].as_i64().expect("created question id");
    assert!(
        env.question_exists(id).await,
        "payload not stored literally"
    );
    assert_eq!(
        env.question_count().await,
        before + 1,
        "questions table altered"
    );

    let stored: String = sqlx::query_scalar("SELECT question FROM questions WHERE id = ?1")
        .bind(id)
        .fetch_one(&env.pool)
        .await
        .expect("stored question");
    assert_eq!(stored, payload, "payload was not stored verbatim");
}

// ---------------------------------------------------------------------------
// Cookie / CSRF posture
// ---------------------------------------------------------------------------

#[tokio::test]
async fn login_cookie_posture_and_no_secrets_in_body() {
    let env = SecurityEnv::with_security_fixtures().await;
    let (status, headers, body) = env
        .send(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "user-alice-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 200, "login: {body}");
    let body: Value = serde_json::from_str(&body).expect("json body");

    let cookie = header(&headers, "set-cookie").expect("Set-Cookie header");
    assert!(
        cookie.contains("HttpOnly"),
        "cookie missing HttpOnly: {cookie}"
    );
    assert!(cookie.contains("Secure"), "cookie missing Secure: {cookie}");
    assert!(
        cookie.contains("SameSite=Strict"),
        "cookie missing SameSite=Strict: {cookie}"
    );
    assert!(cookie.contains("Path=/"), "cookie missing Path=/: {cookie}");
    assert!(
        cookie.contains("Max-Age="),
        "cookie missing Max-Age: {cookie}"
    );
    assert!(
        !cookie.to_lowercase().contains("samesite=none"),
        "cookie must not be SameSite=None (CSRF exposure): {cookie}"
    );

    assert!(
        body.get("user").is_some(),
        "login body missing user: {body}"
    );
    let serialized = body.to_string();
    assert!(
        !serialized.contains("password_hash"),
        "login leaked password_hash"
    );
    assert!(!serialized.contains("$2b$"), "login leaked a password hash");
    assert!(
        body.get("access_token").is_none(),
        "login returned a bearer in the body; Python uses the HttpOnly cookie"
    );

    // Admin login is JSON-only (no user cookie) and leaks no hash.
    let (status, headers, body) = env
        .send(
            "POST",
            "/admin/token",
            None,
            Some(&json!({ "username": "superadmin", "password": "admin-super-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 200, "admin login: {body}");
    assert!(
        headers.get(axum::http::header::SET_COOKIE).is_none(),
        "admin login must not set a cookie"
    );
    assert!(!body.to_string().contains("password_hash"));
    assert!(!body.to_string().contains("$2b$"));
}

// ---------------------------------------------------------------------------
// CORS / WebSocket origins
// ---------------------------------------------------------------------------

#[tokio::test]
async fn cors_matches_python_origins_headers_and_credentials() {
    let env = SecurityEnv::with_origins(PYTHON_DEFAULT_ORIGINS).await;

    for origin in PYTHON_DEFAULT_ORIGINS {
        let (status, headers, _) = env
            .send("GET", "/health", None, None, &[("origin", *origin)])
            .await;
        assert_eq!(status, 200, "{origin}");
        assert_eq!(
            header(&headers, "access-control-allow-origin"),
            Some(*origin),
            "{origin} was not echoed"
        );
        assert_eq!(
            header(&headers, "access-control-allow-credentials"),
            Some("true")
        );
    }

    let (status, headers, _) = env
        .send(
            "GET",
            "/health",
            None,
            None,
            &[("origin", "https://evil.example")],
        )
        .await;
    assert_eq!(status, 200);
    assert!(
        header(&headers, "access-control-allow-origin").is_none(),
        "disallowed origin was allowed"
    );

    // Preflight mirrors Python's allow_methods/allow_headers (including Origin).
    let (status, headers, _) = env
        .send(
            "OPTIONS",
            "/auth/login",
            None,
            None,
            &[
                ("origin", "http://localhost:5173"),
                ("access-control-request-method", "POST"),
                (
                    "access-control-request-headers",
                    "authorization,content-type,x-requested-with,accept,origin",
                ),
            ],
        )
        .await;
    assert_eq!(status, 200, "preflight rejected: {headers:?}");
    let allow_headers = header(&headers, "access-control-allow-headers")
        .unwrap_or_default()
        .to_lowercase();
    for expected in [
        "authorization",
        "content-type",
        "x-requested-with",
        "accept",
        "origin",
    ] {
        assert!(
            allow_headers.contains(expected),
            "preflight allow-headers missing {expected}: {allow_headers}"
        );
    }
    let allow_methods = header(&headers, "access-control-allow-methods")
        .unwrap_or_default()
        .to_lowercase();
    for expected in ["get", "post", "put", "patch", "delete", "options"] {
        assert!(
            allow_methods.contains(expected),
            "preflight allow-methods missing {expected}: {allow_methods}"
        );
    }

    // Disallowed origin preflight is rejected and never grants credentials.
    let (status, headers, _) = env
        .send(
            "OPTIONS",
            "/auth/login",
            None,
            None,
            &[
                ("origin", "https://evil.example"),
                ("access-control-request-method", "POST"),
                ("access-control-request-headers", "authorization"),
            ],
        )
        .await;
    assert_eq!(status, 400, "disallowed preflight status: {status}");
    assert!(
        header(&headers, "access-control-allow-origin").is_none(),
        "disallowed preflight granted an origin"
    );
}

#[tokio::test]
async fn websocket_origin_is_covered_by_cors() {
    let env = SecurityEnv::with_origins(PYTHON_DEFAULT_ORIGINS).await;

    let disallowed = env
        .send(
            "OPTIONS",
            "/ws/duel/TEST",
            None,
            None,
            &[
                ("origin", "https://evil.example"),
                ("access-control-request-method", "GET"),
                ("access-control-request-headers", "connection,upgrade"),
            ],
        )
        .await;
    assert_eq!(
        disallowed.0, 400,
        "disallowed WS origin preflight status: {}",
        disallowed.0
    );
    assert!(
        header(&disallowed.1, "access-control-allow-origin").is_none(),
        "disallowed WS origin was allowed"
    );

    let allowed = env
        .send(
            "OPTIONS",
            "/ws/duel/TEST",
            None,
            None,
            &[
                ("origin", "http://localhost:5173"),
                ("access-control-request-method", "GET"),
                ("access-control-request-headers", "connection,upgrade"),
            ],
        )
        .await;
    assert_eq!(
        allowed.0, 200,
        "allowed WS origin preflight status: {}",
        allowed.0
    );
    assert_eq!(
        header(&allowed.1, "access-control-allow-origin"),
        Some("http://localhost:5173")
    );
}

// ---------------------------------------------------------------------------
// Body limits / security headers / redaction
// ---------------------------------------------------------------------------

#[tokio::test]
async fn oversized_body_is_rejected_with_413() {
    let env = SecurityEnv::new().await; // 64 KB configured limit
    let huge = "x".repeat(100 * 1024);
    let (status, _, body) = env
        .send_raw("POST", "/auth/login", None, &huge, None, &[])
        .await;
    assert_eq!(status, 413, "oversized body: {status} {body}");

    let (status, _, body) = env
        .send(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "user-alice-123" })),
            &[],
        )
        .await;
    assert_eq!(status, 200, "normal login after rejection: {body}");
}

#[tokio::test]
async fn security_headers_match_python() {
    let env = SecurityEnv::with_origins(PYTHON_DEFAULT_ORIGINS).await;
    let (status, headers, body) = env.send("GET", "/health", None, None, &[]).await;
    assert_eq!(status, 200);
    let body: Value = serde_json::from_str(&body).expect("json body");
    assert_eq!(body, json!({ "status": "ok", "service": "KwizBox" }));

    assert_eq!(header(&headers, "content-security-policy"), Some(CSP));
    assert_eq!(
        header(&headers, "strict-transport-security"),
        Some("max-age=31536000; includeSubDomains")
    );
    assert_eq!(header(&headers, "x-content-type-options"), Some("nosniff"));
    assert_eq!(header(&headers, "x-frame-options"), Some("DENY"));
    assert_eq!(
        header(&headers, "referrer-policy"),
        Some("strict-origin-when-cross-origin")
    );
    assert_eq!(
        header(&headers, "permissions-policy"),
        Some("geolocation=(), microphone=(), camera=()")
    );
    assert_eq!(
        header(&headers, "cross-origin-opener-policy"),
        Some("same-origin")
    );
    assert_eq!(
        header(&headers, "cross-origin-embedder-policy"),
        Some("require-corp")
    );
}

#[tokio::test]
async fn errors_do_not_leak_secrets_and_404_is_the_contract() {
    let env = SecurityEnv::with_security_fixtures().await;

    let (status, _, body) = env
        .send("GET", "/quiz/progress", Some("not-a-jwt"), None, &[])
        .await;
    assert_eq!(status, 401);
    let body: Value = serde_json::from_str(&body).expect("json body");
    assert_eq!(body["detail"], "Not authenticated");
    let text = body.to_string();
    assert!(!text.contains("admin-test-secret"), "JWT secret leaked");
    assert!(!text.contains("RUST_BACKTRACE"), "internal detail leaked");

    let (status, _, body) = env
        .send(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "definitely-wrong-secret" })),
            &[],
        )
        .await;
    assert_eq!(status, 401);
    assert!(
        !body.to_string().contains("definitely-wrong-secret"),
        "failed login echoed the password"
    );

    let (status, _, body) = env
        .send("GET", "/admin/does-not-exist", Some("x"), None, &[])
        .await;
    assert_eq!(status, 404);
    let body: Value = serde_json::from_str(&body).expect("json body");
    assert_eq!(body["detail"], "Not Found");

    let token = env.super_token().await;
    let (status, _, body) = env
        .send("GET", "/admin/export/questions", Some(&token), None, &[])
        .await;
    assert_eq!(status, 200);
    assert!(!body.contains("$2b$"), "export leaked a password hash");
    assert!(!body.contains("answer_index"), "export leaked answer keys");
    assert!(
        !body.contains("explanation"),
        "export leaked answer explanations"
    );
}

// ---------------------------------------------------------------------------
// Foreign keys
// ---------------------------------------------------------------------------

#[tokio::test]
async fn foreign_keys_match_python_default_and_enforce_when_enabled() {
    use kwizbox_backend::{database, schema};

    // Python leaves PRAGMA foreign_keys OFF by default, so the Rust default
    // (ENABLE_FOREIGN_KEYS=false) must also permit legacy orphan rows.
    let dir = tempfile::tempdir().expect("temp dir");
    let off_path = dir.path().join("off.db");
    let off = database::connect_path(&off_path, false)
        .await
        .expect("connect off");
    schema::ensure_schema(&off).await.expect("schema off");
    sqlx::query(
        "INSERT INTO audit_logs (admin_id, admin_username, action) \
         VALUES (999999, 'ghost', 'orphan.test')",
    )
    .execute(&off)
    .await
    .expect("FK off should allow a legacy orphan (Python default)");

    // With enforcement on (harness/main --enforce path), the same insert fails.
    let dir = tempfile::tempdir().expect("temp dir");
    let on_path = dir.path().join("on.db");
    let on = database::connect_path(&on_path, true)
        .await
        .expect("connect on");
    schema::ensure_schema(&on).await.expect("schema on");
    let result = sqlx::query(
        "INSERT INTO audit_logs (admin_id, admin_username, action) \
         VALUES (999999, 'ghost', 'orphan.test')",
    )
    .execute(&on)
    .await;
    assert!(result.is_err(), "FK on should reject orphan audit rows");
}
