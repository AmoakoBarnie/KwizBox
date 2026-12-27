//! Cosmetic shop (Reward System Stage 4): `GET /shop/catalog`,
//! `POST /shop/purchase`, `POST /shop/equip`.
//!
//! Purchases debit the KwizCoins ledger and grant ownership in one
//! transaction (see `crate::shop`); equipping only accepts the free
//! default theme or an owned one. While `KWIZBOX_REWARDS_ENABLED` is off
//! the routes answer 404, and guest accounts (which cannot earn coins)
//! are rejected: the shop is an account feature.

use axum::{
    extract::State,
    routing::{get, post},
    Json as JsonExt, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};

use crate::error::AppError;
use crate::shop::PurchaseOutcome;
use crate::state::AppState;

#[derive(Deserialize)]
struct PurchaseRequest {
    theme_id: String,
    idempotency_key: String,
}

#[derive(Deserialize)]
struct EquipRequest {
    theme_id: String,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/shop/catalog", get(catalog))
        .route("/shop/purchase", post(purchase))
        .route("/shop/equip", post(equip))
}

/// Shop availability and account guards shared by every shop route.
fn shop_user_id(state: &AppState, auth: &crate::auth::AuthUser) -> Result<i64, AppError> {
    if !state.config.rewards_enabled_for(auth.user.id) {
        return Err(AppError::NotFoundDetail(
            "Shop is not available".to_string(),
        ));
    }
    if auth.user.is_guest {
        return Err(AppError::ConflictDetail(
            "Shop requires a registered account".to_string(),
        ));
    }
    Ok(auth.user.id)
}

/// Fixed-price theme catalogue with ownership flags, equipped theme and
/// current balance.
async fn catalog(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
) -> Result<JsonExt<Value>, AppError> {
    let user_id = shop_user_id(&state, &auth)?;
    let mut connection = state.pool.acquire().await?;
    Ok(JsonExt(
        crate::shop::shop_json(&mut connection, user_id).await?,
    ))
}

/// Buy a theme: atomic debit + ownership grant, idempotent per key.
async fn purchase(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    JsonExt(body): JsonExt<PurchaseRequest>,
) -> Result<JsonExt<Value>, AppError> {
    let user_id = shop_user_id(&state, &auth)?;
    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let outcome =
        crate::shop::purchase_theme(&mut tx, user_id, &body.theme_id, &body.idempotency_key)
            .await?;
    tx.commit().await?;
    let (status, balance) = match outcome {
        PurchaseOutcome::Purchased { balance } => ("purchased", balance),
        PurchaseOutcome::AlreadyOwned { balance } => ("already_owned", balance),
    };
    Ok(JsonExt(json!({
        "theme_id": body.theme_id,
        "status": status,
        "balance": balance,
    })))
}

/// Equip an owned (or free) theme on the learner's account.
async fn equip(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
    JsonExt(body): JsonExt<EquipRequest>,
) -> Result<JsonExt<Value>, AppError> {
    let user_id = shop_user_id(&state, &auth)?;
    let mut tx = state.pool.begin_with("BEGIN IMMEDIATE").await?;
    let equipped = crate::shop::equip_theme(&mut tx, user_id, &body.theme_id).await?;
    tx.commit().await?;
    Ok(JsonExt(json!({ "equipped_theme": equipped })))
}
