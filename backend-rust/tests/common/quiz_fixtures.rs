//! Shared fixture loader for the Phase 4A quiz parity harness.
//!
//! Fixtures are JSON snapshots captured from the Python backend (see
//! `manifest.json` notes). The loader is intentionally dependency-free beyond
//! `serde_json`, which is already a normal dependency of the crate.

use serde_json::Value;
use std::fs;
use std::path::PathBuf;

pub fn fixture_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/quiz")
}

pub fn load(name: &str) -> Value {
    let path = fixture_dir().join(name);
    let raw = fs::read(&path).unwrap_or_else(|e| panic!("missing fixture {}: {e}", path.display()));
    serde_json::from_slice(&raw)
        .unwrap_or_else(|e| panic!("invalid fixture {}: {e}", path.display()))
}

pub fn manifest() -> Value {
    load("manifest.json")
}

/// The nine canonical questions by their stable fixture keys (math1..math6,
/// sci1..sci3). The manifest also repeats each question under its numeric id;
/// these keys are the readable ones used by the parity cases.
pub fn questions_by_key() -> Vec<Value> {
    const KEYS: [&str; 9] = [
        "math1", "math2", "math3", "math4", "math5", "math6", "sci1", "sci2", "sci3",
    ];
    let manifest_value = manifest();
    let questions = manifest_value["questions"]
        .as_object()
        .expect("manifest questions object");
    KEYS.iter()
        .map(|key| {
            questions
                .get(*key)
                .unwrap_or_else(|| panic!("manifest missing question key {key}"))
                .clone()
        })
        .collect()
}

#[allow(dead_code)] // shared fixture helper
pub fn ids_in(value: &Value) -> Vec<i64> {
    value
        .as_array()
        .expect("expected a JSON array")
        .iter()
        .map(|item| {
            item.get("id")
                .and_then(Value::as_i64)
                .unwrap_or_else(|| panic!("pack item missing numeric id: {item}"))
        })
        .collect()
}
