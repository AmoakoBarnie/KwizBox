-- Server-side trophies (Reward System Stage 3). Add-only: no existing
-- rows are rewritten. Also applied idempotently to verified Python-era
-- databases, which have no SQLx baseline migration record.
--
-- user_achievements records each badge a learner has earned on the server.
-- Badge rules are evaluated inside the quiz-submit transaction and lazily
-- backfilled on progress reads, always from server-side evidence (quiz
-- sessions, subject progress, account aggregates) — never from browser
-- storage. The (user_id, badge_id) primary key makes evaluation
-- idempotent across devices and retries.
CREATE TABLE IF NOT EXISTS user_achievements (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    badge_id TEXT NOT NULL,
    earned_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, badge_id)
);
CREATE INDEX IF NOT EXISTS ix_user_achievements_user
    ON user_achievements(user_id, earned_at);
