//! Curriculum manifest + topic catalogue endpoints.
//!
//! Mirrors the Python oracle (`backend/src/routes/curriculum.py`):
//!
//! - `GET /curriculum/manifest` serves the static NaCCA manifest that the
//!   Python backend reads from `backend/curriculum/output/nacca_manifest.json`.
//!   The path is resolved per request (env override, then the repository
//!   artifact, then the working-directory layouts used by `cargo run`), so a
//!   missing file yields `{"subjects": []}` and an unreadable/invalid file
//!   yields 500 `{"detail": "Failed to load manifest: ..."}`, exactly like the
//!   Python route. Deployments can point `CURRICULUM_MANIFEST_PATH` at a
//!   mounted copy of the artifact.
//! - `GET /curriculum/topics?subject=&class_level=` returns the distinct
//!   active topic/sub-topic pairs grouped by subject and class level, read
//!   from the legacy learner view by default, or the canonical practice
//!   view when practice_catalogue=true. Only active questions with a non-empty topic
//!   appear; a topic whose rows all have NULL/empty sub-topics still appears
//!   with an empty array. Blank query parameters are treated as "no filter",
//!   matching the Python `if subject:` / `if class_level:` truthiness checks
//!   (`?subject=` is *not* an empty-subject filter).

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use axum::{
    extract::{Query, State},
    http::StatusCode,
    routing::get,
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Map, Value};
use sqlx::Sqlite;

use crate::error::AppError;
use crate::state::AppState;

/// Response alias for the manifest endpoint: the Python route raises an
/// `HTTPException(500, detail=...)` for read/parse failures, so the Rust
/// equivalent carries the same `{"detail": ...}` body.
type ManifestResult = Result<Json<Value>, (StatusCode, Json<Value>)>;

#[derive(Deserialize, Default)]
pub struct TopicsQuery {
    #[serde(default)]
    pub subject: Option<String>,
    #[serde(default)]
    pub class_level: Option<String>,
    // Default remains compatible with old clients and Daily selectors.
    #[serde(default)]
    pub practice_catalogue: bool,
    #[serde(default)]
    pub interactive_formats: bool,
    #[serde(default)]
    pub pair_formats: bool,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/manifest", get(manifest))
        .route("/topics", get(topics))
}

fn manifest_error(detail: String) -> (StatusCode, Json<Value>) {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "detail": detail })),
    )
}

/// Resolves the manifest artifact for one request.
///
/// `CURRICULUM_MANIFEST_PATH` wins when set (including when the file is
/// missing, mirroring Python's `Path.exists()` check). Otherwise the compiled
/// repository location is used so tests and `cargo run` work regardless of the
/// working directory, followed by repo-root/backend-rust relative paths for
/// development. `None` means no artifact is available: the route returns the
/// same empty manifest Python serves when the file is absent.
fn manifest_path() -> Option<PathBuf> {
    if let Ok(value) = std::env::var("CURRICULUM_MANIFEST_PATH") {
        if !value.trim().is_empty() {
            return Some(PathBuf::from(value));
        }
    }

    let compiled = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../backend/curriculum/output/nacca_manifest.json");
    if compiled.is_file() {
        return Some(compiled);
    }

    for candidate in [
        "backend/curriculum/output/nacca_manifest.json",
        "../backend/curriculum/output/nacca_manifest.json",
    ] {
        if Path::new(candidate).is_file() {
            return Some(PathBuf::from(candidate));
        }
    }

    None
}

/// Reads and parses the manifest, applying the Python route's two branches:
/// absent file -> `{"subjects": []}`, read/parse failure -> 500 detail.
pub async fn manifest_response(path: &Path) -> ManifestResult {
    let raw = match tokio::fs::read_to_string(path).await {
        Ok(raw) => raw,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return Ok(Json(json!({ "subjects": [] })));
        }
        Err(err) => return Err(manifest_error(format!("Failed to load manifest: {err}"))),
    };

    match serde_json::from_str::<Value>(&raw) {
        Ok(value) => Ok(Json(value)),
        Err(err) => Err(manifest_error(format!("Failed to load manifest: {err}"))),
    }
}

async fn manifest() -> ManifestResult {
    match manifest_path() {
        Some(path) => manifest_response(&path).await,
        None => Ok(Json(json!({ "subjects": [] }))),
    }
}

async fn topics(
    State(state): State<AppState>,
    Query(query): Query<TopicsQuery>,
) -> Result<Json<Value>, AppError> {
    // Python applies each filter only when the value is truthy; an empty
    // query string means "no filter", not "match the empty string".
    let subject = query.subject.filter(|value| !value.is_empty());
    let class_level = query.class_level.filter(|value| !value.is_empty());

    let view = if query.practice_catalogue {
        "practice_questions"
    } else {
        "classic_questions"
    };
    let mut builder: sqlx::QueryBuilder<Sqlite> = sqlx::QueryBuilder::new(format!(
        "SELECT subject, class_level, topic, sub_topic FROM {view} WHERE is_active = 1 AND topic <> ''"
    ));
    if query.practice_catalogue {
        super::quiz::interactive::restrict_pool(
            &mut builder,
            query.interactive_formats,
            query.pair_formats,
        );
    }
    if let Some(subject) = subject.as_deref() {
        builder.push(" AND subject = ");
        builder.push_bind(subject);
    }
    if let Some(class_level) = class_level.as_deref() {
        builder.push(" AND class_level = ");
        builder.push_bind(class_level);
    }
    builder.push(" ORDER BY subject, class_level, topic, sub_topic");

    let rows: Vec<(String, String, String, Option<String>)> =
        builder.build_query_as().fetch_all(&state.pool).await?;

    // `BTreeSet` dedupes repeated sub_topics and keeps the query's ascending
    // order (SQLite BINARY ordering, identical to the Python `ORDER BY`).
    let mut grouped: BTreeMap<String, BTreeMap<String, BTreeMap<String, BTreeSet<String>>>> =
        BTreeMap::new();
    for (subject, class_level, topic, sub_topic) in rows {
        let sub_topics = grouped
            .entry(subject)
            .or_default()
            .entry(class_level)
            .or_default()
            .entry(topic)
            .or_default();
        if let Some(sub_topic) = sub_topic {
            if !sub_topic.is_empty() {
                sub_topics.insert(sub_topic);
            }
        }
    }

    let mut root: Map<String, Value> = Map::new();
    for (subject, levels) in grouped {
        let mut levels_map: Map<String, Value> = Map::new();
        for (class_level, topics) in levels {
            let mut topics_map: Map<String, Value> = Map::new();
            for (topic, sub_topics) in topics {
                topics_map.insert(
                    topic,
                    Value::Array(sub_topics.into_iter().map(Value::String).collect()),
                );
            }
            levels_map.insert(class_level, Value::Object(topics_map));
        }
        root.insert(subject, Value::Object(levels_map));
    }

    Ok(Json(Value::Object(root)))
}
