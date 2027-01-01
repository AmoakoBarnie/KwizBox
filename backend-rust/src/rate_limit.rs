use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::{
    body::Body,
    extract::State,
    http::{Method, Request, StatusCode},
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

fn limit_for(method: Method, raw_path: &str) -> Option<(&'static str, u64)> {
    // `/api/quiz` is a Rust-only alias for `/quiz`; share its quotas so the
    // alias cannot be used to bypass a route limit.
    let path = match raw_path.strip_prefix("/api/quiz") {
        Some("") => "/quiz",
        Some(rest) if rest.starts_with('/') => {
            // Re-prefix rather than strip: `/api/quiz/pack` is `/quiz/pack`.
            return limit_for(method, &format!("/quiz{rest}"));
        }
        _ => raw_path,
    };

    let template = match (method, path) {
        // Many students may share a school IP. Limit high-volume requests here
        // and enforce the tighter per-player posting limit in the handler.
        (Method::GET, p) if p.starts_with("/quiz/challenge/") && p.ends_with("/chat") => {
            return Some(("/quiz/challenge/{code}/chat", 1200))
        }
        (Method::POST, p) if p.starts_with("/quiz/challenge/") && p.ends_with("/chat") => {
            return Some(("/quiz/challenge/{code}/chat", 300))
        }
        (Method::GET, "/health") => "/health",
        (Method::POST, "/auth/register") => "/auth/register",
        (Method::POST, "/auth/login") => "/auth/login",
        (Method::POST, "/auth/guest") => "/auth/guest",
        (Method::POST, p) if p.starts_with("/quiz/challenge/") && p.ends_with("/play") => {
            "/quiz/challenge/{code}/play"
        }
        (Method::POST, "/quiz/challenge/create") => "/quiz/challenge/create",
        (Method::GET, "/quiz/challenge/subjects") => "/quiz/challenge/subjects",
        (Method::GET, path)
            if path.starts_with("/quiz/challenge/") && path.ends_with("/questions") =>
        {
            "/quiz/challenge/{code}/questions"
        }
        (Method::POST, path)
            if path.starts_with("/quiz/challenge/") && path.ends_with("/submit") =>
        {
            "/quiz/challenge/{code}/submit"
        }
        (Method::GET, path)
            if path.starts_with("/quiz/challenge/") && path.ends_with("/compare") =>
        {
            "/quiz/challenge/{code}/compare"
        }
        (Method::POST, "/quiz/question-reports") => "/quiz/question-reports",
        (Method::POST, "/quiz/check") => "/quiz/check",
        (Method::POST, "/quiz/pack") => "/quiz/pack",
        (Method::POST, "/quiz/offline-pack") => "/quiz/offline-pack",
        (Method::POST, "/quiz/submit") => "/quiz/submit",
        (Method::GET, "/quiz/leaderboard") => "/quiz/leaderboard",
        (Method::GET, "/quiz/progress") => "/quiz/progress",
        (Method::GET, "/quiz/leaderboard/schools") => "/quiz/leaderboard/schools",
        (Method::POST, "/admin/token") => "/admin/token",
        (Method::POST, "/admin/admins") => "/admin/admins",
        (Method::POST, path) if path.starts_with("/admin/admins/") && path.ends_with("/status") => {
            "/admin/admins/{id}/status"
        }
        (Method::GET, "/admin/users") => "/admin/users",
        (Method::GET, "/admin/questions") => "/admin/questions",
        (Method::POST, "/admin/questions") => "/admin/questions/create",
        (Method::PUT, path)
            if path.starts_with("/admin/questions/") && !path.ends_with("/active") =>
        {
            "/admin/questions/{id}"
        }
        (Method::DELETE, path)
            if path.starts_with("/admin/questions/") && !path.ends_with("/active") =>
        {
            "/admin/questions/{id}"
        }
        (Method::POST, path)
            if path.starts_with("/admin/questions/") && path.ends_with("/active") =>
        {
            "/admin/questions/{id}/active"
        }
        (Method::POST, "/admin/school-codes") => "/admin/school-codes",
        (Method::PATCH, path) if path.starts_with("/admin/school-codes/") => {
            "/admin/school-codes/{id}"
        }
        (Method::POST, path) if path.starts_with("/admin/users/") && path.ends_with("/status") => {
            "/admin/users/{id}/status"
        }
        (Method::PUT, path) if path.starts_with("/admin/settings/") => "/admin/settings/{key}",
        (Method::DELETE, "/admin/cleanup/guests") => "/admin/cleanup/guests",
        _ => return None,
    };

    let limit = match template {
        "/health" => 60,
        "/auth/register" => 10,
        "/auth/login" => 15,
        "/auth/guest" => 20,
        "/quiz/challenge/{code}/play" => 120,
        "/quiz/challenge/create" => 15,
        "/quiz/challenge/subjects" => 30,
        "/quiz/challenge/{code}/questions" => 15,
        "/quiz/challenge/{code}/submit" => 15,
        "/quiz/challenge/{code}/compare" => 30,
        "/quiz/question-reports" => 30,
        "/quiz/check" => 30,
        "/quiz/pack" => 120,
        "/quiz/offline-pack" => 20,
        "/quiz/submit" => 120,
        "/quiz/leaderboard" => 20,
        "/quiz/progress" => 20,
        "/quiz/leaderboard/schools" => 20,
        "/admin/token" => 5,
        "/admin/admins" => 10,
        "/admin/admins/{id}/status" => 10,
        "/admin/users" => 30,
        "/admin/questions" => 30,
        "/admin/questions/create" => 10,
        "/admin/questions/{id}" => 10,
        "/admin/questions/{id}/active" => 10,
        "/admin/school-codes" => 10,
        "/admin/school-codes/{id}" => 10,
        "/admin/users/{id}/status" => 10,
        "/admin/settings/{key}" => 10,
        "/admin/cleanup/guests" => 10,
        _ => unreachable!("known rate-limited template"),
    };
    Some((template, limit))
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

    let key = format!(
        "{}|{}|{}",
        crate::security::client_ip(&parts),
        parts.method,
        template
    );
    if state.rate_limiter.check(&key, limit) {
        return next.run(Request::from_parts(parts, body)).await;
    }

    // slowapi's body, verbatim: {"error": "Rate limit exceeded: 5 per 1 minute"}.
    // Python sends no Retry-After; matching it keeps clients and tests stable.
    (
        StatusCode::TOO_MANY_REQUESTS,
        Json(json!({ "error": format!("Rate limit exceeded: {limit} per 1 minute") })),
    )
        .into_response()
}

#[cfg(test)]
mod tests {
    use super::limit_for;
    use axum::http::Method;

    #[test]
    fn limits_match_python_slowapi_table() {
        // (method, path, limit) — mirrors the @limiter.limit table in
        // backend/src/routes/{auth,quiz,challenge,admin}.py plus main.py /health.
        let cases: &[(Method, &str, u64)] = &[
            (Method::GET, "/health", 60),
            (Method::POST, "/auth/register", 10),
            (Method::POST, "/auth/login", 15),
            (Method::POST, "/auth/guest", 20),
            (Method::POST, "/quiz/challenge/create", 15),
            (Method::GET, "/quiz/challenge/subjects", 30),
            (Method::GET, "/quiz/challenge/ABC/questions", 15),
            (Method::POST, "/quiz/challenge/ABC/play", 120),
            (Method::POST, "/quiz/challenge/ABC/submit", 15),
            (Method::GET, "/quiz/challenge/ABC/compare", 30),
            (Method::POST, "/quiz/question-reports", 30),
            (Method::POST, "/quiz/check", 30),
            (Method::POST, "/quiz/pack", 120),
            (Method::POST, "/quiz/offline-pack", 20),
            (Method::POST, "/quiz/submit", 120),
            (Method::GET, "/quiz/leaderboard", 20),
            (Method::GET, "/quiz/progress", 20),
            (Method::GET, "/quiz/leaderboard/schools", 20),
            (Method::POST, "/admin/token", 5),
            (Method::POST, "/admin/admins", 10),
            (Method::GET, "/admin/admins", 0), // unlisted: no limit
            (Method::POST, "/admin/admins/1/status", 10),
            (Method::GET, "/admin/users", 30),
            (Method::GET, "/admin/questions", 30),
            (Method::POST, "/admin/questions", 10),
            (Method::PUT, "/admin/questions/7", 10),
            (Method::DELETE, "/admin/questions/7", 10),
            (Method::POST, "/admin/questions/7/active", 10),
            (Method::POST, "/admin/school-codes", 10),
            (Method::PATCH, "/admin/school-codes/3", 10),
            (Method::GET, "/admin/school-codes", 0), // unlisted: no limit
            (Method::POST, "/admin/users/9/status", 10),
            (Method::PUT, "/admin/settings/maintenance_mode", 10),
            (Method::DELETE, "/admin/cleanup/guests", 10),
        ];

        for (method, path, expected) in cases {
            let actual = limit_for(method.clone(), path).map(|(_, limit)| limit);
            assert_eq!(
                actual,
                if *expected == 0 {
                    None
                } else {
                    Some(*expected)
                },
                "{method} {path}"
            );
        }
    }

    #[test]
    fn api_quiz_alias_shares_quiz_quotas() {
        assert_eq!(
            limit_for(Method::POST, "/api/quiz/pack"),
            limit_for(Method::POST, "/quiz/pack")
        );
        assert_eq!(
            limit_for(Method::GET, "/api/quiz/leaderboard/schools"),
            limit_for(Method::GET, "/quiz/leaderboard/schools")
        );
        // The alias must not pick up a different (higher) quota.
        assert_eq!(
            limit_for(Method::POST, "/api/quiz/pack").map(|(_, limit)| limit),
            Some(120)
        );
    }

    #[test]
    fn unlisted_paths_are_not_rate_limited() {
        assert_eq!(limit_for(Method::GET, "/admin/users/1"), None);
        assert_eq!(limit_for(Method::GET, "/admin/school-codes"), None);
        assert_eq!(limit_for(Method::GET, "/admin/leaderboard"), None);
        assert_eq!(limit_for(Method::GET, "/admin/audit"), None);
        assert_eq!(limit_for(Method::GET, "/admin/export/users"), None);
        assert_eq!(limit_for(Method::POST, "/api/quiz/not-a-route"), None);
    }
}
