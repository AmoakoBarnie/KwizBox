//! KwizCoins wallet: `GET /rewards/wallet`.
//!
//! The wallet is ledger-backed (see `crate::rewards`); this route only
//! reads it. While `KWIZBOX_REWARDS_ENABLED` is off the route answers 404
//! so a disabled deployment exposes no rewards surface at all. Coins can
//! never be spent, transferred or bought here.

use axum::{extract::State, routing::get, Json as JsonExt, Router};
use serde_json::{json, Value};

use crate::error::AppError;
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new().route("/rewards/wallet", get(wallet))
}

async fn wallet(
    State(state): State<AppState>,
    auth: crate::auth::AuthUser,
) -> Result<JsonExt<Value>, AppError> {
    if !state.config.rewards_enabled {
        return Err(AppError::NotFoundDetail(
            "Rewards are not available".to_string(),
        ));
    }
    let mut connection = state.pool.acquire().await?;
    let summary = crate::rewards::wallet_summary(&mut *connection, auth.user.id).await?;
    let mut body = crate::rewards::wallet_json(summary);

    let recent: Vec<(String, i64, Option<i64>, Option<String>, i64)> = sqlx::query_as(
        "SELECT kind, amount, question_id, period_key, created_at \
         FROM reward_transactions WHERE user_id = ?1 ORDER BY id DESC LIMIT 20",
    )
    .bind(auth.user.id)
    .fetch_all(&mut *connection)
    .await?;
    body["recent_transactions"] = json!(
        recent
            .iter()
            .map(
                |(kind, amount, question_id, period_key, created_at)| {
                    json!({
                        "kind": kind,
                        "amount": amount,
                        "question_id": question_id,
                        "period_key": period_key,
                        "created_at": created_at,
                    })
                },
            )
            .collect::<Vec<_>>()
    );
    Ok(JsonExt(body))
}
