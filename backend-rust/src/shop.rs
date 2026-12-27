//! Cosmetic shop (Reward System Stage 4): a fixed-price theme catalogue,
//! ledger-backed purchases and theme selection.
//!
//! Themes are presentation-only. Coins can only buy cosmetics here, and a
//! purchase can never affect questions, scores, difficulty, XP or rankings:
//! the debit is a negative `cosmetic_purchase` ledger entry recorded in the
//! same transaction as the ownership row, guarded by the client's
//! idempotency key, and the balance check happens before any write.

use serde_json::{json, Value};
use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::rewards::{wallet_balance, KIND_COSMETIC_PURCHASE, REWARD_RULES_VERSION};
use crate::timeutil::now_unix;

/// The free default theme; always equipped-able without a purchase.
pub const DEFAULT_THEME_ID: &str = "classic";

/// One purchasable (or free) cosmetic theme in the fixed catalogue.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ThemeItem {
    pub id: &'static str,
    pub price: i64,
}

/// Fixed-price catalogue. Prices are KwizCoins; the default theme is free.
pub const THEME_CATALOG: &[ThemeItem] = &[
    ThemeItem {
        id: DEFAULT_THEME_ID,
        price: 0,
    },
    ThemeItem {
        id: "mono",
        price: 30,
    },
    ThemeItem {
        id: "ocean",
        price: 40,
    },
    ThemeItem {
        id: "sunset",
        price: 60,
    },
    ThemeItem {
        id: "royal",
        price: 90,
    },
    ThemeItem {
        id: "neon",
        price: 120,
    },
];

/// Catalogue price for a theme id, or `None` when it is not sold here.
pub fn theme_price(theme_id: &str) -> Option<i64> {
    THEME_CATALOG
        .iter()
        .find(|item| item.id == theme_id)
        .map(|item| item.price)
}

/// Purchase idempotency keys are client-generated tokens (UUIDs): bounded
/// length and a conservative character set so they are always safe to embed
/// in the ledger `event_key`.
pub fn valid_idempotency_key(key: &str) -> bool {
    (8..=128).contains(&key.len())
        && key
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Themes the learner owns (excluding the implicit free default).
pub async fn owned_theme_ids(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Vec<String>, AppError> {
    let rows: Vec<(String,)> = sqlx::query_as(
        "SELECT cosmetic_id FROM user_cosmetics WHERE user_id = ?1 ORDER BY cosmetic_id",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows.into_iter().map(|row| row.0).collect())
}

/// The learner's equipped theme, falling back to the free default when no
/// selection exists or the stored value is no longer in the catalogue.
pub async fn equipped_theme_id(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<String, AppError> {
    let stored: Option<String> =
        sqlx::query_scalar("SELECT theme_id FROM user_theme_selection WHERE user_id = ?1")
            .bind(user_id)
            .fetch_optional(&mut *connection)
            .await?;
    Ok(match stored {
        Some(theme_id) if theme_price(&theme_id).is_some() => theme_id,
        _ => DEFAULT_THEME_ID.to_string(),
    })
}

/// Full shop state for one learner: catalogue with ownership flags, the
/// equipped theme and the current KwizCoins balance.
pub async fn shop_json(connection: &mut SqliteConnection, user_id: i64) -> Result<Value, AppError> {
    let owned: Vec<String> = owned_theme_ids(connection, user_id).await?;
    let equipped = equipped_theme_id(connection, user_id).await?;
    let balance = wallet_balance(connection, user_id).await?;
    let themes = THEME_CATALOG
        .iter()
        .map(|item| {
            json!({
                "id": item.id,
                "price": item.price,
                "owned": item.price == 0 || owned.iter().any(|id| id == item.id),
            })
        })
        .collect::<Vec<_>>();
    Ok(json!({
        "themes": themes,
        "equipped_theme": equipped,
        "balance": balance,
    }))
}

/// Outcome of one purchase attempt.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PurchaseOutcome {
    /// Coins were debited and ownership granted in this transaction.
    Purchased { balance: i64 },
    /// The theme was already owned (or is free); nothing was charged.
    AlreadyOwned { balance: i64 },
}

/// Buy a theme inside the caller's transaction: ownership row and the
/// negative ledger debit commit together or not at all. Retrying with the
/// same idempotency key (or after a successful purchase) never charges
/// twice.
pub async fn purchase_theme(
    connection: &mut SqliteConnection,
    user_id: i64,
    theme_id: &str,
    idempotency_key: &str,
) -> Result<PurchaseOutcome, AppError> {
    let price = theme_price(theme_id)
        .ok_or_else(|| AppError::BadRequestDetail(format!("Unknown theme: {theme_id}")))?;
    if !valid_idempotency_key(idempotency_key) {
        return Err(AppError::BadRequestDetail(
            "Invalid idempotency key".to_string(),
        ));
    }
    let balance = wallet_balance(connection, user_id).await?;
    if price == 0 {
        return Ok(PurchaseOutcome::AlreadyOwned { balance });
    }
    let owned = owned_theme_ids(connection, user_id)
        .await?
        .iter()
        .any(|id| id == theme_id);
    if owned {
        return Ok(PurchaseOutcome::AlreadyOwned { balance });
    }
    if balance < price {
        return Err(AppError::ConflictDetail(format!(
            "Requires {price} KwizCoins; your balance is {balance}"
        )));
    }
    let inserted = sqlx::query(
        "INSERT INTO user_cosmetics (user_id, cosmetic_id, purchased_at) \
         VALUES (?1, ?2, ?3) ON CONFLICT(user_id, cosmetic_id) DO NOTHING",
    )
    .bind(user_id)
    .bind(theme_id)
    .bind(now_unix())
    .execute(&mut *connection)
    .await?;
    if inserted.rows_affected() == 0 {
        // A concurrent purchase won the race; never debit twice.
        return Ok(PurchaseOutcome::AlreadyOwned { balance });
    }
    let event_key = format!("cosmetic_purchase:{user_id}:{idempotency_key}");
    let debited = sqlx::query(
        "INSERT INTO reward_transactions \
         (user_id, event_key, kind, amount, rules_version, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT(event_key) DO NOTHING",
    )
    .bind(user_id)
    .bind(event_key)
    .bind(KIND_COSMETIC_PURCHASE)
    .bind(-price)
    .bind(REWARD_RULES_VERSION as i64)
    .bind(now_unix())
    .execute(&mut *connection)
    .await?;
    if debited.rows_affected() == 0 {
        // The same idempotency key was already spent; roll the whole
        // purchase back by erroring (the caller drops the transaction).
        return Err(AppError::ConflictDetail(
            "Purchase already processed; please retry".to_string(),
        ));
    }
    let balance = wallet_balance(connection, user_id).await?;
    Ok(PurchaseOutcome::Purchased { balance })
}

/// Equip a theme the learner owns (the free default needs no purchase).
/// Stores the selection server-side so it follows the account.
pub async fn equip_theme(
    connection: &mut SqliteConnection,
    user_id: i64,
    theme_id: &str,
) -> Result<String, AppError> {
    let price = theme_price(theme_id)
        .ok_or_else(|| AppError::BadRequestDetail(format!("Unknown theme: {theme_id}")))?;
    let owned = owned_theme_ids(connection, user_id)
        .await?
        .iter()
        .any(|id| id == theme_id);
    if price > 0 && !owned {
        return Err(AppError::ConflictDetail("Theme not owned".to_string()));
    }
    sqlx::query(
        "INSERT INTO user_theme_selection (user_id, theme_id, updated_at) \
         VALUES (?1, ?2, ?3) \
         ON CONFLICT(user_id) DO UPDATE SET \
             theme_id = excluded.theme_id, updated_at = excluded.updated_at",
    )
    .bind(user_id)
    .bind(theme_id)
    .bind(now_unix())
    .execute(&mut *connection)
    .await?;
    Ok(theme_id.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalogue_is_well_formed() {
        let mut seen = std::collections::HashSet::new();
        for item in THEME_CATALOG {
            assert!(seen.insert(item.id), "duplicate theme {}", item.id);
            assert!(item.price >= 0);
        }
        assert_eq!(THEME_CATALOG[0].id, DEFAULT_THEME_ID);
        assert_eq!(THEME_CATALOG[0].price, 0);
        assert!(
            THEME_CATALOG[1..].iter().all(|item| item.price > 0),
            "paid themes must cost coins"
        );
    }

    #[test]
    fn price_lookup() {
        assert_eq!(theme_price(DEFAULT_THEME_ID), Some(0));
        assert_eq!(theme_price("ocean"), Some(40));
        assert_eq!(theme_price("nope"), None);
        assert_eq!(theme_price(""), None);
    }

    #[test]
    fn idempotency_key_validation() {
        assert!(valid_idempotency_key(
            "550e8400-e29b-41d4-a716-446655440000"
        ));
        assert!(valid_idempotency_key("purchase_0001"));
        assert!(!valid_idempotency_key("short"));
        assert!(!valid_idempotency_key("has space in it!!"));
        assert!(!valid_idempotency_key(&"x".repeat(129)));
        assert!(valid_idempotency_key(&"x".repeat(128)));
    }
}
