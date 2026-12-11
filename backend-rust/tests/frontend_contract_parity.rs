//! Phase 11: frontend compatibility contract (Cookie vs Bearer).
//!
//! The frontend sends the user JWT in the HttpOnly `kwizbox_access` cookie
//! (`credentials: 'include'`) and uses a Bearer token only for admin routes.
//! These tests pin that contract against the Python backend:
//!   * user login sets `kwizbox_access` with HttpOnly/Secure/SameSite=Strict,
//!     Path=/ and a Max-Age, and `/auth/me` works with the cookie alone;
//!   * the cookie wins over a stale Bearer token (the api.js comment);
//!   * admin login returns a Bearer token in the JSON (not the user cookie),
//!     `/admin/me` accepts it, and a user token/cookie is rejected (401).

#[path = "common/admin_harness.rs"]
mod admin_harness;
#[path = "common/parity_harness.rs"]
mod parity_harness;

use axum::http::{header, HeaderMap};

use parity_harness::{cookie_token, Env};
use serde_json::json;

fn cookie_headers(headers: &HeaderMap) -> String {
    headers
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|value| value.to_str().expect("set-cookie").to_string())
        .collect::<Vec<_>>()
        .join("\n")
}

#[tokio::test]
async fn user_login_sets_cookie_and_cookie_auth_works() {
    let env = Env::new().await;
    let (status, headers, body) = env
        .call(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "password123" })),
        )
        .await;
    // Register first: the Env seeds no users.
    let _ = (status, headers, body);
    let token = env.register("alice", "password123").await;
    let (status, headers, body) = env
        .call(
            "POST",
            "/auth/login",
            None,
            Some(&json!({ "nickname": "alice", "password": "password123" })),
        )
        .await;
    assert_eq!(status, 200, "login failed: {body}");
    let cookies = cookie_headers(&headers);
    assert!(
        cookies.contains("kwizbox_access="),
        "missing cookie: {cookies}"
    );
    assert!(
        cookies.contains("HttpOnly"),
        "cookie not HttpOnly: {cookies}"
    );
    assert!(cookies.contains("Secure"), "cookie not Secure: {cookies}");
    assert!(
        cookies.contains("SameSite=Strict"),
        "cookie not SameSite=Strict: {cookies}"
    );
    assert!(cookies.contains("Path=/"), "cookie not Path=/: {cookies}");
    assert!(
        cookies.contains("Max-Age="),
        "cookie missing Max-Age: {cookies}"
    );

    let minted = cookie_token(&headers);
    // Register and login mint separate tokens (fresh jti/iat); the contract
    // is the cookie attributes + cookie auth, not token equality.
    let _ = token;

    let (status, _, body) = env
        .call_cookie(
            "GET",
            "/auth/me",
            Some(&format!("kwizbox_access={minted}")),
            None,
            None,
        )
        .await;
    assert_eq!(status, 200, "cookie auth failed: {body}");
    assert_eq!(body["nickname"], "alice");
}

#[tokio::test]
async fn user_cookie_wins_over_stale_bearer() {
    let env = Env::new().await;
    let alice = env.register("alice", "password123").await;
    let bob = env.register("bob", "password123").await;

    let (status, _, body) = env
        .call_cookie(
            "GET",
            "/auth/me",
            Some(&format!("kwizbox_access={alice}")),
            Some(&bob),
            None,
        )
        .await;
    assert_eq!(status, 200, "cookie+bearer failed: {body}");
    assert_eq!(
        body["nickname"], "alice",
        "cookie must win over stale Bearer"
    );
}

#[tokio::test]
async fn admin_bearer_rejects_user_cookie_and_token() {
    let env = admin_harness::AdminEnv::new().await;
    let admin = env.super_token().await;
    let user = env.user_token(1);

    let (status, _headers, body) = env.call("GET", "/admin/me", Some(&admin), None).await;
    assert_eq!(status, 200, "admin bearer failed: {body}");

    // Admin login must not hand the user a `kwizbox_access` cookie.
    let (status, headers, body) = env
        .call(
            "POST",
            "/admin/token",
            None,
            Some(&json!({
                "username": "superadmin",
                "password": env.credentials()["admins"]["superadmin"]
                    .as_str()
                    .expect("superadmin password"),
            })),
        )
        .await;
    assert_eq!(status, 200, "admin login failed: {body}");
    let cookies = cookie_headers(&headers);
    assert!(
        !cookies.contains("kwizbox_access="),
        "admin login must not set the user cookie: {cookies}"
    );

    // A user token is not an admin token.
    let (status, _, body) = env.call("GET", "/admin/me", Some(&user), None).await;
    assert_eq!(status, 401, "user token accepted on /admin/me: {body}");

    // ...and a user cookie is not accepted either.
    let (status, _, body) = env
        .call_cookie(
            "GET",
            "/admin/me",
            Some(&format!("kwizbox_access={user}")),
            None,
            None,
        )
        .await;
    assert_eq!(status, 401, "user cookie accepted on /admin/me: {body}");
}
