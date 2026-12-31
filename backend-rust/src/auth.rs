//! JWT auth, password hashing and request extractors.
//!
//! The claim shape and rejection rules mirror the Python backend:
//! - user tokens carry `sub`, `guest`, `jti`, `ver` and `exp`;
//! - admin tokens carry `sub`, `admin: true`, `jti`, `ver` and `exp`;
//! - an admin token is rejected on user routes and a user token on admin routes;
//! - `ver` is a per-account epoch and `jti` is revoked individually on logout;
//! - password changes and admin status changes bump the account epoch.

use std::time::{SystemTime, UNIX_EPOCH};

use axum::extract::FromRequestParts;
use axum::http::{header, request::Parts, HeaderMap, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, SqlitePool};

use crate::state::AppState;

pub const DEFAULT_ACCESS_TTL_SECS: i64 = 60 * 60 * 24 * 30;
pub const DEFAULT_ADMIN_TTL_SECS: i64 = 60 * 60 * 2;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    #[serde(default)]
    pub guest: bool,
    #[serde(default)]
    pub admin: bool,
    #[serde(default)]
    pub jti: Option<String>,
    #[serde(default)]
    pub ver: Option<String>,
    pub exp: usize,
}

#[derive(Debug, Clone, FromRow)]
pub struct UserRow {
    pub id: i64,
    pub nickname: String,
    pub class_level: Option<String>,
    pub school_code: Option<String>,
    pub is_guest: bool,
    pub password_hash: Option<String>,
    pub is_active: bool,
    pub age: Option<i64>,
    pub gender: Option<String>,
    pub lifetime_score: Option<i64>,
    pub total_questions: Option<i64>,
    pub total_correct: Option<i64>,
    pub current_streak: Option<i64>,
    pub longest_streak: Option<i64>,
    pub last_played: Option<String>,
    pub avatar_skin: Option<String>,
    pub avatar_hat: Option<String>,
    pub avatar_accessory: Option<String>,
    pub avatar_gender: Option<String>,
    pub avatar_hair: Option<String>,
    pub avatar_outfit: Option<String>,
}

pub(crate) const USER_BY_ID: &str = "SELECT id, nickname, class_level, school_code, \
COALESCE(is_guest, 0) AS is_guest, password_hash, \
COALESCE(is_active, 1) AS is_active, age, gender, lifetime_score, \
total_questions, total_correct, current_streak, longest_streak, \
CAST(last_played AS TEXT) AS last_played, \
avatar_skin, avatar_hat, avatar_accessory, avatar_gender, \
hair AS avatar_hair, outfit AS avatar_outfit \
FROM users LEFT JOIN user_avatar_style ON user_avatar_style.user_id = users.id WHERE id = ?1";

const USER_BY_NICKNAME: &str = "SELECT id, nickname, class_level, school_code, \
COALESCE(is_guest, 0) AS is_guest, password_hash, \
COALESCE(is_active, 1) AS is_active, age, gender, lifetime_score, \
total_questions, total_correct, current_streak, longest_streak, \
CAST(last_played AS TEXT) AS last_played, \
avatar_skin, avatar_hat, avatar_accessory, avatar_gender, \
hair AS avatar_hair, outfit AS avatar_outfit \
FROM users LEFT JOIN user_avatar_style ON user_avatar_style.user_id = users.id WHERE nickname = ?1 AND COALESCE(is_guest, 0) = 0 ORDER BY id LIMIT 1";

const ADMIN_BY_ID: &str = "SELECT id, username, full_name, password_hash, role, \
COALESCE(is_active, 1) AS is_active, CAST(last_login AS TEXT) AS last_login \
FROM admin_users WHERE id = ?1";

const ADMIN_BY_USERNAME: &str = "SELECT id, username, full_name, password_hash, role, \
COALESCE(is_active, 1) AS is_active, CAST(last_login AS TEXT) AS last_login \
FROM admin_users WHERE username = ?1 LIMIT 1";

#[derive(Debug, Clone, FromRow)]
pub struct AdminRow {
    pub id: i64,
    pub username: String,
    pub full_name: Option<String>,
    pub password_hash: String,
    pub role: String,
    pub is_active: bool,
    pub last_login: Option<String>,
}

#[derive(Debug)]
pub enum AuthError {
    Unauthorized(&'static str),
    Forbidden(String),
    BadRequest(String),
    Conflict(&'static str),
    NotFound(String),
    Internal(&'static str),
}

impl IntoResponse for AuthError {
    fn into_response(self) -> Response {
        let (status, detail): (StatusCode, String) = match self {
            AuthError::Unauthorized(detail) => (StatusCode::UNAUTHORIZED, detail.to_string()),
            AuthError::Forbidden(detail) => (StatusCode::FORBIDDEN, detail),
            AuthError::BadRequest(detail) => (StatusCode::BAD_REQUEST, detail),
            AuthError::Conflict(detail) => (StatusCode::CONFLICT, detail.to_string()),
            AuthError::NotFound(detail) => (StatusCode::NOT_FOUND, detail),
            AuthError::Internal(detail) => (StatusCode::INTERNAL_SERVER_ERROR, detail.to_string()),
        };
        let mut response = (status, Json(serde_json::json!({ "detail": detail }))).into_response();
        if status == StatusCode::UNAUTHORIZED {
            response
                .headers_mut()
                .insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
        }
        response
    }
}

pub fn hash_password(password: &str) -> Result<String, AuthError> {
    bcrypt::hash(password, bcrypt::DEFAULT_COST)
        .map_err(|_| AuthError::Internal("Could not hash password"))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    bcrypt::verify(password, hash).unwrap_or(false)
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
}

fn new_jti() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let counter = COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{:016x}{:016x}", now_secs(), counter)
}

const EPOCH_USER_PREFIX: &str = "auth.epoch.user.";
const EPOCH_ADMIN_PREFIX: &str = "auth.epoch.admin.";
const REVOKED_PREFIX: &str = "auth.rev.";

fn revoked_key(jti: &str) -> String {
    // Keep the key within the 40-char system_settings limit while using the
    // counter-heavy tail of the jti so short counters cannot collide.
    let start = jti.len().saturating_sub(24);
    format!("{REVOKED_PREFIX}{}", &jti[start..])
}

pub async fn token_version(
    pool: &SqlitePool,
    subject: i64,
    is_admin: bool,
) -> Result<String, AuthError> {
    let key = if is_admin {
        format!("{EPOCH_ADMIN_PREFIX}{subject}")
    } else {
        format!("{EPOCH_USER_PREFIX}{subject}")
    };
    let value: Option<String> =
        sqlx::query_scalar("SELECT value FROM system_settings WHERE \"key\" = ?1")
            .bind(&key)
            .fetch_optional(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not read token version"))?;
    Ok(value.unwrap_or_else(|| "0".to_string()))
}

pub async fn bump_token_version(
    pool: &SqlitePool,
    subject: i64,
    is_admin: bool,
) -> Result<(), AuthError> {
    let key = if is_admin {
        format!("{EPOCH_ADMIN_PREFIX}{subject}")
    } else {
        format!("{EPOCH_USER_PREFIX}{subject}")
    };
    let current: i64 =
        sqlx::query_scalar("SELECT CAST(value AS INTEGER) FROM system_settings WHERE \"key\" = ?1")
            .bind(&key)
            .fetch_optional(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not read token version"))?
            .unwrap_or(0);
    let next = current.saturating_add(1);

    sqlx::query(
        "INSERT INTO system_settings (\"key\", value, updated_at, updated_by) \
         VALUES (?1, ?2, CURRENT_TIMESTAMP, NULL) \
         ON CONFLICT(\"key\") DO UPDATE SET \
         value = excluded.value, updated_at = CURRENT_TIMESTAMP",
    )
    .bind(&key)
    .bind(next.to_string())
    .execute(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not bump token version"))?;
    Ok(())
}

pub async fn revoke_token(pool: &SqlitePool, jti: &str, exp_secs: u64) -> Result<(), AuthError> {
    let key = revoked_key(jti);
    sqlx::query(
        "INSERT INTO system_settings (\"key\", value, updated_at, updated_by) \
         VALUES (?1, ?2, CURRENT_TIMESTAMP, NULL) \
         ON CONFLICT(\"key\") DO UPDATE SET \
         value = excluded.value, updated_at = CURRENT_TIMESTAMP",
    )
    .bind(&key)
    .bind(exp_secs.to_string())
    .execute(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not revoke token"))?;
    Ok(())
}

pub async fn token_is_revoked(pool: &SqlitePool, jti: &str) -> Result<bool, AuthError> {
    let key = revoked_key(jti);
    let value: Option<String> =
        sqlx::query_scalar("SELECT value FROM system_settings WHERE \"key\" = ?1")
            .bind(&key)
            .fetch_optional(pool)
            .await
            .map_err(|_| AuthError::Internal("Could not read token revocation"))?;
    match value {
        Some(raw) => match raw.parse::<u64>() {
            Ok(exp) if exp > now_secs() => Ok(true),
            Ok(_) => {
                sqlx::query("DELETE FROM system_settings WHERE \"key\" = ?1")
                    .bind(&key)
                    .execute(pool)
                    .await
                    .map_err(|_| AuthError::Internal("Could not prune token revocation"))?;
                Ok(false)
            }
            Err(_) => Ok(false),
        },
        None => Ok(false),
    }
}

async fn ensure_token_active(
    pool: &SqlitePool,
    claims: &Claims,
    subject: i64,
    is_admin: bool,
) -> Result<(), AuthError> {
    let version = claims.ver.as_deref().unwrap_or("0");
    if version != token_version(pool, subject, is_admin).await? {
        return Err(AuthError::Unauthorized("Token has been revoked"));
    }
    if let Some(jti) = claims.jti.as_deref() {
        if token_is_revoked(pool, jti).await? {
            return Err(AuthError::Unauthorized("Token has been revoked"));
        }
    }
    Ok(())
}

pub fn create_token_with_exp(
    secret: &str,
    user_id: i64,
    is_guest: bool,
    exp_secs: u64,
) -> Result<String, AuthError> {
    let claims = Claims {
        sub: user_id.to_string(),
        guest: is_guest,
        admin: false,
        jti: Some(new_jti()),
        ver: Some("0".to_string()),
        exp: exp_secs as usize,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_ref()),
    )
    .map_err(|_| AuthError::Internal("Could not create token"))
}

pub fn create_token(
    secret: &str,
    user_id: i64,
    is_guest: bool,
    ttl_secs: i64,
) -> Result<String, AuthError> {
    let exp = now_secs().saturating_add(ttl_secs.max(0) as u64);
    create_token_with_exp(secret, user_id, is_guest, exp)
}

pub fn create_admin_token(secret: &str, admin_id: i64, ttl_secs: i64) -> Result<String, AuthError> {
    let exp = now_secs().saturating_add(ttl_secs.max(0) as u64);
    let claims = Claims {
        sub: admin_id.to_string(),
        guest: false,
        admin: true,
        jti: Some(new_jti()),
        ver: Some("0".to_string()),
        exp: exp as usize,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_ref()),
    )
    .map_err(|_| AuthError::Internal("Could not create token"))
}

pub fn create_user_token(
    secret: &str,
    user: &UserRow,
    ver: &str,
    ttl_secs: i64,
) -> Result<String, AuthError> {
    let exp = now_secs().saturating_add(ttl_secs.max(0) as u64);
    let claims = Claims {
        sub: user.id.to_string(),
        guest: user.is_guest,
        admin: false,
        jti: Some(new_jti()),
        ver: Some(ver.to_string()),
        exp: exp as usize,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_ref()),
    )
    .map_err(|_| AuthError::Internal("Could not create token"))
}

pub fn create_admin_token_for(
    secret: &str,
    admin: &AdminRow,
    ver: &str,
    ttl_secs: i64,
) -> Result<String, AuthError> {
    let exp = now_secs().saturating_add(ttl_secs.max(0) as u64);
    let claims = Claims {
        sub: admin.id.to_string(),
        guest: false,
        admin: true,
        jti: Some(new_jti()),
        ver: Some(ver.to_string()),
        exp: exp as usize,
    };
    encode(
        &Header::new(Algorithm::HS256),
        &claims,
        &EncodingKey::from_secret(secret.as_ref()),
    )
    .map_err(|_| AuthError::Internal("Could not create token"))
}

pub(crate) fn decode_token(secret: &str, token: &str) -> Option<Claims> {
    let validation = Validation::new(Algorithm::HS256);
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_ref()),
        &validation,
    )
    .ok()
    .map(|data| data.claims)
}

pub(crate) fn token_from_headers(headers: &HeaderMap) -> Option<String> {
    if let Some(cookie) = headers
        .get(header::COOKIE)
        .and_then(|value| value.to_str().ok())
    {
        for part in cookie.split(';') {
            let part = part.trim();
            if let Some(value) = part.strip_prefix("kwizbox_access=") {
                return Some(value.to_string());
            }
        }
    }

    headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .map(str::to_string)
}

pub async fn find_user(pool: &sqlx::SqlitePool, id: i64) -> Result<Option<UserRow>, sqlx::Error> {
    sqlx::query_as::<_, UserRow>(USER_BY_ID)
        .bind(id)
        .fetch_optional(pool)
        .await
}

pub async fn find_user_by_nickname(
    pool: &sqlx::SqlitePool,
    nickname: &str,
) -> Result<Option<UserRow>, sqlx::Error> {
    sqlx::query_as::<_, UserRow>(USER_BY_NICKNAME)
        .bind(nickname)
        .fetch_optional(pool)
        .await
}

pub async fn find_admin(pool: &sqlx::SqlitePool, id: i64) -> Result<Option<AdminRow>, sqlx::Error> {
    sqlx::query_as::<_, AdminRow>(ADMIN_BY_ID)
        .bind(id)
        .fetch_optional(pool)
        .await
}

pub async fn find_admin_by_username(
    pool: &sqlx::SqlitePool,
    username: &str,
) -> Result<Option<AdminRow>, sqlx::Error> {
    sqlx::query_as::<_, AdminRow>(ADMIN_BY_USERNAME)
        .bind(username)
        .fetch_optional(pool)
        .await
}

/// Resolve the user behind an optional credential, mirroring Python's
/// `optional_user`: no credential, an invalid/expired token, or an admin token
/// all yield `None`; an unknown/inactive user id also yields `None`. Unlike the
/// mandatory extractor this never rejects the request.
pub async fn optional_user(
    pool: &SqlitePool,
    secret: &str,
    headers: &HeaderMap,
) -> Option<UserRow> {
    let token = token_from_headers(headers)?;
    let claims = decode_token(secret, &token)?;
    if claims.admin {
        return None;
    }
    let user_id: i64 = claims.sub.parse().ok()?;
    let user = find_user(pool, user_id).await.ok().flatten()?;
    if !user.is_active
        || ensure_token_active(pool, &claims, user_id, false)
            .await
            .is_err()
    {
        return None;
    }
    Some(user)
}

pub struct AuthSession {
    pub user: UserRow,
    pub claims: Claims,
}

impl FromRequestParts<AppState> for AuthSession {
    type Rejection = AuthError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let token = token_from_headers(&parts.headers)
            .ok_or(AuthError::Unauthorized("Not authenticated"))?;
        let claims = decode_token(&state.config.jwt_secret, &token)
            .ok_or(AuthError::Unauthorized("Not authenticated"))?;
        if claims.admin {
            return Err(AuthError::Unauthorized(
                "Admin tokens cannot access user accounts",
            ));
        }
        let user_id: i64 = claims
            .sub
            .parse()
            .map_err(|_| AuthError::Unauthorized("Not authenticated"))?;
        let user = find_user(&state.pool, user_id)
            .await
            .map_err(|_| AuthError::Internal("Not authenticated"))?
            .ok_or(AuthError::Unauthorized("Not authenticated"))?;
        if !user.is_active {
            return Err(AuthError::Unauthorized("Not authenticated"));
        }
        ensure_token_active(&state.pool, &claims, user_id, false).await?;
        Ok(AuthSession { user, claims })
    }
}

pub struct AdminSession {
    pub admin: AdminRow,
    pub claims: Claims,
}

impl FromRequestParts<AppState> for AdminSession {
    type Rejection = AuthError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let token = token_from_headers(&parts.headers)
            .ok_or(AuthError::Unauthorized("Admin login required"))?;
        let claims = decode_token(&state.config.jwt_secret, &token)
            .ok_or(AuthError::Unauthorized("Admin login required"))?;
        if !claims.admin {
            return Err(AuthError::Unauthorized("Admin login required"));
        }
        let admin_id: i64 = claims
            .sub
            .parse()
            .map_err(|_| AuthError::Unauthorized("Admin login required"))?;
        let admin = find_admin(&state.pool, admin_id)
            .await
            .map_err(|_| AuthError::Internal("Admin login required"))?
            .filter(|admin| admin.is_active)
            .ok_or(AuthError::Unauthorized("Admin login required"))?;
        ensure_token_active(&state.pool, &claims, admin_id, true).await?;
        Ok(AdminSession { admin, claims })
    }
}

pub struct AuthUser {
    pub user: UserRow,
}

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AuthError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let session = AuthSession::from_request_parts(parts, state).await?;
        Ok(AuthUser { user: session.user })
    }
}

pub struct AdminUser {
    pub admin: AdminRow,
}

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AuthError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let session = AdminSession::from_request_parts(parts, state).await?;
        Ok(AdminUser {
            admin: session.admin,
        })
    }
}

fn role_permissions(role: &str) -> &'static [&'static str] {
    match role {
        "super_admin" => &[
            "users",
            "questions",
            "schools",
            "leaderboard",
            "monitor",
            "settings",
            "export",
            "audit",
        ],
        "question_manager" => &["questions", "leaderboard", "monitor"],
        "school_manager" => &["schools", "users", "leaderboard", "monitor"],
        "moderator" => &["users", "leaderboard", "monitor"],
        _ => &[],
    }
}

impl AdminRow {
    pub fn permissions(&self) -> Vec<&'static str> {
        let mut permissions = role_permissions(&self.role).to_vec();
        permissions.sort();
        permissions
    }

    pub fn require_permission(&self, scope: &str) -> Result<(), AuthError> {
        if self.permissions().contains(&scope) {
            Ok(())
        } else {
            Err(AuthError::Forbidden(format!(
                "Your role ({}) cannot access '{scope}'.",
                self.role
            )))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sorted<'a>(values: &'a [&'a str]) -> Vec<&'a str> {
        let mut values = values.to_vec();
        values.sort();
        values
    }

    #[test]
    fn permission_matrix_matches_python() {
        assert_eq!(
            sorted(role_permissions("super_admin")),
            vec![
                "audit",
                "export",
                "leaderboard",
                "monitor",
                "questions",
                "schools",
                "settings",
                "users"
            ]
        );
        assert_eq!(
            sorted(role_permissions("question_manager")),
            vec!["leaderboard", "monitor", "questions"]
        );
        assert_eq!(
            sorted(role_permissions("school_manager")),
            vec!["leaderboard", "monitor", "schools", "users"]
        );
        assert_eq!(
            sorted(role_permissions("moderator")),
            vec!["leaderboard", "monitor", "users"]
        );
        assert!(role_permissions("unknown").is_empty());
    }

    #[test]
    fn require_permission_enforces_the_matrix() {
        let admin = AdminRow {
            id: 1,
            username: "admin".into(),
            full_name: None,
            password_hash: String::new(),
            role: "moderator".into(),
            is_active: true,
            last_login: None,
        };
        assert!(admin.require_permission("users").is_ok());
        assert!(admin.require_permission("settings").is_err());
    }
}
