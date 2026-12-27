//! Stage 4 cosmetic shop: fixed-price theme catalogue, atomic ledger-backed
//! purchases with idempotency keys, ownership-gated equipping, and the
//! guarantee that purchases never touch scores, XP or rankings.
//!
//! Run: cargo test --test shop

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};

/// Credit a learner coins through the ledger directly (test seeding only:
/// purchases must debit exactly this balance).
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

async fn catalog(env: &Env, token: &str) -> Value {
    let (status, _, body) = env.get("/shop/catalog", Some(token)).await;
    assert_eq!(status, 200, "catalog failed: {body}");
    body
}

async fn purchase(env: &Env, token: &str, theme_id: &str, key: &str) -> (u16, Value) {
    let (status, _, body) = env
        .call(
            "POST",
            "/shop/purchase",
            Some(token),
            Some(&json!({"theme_id": theme_id, "idempotency_key": key})),
        )
        .await;
    (status.as_u16(), body)
}

async fn equip(env: &Env, token: &str, theme_id: &str) -> (u16, Value) {
    let (status, _, body) = env
        .call(
            "POST",
            "/shop/equip",
            Some(token),
            Some(&json!({"theme_id": theme_id})),
        )
        .await;
    (status.as_u16(), body)
}

async fn progress_rewards(env: &Env, token: &str) -> Value {
    let (status, _, progress) = env.get("/quiz/progress", Some(token)).await;
    assert_eq!(status, 200, "progress failed: {progress}");
    progress["rewards"].clone()
}

fn theme_row<'a>(catalog: &'a Value, theme_id: &str) -> &'a Value {
    catalog["themes"]
        .as_array()
        .expect("themes array")
        .iter()
        .find(|row| row["id"] == theme_id)
        .unwrap_or_else(|| panic!("theme {theme_id} missing from catalogue"))
}

#[tokio::test]
async fn catalog_lists_prices_ownership_and_balance() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("shopper1", "password123").await;
    let user_id = env.user_id("shopper1").await;

    let body = catalog(&env, &token).await;
    assert_eq!(body["balance"], 0);
    assert_eq!(body["equipped_theme"], "classic");
    let classic = theme_row(&body, "classic");
    assert_eq!(classic["price"], 0);
    assert_eq!(classic["owned"], true);
    let ocean = theme_row(&body, "ocean");
    assert_eq!(ocean["price"], 40);
    assert_eq!(ocean["owned"], false);

    seed_coins(&env, user_id, 200, "seed-shop1").await;
    let body = catalog(&env, &token).await;
    assert_eq!(body["balance"], 200);
}

#[tokio::test]
async fn purchase_debits_once_and_grants_ownership() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("shopper2", "password123").await;
    let user_id = env.user_id("shopper2").await;
    seed_coins(&env, user_id, 200, "seed-shop2").await;

    let (status, body) = purchase(&env, &token, "ocean", "buy-ocean-0001").await;
    assert_eq!(status, 200, "purchase failed: {body}");
    assert_eq!(body["status"], "purchased");
    assert_eq!(body["balance"], 160);

    let body = catalog(&env, &token).await;
    assert_eq!(theme_row(&body, "ocean")["owned"], true);
    assert_eq!(body["balance"], 160);

    // Exactly one debit of 40 with the purchase kind.
    let debit_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions WHERE user_id = ?1 AND kind = 'cosmetic_purchase'")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("purchase debit count");
    assert_eq!(debit_count, 1);
    let debit_total: i64 = sqlx::query_scalar("SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1 AND kind = 'cosmetic_purchase'")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("purchase debit total");
    assert_eq!(debit_total, -40);

    // Idempotent retry with the same key: no second charge.
    let (status, body) = purchase(&env, &token, "ocean", "buy-ocean-0001").await;
    assert_eq!(status, 200, "retry failed: {body}");
    assert_eq!(body["status"], "already_owned");
    assert_eq!(body["balance"], 160);

    // A fresh key after ownership: still no charge.
    let (status, body) = purchase(&env, &token, "ocean", "buy-ocean-0002").await;
    assert_eq!(status, 200, "second buy failed: {body}");
    assert_eq!(body["status"], "already_owned");
    assert_eq!(body["balance"], 160);

    let debit_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions WHERE user_id = ?1 AND kind = 'cosmetic_purchase'")
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .expect("debit count after retries");
    assert_eq!(debit_count, 1);
}

#[tokio::test]
async fn equip_requires_ownership_and_persists() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("shopper3", "password123").await;
    let user_id = env.user_id("shopper3").await;
    seed_coins(&env, user_id, 200, "seed-shop3").await;

    // Unowned paid theme cannot be equipped.
    let (status, body) = equip(&env, &token, "royal").await;
    assert_eq!(status, 409, "unowned equip must conflict: {body}");

    // The free default equips without any purchase.
    let (status, body) = equip(&env, &token, "classic").await;
    assert_eq!(status, 200, "classic equip failed: {body}");
    assert_eq!(body["equipped_theme"], "classic");

    let (status, _) = purchase(&env, &token, "sunset", "buy-sunset-01").await;
    assert_eq!(status, 200);
    let (status, body) = equip(&env, &token, "sunset").await;
    assert_eq!(status, 200, "owned equip failed: {body}");
    assert_eq!(body["equipped_theme"], "sunset");

    // Selection is stored on the account and surfaces in progress.
    let rewards = progress_rewards(&env, &token).await;
    assert_eq!(rewards["themes"]["equipped_theme"], "sunset");
    assert_eq!(theme_row(&rewards["themes"], "sunset")["owned"], true);
    let body = catalog(&env, &token).await;
    assert_eq!(body["equipped_theme"], "sunset");
}

#[tokio::test]
async fn insufficient_coins_and_unknown_theme_are_rejected() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("shopper4", "password123").await;
    let user_id = env.user_id("shopper4").await;
    seed_coins(&env, user_id, 10, "seed-shop4").await;

    let (status, body) = purchase(&env, &token, "neon", "buy-neon-00001").await;
    assert_eq!(status, 409, "insufficient coins must conflict: {body}");

    // No ownership, no debit, balance untouched.
    let body = catalog(&env, &token).await;
    assert_eq!(body["balance"], 10);
    assert_eq!(theme_row(&body, "neon")["owned"], false);

    let (status, body) = purchase(&env, &token, "galaxy", "buy-galaxy-001").await;
    assert_eq!(status, 400, "unknown theme must be rejected: {body}");
    let (status, body) = equip(&env, &token, "galaxy").await;
    assert_eq!(status, 400, "unknown equip must be rejected: {body}");

    let (status, body) = purchase(&env, &token, "mono", "bad key!").await;
    assert_eq!(status, 400, "bad idempotency key rejected: {body}");
}

#[tokio::test]
async fn purchases_do_not_change_scores_or_xp() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("shopper5", "password123").await;
    let user_id = env.user_id("shopper5").await;
    seed_coins(&env, user_id, 500, "seed-shop5").await;

    let before = env.snapshot_user(user_id).await;
    let (status, _) = purchase(&env, &token, "royal", "buy-royal-0001").await;
    assert_eq!(status, 200);
    let (status, _) = equip(&env, &token, "royal").await;
    assert_eq!(status, 200);
    let after = env.snapshot_user(user_id).await;
    assert_eq!(before["user"], after["user"]);
}

#[tokio::test]
async fn shop_guards_guests_and_disabled_flag() {
    let env = Env::with_rewards_enabled(true).await;
    let guest = env.guest("shopguest").await;
    let (status, _, _) = env.get("/shop/catalog", Some(&guest)).await;
    assert_eq!(status.as_u16(), 409, "guests cannot use the shop");
    let (status, _) = purchase(&env, &guest, "mono", "guest-buy-001").await;
    assert_eq!(status, 409);

    let env = Env::with_rewards_enabled(false).await;
    let token = env.register("shopper6", "password123").await;
    let (status, _, _) = env.get("/shop/catalog", Some(&token)).await;
    assert_eq!(status, 404, "catalog hidden while rewards disabled");
    let (status, _) = purchase(&env, &token, "mono", "buy-mono-00001").await;
    assert_eq!(status, 404, "purchase hidden while rewards disabled");
    let (status, _) = equip(&env, &token, "classic").await;
    assert_eq!(status, 404, "equip hidden while rewards disabled");
}
