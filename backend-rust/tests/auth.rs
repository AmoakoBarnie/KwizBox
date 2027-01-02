use axum::{
    body::{Body, Bytes},
    http::{header, HeaderMap, Request, StatusCode},
    Router,
};
use kwizbox_backend::{
    app,
    auth::{
        create_admin_token, create_token, create_token_with_exp, hash_password, verify_password,
    },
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
        jwt_secret: "test-secret".to_string(),
        allowed_origins: vec!["http://localhost:5173".parse().expect("origin")],
        // Match the production default: concurrent bcrypt-backed auth tests
        // can exceed two seconds on a shared runner without being hung.
        request_timeout_secs: 15,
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

fn build_request(
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<&str>,
) -> Request<Body> {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(token) = token {
        builder = builder.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }
    match body {
        Some(body) => builder
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(body.to_string()))
            .expect("request"),
        None => builder.body(Body::empty()).expect("request"),
    }
}

fn build_cookie_request(uri: &str, cookie: &str) -> Request<Body> {
    Request::builder()
        .uri(uri)
        .header(header::COOKIE, cookie)
        .body(Body::empty())
        .expect("request")
}

fn json_body(bytes: &[u8]) -> Value {
    serde_json::from_slice(bytes).expect("json body")
}

fn cookie_token(headers: &HeaderMap) -> String {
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

async fn insert_user(
    pool: &SqlitePool,
    nickname: &str,
    password: Option<&str>,
    is_guest: bool,
) -> i64 {
    let password_hash = password.map(|password| hash_password(password).expect("hash password"));
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users \
         (nickname, password_hash, is_guest, is_active, \
          avatar_skin, avatar_hat, avatar_accessory, avatar_gender) \
         VALUES (?1, ?2, ?3, 1, 'warm', 'none', 'none', 'male') \
         RETURNING id",
    )
    .bind(nickname)
    .bind(password_hash)
    .bind(if is_guest { 1 } else { 0 })
    .fetch_one(pool)
    .await
    .expect("insert user");
    id
}

async fn insert_admin(pool: &SqlitePool, username: &str, password: &str, role: &str) -> i64 {
    let password_hash = hash_password(password).expect("hash admin");
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO admin_users (username, password_hash, role, is_active) \
         VALUES (?1, ?2, ?3, 1) RETURNING id",
    )
    .bind(username)
    .bind(password_hash)
    .bind(role)
    .fetch_one(pool)
    .await
    .expect("insert admin");
    id
}

async fn insert_question(pool: &SqlitePool) -> i64 {
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO questions \
         (class_level, subject, topic, strand, difficulty, question, \
          option_a, option_b, option_c, option_d, answer_index, explanation, is_active) \
         VALUES ('B9', 'Mathematics', 'GuardProbe', 'Number', 'Easy', 'Guard question?', \
                 'A', 'B', 'C', 'D', 0, 'Guard explanation', 1) \
         RETURNING id",
    )
    .fetch_one(pool)
    .await
    .expect("insert question");
    id
}

async fn seed_dependencies(pool: &SqlitePool, user_id: i64) {
    let question_id = insert_question(pool).await;

    sqlx::query(
        "INSERT INTO quiz_sessions \
         (user_id, class_level, subject, total, correct, score, accuracy, status) \
         VALUES (?1, 'B9', 'Mathematics', 2, 1, 10, 0.5, 'completed')",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("quiz session");

    sqlx::query(
        "INSERT INTO subject_progress (user_id, class_level, subject) \
         VALUES (?1, 'B9', 'Mathematics')",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("subject progress");

    sqlx::query(
        "INSERT INTO topic_progress (user_id, class_level, subject, topic) \
         VALUES (?1, 'B9', 'Mathematics', 'GuardProbe')",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("topic progress");

    sqlx::query("INSERT INTO user_question_seen (user_id, question_id) VALUES (?1, ?2)")
        .bind(user_id)
        .bind(question_id)
        .execute(pool)
        .await
        .expect("question seen");

    sqlx::query(
        "INSERT INTO leaderboard_periods (user_id, kind, period, points) \
         VALUES (?1, 'manual', '2026-12-10', 10)",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("leaderboard period");

    sqlx::query(
        "INSERT INTO challenges \
         (code, creator_id, class_level, subject, question_ids, status) \
         VALUES ('RST001', ?1, 'B9', 'Mathematics', ?2, 'open')",
    )
    .bind(user_id)
    .bind(question_id.to_string())
    .execute(pool)
    .await
    .expect("challenge");

    sqlx::query(
        "INSERT INTO challenge_sessions \
         (challenge_code, player_id, score, correct, wrong, total, accuracy, status) \
         VALUES ('RST001', ?1, 0, 0, 0, 0, 0.0, 'completed')",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("challenge session");

    sqlx::query(
        "INSERT INTO school_codes (code, name, created_by, is_active) \
         VALUES ('RSTSCH', 'Guard School', ?1, 1)",
    )
    .bind(user_id)
    .execute(pool)
    .await
    .expect("school code");
}

async fn count(pool: &SqlitePool, sql: &'static str, id: i64) -> i64 {
    sqlx::query_scalar(sql)
        .bind(id)
        .fetch_one(pool)
        .await
        .expect("count")
}

#[tokio::test]
async fn admin_and_user_tokens_are_scoped() {
    let (router, _dir, pool) = app_with_db().await;
    let user_id = insert_user(&pool, "user1", Some("userpass"), false).await;
    let admin_id = insert_admin(&pool, "admin1", "adminpass", "super_admin").await;

    let user_token = create_token("test-secret", user_id, false, 600).unwrap();
    let admin_token = create_admin_token("test-secret", admin_id, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&admin_token), None),
    )
    .await;
    assert_eq!(status, 401);
    let body = json_body(&body);
    assert!(body["detail"]
        .as_str()
        .expect("detail")
        .contains("Admin tokens"));

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&admin_token), None),
    )
    .await;
    assert_eq!(status, 200);
    let body = json_body(&body);
    assert_eq!(body["role"], "super_admin");
    assert!(body["permissions"]
        .as_array()
        .expect("permissions")
        .contains(&json!("settings")));

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&user_token), None),
    )
    .await;
    assert_eq!(status, 401);
    assert_eq!(json_body(&body)["detail"], "Admin login required");
}

#[tokio::test]
async fn login_guest_and_admin_flows() {
    let (router, _dir, pool) = app_with_db().await;
    insert_user(&pool, "loginuser", Some("userpass"), false).await;
    insert_admin(&pool, "loginadmin", "adminpass", "moderator").await;

    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname":"loginuser","password":"userpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let token = cookie_token(&headers);
    let body = json_body(&body);
    assert_eq!(body["user"]["nickname"], "loginuser");
    assert_eq!(body["user"]["is_guest"], false);

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["nickname"], "loginuser");

    let (status, _, body) = send(
        &router,
        build_cookie_request("/auth/me", &format!("kwizbox_access={token}")),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["nickname"], "loginuser");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/token",
            None,
            Some(r#"{"username":"loginadmin","password":"adminpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let admin_token = json_body(&body)["access_token"]
        .as_str()
        .expect("admin token")
        .to_string();
    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&admin_token), None),
    )
    .await;
    assert_eq!(status, 200);
    let body = json_body(&body);
    assert_eq!(body["role"], "moderator");
    assert!(body["permissions"]
        .as_array()
        .expect("permissions")
        .contains(&json!("monitor")));

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname":"loginadmin","password":"adminpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));

    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/guest",
            None,
            Some(r#"{"nickname":"RustGuest","class_level":"B9"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let guest_token = cookie_token(&headers);
    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&guest_token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["is_guest"], true);
}

#[tokio::test]
async fn register_creates_user_and_rejects_duplicates() {
    let (router, _dir, _pool) = app_with_db().await;

    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/register",
            None,
            Some(
                r#"{"nickname":"NewUser","password":"newpass","class_level":"B9","age":12,"gender":"female"}"#,
            ),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let token = cookie_token(&headers);
    let body = json_body(&body);
    assert_eq!(body["user"]["nickname"], "NewUser");
    assert_eq!(body["user"]["is_guest"], false);
    assert_eq!(body["user"]["age"], 12);

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["nickname"], "NewUser");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/register",
            None,
            Some(r#"{"nickname":"NewUser","password":"anotherpass","class_level":"B9"}"#),
        ),
    )
    .await;
    assert_eq!(status, 409, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Nickname already taken");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/register",
            None,
            Some(r#"{"nickname":"Short","password":"short"}"#),
        ),
    )
    .await;
    assert_eq!(status, 400, "{}", String::from_utf8_lossy(&body));
    assert!(json_body(&body)["detail"]
        .as_str()
        .expect("detail")
        .contains("Password"));
}

#[tokio::test]
async fn inactive_admin_is_rejected() {
    let (router, _dir, pool) = app_with_db().await;
    let admin_id = insert_admin(&pool, "goneadmin", "adminpass", "super_admin").await;
    sqlx::query("UPDATE admin_users SET is_active = 0 WHERE id = ?1")
        .bind(admin_id)
        .execute(&pool)
        .await
        .expect("deactivate admin");
    let token = create_admin_token("test-secret", admin_id, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Admin login required");
}

#[tokio::test]
async fn guest_delete_removes_dependents_and_detaches_school_code() {
    let (router, _dir, pool) = app_with_db().await;
    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/guest",
            None,
            Some(r#"{"nickname":"RustGuest","class_level":"B9"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let token = cookie_token(&headers);
    let guest_id: i64 = sqlx::query_scalar("SELECT id FROM users WHERE nickname = 'RustGuest'")
        .fetch_one(&pool)
        .await
        .expect("guest id");
    seed_dependencies(&pool, guest_id).await;

    let (status, _, body) = send(
        &router,
        build_request("DELETE", "/auth/me", Some(&token), Some("{}")),
    )
    .await;
    assert_eq!(status, 204, "{}", String::from_utf8_lossy(&body));

    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM users WHERE id = ?1", guest_id).await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM quiz_sessions WHERE user_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM subject_progress WHERE user_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM topic_progress WHERE user_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM user_question_seen WHERE user_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM leaderboard_periods WHERE user_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenges WHERE creator_id = ?1",
            guest_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenge_sessions WHERE player_id = ?1",
            guest_id
        )
        .await,
        0
    );

    let (code, created_by): (String, Option<i64>) =
        sqlx::query_as("SELECT code, created_by FROM school_codes WHERE code = 'RSTSCH'")
            .fetch_one(&pool)
            .await
            .expect("school code survives detached");
    assert_eq!(code, "RSTSCH");
    assert_eq!(created_by, None);
}

#[tokio::test]
async fn delete_requires_password_and_deletes_all_dependents() {
    let (router, _dir, pool) = app_with_db().await;
    let user_id = insert_user(&pool, "deleteuser", Some("userpass"), false).await;
    seed_dependencies(&pool, user_id).await;
    let token = create_token("test-secret", user_id, false, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request(
            "DELETE",
            "/auth/me",
            Some(&token),
            Some(r#"{"password":"wrong"}"#),
        ),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM users WHERE id = ?1", user_id).await,
        1
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM quiz_sessions WHERE user_id = ?1",
            user_id
        )
        .await,
        1
    );

    let (status, _, body) = send(
        &router,
        build_request(
            "DELETE",
            "/auth/me",
            Some(&token),
            Some(r#"{"password":"userpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 204, "{}", String::from_utf8_lossy(&body));
    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM users WHERE id = ?1", user_id).await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM quiz_sessions WHERE user_id = ?1",
            user_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenges WHERE creator_id = ?1",
            user_id
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenge_sessions WHERE player_id = ?1",
            user_id
        )
        .await,
        0
    );
    let (created_by,): (Option<i64>,) =
        sqlx::query_as("SELECT created_by FROM school_codes WHERE code = 'RSTSCH'")
            .fetch_one(&pool)
            .await
            .expect("school code survives detached");
    assert_eq!(created_by, None);
}

#[test]
fn rust_verifies_python_bcrypt_hash() {
    const PYTHON_HASH: &str = "$2b$12$FMv.Icufp71g4QazO3GUUuyqQhaIsJdenhXj2Y2GJ8AVl.QQQdxlS";

    assert!(verify_password("parity-password", PYTHON_HASH));
    assert!(!verify_password("wrong-password", PYTHON_HASH));

    let hash = hash_password("rust-password").expect("hash password");
    assert!(hash.starts_with("$2"));
    assert!(verify_password("rust-password", &hash));
}

#[tokio::test]
async fn invalid_and_expired_tokens_are_rejected() {
    let (router, _dir, pool) = app_with_db().await;
    let user_id = insert_user(&pool, "tokentest", Some("userpass"), false).await;

    let expired = create_token_with_exp("test-secret", user_id, false, 1).unwrap();
    let wrong_secret = create_token("wrong-secret", user_id, false, 600).unwrap();

    for token in [expired.as_str(), wrong_secret.as_str()] {
        let (status, _, body) =
            send(&router, build_request("GET", "/auth/me", Some(token), None)).await;
        assert_eq!(
            status,
            401,
            "token {token} should be rejected: {}",
            String::from_utf8_lossy(&body)
        );
    }
}

#[tokio::test]
async fn avatar_and_password_flows() {
    let (router, _dir, pool) = app_with_db().await;
    insert_user(&pool, "AvatarUser", Some("oldpass"), false).await;

    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname":"AvatarUser","password": "oldpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let token = cookie_token(&headers);

    let (status, _, body) = send(
        &router,
        build_request(
            "PATCH",
            "/auth/me/avatar",
            Some(&token),
            Some(r#"{"skin":"deep","hat":"school_cap","accessory":"glasses","gender":"female"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let body = json_body(&body);
    assert_eq!(body["nickname"], "AvatarUser");
    assert_eq!(body["avatar"]["skin"], "deep");
    assert_eq!(body["avatar"]["hat"], "school_cap");
    assert_eq!(body["avatar"]["accessory"], "glasses");
    assert_eq!(body["avatar"]["gender"], "female");

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["avatar"]["skin"], "deep");

    let (status, _, body) = send(
        &router,
        build_request(
            "PATCH",
            "/auth/me/avatar",
            Some(&token),
            Some(r#"{"skin": "purple"}"#),
        ),
    )
    .await;
    assert_eq!(status, 400, "{}", String::from_utf8_lossy(&body));
    assert!(json_body(&body)["detail"]
        .as_str()
        .expect("detail")
        .contains("Invalid skin"));

    let (status, _, body) = send(
        &router,
        build_request("PATCH", "/auth/me/avatar", Some(&token), Some("{}")),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["avatar"]["skin"], "deep");

    let (status, _, body) = send(
        &router,
        build_request(
            "PUT",
            "/auth/me/password",
            Some(&token),
            Some(r#"{"current_password": "wrongpass","new_password": "newpass123"}"#),
        ),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Current password is incorrect");

    let (status, _, body) = send(
        &router,
        build_request(
            "PUT",
            "/auth/me/password",
            Some(&token),
            Some(r#"{"current_password": "oldpass","new_password": "newpass123"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Password updated successfully");

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Token has been revoked");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname": "AvatarUser","password": "oldpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));

    let (status, headers, body) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname": "AvatarUser","password": "newpass123"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let new_token = cookie_token(&headers);
    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&new_token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["nickname"], "AvatarUser");

    let guest_id = insert_user(&pool, "GuestAvatar", None, true).await;
    let guest_token = create_token("test-secret", guest_id, true, 600).unwrap();
    let (status, _, body) = send(
        &router,
        build_request(
            "PUT",
            "/auth/me/password",
            Some(&guest_token),
            Some(r#"{"current_password": "anything","new_password": "newpass123"}"#),
        ),
    )
    .await;
    assert_eq!(status, 400, "{}", String::from_utf8_lossy(&body));
    assert_eq!(
        json_body(&body)["detail"],
        "Guest accounts cannot change password"
    );
}

#[tokio::test]
async fn admin_crud_list_create_status_and_permissions() {
    let (router, _dir, pool) = app_with_db().await;
    let root_id = insert_admin(&pool, "rootadmin", "rootpass", "super_admin").await;
    let mod_id = insert_admin(&pool, "modadmin", "modpass", "moderator").await;
    let root_token = create_admin_token("test-secret", root_id, 600).unwrap();
    let mod_token = create_admin_token("test-secret", mod_id, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/admins", Some(&mod_token), None),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let list = json_body(&body);
    assert!(list.is_array());
    assert!(list
        .as_array()
        .unwrap()
        .iter()
        .any(|row| row["username"] == "rootadmin"));

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/admins",
            Some(&mod_token),
            Some(r#"{"username": "nope","password": "modpass","role": "moderator"}"#),
        ),
    )
    .await;
    assert_eq!(status, 403, "{}", String::from_utf8_lossy(&body));
    assert!(json_body(&body)["detail"]
        .as_str()
        .expect("detail")
        .contains("settings"));

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/admins",
            Some(&root_token),
            Some(
                r#"{"username": "newadmin","password": "newadminpass","full_name": "New Admin","role": "moderator"}"#,
            ),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let created = json_body(&body);
    let new_id = created["id"].as_i64().expect("id");
    assert_eq!(created["username"], "newadmin");
    assert_eq!(created["role"], "moderator");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/admins",
            Some(&root_token),
            Some(r#"{"username": "newadmin","password": "anotherpass","role": "moderator"}"#),
        ),
    )
    .await;
    assert_eq!(status, 400, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "username already exists");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/admins",
            Some(&root_token),
            Some(r#"{"username": "badrole","password": "anotherpass","role": "owner"}"#),
        ),
    )
    .await;
    assert_eq!(status, 400, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "invalid role");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/token",
            None,
            Some(r#"{"username": "newadmin","password": "newadminpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let new_token = json_body(&body)["access_token"]
        .as_str()
        .expect("access token")
        .to_string();
    assert!(!new_token.is_empty());

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            &format!("/admin/admins/{new_id}/status"),
            Some(&root_token),
            Some(r#"{"is_active": false}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "ok");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/token",
            None,
            Some(r#"{"username": "newadmin","password": "newadminpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            &format!("/admin/admins/{new_id}/status"),
            Some(&root_token),
            Some(r#"{"is_active": true}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&new_token), None),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Token has been revoked");

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/token",
            None,
            Some(r#"{"username": "newadmin","password": "newadminpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let reactivated_token = json_body(&body)["access_token"]
        .as_str()
        .expect("access token")
        .to_string();
    let (status, _, _) = send(
        &router,
        build_request("GET", "/admin/me", Some(&reactivated_token), None),
    )
    .await;
    assert_eq!(status, 200);
    assert!(!reactivated_token.is_empty());

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/admins", Some(&root_token), None),
    )
    .await;
    assert_eq!(status, 200);
    let list = json_body(&body);
    let new_admin = list
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["username"] == "newadmin")
        .expect("new admin in list");
    assert_eq!(new_admin["is_active"], true);

    let (status, _, body) = send(
        &router,
        build_request(
            "POST",
            "/admin/admins/999999/status",
            Some(&root_token),
            Some(r#"{"is_active": true}"#),
        ),
    )
    .await;
    assert_eq!(status, 404, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "admin not found");

    let create_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_logs WHERE action = 'admin.create' AND target = 'admin:newadmin'",
    )
    .fetch_one(&pool)
    .await
    .expect("audit count");
    assert_eq!(create_count, 1);
    let status_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_logs WHERE action = 'admin.status' AND target = 'admin:newadmin'",
    )
    .fetch_one(&pool)
    .await
    .expect("audit count");
    assert_eq!(status_count, 2);

    let user_id = insert_user(&pool, "AdminNope", Some("userpass"), false).await;
    let user_token = create_token("test-secret", user_id, false, 600).unwrap();
    let (status, _, _) = send(
        &router,
        build_request("GET", "/admin/admins", Some(&user_token), None),
    )
    .await;
    assert_eq!(status, 401);
}

#[tokio::test]
async fn login_rate_limit_returns_429() {
    let (router, _dir, _pool) = app_with_db().await;
    let body = r#"{"nickname": "nobody", "password": "wrongpass"}"#;

    for _ in 0..15 {
        let (status, _, body) = send(
            &router,
            build_request("POST", "/auth/login", None, Some(body)),
        )
        .await;
        assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    }

    let (status, headers, body) = send(
        &router,
        build_request("POST", "/auth/login", None, Some(body)),
    )
    .await;
    assert_eq!(status, 429, "{}", String::from_utf8_lossy(&body));
    // Python/slowapi contract, captured in tests/fixtures/admin/rate_limit_429.json:
    // the slowapi error body and no Retry-After header.
    assert_eq!(
        json_body(&body)["error"],
        "Rate limit exceeded: 15 per 1 minute"
    );
    assert!(
        !headers.contains_key(header::RETRY_AFTER),
        "Python slowapi sends no Retry-After"
    );
}

#[tokio::test]
async fn logout_revokes_current_token_only() {
    let (router, _dir, pool) = app_with_db().await;
    let user_id = insert_user(&pool, "LogoutUser", Some("userpass"), false).await;
    let token1 = create_token("test-secret", user_id, false, 600).unwrap();
    let token2 = create_token("test-secret", user_id, false, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request("POST", "/auth/logout", Some(&token1), None),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "logged out");

    let (status, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token1), None),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Token has been revoked");

    let (status, _, _) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token2), None),
    )
    .await;
    assert_eq!(status, 200);
}

#[tokio::test]
async fn admin_logout_revokes_token_and_audits() {
    let (router, _dir, pool) = app_with_db().await;
    let admin_id = insert_admin(&pool, "logoutadmin", "adminpass", "moderator").await;
    let token = create_admin_token("test-secret", admin_id, 600).unwrap();

    let (status, _, body) = send(
        &router,
        build_request("POST", "/admin/logout", Some(&token), None),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "logged out");

    let (status, _, body) = send(
        &router,
        build_request("GET", "/admin/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 401, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["detail"], "Token has been revoked");

    let audit_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM audit_logs WHERE action = 'admin.logout' AND target = 'admin:logoutadmin'",
    )
    .fetch_one(&pool)
    .await
    .expect("audit count");
    assert_eq!(audit_count, 1);
}

#[tokio::test]
async fn user_logout_clears_cookie_and_is_safe_to_repeat() {
    let (router, _dir, pool) = app_with_db().await;
    let id = insert_user(&pool, "CookieLogout", Some("userpass"), false).await;
    let token = create_token("test-secret", id, false, 600).unwrap();
    for credential in [Some(token.as_str()), Some(token.as_str()), None] {
        let (status, headers, body) = send(
            &router,
            build_request("POST", "/auth/logout", credential, None),
        )
        .await;
        assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
        let cookie = headers.get(header::SET_COOKIE).unwrap().to_str().unwrap();
        for flag in [
            "kwizbox_access=;",
            "Path=/",
            "HttpOnly",
            "Secure",
            "SameSite=Strict",
            "Max-Age=0",
        ] {
            assert!(cookie.contains(flag), "missing {flag}: {cookie}");
        }
    }
    let (status, _, _) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    assert_eq!(status, 401);
}

#[tokio::test]
async fn optional_quiz_auth_does_not_resolve_revoked_old_epoch_or_disabled_users() {
    let (router, _dir, pool) = app_with_db().await;
    let id = insert_user(&pool, "OptionalGuard", Some("userpass"), false).await;
    insert_question(&pool).await;
    let token = create_token("test-secret", id, false, 600).unwrap();
    let body = json!({"class_level":"B9","subject":"Mathematics","count":1}).to_string();
    let (status, headers, bytes) = send(
        &router,
        build_request("POST", "/quiz/pack", Some(&token), Some(&body)),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&bytes));
    assert!(headers.contains_key("x-session-id"));
    let (status, _, _) = send(
        &router,
        build_request("POST", "/auth/logout", Some(&token), None),
    )
    .await;
    assert_eq!(status, 200);
    for stage in 0..3 {
        let credential = if stage == 0 {
            token.clone()
        } else {
            let user = kwizbox_backend::auth::find_user(&pool, id)
                .await
                .unwrap()
                .unwrap();
            let version = kwizbox_backend::auth::token_version(&pool, id, false)
                .await
                .unwrap();
            let credential =
                kwizbox_backend::auth::create_user_token("test-secret", &user, &version, 600)
                    .unwrap();
            if stage == 1 {
                kwizbox_backend::auth::bump_token_version(&pool, id, false)
                    .await
                    .unwrap();
            } else {
                sqlx::query("UPDATE users SET is_active=0 WHERE id=?1")
                    .bind(id)
                    .execute(&pool)
                    .await
                    .unwrap();
            }
            credential
        };
        let (status, headers, bytes) = send(
            &router,
            build_request("POST", "/quiz/pack", Some(&credential), Some(&body)),
        )
        .await;
        assert_eq!(
            status,
            200,
            "anonymous play remains available: {}",
            String::from_utf8_lossy(&bytes)
        );
        assert!(
            !headers.contains_key("x-session-id"),
            "stage {stage} resolved an invalid account"
        );
        let attempt = headers.get("x-quiz-attempt-id").unwrap().to_str().unwrap();
        let owner: Option<i64> =
            sqlx::query_scalar("SELECT user_id FROM quiz_attempts WHERE attempt_id=?1")
                .bind(attempt)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(owner, None);
    }
    let sessions: i64 = sqlx::query_scalar("SELECT count(*) FROM quiz_sessions WHERE user_id=?1")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(sessions, 1);
}

#[tokio::test]
async fn registered_login_selects_account_after_an_older_guest_with_same_nickname() {
    let (router, _dir, pool) = app_with_db().await;
    let guest_id = insert_user(&pool, "SharedNickname", None, true).await;
    let payload =
        json!({"nickname":"SharedNickname","password":"userpass","class_level":"B9"}).to_string();
    let (status, _, body) = send(
        &router,
        build_request("POST", "/auth/register", None, Some(&payload)),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    let registered_id = json_body(&body)["user"]["id"].as_i64().unwrap();
    assert_ne!(registered_id, guest_id);
    let (status, _, body) = send(
        &router,
        build_request("POST", "/auth/login", None, Some(&payload)),
    )
    .await;
    assert_eq!(status, 200, "{}", String::from_utf8_lossy(&body));
    assert_eq!(json_body(&body)["user"]["id"], registered_id);
    assert_eq!(json_body(&body)["user"]["is_guest"], false);
}

#[tokio::test]
async fn account_deletion_clears_cookie_and_removes_owned_attempts() {
    let (router, _dir, pool) = app_with_db().await;
    let id = insert_user(&pool, "DeleteAttemptOwner", Some("userpass"), false).await;
    sqlx::query("INSERT INTO user_avatar_style(user_id, hair) VALUES(?1, 'twists')")
        .bind(id)
        .execute(&pool)
        .await
        .unwrap();
    insert_question(&pool).await;
    let token = create_token("test-secret", id, false, 600).unwrap();
    let pack = json!({"class_level":"B9","subject":"Mathematics","count":1}).to_string();
    let (status, _, _) = send(
        &router,
        build_request("POST", "/quiz/pack", Some(&token), Some(&pack)),
    )
    .await;
    assert_eq!(status, 200);
    let (status, headers, _) = send(
        &router,
        build_request(
            "DELETE",
            "/auth/me",
            Some(&token),
            Some(r#"{"password":"userpass"}"#),
        ),
    )
    .await;
    assert_eq!(status, 204);
    assert!(headers
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("Max-Age=0"));
    for query in [
        "SELECT count(*) FROM users WHERE id=?1",
        "SELECT count(*) FROM user_avatar_style WHERE user_id=?1",
        "SELECT count(*) FROM quiz_attempts WHERE user_id=?1",
        "SELECT count(*) FROM quiz_sessions WHERE user_id=?1",
    ] {
        let count: i64 = sqlx::query_scalar(query)
            .bind(id)
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 0);
    }
}

#[tokio::test]
async fn avatar_style_requires_ownership_and_persists_across_legacy_patches() {
    let (router, _dir, pool) = app_with_db().await;
    insert_user(&pool, "Dresser", Some("oldpass"), false).await;
    let (_, headers, _) = send(
        &router,
        build_request(
            "POST",
            "/auth/login",
            None,
            Some(r#"{"nickname":"Dresser","password":"oldpass"}"#),
        ),
    )
    .await;
    let token = cookie_token(&headers);
    let patch = |data| build_request("PATCH", "/auth/me/avatar", Some(&token), Some(data));
    let (status, _, _) = send(
        &router,
        patch(r#"{"hair":"puffs","outfit":"forest","hat":"beanie"}"#),
    )
    .await;
    assert_eq!(status, 200);
    for (invalid, code) in [
        (r#"{"outfit":"royal","hair":"twists","hat":"sun_hat"}"#, 403),
        (r#"{"outfit":"not-an-outfit"}"#, 400),
        (r#"{"hair":"invalid"}"#, 400),
    ] {
        let (status, _, _) = send(&router, patch(invalid)).await;
        assert_eq!(status, code);
    }
    let (status, _, body) = send(&router, patch(r#"{"accessory":"glasses"}"#)).await;
    let saved = json_body(&body);
    assert_eq!(status, 200);
    assert_eq!(saved["avatar"]["hair"], "puffs");
    assert_eq!(saved["avatar"]["outfit"], "forest");
    assert_eq!(saved["avatar"]["hat"], "beanie");
    let (status, _, body) = send(&router, patch(r#"{"outfit":"heritage"}"#)).await;
    assert_eq!(status, 200);
    assert_eq!(json_body(&body)["avatar"]["outfit"], "heritage");
    sqlx::query("INSERT INTO user_cosmetics(user_id,cosmetic_id,purchased_at) SELECT id,'royal',1 FROM users WHERE nickname='Dresser'").execute(&pool).await.unwrap();
    let (status, _, _) = send(&router, patch(r#"{"outfit":"royal"}"#)).await;
    assert_eq!(status, 200);
    let (_, _, body) = send(
        &router,
        build_request("GET", "/auth/me", Some(&token), None),
    )
    .await;
    let saved = json_body(&body);
    assert_eq!(saved["avatar"]["outfit"], "royal");
    assert_eq!(saved["avatar"]["hair"], "puffs");
    assert_eq!(saved["avatar"]["accessory"], "glasses");
    let debits: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(debits, 0);
}
