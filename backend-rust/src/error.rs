use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("not found")]
    NotFound,
    #[error("not found: {0}")]
    NotFoundDetail(String),
    #[error("{0}")]
    BadRequestDetail(String),
    #[error("{0}")]
    ConflictDetail(String),
    #[error("{0}")]
    GoneDetail(String),
    #[error("{0}")]
    UnprocessableDetail(String),
    #[error("service unavailable")]
    Unavailable,
    #[error("database schema error: {0}")]
    Schema(String),
    #[error(transparent)]
    Internal(#[from] sqlx::Error),
}

impl AppError {
    fn status(&self) -> StatusCode {
        match self {
            Self::NotFound => StatusCode::NOT_FOUND,
            Self::NotFoundDetail(_) => StatusCode::NOT_FOUND,
            Self::BadRequestDetail(_) => StatusCode::BAD_REQUEST,
            Self::ConflictDetail(_) => StatusCode::CONFLICT,
            Self::GoneDetail(_) => StatusCode::GONE,
            Self::UnprocessableDetail(_) => StatusCode::UNPROCESSABLE_ENTITY,
            Self::Unavailable => StatusCode::SERVICE_UNAVAILABLE,
            Self::Schema(_) => StatusCode::INTERNAL_SERVER_ERROR,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    fn message(&self) -> String {
        match self {
            Self::NotFound => "Not Found".to_string(),
            Self::NotFoundDetail(detail) => detail.clone(),
            Self::BadRequestDetail(detail) => detail.clone(),
            Self::ConflictDetail(detail) => detail.clone(),
            Self::GoneDetail(detail) => detail.clone(),
            Self::UnprocessableDetail(detail) => detail.clone(),
            Self::Unavailable => "Service unavailable".to_string(),
            Self::Schema(err) => {
                tracing::error!(error = %err, "database schema error");
                "Database schema error".to_string()
            }
            Self::Internal(err) => {
                tracing::error!(error = ?err, "internal server error");
                "Internal server error".to_string()
            }
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let status = self.status();
        (status, Json(json!({ "detail": self.message() }))).into_response()
    }
}
