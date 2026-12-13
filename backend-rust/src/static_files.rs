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
use std::path::{Component, Path, PathBuf};

use crate::state::AppState;

const NO_CACHE: &str = "no-store, no-cache, must-revalidate, max-age=0";

// The CSP hash is checked against these exact bytes by staticRecovery.test.js.
// Preserve quiz/challenge parameters and device-local offline media on recovery.
const SW_KILL: &str = r#"<script>(function(){if(typeof navigator==="undefined"||!navigator.serviceWorker||!navigator.serviceWorker.controller)return;var cleanup=typeof caches==="undefined"?Promise.resolve():caches.keys().then(function(keys){return Promise.all(keys.filter(function(key){return key.indexOf("workbox-")===0;}).map(function(key){return caches.delete(key);}));});Promise.all([navigator.serviceWorker.getRegistrations().then(function(registrations){return Promise.all(registrations.map(function(registration){return registration.unregister();}));}),cleanup]).then(function(){var url=new URL(window.location.href);url.searchParams.set("v",String(Date.now()));window.location.replace(url.href);}).catch(function(){/* Continue online if recovery is unavailable; avoid a reload loop. */});})();</script>"#;

fn decode_relative_path(raw: &str) -> Option<PathBuf> {
    let mut bytes = Vec::with_capacity(raw.len());
    let mut input = raw.as_bytes().iter().copied();
    while let Some(byte) = input.next() {
        if byte == b'%' {
            let high = (input.next()? as char).to_digit(16)?;
            let low = (input.next()? as char).to_digit(16)?;
            bytes.push(((high << 4) | low) as u8);
        } else {
            bytes.push(byte);
        }
    }
    let decoded = String::from_utf8(bytes).ok()?;
    if decoded.contains(['\\', '\0']) {
        return None;
    }
    let path = PathBuf::from(decoded);
    if path
        .components()
        .any(|component| !matches!(component, Component::Normal(_) | Component::CurDir))
    {
        return None;
    }
    Some(path)
}

fn contained_file(root: &Path, relative: &Path) -> Option<PathBuf> {
    let canonical = root.join(relative).canonicalize().ok()?;
    (canonical.starts_with(root) && canonical.is_file()).then_some(canonical)
}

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
        || trimmed.starts_with("quiz/")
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

    let Some(relative) = decode_relative_path(trimmed) else {
        return not_found_json();
    };
    let Ok(root) = Path::new(&state.config.frontend_dist).canonicalize() else {
        return not_found_json();
    };
    let Some(index_path) = contained_file(&root, Path::new("index.html")) else {
        return not_found_json();
    };

    if let Some(file_path) = contained_file(&root, &relative) {
        if file_path == index_path {
            let html = std::fs::read_to_string(&index_path).unwrap_or_default();
            return index_response(&html);
        }
        let Ok(body) = std::fs::read(&file_path) else {
            return not_found_json();
        };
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

    // An existing path outside the root (including a symlink) is never a
    // client-side route. Missing assets must not receive HTML as JavaScript.
    let resolves_outside = root
        .join(&relative)
        .canonicalize()
        .is_ok_and(|candidate| !candidate.starts_with(&root));
    if resolves_outside || relative.extension().is_some() || trimmed.starts_with("assets/") {
        return not_found_json();
    }
    let Ok(index) = std::fs::read_to_string(index_path) else {
        return not_found_json();
    };
    index_response(&index)
}

fn index_response(index: &str) -> Response {
    let bust = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis().to_string())
        .unwrap_or_default();
    no_content_response("text/html; charset=utf-8", inject_index(index, &bust))
}
