//! Stage 1 KwizCoins wallet: first-correct awards inside the verified
//! quiz-submit transaction, duplicate protection, the daily cap, and the
//! disabled-flag/no-eligible-user inert paths.
//!
//! Run: cargo test --test rewards

#[path = "common/parity_harness.rs"]
mod parity_harness;

use axum::http::StatusCode;
use parity_harness::Env;
use serde_json::{json, Value};

/// Answer keys of the nine seeded fixture questions (see quiz_fixtures).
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

/// Play one pack to completion. Returns the submit request body (for exact
/// replays) and the submit response body.
async fn play(
    env: &Env,
    token: Option<&str>,
    topic: &str,
    count: i64,
    exclude_ids: &[i64],
    all_correct: bool,
) -> (Value, Value) {
    let (status, headers, pack) = env
        .pack(
            json!({
                "class_level": "B9", "subject": "Mathematics", "topic": topic,
                "count": count, "exclude_ids": exclude_ids,
            }),
            token,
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
    assert_eq!(
        question_ids.len() as i64,
        count,
        "pack did not issue the requested count: {pack}"
    );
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
        "topic": topic,
        "question_ids": question_ids,
        "answers": answers,
        "duration_seconds": 20,
    });
    let (status, _, body) = env.submit(request.clone(), token).await;
    assert_eq!(status, 200, "submit failed: {body}");
    (request, body)
}

fn request_question_ids(request: &Value) -> Vec<i64> {
    request["question_ids"]
        .as_array()
        .expect("question_ids array")
        .iter()
        .map(|id| id.as_i64().expect("question id"))
        .collect()
}

async fn txn_count(env: &Env) -> i64 {
    sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions")
        .fetch_one(&env.pool)
        .await
        .expect("transaction count")
}

async fn txn_sum(env: &Env) -> i64 {
    sqlx::query_scalar("SELECT COALESCE(SUM(amount), 0) FROM reward_transactions")
        .fetch_one(&env.pool)
        .await
        .expect("transaction sum")
}

/// (question_id, times_correct) rows in the distinct-correct table.
async fn correct_rows(env: &Env) -> Vec<(i64, i64)> {
    sqlx::query_as(
        "SELECT question_id, times_correct FROM user_question_correct ORDER BY question_id",
    )
    .fetch_all(&env.pool)
    .await
    .expect("distinct-correct rows")
}

#[tokio::test]
async fn enabled_first_correct_awards_once_per_question_per_day() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("RewardUser", "password123").await;
    let user_id = env.user_id("RewardUser").await;

    let (request, body) = play(&env, Some(&token), "ParityProbe", 2, &[], true).await;
    assert_eq!(body["rewards"]["coins_earned"], 2, "{body}");
    assert_eq!(body["rewards"]["balance"], 2, "{body}");
    assert_eq!(body["rewards"]["first_correct_today"], 2, "{body}");
    assert_eq!(body["rewards"]["first_correct_daily_cap"], 10, "{body}");
    assert_eq!(txn_count(&env).await, 2);

    // Ledger keys are scoped to this user; two distinct questions/days keys.
    let keys: Vec<String> =
        sqlx::query_scalar("SELECT event_key FROM reward_transactions ORDER BY question_id")
            .fetch_all(&env.pool)
            .await
            .expect("event keys");
    let prefix = format!("first_correct:{user_id}:");
    assert!(keys.iter().all(|key| key.starts_with(&prefix)), "{keys:?}");
    assert_ne!(keys[0], keys[1]);

    // Exact replay of the same submission returns the stored response and
    // cannot credit twice.
    let (status, _, replay) = env.submit(request.clone(), Some(&token)).await;
    assert_eq!(status, 200);
    assert_eq!(replay, body);
    assert_eq!(txn_count(&env).await, 2);

    // The same questions answered correctly again today earn nothing, but
    // distinct-correct tracking still records the repeats.
    let earned_ids = request_question_ids(&request);
    let others: Vec<i64> = [4, 5, 6, 7, 9]
        .into_iter()
        .filter(|id| !earned_ids.contains(id))
        .collect();
    let (_, second) = play(&env, Some(&token), "ParityProbe", 2, &others, true).await;
    assert_eq!(second["rewards"]["coins_earned"], 0, "{second}");
    assert_eq!(second["rewards"]["balance"], 2, "{second}");
    assert_eq!(txn_count(&env).await, 2);
    let rows = correct_rows(&env).await;
    assert_eq!(rows.len(), 2);
    assert!(rows.iter().all(|(_, times)| *times == 2), "{rows:?}");

    // Progress and the wallet endpoint expose the same server-side state.
    let (status, _, progress) = env.get("/quiz/progress", Some(&token)).await;
    assert_eq!(status, 200, "{progress}");
    assert_eq!(progress["rewards"]["balance"], 2, "{progress}");
    assert_eq!(progress["rewards"]["first_correct_today"], 2, "{progress}");

    let (status, _, wallet) = env.get("/rewards/wallet", Some(&token)).await;
    assert_eq!(status, 200, "{wallet}");
    assert_eq!(wallet["balance"], 2, "{wallet}");
    assert_eq!(
        wallet["recent_transactions"]
            .as_array()
            .expect("recent")
            .len(),
        2
    );
}

#[tokio::test]
async fn enabled_wrong_guest_and_anonymous_earn_nothing() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("WrongUser", "password123").await;

    let (_, body) = play(&env, Some(&token), "ParityProbe", 2, &[], false).await;
    assert_eq!(body["rewards"]["coins_earned"], 0, "{body}");
    assert_eq!(body["rewards"]["balance"], 0, "{body}");
    assert_eq!(txn_count(&env).await, 0);
    assert!(correct_rows(&env).await.is_empty());

    // Guests never earn coins in the first wallet stage.
    let guest = env.guest("RewardGuest").await;
    let (_, guest_body) = play(&env, Some(&guest), "ParityProbe", 2, &[], true).await;
    assert!(guest_body.get("rewards").is_none(), "{guest_body}");
    assert_eq!(txn_count(&env).await, 0);

    // Anonymous play has no wallet at all.
    let (_, anonymous_body) = play(&env, None, "ParityProbe", 2, &[], true).await;
    assert!(anonymous_body.get("rewards").is_none(), "{anonymous_body}");
    assert_eq!(txn_count(&env).await, 0);
}

#[tokio::test]
async fn disabled_flag_keeps_wallet_inert() {
    let env = Env::new().await;
    let token = env.register("PlainUser", "password123").await;

    let (_, body) = play(&env, Some(&token), "ParityProbe", 2, &[], true).await;
    assert!(body.get("rewards").is_none(), "{body}");
    assert_eq!(txn_count(&env).await, 0);
    assert!(correct_rows(&env).await.is_empty());

    let (status, _, _) = env.get("/rewards/wallet", Some(&token)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _, progress) = env.get("/quiz/progress", Some(&token)).await;
    assert_eq!(status, 200, "{progress}");
    assert!(progress.get("rewards").is_none(), "{progress}");
}

async fn seed_reward_probe_questions(env: &Env) {
    // Twelve extra Mathematics questions (ids 100..112, answer_index 0) so
    // the 10/day cap can be reached inside a single test day.
    for id in 100..112i64 {
        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, 'B9', 'Mathematics', 'RewardProbe', NULL, 'Number', 'Easy', ?2, \
              'a', 'b', 'c', 'd', 0, 'Reward probe.', 'mcq', NULL, 1, 0, 0)",
        )
        .bind(id)
        .bind(format!("Reward probe {id}"))
        .execute(&env.pool)
        .await
        .expect("insert reward probe question");
    }
}

#[tokio::test]
async fn enabled_daily_cap_stops_at_ten_coins() {
    let env = Env::with_rewards_enabled(true).await;
    seed_reward_probe_questions(&env).await;
    let token = env.register("CapUser", "password123").await;

    let mut answered: Vec<i64> = Vec::new();
    let mut expected_balance = 0i64;
    for round in 0..3 {
        let (request, body) = play(&env, Some(&token), "RewardProbe", 4, &answered, true).await;
        answered.extend(request_question_ids(&request));
        let want = if round < 2 { 4 } else { 2 };
        assert_eq!(
            body["rewards"]["coins_earned"]
                .as_i64()
                .expect("coins_earned"),
            want,
            "round {round}: {body}"
        );
        // Stage 2: the second round reaches 8 distinct questions and
        // completes the daily distinct-answered mission (+5 coins).
        let want_mission = if round == 1 { 5 } else { 0 };
        assert_eq!(
            body["rewards"]["mission_coins"]
                .as_i64()
                .expect("mission_coins"),
            want_mission,
            "round {round}: {body}"
        );
        expected_balance += want + want_mission;
        assert_eq!(
            body["rewards"]["balance"].as_i64().expect("balance"),
            expected_balance
        );
    }

    assert_eq!(answered.len(), 12);
    // 10 capped first-correct coins + 1 daily mission completion.
    assert_eq!(txn_count(&env).await, 11);
    assert_eq!(txn_sum(&env).await, 15);
    // Distinct-correct tracking is not capped: all twelve were answered right.
    let rows = correct_rows(&env).await;
    assert_eq!(rows.len(), 12);
    assert!(rows.iter().all(|(_, times)| *times == 1), "{rows:?}");
}

#[tokio::test]
async fn enabled_yesterday_credit_does_not_block_today() {
    use kwizbox_backend::rewards::{daily_period_start, KIND_FIRST_CORRECT, REWARD_RULES_VERSION};
    use kwizbox_backend::timeutil::now_unix;

    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("YesterdayUser", "password123").await;
    let user_id = env.user_id("YesterdayUser").await;

    // Simulate yesterday's first correct on question 4 (the only
    // ParityProbe question left when the rest are excluded below).
    let yesterday = daily_period_start(now_unix() - 86_400);
    sqlx::query(
        "INSERT INTO reward_transactions \
         (user_id, event_key, kind, amount, rules_version, question_id, attempt_id, \
          period_key, created_at) \
         VALUES (?1, ?2, ?3, 1, ?4, 4, NULL, ?5, ?6)",
    )
    .bind(user_id)
    .bind(format!("first_correct:{user_id}:{yesterday}:4"))
    .bind(KIND_FIRST_CORRECT)
    .bind(i64::from(REWARD_RULES_VERSION))
    .bind(&yesterday)
    .bind(now_unix() - 86_400)
    .execute(&env.pool)
    .await
    .expect("seed yesterday transaction");

    let (_, body) = play(&env, Some(&token), "ParityProbe", 1, &[5, 6, 7, 9], true).await;
    assert_eq!(body["rewards"]["coins_earned"], 1, "{body}");
    assert_eq!(body["rewards"]["balance"], 2, "{body}");
    assert_eq!(txn_count(&env).await, 2);
}
