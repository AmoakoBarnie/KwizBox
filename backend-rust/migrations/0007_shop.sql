-- Cosmetic shop and themes (Reward System Stage 4). Add-only: no existing
-- rows are rewritten. Also applied idempotently to verified Python-era
-- databases, which have no SQLx baseline migration record.
--
-- user_cosmetics records owned cosmetics (currently themes). A purchase
-- debits the KwizCoins ledger with a negative `cosmetic_purchase` entry
-- (event key `cosmetic_purchase:{user_id}:{idempotency_key}`) and inserts
-- the ownership row in the same transaction, so coins are never charged
-- twice for one cosmetic and debits never happen without ownership.
-- user_theme_selection holds the single equipped theme per learner;
-- equipping validates that the theme is the free default or is owned.
-- Cosmetics are presentation-only: purchases cannot affect questions,
-- scores, difficulty, XP or rankings.
CREATE TABLE IF NOT EXISTS user_cosmetics (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cosmetic_id TEXT NOT NULL,
    purchased_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, cosmetic_id)
);
CREATE INDEX IF NOT EXISTS ix_user_cosmetics_user
    ON user_cosmetics(user_id);
CREATE TABLE IF NOT EXISTS user_theme_selection (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    theme_id TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id)
);
