//! Stage 6 verification and rollout: the per-account test allowlist,
//! concurrent purchase/submit exactly-once guarantees, UTC daily/weekly
//! period resets, small-pool mission clamping, account isolation, and
//! reward-data deletion with foreign keys OFF (explicit deletes, no
//! reliance on cascades).
//!
//! Run: cargo test --test rollout

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};
use tower::ServiceExt;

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

/// Build one all-correct ParityProbe submission for `token`, without
/// sending it (concurrency tests fire it several times at once).
async fn build_submit(env: &Env, token: &str, count: i64) -> Value {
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
            json!({
                "question_id": id,
                "selected_index": correct_index(*id),
                "seconds_taken": 5.0,
            })
        })
        .collect();
    json!({
        "attempt_id": attempt_id,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": question_ids,
        "answers": answers,
        "duration_seconds": 20,
    })
}

/// Play one ParityProbe pack to completion. Returns the submit body.
async fn play(env: &Env, token: &str) -> Value {
    let request = build_submit(env, token, 3).await;
    let (status, _, body) = env.submit(request, Some(token)).await;
    assert_eq!(status, 200, "submit failed: {body}");
    body
}

/// Credit a learner coins through the ledger directly (test seeding only).
async fn seed_coins(env: &Env, user_id: i64, amount: i64, key: &str) {
    sqlx::query(
        "INSERT INTO reward_transactions \
         (user_id, event_key, kind, amount, rules_version, created_at) \
         VALUES (?1, ?2, 'first_correct', ?3, 1, 1700000000)",
    )
    .bind(user_id)
    .bind(key)
    .bind(amount)
    .execute(&env.pool)
    .await
    .expect("seed coins");
}

async fn progress_rewards(env: &Env, token: &str) -> Value {
    let (status, _, progress) = env.get("/quiz/progress", Some(token)).await;
    assert_eq!(status, 200, "progress failed: {progress}");
    progress["rewards"].clone()
}

/// Raw router call that reports failures instead of panicking like the
/// harness `send` (concurrency tests assert on every response).
async fn raw_call(
    router: axum::Router,
    method: &str,
    uri: &str,
    token: &str,
    body: &Value,
) -> (u16, Value) {
    let request = axum::http::Request::builder()
        .method(method)
        .uri(uri)
        .header(axum::http::header::AUTHORIZATION, format!("Bearer {token}"))
        .header(axum::http::header::CONTENT_TYPE, "application/json")
        .body(axum::body::Body::from(body.to_string()))
        .expect("request");
    let response = router.oneshot(request).await.expect("request");
    let status = response.status().as_u16();
    let bytes = axum::body::to_bytes(response.into_body(), 1024 * 1024)
        .await
        .expect("response body");
    let value = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, value)
}

#[tokio::test]
async fn rollout_allowlist_enables_rewards_for_listed_user_only() {
    let env = Env::with_rewards_test_users(&[1]).await;
    let listed = env.register("rolloutlisted", "password123").await;
    assert_eq!(
        env.user_id("rolloutlisted").await,
        1,
        "first registered user is allowlisted id 1"
    );

    // Listed test account: full rewards surface with the flag globally off.
    let body = play(&env, &listed).await;
    assert!(
        body["rewards"]["coins_earned"].as_i64().unwrap_or(0) > 0,
        "listed user earns coins: {body}"
    );
    let rewards = progress_rewards(&env, &listed).await;
    assert!(!rewards.is_null(), "listed user sees rewards: {rewards}");
    let (status, _, _) = env.get("/shop/catalog", Some(&listed)).await;
    assert_eq!(status.as_u16(), 200, "listed user may browse the shop");

    // Everyone else: rewards stay completely inert.
    let other = env.register("rolloutother", "password123").await;
    let body = play(&env, &other).await;
    assert!(
        body["rewards"].is_null(),
        "unlisted user gets no rewards block: {body}"
    );
    let (status, _, progress) = env.get("/quiz/progress", Some(&other)).await;
    assert_eq!(status, 200);
    assert!(
        progress["rewards"].is_null(),
        "unlisted progress carries no rewards: {progress}"
    );
    let (status, _, _) = env.get("/shop/catalog", Some(&other)).await;
    assert_eq!(status.as_u16(), 404, "shop stays hidden for unlisted users");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn concurrent_purchases_debit_exactly_once() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("racebuyer", "password123").await;
    let user_id = env.user_id("racebuyer").await;
    seed_coins(&env, user_id, 200, "seed-race").await;

    let mut handles = Vec::new();
    for _ in 0..8 {
        let router = env.router();
        let token = token.clone();
        handles.push(tokio::spawn(async move {
            let body = json!({
                "theme_id": "ocean",
                "idempotency_key": "race-buy-00001",
            });
            raw_call(router, "POST", "/shop/purchase", &token, &body).await
        }));
    }
    let mut purchased = 0;
    for handle in handles {
        let (status, body) = handle.await.expect("spawned purchase");
        assert_eq!(status, 200, "concurrent purchase failed: {body}");
        if body["status"] == "purchased" {
            purchased += 1;
        }
    }
    assert_eq!(purchased, 1, "exactly one purchase may win the race");

    let debits: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions WHERE user_id = ?1 AND kind = 'cosmetic_purchase'")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("debit count");
    assert_eq!(debits, 1);
    let debit_total: i64 = sqlx::query_scalar("SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1 AND kind = 'cosmetic_purchase'")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("debit total");
    assert_eq!(debit_total, -40);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn concurrent_duplicate_submits_credit_once() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("racesubmitter", "password123").await;
    let user_id = env.user_id("racesubmitter").await;
    let request = build_submit(&env, &token, 3).await;

    let mut handles = Vec::new();
    for _ in 0..4 {
        let router = env.router();
        let token = token.clone();
        let request = request.clone();
        handles.push(tokio::spawn(async move {
            raw_call(router, "POST", "/quiz/submit", &token, &request).await
        }));
    }
    let mut session_ids = Vec::new();
    for handle in handles {
        let (status, body) = handle.await.expect("spawned submit");
        assert!(
            status == 200 || status == 409,
            "duplicate submit must replay or conflict, got {status}: {body}"
        );
        if status == 200 {
            session_ids.push(body["session_id"].as_i64().expect("session id"));
        }
    }
    assert!(!session_ids.is_empty(), "at least one submit succeeds");
    assert!(
        session_ids.iter().all(|id| *id == session_ids[0]),
        "every success reports the same session: {session_ids:?}"
    );

    // Credited exactly once: one completed session, one coin per question.
    assert_eq!(env.sessions_for(user_id).await.len(), 1);
    let credits: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM reward_transactions WHERE user_id = ?1 AND kind = 'first_correct'",
    )
    .bind(user_id)
    .fetch_one(&env.pool)
    .await
    .expect("credit count");
    assert_eq!(credits, 3);
    let coins: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_one(&env.pool)
    .await
    .expect("coin total");
    assert_eq!(coins, 3);
}

#[tokio::test]
async fn utc_resets_roll_daily_and_weekly_missions() {
    let env = Env::with_rewards_enabled(true).await;
    let _token = env.register("perioduser", "password123").await;
    let user_id = env.user_id("perioduser").await;
    let mut connection = env.pool.acquire().await.expect("acquire connection");

    // 2026-01-01 12:00 UTC (Thursday), then Friday, then Monday.
    let thu = 1_767_268_800;
    let fri = thu + 86_400;
    let mon = thu + 4 * 86_400;

    let on_thu =
        kwizbox_backend::missions::ensure_missions(&mut connection, user_id, Some("B9"), thu)
            .await
            .expect("ensure thursday missions");
    let daily_thu = on_thu
        .iter()
        .find(|m| m.period_kind == "daily" && m.mission_kind == "distinct_answered")
        .expect("thursday daily mission");
    assert_eq!(daily_thu.period_key, "2026-01-01");
    let weekly_thu = on_thu
        .iter()
        .find(|m| m.period_kind == "weekly" && m.mission_kind == "distinct_answered")
        .expect("thursday weekly mission");
    assert_eq!(weekly_thu.period_key, "2025-12-29");

    let on_fri =
        kwizbox_backend::missions::ensure_missions(&mut connection, user_id, Some("B9"), fri)
            .await
            .expect("ensure friday missions");
    let daily_fri = on_fri
        .iter()
        .find(|m| m.period_kind == "daily" && m.mission_kind == "distinct_answered")
        .expect("friday daily mission");
    assert_eq!(daily_fri.period_key, "2026-01-02");
    assert_ne!(
        daily_fri.id, daily_thu.id,
        "a new UTC day mints new missions"
    );
    let weekly_fri = on_fri
        .iter()
        .find(|m| m.period_kind == "weekly" && m.mission_kind == "distinct_answered")
        .expect("friday weekly mission");
    assert_eq!(
        weekly_fri.id, weekly_thu.id,
        "same ISO week, same weekly mission"
    );

    let on_mon =
        kwizbox_backend::missions::ensure_missions(&mut connection, user_id, Some("B9"), mon)
            .await
            .expect("ensure monday missions");
    let weekly_mon = on_mon
        .iter()
        .find(|m| m.period_kind == "weekly" && m.mission_kind == "distinct_answered")
        .expect("monday weekly mission");
    assert_eq!(weekly_mon.period_key, "2026-01-05");
    assert_ne!(
        weekly_mon.id, weekly_thu.id,
        "a new week mints new weekly missions"
    );
}

#[tokio::test]
async fn small_pool_clamps_targets_and_empty_pool_generates_none() {
    let env = Env::with_rewards_enabled(true).await;
    let _token = env.register("smallpool", "password123").await;
    let user_id = env.user_id("smallpool").await;

    // A two-question class bank, cloned from a fixture row.
    for suffix in [" A", " B"] {
        sqlx::query(
            "INSERT INTO questions \
             (class_level, subject, topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, sub_topic, times_answered, times_correct, is_active) \
             SELECT 'B3', subject, topic, strand, difficulty, question || ?1, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, sub_topic, 0, 0, 1 \
             FROM questions WHERE id = 4",
        )
        .bind(suffix)
        .execute(&env.pool)
        .await
        .expect("seed tiny pool question");
    }

    let mut connection = env.pool.acquire().await.expect("acquire connection");
    let now = 1_767_268_800;
    let missions =
        kwizbox_backend::missions::ensure_missions(&mut connection, user_id, Some("B3"), now)
            .await
            .expect("ensure small-pool missions");
    let daily = missions
        .iter()
        .find(|m| m.period_kind == "daily" && m.mission_kind == "distinct_answered")
        .expect("daily mission exists");
    assert_eq!(
        daily.target, 2,
        "daily target clamps to the 2-question pool"
    );
    let weekly = missions
        .iter()
        .find(|m| m.period_kind == "weekly" && m.mission_kind == "distinct_answered")
        .expect("weekly mission exists");
    assert_eq!(weekly.target, 2, "weekly target clamps to the pool too");

    // A class with no active questions generates nothing new.
    let before: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_missions WHERE user_id = ?1")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("mission rows before");
    let _none =
        kwizbox_backend::missions::ensure_missions(&mut connection, user_id, Some("ZZ"), now)
            .await
            .expect("ensure empty-pool missions");
    let after: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_missions WHERE user_id = ?1")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("mission rows after");
    assert_eq!(after, before, "empty pool must mint no missions");
}

#[tokio::test]
async fn reward_data_is_isolated_per_account() {
    let env = Env::with_rewards_enabled(true).await;
    let token_a = env.register("isolationa", "password123").await;
    let token_b = env.register("isolationb", "password123").await;
    let user_a = env.user_id("isolationa").await;
    let user_b = env.user_id("isolationb").await;
    seed_coins(&env, user_a, 200, "seed-iso-a").await;
    seed_coins(&env, user_b, 100, "seed-iso-b").await;

    let (status, _, body) = env
        .call(
            "POST",
            "/shop/purchase",
            Some(&token_a),
            Some(&json!({"theme_id": "ocean", "idempotency_key": "shared-key-001"})),
        )
        .await;
    assert_eq!(status.as_u16(), 200, "A buys ocean: {body}");

    // B cannot wear A's theme, and B's catalogue shows no ownership.
    let (status, _, _) = env.get("/shop/catalog", Some(&token_b)).await;
    assert_eq!(status.as_u16(), 200);
    let (equip_status, _, equip_body) = env
        .call(
            "POST",
            "/shop/equip",
            Some(&token_b),
            Some(&json!({"theme_id": "ocean"})),
        )
        .await;
    assert_eq!(
        equip_status.as_u16(),
        409,
        "B cannot equip A's theme: {equip_body}"
    );

    // Idempotency keys are user-scoped: B spends the same key string on
    // B's own purchase without colliding with A's ledger entry.
    let (status, _, body) = env
        .call(
            "POST",
            "/shop/purchase",
            Some(&token_b),
            Some(&json!({"theme_id": "ocean", "idempotency_key": "shared-key-001"})),
        )
        .await;
    assert_eq!(status.as_u16(), 200, "B buys ocean independently: {body}");
    assert_eq!(body["status"], "purchased");
    assert_eq!(body["balance"], 60);

    // Trophies are per-account too: B has played nothing yet.
    let rewards_b = progress_rewards(&env, &token_b).await;
    assert_eq!(
        rewards_b["achievements"].as_array().expect("array").len(),
        0
    );
    let rewards_a = progress_rewards(&env, &token_a).await;
    assert_eq!(rewards_a["balance"], 160);
    assert_eq!(rewards_a["themes"]["equipped_theme"], "classic");
}

/// Count one learner's rows in a reward table (test helper; table names
/// come only from the literal lists in the deletion test).
async fn count_for_user(env: &Env, table: &'static str, user_id: i64) -> i64 {
    let mut builder: sqlx::QueryBuilder<sqlx::Sqlite> =
        sqlx::QueryBuilder::new("SELECT COUNT(*) FROM ");
    builder.push(table);
    builder.push(" WHERE user_id = ?");
    builder
        .build_query_scalar()
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("count user rows")
}

#[tokio::test]
async fn deletion_removes_reward_rows_without_foreign_keys() {
    // Rewards on, foreign keys OFF: every reward row must be removed by
    // the explicit deletes in the account-deletion path, not cascades.
    let env = Env::with_options(true, false).await;
    let token = env.register("goneuser", "password123").await;
    let user_id = env.user_id("goneuser").await;
    play(&env, &token).await;
    seed_coins(&env, user_id, 200, "seed-gone").await;
    // A missed-question row so every reward table holds data pre-deletion.
    sqlx::query(
        "INSERT INTO user_question_missed \
         (user_id, question_id, subject, first_missed_at, last_missed_at, \
          times_missed, resolved_at) \
         VALUES (?1, 10, 'Science', 1700000000, 1700000000, 1, NULL)",
    )
    .bind(user_id)
    .execute(&env.pool)
    .await
    .expect("seed missed question");

    let (status, _, body) = env
        .call(
            "POST",
            "/shop/purchase",
            Some(&token),
            Some(&json!({"theme_id": "ocean", "idempotency_key": "gone-buy-0001"})),
        )
        .await;
    assert_eq!(status.as_u16(), 200, "purchase before deletion: {body}");
    let (status, _, body) = env
        .call(
            "POST",
            "/shop/equip",
            Some(&token),
            Some(&json!({"theme_id": "ocean"})),
        )
        .await;
    assert_eq!(status.as_u16(), 200, "equip before deletion: {body}");

    // Sanity: every reward table really holds a row for this learner.
    for table in [
        "reward_transactions",
        "user_achievements",
        "user_cosmetics",
        "user_theme_selection",
        "user_missions",
        "user_question_missed",
        "user_question_correct",
    ] {
        let rows = count_for_user(&env, table, user_id).await;
        assert!(rows > 0, "{table} must hold a row before deletion");
    }

    let (status, _, body) = env
        .call(
            "DELETE",
            "/auth/me",
            Some(&token),
            Some(&json!({"password": "password123"})),
        )
        .await;
    assert_eq!(status.as_u16(), 204, "account deleted: {body}");

    let remaining_users: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users WHERE id = ?1")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("user count");
    assert_eq!(remaining_users, 0);
    for table in [
        "reward_transactions",
        "user_achievements",
        "user_cosmetics",
        "user_theme_selection",
        "user_missions",
        "user_question_missed",
        "user_question_correct",
    ] {
        let remaining = count_for_user(&env, table, user_id).await;
        assert_eq!(remaining, 0, "{table} rows must not survive deletion");
    }
}

/// Review 13 — guests must see no rewards surface even with the global
/// flag on: wallet and missions answer 404 (shop answers 409), for
/// both /rewards/* routes. (Progress and submission credit already
/// excluded guests; shop already refused them.)
#[tokio::test]
async fn guests_have_no_rewards_surface_with_global_flag_on() {
    let env = Env::with_rewards_enabled(true).await;
    let guest = env.guest("guest_rewards_off").await;

    for path in ["/rewards/wallet", "/rewards/missions"] {
        let (status, _, _body) = env.call("GET", path, Some(&guest), None).await;
        assert_eq!(
            status,
            axum::http::StatusCode::NOT_FOUND,
            "GET {path} must be invisible to guests"
        );
    }
    // The shop family answers 409 for guests (registered account
    // required) rather than 404 — still no catalogue data exposed.
    let (status, _, _body) = env.call("GET", "/shop/catalog", Some(&guest), None).await;
    assert_eq!(
        status,
        axum::http::StatusCode::CONFLICT,
        "GET /shop/catalog must refuse guests"
    );
}
