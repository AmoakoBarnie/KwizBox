-- KwizCoins wallet (Reward System Stage 1). Add-only: no existing rows are
-- rewritten. Also applied idempotently to verified Python-era databases,
-- which have no SQLx baseline migration record.
--
-- reward_transactions is the append-only ledger and the only source of a
-- user's coin balance (SUM(amount)). `event_key` is unique per awardable
-- event (e.g. `first_correct:{user_id}:{utc_date}:{question_id}`), so a
-- retried or replayed quiz submission can never be credited twice.
-- user_question_correct records distinct questions answered correctly at
-- least once (with repeat counts) for later ranks and records.
CREATE TABLE IF NOT EXISTS reward_transactions (
    id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_key TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount <> 0),
    rules_version INTEGER NOT NULL,
    question_id INTEGER REFERENCES questions(id) ON DELETE SET NULL,
    attempt_id TEXT REFERENCES quiz_attempts(attempt_id) ON DELETE SET NULL,
    period_key TEXT,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS ix_reward_transactions_user_created ON reward_transactions(user_id, created_at);
CREATE INDEX IF NOT EXISTS ix_reward_transactions_user_kind_period ON reward_transactions(user_id, kind, period_key);
CREATE TABLE IF NOT EXISTS user_question_correct (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    first_correct_at INTEGER NOT NULL,
    last_correct_at INTEGER NOT NULL,
    times_correct INTEGER NOT NULL DEFAULT 1 CHECK(times_correct >= 1),
    PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS ix_user_question_correct_user_subject ON user_question_correct(user_id, subject);
