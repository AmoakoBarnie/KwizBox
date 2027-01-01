use std::time::Duration;

use axum::{
    extract::{DefaultBodyLimit, Request},
    http::{header, HeaderName, HeaderValue, Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    Json, Router,
};
use serde_json::json;
use tower_http::{
    cors::{AllowOrigin, CorsLayer},
    services::ServeDir,
    timeout::TimeoutLayer,
    trace::TraceLayer,
};

use crate::rate_limit;
use crate::routes::{admin, auth, challenge, curriculum, duel, health, quiz, rewards, shop};
use crate::state::AppState;
use crate::static_files;

const X_REQUESTED_WITH: HeaderName = HeaderName::from_static("x-requested-with");
const PERMISSIONS_POLICY: HeaderName = HeaderName::from_static("permissions-policy");
const CROSS_ORIGIN_OPENER_POLICY: HeaderName =
    HeaderName::from_static("cross-origin-opener-policy");
const CROSS_ORIGIN_EMBEDDER_POLICY: HeaderName =
    HeaderName::from_static("cross-origin-embedder-policy");

// The public app shell uses external scripts only. Keep the existing renderer
// permissions, but do not retain an exception for the removed SW-kill script.
const CSP: &str = "default-src 'self'; script-src 'self' 'unsafe-eval'; \
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
img-src 'self' data: blob:; font-src 'self' data: https://fonts.gstatic.com; \
connect-src 'self' blob: https://fonts.googleapis.com https://fonts.gstatic.com; \
worker-src 'self' blob:; frame-ancestors 'none'";

pub fn build(state: AppState) -> Router {
    let config = state.config.clone();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(config.allowed_origins.clone()))
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::AUTHORIZATION,
            header::CONTENT_TYPE,
            header::ACCEPT,
            header::ORIGIN,
            X_REQUESTED_WITH,
            HeaderName::from_static("x-duel-player"),
            HeaderName::from_static("x-quiz-player"),
        ])
        .expose_headers([
            HeaderName::from_static("x-quiz-attempt-id"),
            HeaderName::from_static("x-quiz-player"),
            HeaderName::from_static("x-daily-practice"),
            HeaderName::from_static("x-session-id"),
            HeaderName::from_static("x-question-ids"),
        ])
        .allow_credentials(true);

    let router: Router<crate::state::AppState> = Router::new()
        .merge(health::router())
        .merge(auth::router())
        .merge(admin::router())
        .nest("/curriculum", curriculum::router())
        .merge(duel::router())
        .merge(rewards::router())
        .merge(shop::router())
        // The Python app and frontend serve these under /quiz; /api/quiz is an
        // alias for API clients. Both mount the same quiz routes; challenge
        // routes live only under /quiz.
        .nest("/quiz", quiz::router().merge(challenge::router()))
        .nest("/api/quiz", quiz::router())
        .nest_service(
            "/media/questions",
            ServeDir::new(config.static_questions.clone()),
        )
        .fallback(static_files::fallback)
        .layer(middleware::from_fn_with_state(
            state.clone(),
            rate_limit::middleware,
        ))
        .layer(TraceLayer::new_for_http())
        .layer(TimeoutLayer::with_status_code(
            StatusCode::GATEWAY_TIMEOUT,
            Duration::from_secs(config.request_timeout_secs),
        ))
        .layer(DefaultBodyLimit::max(config.max_body_bytes))
        .layer(middleware::from_fn(security_headers));

    router
        .with_state(state)
        .layer(cors)
        .layer(middleware::from_fn(move |request, next| {
            cors_preflight_guard((*config).clone(), request, next)
        }))
}

/// FastAPI's CORSMiddleware rejects a disallowed preflight with 400; tower-http
/// returns 200 with no grant headers instead (browsers block either way).
/// Match the status/body so proxies and contract tests see the same behavior.
async fn cors_preflight_guard(
    config: crate::config::Config,
    request: Request,
    next: Next,
) -> Response {
    let is_preflight = request.method() == Method::OPTIONS
        && request
            .headers()
            .contains_key(header::ACCESS_CONTROL_REQUEST_METHOD);
    let origin = request
        .headers()
        .get(header::ORIGIN)
        .and_then(|value| value.to_str().ok());
    if is_preflight
        && origin.is_some_and(|origin| {
            !config
                .allowed_origins
                .iter()
                .any(|allowed| allowed.as_bytes() == origin.as_bytes())
        })
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({ "detail": "Disallowed CORS origin" })),
        )
            .into_response();
    }
    next.run(request).await
}

async fn security_headers(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(CSP),
    );
    headers.insert(
        header::STRICT_TRANSPORT_SECURITY,
        HeaderValue::from_static("max-age=31536000; includeSubDomains"),
    );
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        PERMISSIONS_POLICY,
        HeaderValue::from_static("geolocation=(), microphone=(), camera=()"),
    );
    headers.insert(
        CROSS_ORIGIN_OPENER_POLICY,
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        CROSS_ORIGIN_EMBEDDER_POLICY,
        HeaderValue::from_static("require-corp"),
    );
    response
}
