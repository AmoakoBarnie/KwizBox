//! Stage 5 comeback rewards: a one-off `welcome_back` trophy for a 21+
//! day break between completed normal-pack sessions (never logins,
//! never challenge sessions, never for absence alone), plus a gentler
//! revision mission on the comeback day.
//!
//! Run: cargo test --test comeback

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};

/// Answer keys of the seeded fixture questions (see quiz_fixtures).
fn correct_index(question_id: i64) -> i64 {
    match question_id {
        4 | 5 | 8 | 9 | 12 => 1,
        6 | 7 => 2,
        _ => 0,
    }
}

fn header(headers: &axum::http::HeaderMap, name: &str) -> String {
    headers
        .get(name)
        .unwrap_or_else(|| panic!("missing header {name}"))
        .to_str()
        .expect("header value")
        .to_string()
}

/// Play one ParityProbe pack to completion. Returns the submit body.
async fn play(env: &Env, token: &str, count: i64, all_correct: bool) -> Value {
    let (status, headers, pack) = env
        .pack(
            json!({
                "class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe",
                "count": count, "exclude_ids": [],
            }),
            Some(token),
        )
        .await;
    assert_eq!(status, 200, "pack failed: {pack}");
    let attempt_id = header(&headers, "x-quiz-attempt-id");
    let question_ids: Vec<i64> = pack
        .as_array()
        .expect("pack array")
        .iter()
        .map(|question| question["id"].as_i64().expect("question id"))
        .collect();
    let answers: Vec<Value> = question_ids
        .iter()
        .map(|id| {
            let correct = correct_index(*id);
            let selected = if all_correct {
                correct
            } else {
                (correct + 1) % 4
            };
            json!({"question_id": id, "selected_index": selected, "seconds_taken": 5.0})
        })
        .collect();
    let request = json!({
        "attempt_id": attempt_id,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": question_ids,
        "answers": answers,
        "duration_seconds": 20,
    });
    let (status, _, body) = env.submit(request, Some(token)).await;
    assert_eq!(status, 200, "submit failed: {body}");
    body
}

/// Seed a completed session `modifier` in the past (e.g. "-30 days").
async fn seed_session(env: &Env, user_id: i64, modifier: &str, challenge_code: Option<&str>) {
    sqlx::query(
        "INSERT INTO quiz_sessions \
         (user_id, class_level, subject, topic, total, correct, score, accuracy, \
          status, is_daily, max_streak, challenge_code, created_at) \
         VALUES (?1, 'B9', 'Mathematics', 'Probe', 3, 3, 100, 1.0, \
          'completed', 0, 3, ?2, datetime('now', ?3))",
    )
    .bind(user_id)
    .bind(challenge_code)
    .bind(modifier)
    .execute(&env.pool)
    .await
    .expect("seed session");
}

/// Seed unresolved missed-question rows (revision evidence).
async fn seed_missed(env: &Env, user_id: i64, question_ids: &[i64]) {
    for question_id in question_ids {
        sqlx::query(
            "INSERT INTO user_question_missed \
             (user_id, question_id, subject, first_missed_at, last_missed_at, \
              times_missed, resolved_at) \
             VALUES (?1, ?2, 'Mathematics', 1700000000, 1700000000, 1, NULL)",
        )
        .bind(user_id)
        .bind(question_id)
        .execute(&env.pool)
        .await
        .expect("seed missed question");
    }
}

async fn progress_rewards(env: &Env, token: &str) -> Value {
    let (status, _, progress) = env.get("/quiz/progress", Some(token)).await;
    assert_eq!(status, 200, "progress failed: {progress}");
    progress["rewards"].clone()
}

fn badge_ids(rewards: &Value) -> Vec<String> {
    rewards["achievements"]
        .as_array()
        .expect("achievements array")
        .iter()
        .filter_map(|badge| badge["badge_id"].as_str().map(str::to_string))
        .collect()
}

fn daily_revise(rewards: &Value) -> Value {
    rewards["missions"]
        .as_array()
        .expect("missions array")
        .iter()
        .find(|m| m["period_kind"] == "daily" && m["mission_kind"] == "revise_missed")
        .cloned()
        .unwrap_or(Value::Null)
}

#[tokio::test]
async fn return_after_break_awards_welcome_back_and_gentle_revision() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("comebacker1", "password123").await;
    let user_id = env.user_id("comebacker1").await;
    seed_session(&env, user_id, "-30 days", None).await;
    seed_missed(&env, user_id, &[4, 5, 6]).await;

    // The comeback submission itself earns the trophy...
    let body = play(&env, &token, 3, true).await;
    let awarded: Vec<String> = body["rewards"]["new_badges"]
        .as_array()
        .expect("new_badges array")
        .iter()
        .filter_map(|id| id.as_str().map(str::to_string))
        .collect();
    assert!(
        awarded.iter().any(|id| id == "welcome_back"),
        "missing welcome_back: {awarded:?}"
    );

    // ...exactly once, persisted server-side...
    let rewards = progress_rewards(&env, &token).await;
    assert_eq!(
        badge_ids(&rewards)
            .iter()
            .filter(|id| *id == "welcome_back")
            .count(),
        1
    );
    let stored: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM user_achievements \
         WHERE user_id = ?1 AND badge_id = 'welcome_back'",
    )
    .bind(user_id)
    .fetch_one(&env.pool)
    .await
    .expect("welcome_back rows");
    assert_eq!(stored, 1);

    // ...and the comeback-day revision mission is gentler (target 2 of 3).
    let revise = daily_revise(&rewards);
    assert_eq!(revise["target"], 2, "comeback revise mission: {revise}");
}

#[tokio::test]
async fn short_break_keeps_normal_revision_target_and_no_trophy() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("comebacker2", "password123").await;
    let user_id = env.user_id("comebacker2").await;
    seed_session(&env, user_id, "-2 days", None).await;
    seed_missed(&env, user_id, &[4, 5, 6]).await;

    let body = play(&env, &token, 3, true).await;
    let awarded: Vec<String> = body["rewards"]["new_badges"]
        .as_array()
        .expect("new_badges array")
        .iter()
        .filter_map(|id| id.as_str().map(str::to_string))
        .collect();
    assert!(
        !awarded.iter().any(|id| id == "welcome_back"),
        "unexpected welcome_back: {awarded:?}"
    );

    let rewards = progress_rewards(&env, &token).await;
    assert!(!badge_ids(&rewards).iter().any(|id| id == "welcome_back"));
    let revise = daily_revise(&rewards);
    assert_eq!(revise["target"], 3, "normal revise mission: {revise}");
}

#[tokio::test]
async fn challenge_sessions_do_not_count_as_learning_activity() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("comebacker3", "password123").await;
    let user_id = env.user_id("comebacker3").await;
    seed_session(&env, user_id, "-30 days", None).await;
    // Activity today, but only a friend challenge: not comparable evidence.
    seed_session(&env, user_id, "0 days", Some("ABCDEF")).await;

    let rewards = progress_rewards(&env, &token).await;
    assert!(
        !badge_ids(&rewards).iter().any(|id| id == "welcome_back"),
        "challenge activity must not complete a comeback: {rewards}"
    );
}

#[tokio::test]
async fn historical_break_backfills_from_evidence_without_a_new_submit() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("comebacker4", "password123").await;
    let user_id = env.user_id("comebacker4").await;
    seed_session(&env, user_id, "-40 days", None).await;
    seed_session(&env, user_id, "-5 days", None).await;

    let rewards = progress_rewards(&env, &token).await;
    assert!(
        badge_ids(&rewards).iter().any(|id| id == "welcome_back"),
        "historical 35-day gap should backfill: {rewards}"
    );
}

/// Review 07 — the usual returning flow loads the profile (or signs in)
/// *before* the comeback quiz, so the daily revise mission already
/// exists with the normal target 3 when the return is verified at
/// submit. The gentler comeback target must lower the existing
/// unfinished mission (without resetting progress), not be lost to the
/// INSERT OR IGNORE creation.
#[tokio::test]
async fn comeback_lowers_revise_target_created_before_the_return_quiz() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("comebacker_early", "password123").await;
    let user_id = env.user_id("comebacker_early").await;
    seed_session(&env, user_id, "-30 days", None).await;
    seed_missed(&env, user_id, &[4, 5, 6]).await;

    // Profile load before playing: creates today's revise mission at
    // the normal target (no completed session today yet).
    let before = progress_rewards(&env, &token).await;
    let created = daily_revise(&before);
    assert_eq!(created["target"], 3, "pre-quiz revise mission: {created}");

    // The comeback quiz itself...
    let _body = play(&env, &token, 3, true).await;

    // ...lowers the existing unfinished mission to the gentler target.
    let after = progress_rewards(&env, &token).await;
    let lowered = daily_revise(&after);
    assert_eq!(
        lowered["target"], 2,
        "comeback must lower the pre-existing target: {lowered}"
    );
}

#[tokio::test]
async fn time_spent_in_a_quiz_does_not_count_as_a_break() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("completion_time", "password123").await;
    let user_id = env.user_id("completion_time").await;
    seed_session(&env, user_id, "-21 days", None).await;
    sqlx::query("UPDATE quiz_sessions SET ended_at = datetime('now', '-20 days', '-23 hours') WHERE user_id = ?1")
        .bind(user_id).execute(&env.pool).await.unwrap();
    play(&env, &token, 3, true).await;
    assert!(!badge_ids(&progress_rewards(&env, &token).await)
        .iter()
        .any(|id| id == "welcome_back"));
}
