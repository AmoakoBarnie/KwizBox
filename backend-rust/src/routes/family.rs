//! Family / guardian controls.
//!
//! Every social feature is private by default. A user with no family row, or a
//! family whose permissions are all zero, can still study privately: quiz
//! packs, progress and saved practice are untouched. Public leaderboard reads
//! remain anonymous but are sanitised by their handlers; the school/class
//! aggregates and all challenge/duel traffic require an explicit permission.
//!
//! The PIN is a product control, not a certified legal-consent mechanism. It is
//! stored only as a bcrypt hash, is rate-limited and lockout-backed, and never
//! leaves the server. Authorisation tokens are random, stored hashed and
//! short-lived.

use axum::{
    extract::{FromRequestParts, Json, State},
    http::request::Parts,
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::auth::{hash_password, verify_password, AuthError, AuthUser, UserRow};
use crate::error::AppError;
use crate::state::AppState;

impl From<sqlx::Error> for AuthError {
    fn from(_value: sqlx::Error) -> Self {
        AuthError::Internal("database error")
    }
}

impl From<AppError> for AuthError {
    fn from(value: AppError) -> Self {
        match value {
            AppError::BadRequestDetail(d) => AuthError::BadRequest(d),
            // Conflict/Internal carry only static text: never leak database or
            // internals detail to a client.
            AppError::ConflictDetail(_) => {
                AuthError::Conflict("This request conflicts with the current state.")
            }
            AppError::NotFoundDetail(d) => AuthError::NotFound(d),
            AppError::GoneDetail(_) => {
                AuthError::Unauthorized("This resource is no longer available.")
            }
            AppError::UnprocessableDetail(d) => AuthError::BadRequest(d),
            _ => AuthError::Internal("Internal server error."),
        }
    }
}

pub const PERMISSION_KEYS: [&str; 5] = [
    "leaderboard",
    "challenges",
    "duels",
    "sharing",
    "profile_visible",
];

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Permissions {
    #[serde(default)]
    pub leaderboard: bool,
    #[serde(default)]
    pub challenges: bool,
    #[serde(default)]
    pub duels: bool,
    #[serde(default)]
    pub sharing: bool,
    #[serde(default)]
    pub profile_visible: bool,
}

impl Permissions {
    pub fn allows(&self, key: &str) -> bool {
        match key {
            "leaderboard" => self.leaderboard,
            "challenges" => self.challenges,
            "duels" => self.duels,
            "sharing" => self.sharing,
            "profile_visible" => self.profile_visible,
            _ => false,
        }
    }

    /// Whitelisted patch: unknown keys are ignored rather than honoured.
    pub fn apply(&mut self, patch: &Permissions) {
        self.leaderboard |= patch.leaderboard;
        self.challenges |= patch.challenges;
        self.duels |= patch.duels;
        self.sharing |= patch.sharing;
        self.profile_visible |= patch.profile_visible;
    }

    pub fn any(&self) -> bool {
        PERMISSION_KEYS.iter().any(|key| self.allows(key))
    }
}

#[derive(Debug, Clone)]
pub struct Family {
    pub id: i64,
    pub alias: String,
    pub role: &'static str,
    pub permissions: Permissions,
}

#[derive(Serialize)]
pub struct FamilyStatus {
    pub configured: bool,
    pub role: Option<&'static str>,
    pub alias: Option<String>,
    pub permissions: Permissions,
    pub pin_locked: bool,
    pub retry_after_secs: u64,
    pub active_authorizations: u32,
}

#[derive(Deserialize)]
pub struct SetupRequest {
    pub pin: String,
}

#[derive(Deserialize)]
pub struct PinRequest {
    pub pin: String,
}

#[derive(Deserialize)]
pub struct PermissionsRequest {
    #[serde(default)]
    pub permissions: Permissions,
}

#[derive(Serialize)]
pub struct AuthorizeResponse {
    pub token: String,
    pub expires_at: i64,
    pub scope: &'static str,
}

const PIN_MIN: usize = 6;
const PIN_MAX: usize = 12;
const MAX_PIN_FAILURES: u32 = 5;
const LOCKOUT_SECS: i64 = 900;
const AUTHORIZATION_TTL_SECS: i64 = 900;

fn now() -> i64 {
    // Seconds since the Unix epoch without adding a date-time dependency.
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn validate_pin(pin: &str) -> Result<(), AppError> {
    let len = pin.len();
    if !(PIN_MIN..=PIN_MAX).contains(&len) || !pin.as_bytes().iter().all(|b| b.is_ascii_digit()) {
        return Err(AppError::BadRequestDetail("PIN must be 6-12 digits".into()));
    }
    Ok(())
}

fn token_hash(token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(token.as_bytes());
    hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn random_alias() -> String {
    // Server-generated, non-identifying: no nickname, school or class material.
    const ALPHABET: &[u8] = b"abcdefghijkmnopqrstuvwxyz23456789";
    use rand::RngCore;
    let mut bytes = [0u8; 10];
    rand::thread_rng().fill_bytes(&mut bytes);
    let suffix: String = bytes
        .iter()
        .map(|b| ALPHABET[*b as usize % ALPHABET.len()] as char)
        .collect();
    format!("kwiz-{suffix}")
}

async fn load_family(pool: &sqlx::SqlitePool, user_id: i64) -> Result<Option<Family>, AppError> {
    let row: Option<(i64, String, String, String)> = sqlx::query_as(
        "SELECT a.id, a.alias, m.role, p.leaderboard || '|' || p.challenges || '|' || p.duels
           || '|' || p.sharing || '|' || p.profile_visible
           FROM family_accounts a
           JOIN family_members m ON m.family_id = a.id AND m.user_id = ?1
           JOIN family_permissions p ON p.family_id = a.id
           WHERE a.user_id = ?1 AND a.revoked_at IS NULL",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|(id, alias, role, flags)| {
        let parts: Vec<&str> = flags.split('|').collect();
        let permissions = Permissions {
            leaderboard: parts.first().map(|v| *v == "1").unwrap_or(false),
            challenges: parts.get(1).map(|v| *v == "1").unwrap_or(false),
            duels: parts.get(2).map(|v| *v == "1").unwrap_or(false),
            sharing: parts.get(3).map(|v| *v == "1").unwrap_or(false),
            profile_visible: parts.get(4).map(|v| *v == "1").unwrap_or(false),
        };
        Family {
            id,
            alias,
            role: if role == "guardian" {
                "guardian"
            } else {
                "child"
            },
            permissions,
        }
    }))
}

async fn status_for(pool: &sqlx::SqlitePool, user: &UserRow) -> Result<FamilyStatus, AppError> {
    let family = load_family(pool, user.id).await?;
    let Some(family) = family else {
        return Ok(FamilyStatus {
            configured: false,
            role: None,
            alias: None,
            permissions: Permissions::default(),
            pin_locked: false,
            retry_after_secs: 0,
            active_authorizations: 0,
        });
    };
    let (_failures, locked_until): (i64, Option<i64>) =
        sqlx::query_as("SELECT pin_failures, locked_until FROM family_accounts WHERE id = ?1")
            .bind(family.id)
            .fetch_one(pool)
            .await?;
    let current = now();
    let retry_after = match locked_until {
        Some(until) if until > current => (until - current).max(0) as u64,
        _ => 0,
    };
    let active: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM family_authorizations WHERE family_id = ?1 AND expires_at > ?2",
    )
    .bind(family.id)
    .bind(current)
    .fetch_one(pool)
    .await?;
    Ok(FamilyStatus {
        configured: true,
        role: Some(family.role),
        alias: Some(family.alias),
        permissions: family.permissions,
        pin_locked: retry_after > 0,
        retry_after_secs: retry_after,
        active_authorizations: active.max(0) as u32,
    })
}

async fn family_or_404(pool: &sqlx::SqlitePool, user_id: i64) -> Result<Family, AppError> {
    load_family(pool, user_id)
        .await?
        .ok_or_else(|| AppError::BadRequestDetail("This account has no family group.".into()))
}

// ---------------------------------------------------------------------------
// Extractors: every social route resolves its permission server-side.
// ---------------------------------------------------------------------------

pub struct ChallengeGate(pub UserRow);
pub struct LeaderboardGate(pub UserRow);
pub struct DuelGate(pub UserRow);
pub struct SharingGate(pub UserRow);

macro_rules! gate {
    ($name:ident, $flag:expr, $guardian_only:expr) => {
        impl FromRequestParts<AppState> for $name {
            type Rejection = AuthError;
            async fn from_request_parts(
                parts: &mut Parts,
                state: &AppState,
            ) -> Result<Self, Self::Rejection> {
                let AuthUser { user } = AuthUser::from_request_parts(parts, state).await?;
                let family = load_family(&state.pool, user.id).await?.ok_or_else(|| {
                    AuthError::Forbidden("No family group is enabled for this account.".into())
                })?;
                if $guardian_only && family.role != "guardian" {
                    return Err(AuthError::Forbidden(
                        "Only the guardian can use this family feature.".into(),
                    ));
                }
                if !family.permissions.allows($flag) {
                    return Err(AuthError::Forbidden(
                        "This family feature is disabled by the guardian.".into(),
                    ));
                }
                Ok($name(user))
            }
        }
    };
}

gate!(ChallengeGate, "challenges", false);
gate!(LeaderboardGate, "leaderboard", false);
gate!(DuelGate, "duels", false);
gate!(SharingGate, "sharing", false);

// Guardian-only operations (setup/authorize/permissions/pin/revoke).
pub struct GuardianSession(pub UserRow, pub Family);

impl FromRequestParts<AppState> for GuardianSession {
    type Rejection = AuthError;
    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser { user } = AuthUser::from_request_parts(parts, state).await?;
        let family = load_family(&state.pool, user.id).await?.ok_or_else(|| {
            AuthError::Forbidden("No family group is enabled for this account.".into())
        })?;
        if family.role != "guardian" {
            return Err(AuthError::Forbidden(
                "Only the guardian can manage family controls.".into(),
            ));
        }
        Ok(GuardianSession(user, family))
    }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

pub fn router() -> axum::Router<AppState> {
    use axum::routing::{get, post};
    axum::Router::new()
        .route("/auth/family", get(status))
        .route("/auth/family/setup", post(setup))
        .route("/auth/family/authorize", post(authorize))
        .route("/auth/family/permissions", post(update_permissions))
        .route("/auth/family/pin", post(change_pin))
        .route("/auth/family/revoke", post(revoke))
}

async fn status(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
) -> Result<Json<FamilyStatus>, AuthError> {
    Ok(Json(status_for(&state.pool, &auth).await?))
}

async fn setup(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
    Json(payload): Json<SetupRequest>,
) -> Result<Json<FamilyStatus>, AuthError> {
    validate_pin(&payload.pin)?;
    if load_family(&state.pool, auth.id).await?.is_some() {
        return Err(AppError::ConflictDetail(
            "This account already has a family group.".to_string(),
        )
        .into());
    }
    let pin_hash = hash_password(&payload.pin)
        .map_err(|_| AppError::Internal(sqlx::Error::Protocol("PIN hashing failed".into())))?;
    let alias = random_alias();
    let ts = now();
    let mut tx = state.pool.begin().await?;
    sqlx::query(
        "INSERT INTO family_accounts (user_id, alias, pin_hash, created_at) VALUES (?1, ?2, ?3, ?4)",
    )
    .bind(auth.id)
    .bind(&alias)
    .bind(&pin_hash)
    .bind(ts)
    .execute(&mut *tx)
    .await?;
    let family_id: i64 = sqlx::query_scalar("SELECT last_insert_rowid()")
        .fetch_one(&mut *tx)
        .await?;
    sqlx::query(
        "INSERT INTO family_members (family_id, user_id, role, joined_at) VALUES (?1, ?2, 'guardian', ?3)",
    )
    .bind(family_id)
    .bind(auth.id)
    .bind(ts)
    .execute(&mut *tx)
    .await?;
    // Default private: every permission starts at zero.
    sqlx::query(
        "INSERT INTO family_permissions (family_id, leaderboard, challenges, duels, sharing, profile_visible)
         VALUES (?1, 0, 0, 0, 0, 0)",
    )
    .bind(family_id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Json(status_for(&state.pool, &auth).await?))
}

async fn authorize(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
    Json(payload): Json<PinRequest>,
) -> Result<Json<AuthorizeResponse>, AuthError> {
    validate_pin(&payload.pin)?;
    let family = family_or_404(&state.pool, auth.id).await?;
    if family.role != "guardian" {
        return Err(AuthError::Forbidden(
            "Only the guardian can create a family authorization.".into(),
        ));
    }
    let (hash, failures, locked_until): (String, i64, Option<i64>) = sqlx::query_as(
        "SELECT pin_hash, pin_failures, locked_until FROM family_accounts WHERE user_id = ?1",
    )
    .bind(auth.id)
    .fetch_one(&state.pool)
    .await?;
    let current = now();
    if locked_until.map(|until| until > current).unwrap_or(false) {
        return Err(
            AppError::BadRequestDetail("Too many attempts. Try again later.".into()).into(),
        );
    }
    if !verify_password(&payload.pin, &hash) {
        let failures = failures + 1;
        let lock = if failures >= MAX_PIN_FAILURES as i64 {
            Some(current + LOCKOUT_SECS)
        } else {
            None
        };
        sqlx::query(
            "UPDATE family_accounts SET pin_failures = ?1, locked_until = ?2 WHERE user_id = ?3",
        )
        .bind(failures)
        .bind(lock)
        .bind(auth.id)
        .execute(&state.pool)
        .await?;
        return Err(AuthError::Unauthorized("Incorrect PIN."));
    }
    let token: String = rand::random::<u32>().to_string() + &random_alias();
    let token = token.replace(' ', "");
    let token = format!("fam_{}", token);
    let hash_token = token_hash(&token);
    sqlx::query(
        "INSERT INTO family_authorizations (family_id, guardian_user_id, token_hash, expires_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
    )
    .bind(family.id)
    .bind(auth.id)
    .bind(&hash_token)
    .bind(current + AUTHORIZATION_TTL_SECS)
    .bind(current)
    .execute(&state.pool)
    .await?;
    sqlx::query(
        "UPDATE family_accounts SET pin_failures = 0, locked_until = NULL WHERE user_id = ?1",
    )
    .bind(auth.id)
    .execute(&state.pool)
    .await?;
    Ok(Json(AuthorizeResponse {
        token,
        expires_at: current + AUTHORIZATION_TTL_SECS,
        scope: "permissions",
    }))
}

async fn update_permissions(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
    headers: axum::http::HeaderMap,
    Json(payload): Json<PermissionsRequest>,
) -> Result<Json<FamilyStatus>, AuthError> {
    let family = family_or_404(&state.pool, auth.id).await?;
    if family.role != "guardian" {
        return Err(AuthError::Forbidden(
            "Only the guardian can change family permissions.".into(),
        ));
    }
    let token = headers
        .get("x-family-authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| {
            AppError::BadRequestDetail("Missing x-family-authorization header.".into())
        })?;
    let hash_token = token_hash(token);
    let stored: Option<(i64, i64)> = sqlx::query_as(
        "SELECT family_id, expires_at FROM family_authorizations WHERE token_hash = ?1",
    )
    .bind(&hash_token)
    .fetch_optional(&state.pool)
    .await?;
    let (auth_family, expires) =
        stored.ok_or(AuthError::Unauthorized("Authorization is invalid."))?;
    if expires < now() || auth_family != family.id {
        return Err(AuthError::Unauthorized(
            "Authorization is expired or does not belong to this family.",
        ));
    }
    let mut permissions = family.permissions;
    permissions.apply(&payload.permissions);
    sqlx::query(
        "UPDATE family_permissions
         SET leaderboard = ?2, challenges = ?3, duels = ?4, sharing = ?5, profile_visible = ?6
         WHERE family_id = ?1",
    )
    .bind(family.id)
    .bind(permissions.leaderboard as i64)
    .bind(permissions.challenges as i64)
    .bind(permissions.duels as i64)
    .bind(permissions.sharing as i64)
    .bind(permissions.profile_visible as i64)
    .execute(&state.pool)
    .await?;
    // A changed permission set invalidates prior authorizations: the new state
    // must be re-approved explicitly.
    sqlx::query("DELETE FROM family_authorizations WHERE family_id = ?1")
        .bind(family.id)
        .execute(&state.pool)
        .await?;
    Ok(Json(status_for(&state.pool, &auth).await?))
}

#[derive(Deserialize)]
pub struct PinChangeRequest {
    pub current_pin: String,
    pub pin: String,
}

async fn change_pin(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
    headers: axum::http::HeaderMap,
    Json(payload): Json<PinChangeRequest>,
) -> Result<Json<FamilyStatus>, AuthError> {
    let family = family_or_404(&state.pool, auth.id).await?;
    if family.role != "guardian" {
        return Err(AuthError::Forbidden(
            "Only the guardian can change the PIN.".into(),
        ));
    }
    let token = headers
        .get("x-family-authorization")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| {
            AppError::BadRequestDetail("Missing x-family-authorization header.".into())
        })?;
    if !authorize_token(&state.pool, token, family.id, auth.id).await? {
        return Err(AuthError::Unauthorized(
            "Authorization is invalid or expired.",
        ));
    }
    validate_pin(&payload.pin)?;
    let (current_hash,): (String,) =
        sqlx::query_as("SELECT pin_hash FROM family_accounts WHERE user_id = ?1")
            .bind(auth.id)
            .fetch_one(&state.pool)
            .await?;
    if !verify_password(&payload.current_pin, &current_hash) {
        return Err(AuthError::Unauthorized("Current PIN is incorrect."));
    }
    let new_hash = hash_password(&payload.pin)
        .map_err(|_| AppError::Internal(sqlx::Error::Protocol("PIN hashing failed".into())))?;
    sqlx::query("UPDATE family_accounts SET pin_hash = ?1, pin_failures = 0, locked_until = NULL WHERE user_id = ?2")
        .bind(new_hash)
        .bind(auth.id)
        .execute(&state.pool)
        .await?;
    // Rotating the credential invalidates every outstanding authorization.
    sqlx::query("DELETE FROM family_authorizations WHERE family_id = ?1")
        .bind(family.id)
        .execute(&state.pool)
        .await?;
    Ok(Json(status_for(&state.pool, &auth).await?))
}

async fn revoke(
    State(state): State<AppState>,
    AuthUser { user: auth }: AuthUser,
    Json(_payload): Json<serde_json::Value>,
) -> Result<Json<FamilyStatus>, AuthError> {
    let family = family_or_404(&state.pool, auth.id).await?;
    if family.role != "guardian" {
        return Err(AuthError::Forbidden(
            "Only the guardian can revoke authorizations.".into(),
        ));
    }
    sqlx::query("DELETE FROM family_authorizations WHERE family_id = ?1")
        .bind(family.id)
        .execute(&state.pool)
        .await?;
    Ok(Json(status_for(&state.pool, &auth).await?))
}

async fn authorize_token(
    pool: &sqlx::SqlitePool,
    token: &str,
    family_id: i64,
    guardian_id: i64,
) -> Result<bool, AppError> {
    let row: Option<(i64, i64)> = sqlx::query_as(
        "SELECT family_id, guardian_user_id FROM family_authorizations WHERE token_hash = ?1 AND expires_at > ?2",
    )
    .bind(token_hash(token))
    .bind(now())
    .fetch_optional(pool)
    .await?;
    Ok(row
        .map(|(f, g)| f == family_id && g == guardian_id)
        .unwrap_or(false))
}
