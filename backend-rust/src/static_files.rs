//! Static frontend + PWA fallback for the production Rust deployment.
//!
//! The Rust API is mounted first; this fallback only runs for unmatched paths.
//! Serve the build's exact public bytes, including its worker and manifest.
//! The worker owns app-shell versioning; injecting timestamps or removing it
//! here would break offline navigation and mix incompatible asset versions.

use axum::{
    body::Body,
    extract::{Request, State},
    http::{header, Method, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use std::path::{Component, Path, PathBuf};

use crate::state::AppState;

const NO_CACHE: &str = "no-store, no-cache, must-revalidate, max-age=0";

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
    // Normalize benign dot/repeated-slash segments before checking reserved
    // API prefixes. Encoding a prefix must not turn an API miss into HTML.
    Some(
        path.components()
            .filter(|component| matches!(component, Component::Normal(_)))
            .collect(),
    )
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

fn static_response(
    content_type: &'static str,
    body: Vec<u8>,
    head: bool,
    worker: bool,
) -> Response {
    let mut response = Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, NO_CACHE)
        .header(header::PRAGMA, "no-cache")
        .header(header::EXPIRES, "0")
        .header(header::CONTENT_LENGTH, body.len());
    if worker {
        response = response.header("service-worker-allowed", "/");
    }
    response
        .body(if head {
            Body::empty()
        } else {
            Body::from(body)
        })
        .unwrap_or_else(|_| not_found_json())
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
    } else if path.ends_with(".mp3") {
        "audio/mpeg"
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

/// Axum fallback for the SPA. API paths keep the JSON 404 contract; everything
/// else serves the built frontend on GET/HEAD (or index.html for SPA routes).
pub async fn fallback(State(state): State<AppState>, request: Request) -> Response {
    let path = request.uri().path();
    let Some(relative) = decode_relative_path(path.trim_start_matches('/')) else {
        return not_found_json();
    };
    let normalized = relative.to_string_lossy();
    let trimmed = normalized.as_ref();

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
        || trimmed.starts_with("openapi/")
        || trimmed == "ws"
        || trimmed.starts_with("ws/")
        || trimmed == "health"
        || trimmed.starts_with("health/")
        || trimmed == "ready"
        || trimmed.starts_with("ready/");
    if api_path {
        return not_found_json();
    }

    if request.method() != Method::GET && request.method() != Method::HEAD {
        return (
            StatusCode::METHOD_NOT_ALLOWED,
            [(header::ALLOW, "GET, HEAD")],
            Json(json!({ "detail": "Method Not Allowed" })),
        )
            .into_response();
    }
    let head = request.method() == Method::HEAD;

    let Ok(root) = Path::new(&state.config.frontend_dist).canonicalize() else {
        return not_found_json();
    };
    let Some(index_path) = contained_file(&root, Path::new("index.html")) else {
        return not_found_json();
    };

    if let Some(file_path) = contained_file(&root, &relative) {
        // Keep media requests inside the same canonical path boundary as
        // other assets. Byte ranges allow a replay to seek without a full
        // download. Only public recordings get a reusable HTTP cache entry.
        if trimmed.starts_with("listening/") && trimmed.ends_with(".mp3") {
            let Ok(mut response) = tower_http::services::ServeFile::new(file_path)
                .try_call(request)
                .await
            else {
                return not_found_json();
            };
            if response.status().is_success() {
                response.headers_mut().insert(
                    header::CACHE_CONTROL,
                    header::HeaderValue::from_static("public, max-age=86400"),
                );
            }
            return response.into_response();
        }
        let Ok(body) = std::fs::read(&file_path) else {
            return not_found_json();
        };
        let ct = content_type(&file_path.to_string_lossy());
        return static_response(ct, body, head, trimmed == "sw.js");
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
    let Ok(index) = std::fs::read(index_path) else {
        return not_found_json();
    };
    static_response("text/html; charset=utf-8", index, head, false)
}
