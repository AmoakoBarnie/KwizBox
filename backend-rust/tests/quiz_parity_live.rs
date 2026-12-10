//! Phase 4 live parity suite: drives the Rust quiz engine against a temp,
//! migrated SQLite DB seeded with the nine fixture questions and compares the
//! HTTP surface and resulting rows with the Python-oracle fixtures.
//!
//! Run: cargo test --test quiz_parity_live

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;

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
