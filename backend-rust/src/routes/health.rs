use axum::{extract::State, routing::get, Json, Router};
use serde_json::{json, Value};

use crate::error::AppError;
use crate::state::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/health", get(health))
        .route("/ready", get(ready))
        .route("/capabilities", get(capabilities))
}

async fn health() -> Json<HealthResponse<'static>> {
    // Contract-compatible with the Python backend's /health.
    Json(HealthResponse {
        status: "ok",
        service: "KwizBox",
    })
}

#[derive(serde::Serialize)]
struct HealthResponse<'a> {
    status: &'a str,
    service: &'a str,
}

/// Read-only client capability advertisement. Clients must fail closed for
/// online social features when a capability is missing; a client flag or user
/// agent is never an authorization mechanism.
async fn capabilities() -> Json<Value> {
    Json(json!({
        "schema": 1,
        "family_controls": true,
        "family_permissions": ["leaderboard", "challenges", "duels", "sharing", "profile_visible"],
        "account_deletion": "self_service",
        "offline_practice": true,
    }))
}

async fn ready(State(state): State<AppState>) -> Result<Json<Value>, AppError> {
    match sqlx::query("SELECT 1").execute(&state.pool).await {
        Ok(_) => Ok(Json(json!({ "status": "ready", "service": "KwizBox" }))),
        Err(err) => {
            tracing::error!(error = ?err, "readiness check failed");
            Err(AppError::Unavailable)
        }
    }
}
