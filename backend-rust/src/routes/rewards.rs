//! KwizCoins wallet and missions: `GET /rewards/wallet`,
//! `GET /rewards/missions`.
//!
//! The wallet is ledger-backed (see `crate::rewards`) and missions are
//! generated lazily from server evidence (see `crate::missions`); these
//! routes only read. While `KWIZBOX_REWARDS_ENABLED` is off the routes
//! answer 404 so a disabled deployment exposes no rewards surface at all.
//! Guest accounts are excluded exactly as in the shop, progress payload
//! and submission credit: guests never hold a wallet or missions.
//! Coins can never be spent here.

use axum::{extract::State, routing::get, Json as JsonExt, Router};
use serde_json::{json, Value};

use crate::error::AppError;
use crate::state::AppState;

#[derive(sqlx::FromRow)]
struct RecentTransaction {
    kind: String,
    amount: i64,
    question_id: Option<i64>,
    period_key: Option<String>,
    created_at: i64,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/rewards/wallet", get(wallet))
        .route("/rewards/missions", get(missions))
}

async fn wallet(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
) -> Result<JsonExt<Value>, AppError> {
    if !state.config.rewards_enabled_for(auth.user.id) || auth.user.is_guest {
        return Err(AppError::NotFoundDetail(
            "Rewards are not available".to_string(),
        ));
    }
    let mut connection = state.pool.acquire().await?;
    let summary = crate::rewards::wallet_summary(&mut connection, auth.user.id).await?;
    let mut body = crate::rewards::wallet_json(summary);

    let recent: Vec<RecentTransaction> = sqlx::query_as(
        "SELECT kind, amount, question_id, period_key, created_at \
         FROM reward_transactions WHERE user_id = ?1 ORDER BY id DESC LIMIT 20",
    )
    .bind(auth.user.id)
    .fetch_all(&mut *connection)
    .await?;
    body["recent_transactions"] = json!(recent
        .iter()
        .map(|row| {
            json!({
                "kind": row.kind,
                "amount": row.amount,
                "question_id": row.question_id,
                "period_key": row.period_key,
                "created_at": row.created_at,
            })
        },)
        .collect::<Vec<_>>());
    Ok(JsonExt(body))
}

/// Current daily/weekly missions, generated lazily for the learner.
async fn missions(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
) -> Result<JsonExt<Value>, AppError> {
    if !state.config.rewards_enabled_for(auth.user.id) || auth.user.is_guest {
        return Err(AppError::NotFoundDetail(
            "Rewards are not available".to_string(),
        ));
    }
    let mut connection = state.pool.acquire().await?;
    let class_level =
        sqlx::query_scalar::<_, Option<String>>("SELECT class_level FROM users WHERE id = ?1")
            .bind(auth.user.id)
            .fetch_optional(&mut *connection)
            .await?
            .flatten();
    let missions = crate::missions::ensure_missions(
        &mut connection,
        auth.user.id,
        class_level.as_deref(),
        crate::timeutil::now_unix(),
    )
    .await?;
    Ok(JsonExt(json!({
        "missions": missions.iter().map(|m| m.to_json()).collect::<Vec<_>>(),
        "rules_version": crate::rewards::REWARD_RULES_VERSION,
    })))
}
