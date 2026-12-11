//! Static frontend + PWA fallback, mirroring the Python backend's `serve_frontend`.
//!
//! The Rust API is mounted first; this fallback only runs for unmatched paths.
//! It blocks API prefixes with a JSON 404, serves built assets from the frontend
//! dist with no-store headers, and returns `index.html` (with the SW-kill and
//! cache-busting injection) for SPA routes. `/sw.js`, `/workbox-*.js` and
//! `/manifest.webmanifest` get the same no-op/minimal responses as Python.

use axum::{
    body::Body,
    extract::{Request, State},
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;

use crate::state::AppState;

const NO_CACHE: &str = "no-store, no-cache, must-revalidate, max-age=0";

const SW_KILL: &str = r#"<script>(function(){if(typeof navigator==="undefined")return;if(navigator.serviceWorker&&navigator.serviceWorker.controller){Promise.all([navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(s){s.unregister();});}),(async function(){var keys=await caches.keys();await Promise.all(keys.map(function(k){return caches.delete(k);}));})().then(function(){window.location.href=window.location.pathname+"?v="+Date.now()+window.location.hash;}).catch(function(){window.location.reload();});}])();})();</script>"#;

fn not_found_json() -> Response {
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "detail": "Not Found" })),
    )
        .into_response()
}

fn no_content_response(content_type: &'static str, body: String) -> Response {
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, content_type),
            (header::CACHE_CONTROL, NO_CACHE),
            (header::PRAGMA, "no-cache"),
            (header::EXPIRES, "0"),
        ],
        body,
    )
        .into_response()
}

fn content_type(path: &str) -> &'static str {
    if path.ends_with(".js") || path.ends_with(".mjs") {
        "application/javascript; charset=utf-8"
    } else if path.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if path.ends_with(".html") {
        "text/html; charset=utf-8"
    } else if path.ends_with(".svg") {
        "image/svg+xml"
    } else if path.ends_with(".png") {
        "image/png"
    } else if path.ends_with(".ico") {
        "image/x-icon"
    } else if path.ends_with(".woff2") {
        "font/woff2"
    } else if path.ends_with(".webmanifest") {
        "application/manifest+json"
    } else {
        "application/octet-stream"
    }
}

fn inject_index(html: &str, bust: &str) -> String {
    let mut out = html.replace(".js\"", &format!(".js?v={bust}\""));
    out = out.replace(".css\"", &format!(".css?v={bust}\""));
    out.replacen("<head>", &format!("<head>{SW_KILL}"), 1)
}

/// Axum fallback for the SPA. API paths keep the JSON 404 contract; everything
/// else serves the built frontend (or index.html for client-side routes).
pub async fn fallback(State(state): State<AppState>, request: Request) -> Response {
    let path = request.uri().path();
    let trimmed = path.trim_start_matches('/');

    let api_path = trimmed == "api"
        || trimmed.starts_with("api/")
        || trimmed == "auth"
        || trimmed.starts_with("auth/")
        || trimmed == "quiz"
        || trimmed.starts_with("quiz/")
        || trimmed == "admin"
        || trimmed.starts_with("admin/")
        || trimmed == "curriculum"
        || trimmed.starts_with("curriculum/")
        || trimmed == "media"
        || trimmed.starts_with("media/")
        || trimmed == "docs"
        || trimmed.starts_with("docs/")
        || trimmed == "openapi"
        || trimmed.starts_with("openapi/");
    if api_path {
        return not_found_json();
    }

    if trimmed == "sw.js" || trimmed.starts_with("workbox-") {
        return no_content_response(
            "application/javascript; charset=utf-8",
            "self.addEventListener('fetch', e => e.respondWith(fetch(e.request)))".to_string(),
        );
    }

    if trimmed == "manifest.webmanifest" {
        let body = r##"{"name":"KwizBox","short_name":"KwizBox","start_url":"/","display":"standalone","background_color":"#ffffff","theme_color":"#0b7a4b","description":"Fun NaCCA-aligned STEM quizzes for Ghanaian learners (B4-B9)."}"##;
        return no_content_response("application/manifest+json", body.to_string());
    }

    if !std::path::Path::new(&state.config.frontend_dist)
        .join("index.html")
        .is_file()
    {
        return not_found_json();
    }

    let file_path = std::path::Path::new(&state.config.frontend_dist).join(trimmed);
    if file_path.is_file() {
        let body = std::fs::read(&file_path).unwrap_or_default();
        let ct = content_type(&file_path.to_string_lossy());
        return Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, ct)
            .header(header::CACHE_CONTROL, NO_CACHE)
            .header(header::PRAGMA, "no-cache")
            .header(header::EXPIRES, "0")
            .body(Body::from(body))
            .unwrap_or_else(|_| not_found_json());
    }

    let index = std::fs::read_to_string(
        std::path::Path::new(&state.config.frontend_dist).join("index.html"),
    )
    .unwrap_or_default();
    let bust = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_default();
    no_content_response("text/html; charset=utf-8", inject_index(&index, &bust))
}
