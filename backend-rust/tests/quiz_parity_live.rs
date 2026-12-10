//! Phase 4 live parity suite: drives the Rust quiz engine against a temp,
//! migrated SQLite DB seeded with the nine fixture questions and compares the
//! HTTP surface and resulting rows with the Python-oracle fixtures.
//!
//! Run: cargo test --test quiz_parity_live

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::Value;

#[tokio::test]
async fn live_pack_filters() {
    let env = Env::new().await;
    parity_harness::scenario_pack_filters(&env).await;
}

#[tokio::test]
async fn live_pack_headers_and_recycle() {
    let env = Env::new().await;
    parity_harness::scenario_pack_headers(&env).await;
}

#[tokio::test]
async fn live_submit_guest_matches_fixture_and_db() {
    let env = Env::new().await;
    parity_harness::scenario_submit_guest(&env).await;
}

#[tokio::test]
async fn live_submit_user_matches_fixture_and_db() {
    let env = Env::new().await;
    parity_harness::scenario_submit_user(&env).await;
}

#[tokio::test]
async fn live_submit_missing_question() {
    let env = Env::new().await;
    parity_harness::scenario_submit_missing(&env).await;
}

#[tokio::test]
async fn live_submit_anonymous() {
    let env = Env::new().await;
    parity_harness::scenario_submit_anonymous(&env).await;
}

#[tokio::test]
async fn live_guards_and_check() {
    let env = Env::new().await;
    parity_harness::scenario_guards_and_check(&env).await;
}

#[tokio::test]
async fn live_offline_pack_matches_python_oracle_and_has_no_side_effects() {
    let env = Env::new().await;
    parity_harness::scenario_offline_pack(&env).await;
}

#[tokio::test]
async fn live_progress_matches_python_oracle() {
    let env = Env::new().await;
    let golden_path = format!(
        "{}/tests/fixtures/progress/golden.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let golden: Value = serde_json::from_str(
        &std::fs::read_to_string(golden_path).expect("read progress golden fixture"),
    )
    .expect("parse progress golden fixture");

    let token = parity_harness::seed_progress_fixture(&env, &golden).await;
    let expected = filter_activity_to_window(normalize_progress_order(golden["expected"].clone()));

    // /quiz/progress returns the same payload as Python build_progress().
    let (status, _, body) = env.get("/quiz/progress", Some(&token)).await;
    assert_eq!(status, 200, "progress failed: {body}");
    assert_eq!(
        normalize_progress_order(body),
        expected,
        "/quiz/progress diverges from the Python progress oracle"
    );

    // /auth/me exposes the same payload as its progress field (profile).
    let (status, _, me) = env.get("/auth/me", Some(&token)).await;
    assert_eq!(status, 200, "/auth/me failed: {me}");
    assert_eq!(
        normalize_progress_order(me["progress"].clone()),
        expected,
        "/auth/me progress diverges from the Python progress oracle"
    );
}

/// Python returns topics in index order (topic name) and subjects in rowid
/// order; array order is not part of the contract, so sort before comparing.
fn normalize_progress_order(mut value: Value) -> Value {
    let subjects = value
        .get_mut("subjects")
        .and_then(Value::as_array_mut)
        .expect("progress subjects");
    for subject in subjects.iter_mut() {
        if let Some(topics) = subject.get_mut("topics").and_then(Value::as_array_mut) {
            topics.sort_by(|left, right| left["topic"].as_str().cmp(&right["topic"].as_str()));
        }
    }
    subjects.sort_by(|left, right| {
        (
            left["class_level"].as_str().unwrap_or_default(),
            left["subject"].as_str().unwrap_or_default(),
        )
            .cmp(&(
                right["class_level"].as_str().unwrap_or_default(),
                right["subject"].as_str().unwrap_or_default(),
            ))
    });
    value
}

/// The activity window is relative to now; a static golden generated earlier
/// must be replayed with the same 56-day window Python uses.
fn filter_activity_to_window(mut value: Value) -> Value {
    let today = kwizbox_backend::timeutil::utc_now_date();
    let today_days = kwizbox_backend::timeutil::days_from_civil(today.0, today.1, today.2);
    let cutoff = today_days - kwizbox_backend::progress::ACTIVITY_DAYS;
    if let Some(activity) = value.get_mut("activity").and_then(Value::as_array_mut) {
        activity.retain(|entry| {
            let day = entry["day"].as_str().unwrap_or_default();
            kwizbox_backend::timeutil::parse_date(day)
                .map(|(y, m, d)| kwizbox_backend::timeutil::days_from_civil(y, m, d) >= cutoff)
                .unwrap_or(false)
        });
    }
    value
}
