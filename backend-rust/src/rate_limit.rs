use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::{
    body::Body,
    extract::{ConnectInfo, State},
    http::{header, request::Parts, Method, Request, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

use crate::state::AppState;

const WINDOW_SECS: u64 = 60;
const CLEANUP_INTERVAL: Duration = Duration::from_secs(60);

struct Bucket {
    start: Instant,
    count: u64,
}

struct LimiterState {
    buckets: HashMap<String, Bucket>,
    last_cleanup: Instant,
}

/// Small in-memory fixed-window limiter. One process owns one instance; the
/// Python slowapi limits are also per-process, so parity is preserved for a
/// single worker. Multi-worker deployments need a shared store.
#[derive(Clone)]
pub struct RateLimiter {
    inner: Arc<Mutex<LimiterState>>,
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

impl RateLimiter {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(LimiterState {
                buckets: HashMap::new(),
                last_cleanup: Instant::now(),
            })),
        }
    }

    pub fn check(&self, key: &str, limit: u64) -> bool {
        let mut state = self.inner.lock().expect("rate limiter mutex");
        let now = Instant::now();
        if now.duration_since(state.last_cleanup) >= CLEANUP_INTERVAL {
            let retain_for = Duration::from_secs(WINDOW_SECS * 2);
            state
                .buckets
                .retain(|_, bucket| now.duration_since(bucket.start) < retain_for);
            state.last_cleanup = now;
        }

        let bucket = state.buckets.entry(key.to_string()).or_insert(Bucket {
            start: now,
            count: 0,
        });
        if now.duration_since(bucket.start) >= Duration::from_secs(WINDOW_SECS) {
            bucket.start = now;
            bucket.count = 0;
        }
        if bucket.count >= limit {
            false
        } else {
            bucket.count += 1;
            true
        }
    }
}

fn limit_for(method: Method, path: &str) -> Option<(&'static str, u64)> {
    let template = match (method, path) {
        (Method::POST, "/auth/register") => "/auth/register",
        (Method::POST, "/auth/login") => "/auth/login",
        (Method::POST, "/auth/guest") => "/auth/guest",
        (Method::POST, "/admin/token") => "/admin/token",
        (Method::POST, "/admin/admins") => "/admin/admins",
        (Method::POST, path) if path.starts_with("/admin/admins/") && path.ends_with("/status") => {
            "/admin/admins/{id}/status"
        }
        _ => return None,
    };

    let limit = match template {
        "/auth/register" => 10,
        "/auth/login" => 15,
        "/auth/guest" => 20,
        "/admin/token" => 5,
        "/admin/admins" => 10,
        "/admin/admins/{id}/status" => 10,
        _ => unreachable!("known rate-limited template"),
    };
    Some((template, limit))
}

fn client_ip(parts: &Parts) -> String {
    if let Some(ConnectInfo(addr)) = parts.extensions.get::<ConnectInfo<SocketAddr>>() {
        return addr.ip().to_string();
    }

    if let Some(forwarded) = parts
        .headers
        .get(header::FORWARDED)
        .and_then(|value| value.to_str().ok())
    {
        if let Some(for_part) = forwarded
            .split(';')
            .find(|part| part.trim().starts_with("for="))
        {
            let value = for_part
                .trim()
                .trim_start_matches("for=")
                .trim_matches('"')
                .trim();
            if !value.is_empty() {
                return value.to_string();
            }
        }
    }

    if let Some(forwarded) = parts
        .headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
    {
        if let Some(first) = forwarded.split(',').next() {
            let value = first.trim();
            if !value.is_empty() {
                return value.to_string();
            }
        }
    }

    if let Some(real_ip) = parts
        .headers
        .get("x-real-ip")
        .and_then(|value| value.to_str().ok())
    {
        let value = real_ip.trim();
        if !value.is_empty() {
            return value.to_string();
        }
    }

    "local".to_string()
}

pub async fn middleware(
    State(state): State<AppState>,
    request: Request<Body>,
    next: Next,
) -> Response {
    let (parts, body) = request.into_parts();
    let Some((template, limit)) = limit_for(parts.method.clone(), parts.uri.path()) else {
        return next.run(Request::from_parts(parts, body)).await;
    };

    let key = format!("{}|{}|{}", client_ip(&parts), parts.method, template);
    if state.rate_limiter.check(&key, limit) {
        return next.run(Request::from_parts(parts, body)).await;
    }

    (
        StatusCode::TOO_MANY_REQUESTS,
        [(header::RETRY_AFTER, WINDOW_SECS.to_string())],
        Json(json!({ "detail": "Too many requests" })),
    )
        .into_response()
}
