//! Auth routes: register, login, guest, profile, account deletion and admin
//! login/me. The contract mirrors the Python backend's `/auth` and `/admin`
//! routes; request validation and some derived profile aggregates stay with
//! the later parity slices.

use axum::{
    extract::{Json, Path, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post, put},
    Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

type Password = String;

use crate::auth::{
    bump_token_version, create_admin_token_for, create_user_token, find_admin_by_username,
    find_user, find_user_by_nickname, hash_password, revoke_token, token_version, verify_password,
    AdminRow, AdminSession, AdminUser, AuthError, UserRow,
};
use crate::progress;
use crate::state::AppState;

#[derive(Serialize)]
struct Avatar {
    #[serde(skip_serializing_if = "Option::is_none")]
    hair: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    outfit: Option<String>,
    skin: String,
    hat: String,
    accessory: String,
    gender: String,
}

#[derive(Serialize)]
struct PublicUser {
    id: i64,
    nickname: String,
    class_level: Option<String>,
    school_code: Option<String>,
    is_guest: bool,
    age: Option<i64>,
    gender: Option<String>,
    lifetime_score: i64,
    total_questions: i64,
    total_correct: i64,
    current_streak: i64,
    longest_streak: i64,
    progress: Option<Value>,
    avatar: Avatar,
}

#[derive(Deserialize)]
struct RegisterRequest {
    nickname: String,
    password: String,
    #[serde(default)]
    class_level: Option<String>,
    #[serde(default)]
    school_code: Option<String>,
    #[serde(default)]
    age: Option<i64>,
    #[serde(default)]
    gender: Option<String>,
}

#[derive(Deserialize)]
struct LoginRequest {
    nickname: String,
    password: String,
}

#[derive(Deserialize)]
struct GuestRequest {
    #[serde(default)]
    nickname: Option<String>,
    #[serde(default)]
    class_level: Option<String>,
    #[serde(default)]
    school_code: Option<String>,
    #[serde(default)]
    age: Option<i64>,
    #[serde(default)]
    gender: Option<String>,
}

#[derive(Deserialize)]
struct AdminLoginRequest {
    username: String,
    password: String,
}

#[derive(Deserialize)]
struct DeleteAccountRequest {
    #[serde(default)]
    password: Option<String>,
}

#[derive(Deserialize)]
struct AvatarUpdateRequest {
    hair: Option<String>,
    outfit: Option<String>,
    #[serde(default)]
    skin: Option<String>,
    #[serde(default)]
    hat: Option<String>,
    #[serde(default)]
    accessory: Option<String>,
    #[serde(default)]
    gender: Option<String>,
}

#[derive(Deserialize)]
struct PasswordChangeRequest {
    current_password: Password,
    new_password: Password,
}

const VALID_CLASSES: &[&str] = &["B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"];
const VALID_GENDERS: &[&str] = &["male", "female", "other"];
const VALID_HAIR: &[&str] = &["original", "curls", "puffs", "twists"];
const FREE_UNIFORMS: &[&str] = &["classic", "cocoa", "forest", "heritage"];
const VALID_AVATAR_SKINS: &[&str] = &["cool", "deep", "light", "warm"];
const VALID_AVATAR_HATS: &[&str] = &["beanie", "kente_cap", "none", "school_cap", "sun_hat"];
const VALID_AVATAR_ACCESSORIES: &[&str] = &[
    "bow_tie",
    "glasses",
    "necklace",
    "none",
    "school_bag",
    "watch",
];
const VALID_AVATAR_GENDERS: &[&str] = &["female", "male"];

fn bad_request(detail: impl Into<String>) -> AuthError {
    AuthError::BadRequest(detail.into())
}

fn not_found(detail: impl Into<String>) -> AuthError {
    AuthError::NotFound(detail.into())
}

fn validate_avatar(
    field: &str,
    value: Option<&str>,
    valid: &[&str],
    default: &str,
) -> Result<String, AuthError> {
    match value {
        None => Ok(default.to_string()),
        Some(value) if valid.contains(&value) => Ok(value.to_string()),
        Some(value) => Err(bad_request(format!(
            "Invalid {field} '{value}'. Must be one of: {}",
            valid.join(", ")
        ))),
    }
}

fn public_user_with_progress(user: &UserRow, progress: Option<Value>) -> PublicUser {
    let skin = user
        .avatar_skin
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or("warm");
    let hat = user
        .avatar_hat
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or("none");
    let accessory = user
        .avatar_accessory
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or("none");
    let avatar_gender = user
        .avatar_gender
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or("male");

    PublicUser {
        id: user.id,
        nickname: user.nickname.clone(),
        class_level: user.class_level.clone(),
        school_code: user.school_code.clone(),
        is_guest: user.is_guest,
        age: user.age,
        gender: user.gender.clone(),
        lifetime_score: user.lifetime_score.unwrap_or(0),
        total_questions: user.total_questions.unwrap_or(0),
        total_correct: user.total_correct.unwrap_or(0),
        current_streak: user.current_streak.unwrap_or(0),
        longest_streak: user.longest_streak.unwrap_or(0),
        progress,
        avatar: Avatar {
            hair: user.avatar_hair.clone(),
            outfit: user.avatar_outfit.clone(),
            skin: skin.to_string(),
            hat: hat.to_string(),
            accessory: accessory.to_string(),
            gender: avatar_gender.to_string(),
        },
    }
}

fn token_response(token: &str, user: &PublicUser, ttl_secs: i64) -> Response {
    let body = json!({ "detail": "ok", "user": user });
    let mut response = Json(body).into_response();
    let cookie = format!(
        "kwizbox_access={token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age={ttl_secs}"
    );
    if let Ok(value) = HeaderValue::from_str(&cookie) {
        response.headers_mut().insert(header::SET_COOKIE, value);
    }
    response
}

fn expire_session_cookie(mut response: Response) -> Response {
    response.headers_mut().insert(
        header::SET_COOKIE,
        HeaderValue::from_static(
            "kwizbox_access=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT",
        ),
    );
    response
}

fn validate_registration(body: &RegisterRequest) -> Result<(), AuthError> {
    if !(2..=40).contains(&body.nickname.chars().count()) {
        return Err(bad_request("Nickname must be between 2 and 40 characters"));
    }
    if !(6..=100).contains(&body.password.len()) {
        return Err(bad_request("Password must be between 6 and 100 characters"));
    }
    if let Some(class_level) = &body.class_level {
        if !VALID_CLASSES.contains(&class_level.as_str()) {
            return Err(bad_request("class_level must be one of B4-B9 or S1-S3"));
        }
    }
    if let Some(age) = body.age {
        if !(5..=99).contains(&age) {
            return Err(bad_request("Age must be between 5 and 99"));
        }
    }
    if let Some(gender) = &body.gender {
        if !VALID_GENDERS.contains(&gender.as_str()) {
            return Err(bad_request("gender must be male, female or other"));
        }
    }
    Ok(())
}

struct NewUser {
    nickname: String,
    password_hash: Option<String>,
    is_guest: bool,
    class_level: Option<String>,
    school_code: Option<String>,
    age: Option<i64>,
    gender: Option<String>,
}

async fn insert_user(state: &AppState, user: NewUser) -> Result<UserRow, AuthError> {
    let user_id: i64 = sqlx::query_scalar(
        "INSERT INTO users \
         (nickname, class_level, school_code, is_guest, password_hash, is_active, \
          age, gender, avatar_skin, avatar_hat, avatar_accessory, avatar_gender) \
         VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, 'warm', 'none', 'none', 'male') \
         RETURNING id",
    )
    .bind(user.nickname)
    .bind(user.class_level)
    .bind(user.school_code)
    .bind(if user.is_guest { 1 } else { 0 })
    .bind(user.password_hash)
    .bind(user.age)
    .bind(user.gender)
    .fetch_one(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not create user"))?;

    find_user(&state.pool, user_id)
        .await
        .map_err(|_| AuthError::Internal("Could not create user"))?
        .ok_or(AuthError::Internal("Could not create user"))
}

async fn register(
    State(state): State<AppState>,
    Json(body): Json<RegisterRequest>,
) -> Result<Response, AuthError> {
    validate_registration(&body)?;

    let existing: Option<i64> = sqlx::query_scalar(
        "SELECT id FROM users WHERE nickname = ?1 AND COALESCE(is_guest, 0) = 0 LIMIT 1",
    )
    .bind(&body.nickname)
    .fetch_optional(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not check nickname"))?;
    if existing.is_some() {
        return Err(AuthError::Conflict("Nickname already taken"));
    }

    let password_hash = hash_password(&body.password)?;
    let user = insert_user(
        &state,
        NewUser {
            nickname: body.nickname,
            password_hash: Some(password_hash),
            is_guest: false,
            class_level: body.class_level,
            school_code: body.school_code,
            age: body.age,
            gender: body.gender,
        },
    )
    .await?;
    let ver = token_version(&state.pool, user.id, false).await?;
    let token = create_user_token(
        &state.config.jwt_secret,
        &user,
        &ver,
        state.config.access_token_ttl_secs,
    )?;
    let progress = progress::build_progress(
        &state.pool,
        user.id,
        state.config.rewards_enabled_for(user.id),
    )
    .await
    .ok();
    Ok(token_response(
        &token,
        &public_user_with_progress(&user, progress),
        state.config.access_token_ttl_secs,
    ))
}

async fn login(
    State(state): State<AppState>,
    Json(body): Json<LoginRequest>,
) -> Result<Response, AuthError> {
    let user = find_user_by_nickname(&state.pool, &body.nickname)
        .await
        .map_err(|_| AuthError::Internal("Could not log in"))?
        .filter(|user| user.is_active && !user.is_guest);
    let Some(user) = user else {
        return Err(AuthError::Unauthorized("Invalid nickname or password"));
    };
    let Some(hash) = user.password_hash.as_deref() else {
        return Err(AuthError::Unauthorized("Invalid nickname or password"));
    };
    if !verify_password(&body.password, hash) {
        return Err(AuthError::Unauthorized("Invalid nickname or password"));
    }

    sqlx::query("UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(user.id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update login"))?;

    let ver = token_version(&state.pool, user.id, false).await?;
    let token = create_user_token(
        &state.config.jwt_secret,
        &user,
        &ver,
        state.config.access_token_ttl_secs,
    )?;
    let progress = progress::build_progress(
        &state.pool,
        user.id,
        state.config.rewards_enabled_for(user.id),
    )
    .await
    .ok();
    Ok(token_response(
        &token,
        &public_user_with_progress(&user, progress),
        state.config.access_token_ttl_secs,
    ))
}

async fn guest(
    State(state): State<AppState>,
    Json(body): Json<GuestRequest>,
) -> Result<Response, AuthError> {
    let nickname = body
        .nickname
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "Guest".to_string());
    let user = insert_user(
        &state,
        NewUser {
            nickname,
            password_hash: None,
            is_guest: true,
            class_level: body.class_level,
            school_code: body.school_code,
            age: body.age,
            gender: body.gender,
        },
    )
    .await?;
    let ver = token_version(&state.pool, user.id, false).await?;
    let token = create_user_token(
        &state.config.jwt_secret,
        &user,
        &ver,
        state.config.access_token_ttl_secs,
    )?;
    let progress = progress::build_progress(
        &state.pool,
        user.id,
        state.config.rewards_enabled_for(user.id),
    )
    .await
    .ok();
    Ok(token_response(
        &token,
        &public_user_with_progress(&user, progress),
        state.config.access_token_ttl_secs,
    ))
}

async fn me(State(state): State<AppState>, auth: crate::auth::AuthUser) -> Json<PublicUser> {
    let progress = progress::build_progress(
        &state.pool,
        auth.user.id,
        state.config.rewards_enabled_for(auth.user.id),
    )
    .await
    .ok();
    Json(public_user_with_progress(&auth.user, progress))
}

async fn update_avatar(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Json(body): Json<AvatarUpdateRequest>,
) -> Result<Json<PublicUser>, AuthError> {
    let user = &auth.user;
    if body.hair.is_none()
        && body.outfit.is_none()
        && body.skin.is_none()
        && body.hat.is_none()
        && body.accessory.is_none()
        && body.gender.is_none()
    {
        let progress = progress::build_progress(
            &state.pool,
            user.id,
            state.config.rewards_enabled_for(user.id),
        )
        .await
        .ok();
        return Ok(Json(public_user_with_progress(user, progress)));
    }

    let skin = validate_avatar(
        "skin",
        body.skin.as_deref(),
        VALID_AVATAR_SKINS,
        user.avatar_skin.as_deref().unwrap_or("warm"),
    )?;
    let hat = validate_avatar(
        "hat",
        body.hat.as_deref(),
        VALID_AVATAR_HATS,
        user.avatar_hat.as_deref().unwrap_or("none"),
    )?;
    let accessory = validate_avatar(
        "accessory",
        body.accessory.as_deref(),
        VALID_AVATAR_ACCESSORIES,
        user.avatar_accessory.as_deref().unwrap_or("none"),
    )?;
    let gender = validate_avatar(
        "gender",
        body.gender.as_deref(),
        VALID_AVATAR_GENDERS,
        user.avatar_gender.as_deref().unwrap_or("male"),
    )?;

    if let Some(hair) = body.hair.as_deref() {
        validate_avatar("hair", Some(hair), VALID_HAIR, "original")?;
    }
    let failure = || AuthError::Internal("Could not save avatar");
    let mut tx = state
        .pool
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(|_| failure())?;
    if let Some(outfit) = body
        .outfit
        .as_deref()
        .filter(|id| !FREE_UNIFORMS.contains(id))
    {
        // Each paid theme includes its matching outfit. Preview never grants ownership.
        if crate::shop::theme_price(outfit).is_none() {
            return Err(bad_request("Invalid outfit".to_owned()));
        }
        let owned: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM user_cosmetics WHERE user_id = ?1 AND cosmetic_id = ?2)",
        )
        .bind(user.id)
        .bind(outfit)
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| failure())?;
        if !owned || user.is_guest {
            return Err(AuthError::Forbidden(
                "Unlock this uniform in the Theme Shop first".into(),
            ));
        }
    }

    // Old clients only send the four original fields. Do not overwrite another
    // tab's changes to any fields omitted from this patch.
    sqlx::query(
        "UPDATE users SET avatar_skin = COALESCE(?1, avatar_skin), \
         avatar_hat = COALESCE(?2, avatar_hat), avatar_accessory = COALESCE(?3, avatar_accessory), \
         avatar_gender = COALESCE(?4, avatar_gender) WHERE id = ?5",
    )
    .bind(body.skin.as_ref().map(|_| skin))
    .bind(body.hat.as_ref().map(|_| hat))
    .bind(body.accessory.as_ref().map(|_| accessory))
    .bind(body.gender.as_ref().map(|_| gender))
    .bind(user.id)
    .execute(&mut *tx)
    .await
    .map_err(|_| failure())?;
    if body.hair.is_some() || body.outfit.is_some() {
        sqlx::query(
            "INSERT INTO user_avatar_style (user_id,hair,outfit) \
             VALUES (?1,COALESCE(?2,'original'),COALESCE(?3,'classic')) \
             ON CONFLICT(user_id) DO UPDATE SET hair=COALESCE(?2,hair), outfit=COALESCE(?3,outfit)",
        )
        .bind(user.id)
        .bind(body.hair.as_deref())
        .bind(body.outfit.as_deref())
        .execute(&mut *tx)
        .await
        .map_err(|_| failure())?;
    }
    tx.commit().await.map_err(|_| failure())?;

    let updated = find_user(&state.pool, user.id)
        .await
        .map_err(|_| AuthError::Internal("Could not load avatar"))?
        .ok_or(AuthError::Internal("Could not load avatar"))?;
    let progress = progress::build_progress(
        &state.pool,
        updated.id,
        state.config.rewards_enabled_for(updated.id),
    )
    .await
    .ok();
    Ok(Json(public_user_with_progress(&updated, progress)))
}

async fn change_password(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Json(body): Json<PasswordChangeRequest>,
) -> Result<Json<Value>, AuthError> {
    let user = &auth.user;
    if user.is_guest {
        return Err(bad_request("Guest accounts cannot change password"));
    }
    let Some(hash) = user.password_hash.as_deref() else {
        return Err(bad_request("No password set for this account"));
    };
    if !(6..=100).contains(&body.new_password.chars().count()) {
        return Err(bad_request(
            "New password must be between 6 and 100 characters",
        ));
    }
    if !verify_password(&body.current_password, hash) {
        return Err(AuthError::Unauthorized("Current password is incorrect"));
    }
    let new_hash = hash_password(&body.new_password)?;
    bump_token_version(&state.pool, user.id, false).await?;
    sqlx::query("UPDATE users SET password_hash = ?1 WHERE id = ?2")
        .bind(new_hash)
        .bind(user.id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update password"))?;
    Ok(Json(json!({ "detail": "Password updated successfully" })))
}

#[derive(serde::Serialize)]
struct AdminMeResponse {
    id: i64,
    username: String,
    full_name: Option<String>,
    role: String,
    permissions: Vec<String>,
    is_active: bool,
    last_login: Option<String>,
}

async fn admin_me(admin: crate::auth::AdminUser) -> Json<AdminMeResponse> {
    let admin: &AdminRow = &admin.admin;
    Json(AdminMeResponse {
        id: admin.id,
        username: admin.username.clone(),
        full_name: admin.full_name.clone(),
        role: admin.role.clone(),
        permissions: admin
            .permissions()
            .into_iter()
            .map(|permission| permission.to_string())
            .collect(),
        is_active: admin.is_active,
        last_login: admin.last_login.clone(),
    })
}

async fn admin_login(
    State(state): State<AppState>,
    Json(body): Json<AdminLoginRequest>,
) -> Result<Json<Value>, AuthError> {
    let admin = find_admin_by_username(&state.pool, &body.username)
        .await
        .map_err(|_| AuthError::Internal("Could not log in admin"))?;
    let Some(admin) = admin else {
        return Err(AuthError::Unauthorized("Invalid admin credentials"));
    };
    if !admin.is_active || !verify_password(&body.password, &admin.password_hash) {
        return Err(AuthError::Unauthorized("Invalid admin credentials"));
    }

    sqlx::query("UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?1")
        .bind(admin.id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update admin login"))?;

    let ver = token_version(&state.pool, admin.id, true).await?;
    let token = create_admin_token_for(
        &state.config.jwt_secret,
        &admin,
        &ver,
        state.config.admin_token_ttl_secs,
    )?;
    Ok(Json(json!({
        "access_token": token,
        "token_type": "bearer",
        "role": admin.role,
        "username": admin.username,
        "full_name": admin.full_name,
    })))
}

#[derive(Serialize, sqlx::FromRow)]
struct AdminSummary {
    id: i64,
    username: String,
    full_name: Option<String>,
    role: String,
    is_active: bool,
    last_login: Option<String>,
}

#[derive(Deserialize)]
struct AdminCreateRequest {
    username: String,
    password: Password,
    #[serde(default)]
    full_name: Option<String>,
    #[serde(default)]
    role: Option<String>,
}

#[derive(Deserialize)]
struct SetAdminStatusRequest {
    is_active: bool,
}

const ADMIN_LIST: &str = "SELECT id, username, full_name, role, \
COALESCE(is_active, 1) AS is_active, CAST(last_login AS TEXT) AS last_login \
FROM admin_users ORDER BY id";

async fn write_audit(
    pool: &sqlx::SqlitePool,
    admin_id: i64,
    admin_username: &str,
    action: &str,
    target: &str,
    detail: &str,
) -> Result<(), AuthError> {
    sqlx::query(
        "INSERT INTO audit_logs (admin_id, admin_username, action, target, detail) \
         VALUES (?1, ?2, ?3, ?4, ?5)",
    )
    .bind(admin_id)
    .bind(admin_username)
    .bind(action)
    .bind(target)
    .bind(detail)
    .execute(pool)
    .await
    .map_err(|_| AuthError::Internal("Could not write audit log"))?;
    Ok(())
}

async fn list_admins(
    State(state): State<AppState>,
    admin: AdminUser,
) -> Result<Json<Vec<AdminSummary>>, AuthError> {
    admin.admin.require_permission("users")?;
    let rows = sqlx::query_as::<_, AdminSummary>(ADMIN_LIST)
        .fetch_all(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not list admins"))?;
    Ok(Json(rows))
}

async fn create_admin(
    State(state): State<AppState>,
    admin: AdminUser,
    Json(body): Json<AdminCreateRequest>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("settings")?;

    let role = body.role.unwrap_or_else(|| "moderator".to_string());
    if !matches!(
        role.as_str(),
        "super_admin" | "question_manager" | "school_manager" | "moderator"
    ) {
        return Err(bad_request("invalid role"));
    }
    if find_admin_by_username(&state.pool, &body.username)
        .await
        .map_err(|_| AuthError::Internal("Could not check admin username"))?
        .is_some()
    {
        return Err(bad_request("username already exists"));
    }

    let password_hash = hash_password(&body.password)?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO admin_users \
         (username, full_name, password_hash, role, is_active, created_by) \
         VALUES (?1, ?2, ?3, ?4, 1, ?5) RETURNING id",
    )
    .bind(&body.username)
    .bind(body.full_name.clone())
    .bind(password_hash)
    .bind(role.clone())
    .bind(admin.admin.id)
    .fetch_one(&state.pool)
    .await
    .map_err(|_| AuthError::Internal("Could not create admin"))?;

    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "admin.create",
        &format!("admin:{}", body.username),
        &format!("role={role}"),
    )
    .await?;

    Ok(Json(json!({
        "detail": "ok",
        "id": id,
        "username": body.username,
        "role": role,
    })))
}

async fn set_admin_status(
    State(state): State<AppState>,
    admin: AdminUser,
    Path(admin_id): Path<i64>,
    Json(body): Json<SetAdminStatusRequest>,
) -> Result<Json<Value>, AuthError> {
    admin.admin.require_permission("settings")?;

    let target: Option<(i64, String)> =
        sqlx::query_as("SELECT id, username FROM admin_users WHERE id = ?1")
            .bind(admin_id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|_| AuthError::Internal("Could not load admin"))?;
    let Some((target_id, target_username)) = target else {
        return Err(not_found("admin not found"));
    };

    bump_token_version(&state.pool, target_id, true).await?;
    sqlx::query("UPDATE admin_users SET is_active = ?1 WHERE id = ?2")
        .bind(body.is_active)
        .bind(target_id)
        .execute(&state.pool)
        .await
        .map_err(|_| AuthError::Internal("Could not update admin status"))?;

    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "admin.status",
        &format!("admin:{target_username}"),
        &format!("active={}", body.is_active),
    )
    .await?;

    Ok(Json(json!({ "detail": "ok" })))
}

async fn delete_account(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    Json(body): Json<DeleteAccountRequest>,
) -> Result<Response, AuthError> {
    let user = &auth.user;
    if !user.is_guest {
        let hash = user
            .password_hash
            .as_deref()
            .ok_or(bad_request("No password set for this account"))?;
        let password = body
            .password
            .as_deref()
            .ok_or(AuthError::Unauthorized("Password is incorrect"))?;
        if !verify_password(password, hash) {
            return Err(AuthError::Unauthorized("Password is incorrect"));
        }
    }

    let mut tx = state
        .pool
        .begin()
        .await
        .map_err(|_| AuthError::Internal("Failed to delete account"))?;

    let result = async {
        sqlx::query(
            "DELETE FROM challenge_sessions \
             WHERE challenge_code IN (SELECT code FROM challenges WHERE creator_id = ?1) \
                OR player_id = ?1",
        )
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
        sqlx::query("DELETE FROM challenges WHERE creator_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("UPDATE school_codes SET created_by = NULL WHERE created_by = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM leaderboard_periods WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_question_seen WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM topic_progress WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM subject_progress WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM reward_transactions WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_question_correct WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_missions WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM mission_question_progress WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_question_missed WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_active_days WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_achievements WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_cosmetics WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_theme_selection WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM user_avatar_style WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM duel_chat_blocks WHERE blocker_id = ?1 OR blocked_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM quiz_attempts WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM quiz_sessions WHERE user_id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        sqlx::query("DELETE FROM users WHERE id = ?1")
            .bind(user.id)
            .execute(&mut *tx)
            .await?;
        Ok::<(), sqlx::Error>(())
    }
    .await;

    if result.is_err() {
        tx.rollback().await.ok();
        return Err(AuthError::Internal("Failed to delete account"));
    }
    tx.commit()
        .await
        .map_err(|_| AuthError::Internal("Failed to delete account"))?;
    Ok(expire_session_cookie(
        StatusCode::NO_CONTENT.into_response(),
    ))
}

async fn logout(State(state): State<AppState>, headers: HeaderMap) -> Result<Response, AuthError> {
    // Logout is safe to repeat after a lost response or an expired session.
    // Only a correctly signed user credential can cause a revocation write.
    if let Some(token) = crate::auth::token_from_headers(&headers) {
        if let Some(claims) = crate::auth::decode_token(&state.config.jwt_secret, &token) {
            if !claims.admin {
                if let Some(jti) = claims.jti.as_deref() {
                    revoke_token(&state.pool, jti, claims.exp as u64).await?;
                } else if let Ok(user_id) = claims.sub.parse::<i64>() {
                    // Legacy credentials have no per-session revocation id.
                    // Rotate their account epoch so logout still ends access.
                    if find_user(&state.pool, user_id)
                        .await
                        .map_err(|_| AuthError::Internal("Could not log out"))?
                        .is_some()
                        && token_version(&state.pool, user_id, false).await?
                            == claims.ver.as_deref().unwrap_or("0")
                    {
                        bump_token_version(&state.pool, user_id, false).await?;
                    }
                }
            }
        }
    }
    Ok(expire_session_cookie(
        Json(json!({ "detail": "logged out" })).into_response(),
    ))
}

async fn admin_logout(
    State(state): State<AppState>,
    admin: AdminSession,
) -> Result<Json<Value>, AuthError> {
    if let Some(jti) = admin.claims.jti.as_deref() {
        revoke_token(&state.pool, jti, admin.claims.exp as u64).await?;
    }
    write_audit(
        &state.pool,
        admin.admin.id,
        &admin.admin.username,
        "admin.logout",
        &format!("admin:{}", admin.admin.username),
        "logged out",
    )
    .await?;
    Ok(Json(json!({ "detail": "logged out" })))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/auth/register", post(register))
        .route("/auth/login", post(login))
        .route("/auth/guest", post(guest))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me))
        .route("/auth/me/avatar", patch(update_avatar))
        .route("/auth/me/password", put(change_password))
        .route("/auth/me", delete(delete_account))
        .route("/admin/token", post(admin_login))
        .route("/admin/logout", post(admin_logout))
        .route("/admin/me", get(admin_me))
        .route("/admin/admins", get(list_admins).post(create_admin))
        .route("/admin/admins/{admin_id}/status", post(set_admin_status))
}
