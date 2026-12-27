-- Daily/weekly missions (Reward System Stage 2). Add-only: no existing
-- rows are rewritten. Also applied idempotently to verified Python-era
-- databases, which have no SQLx baseline migration record.
--
-- user_missions holds one row per learner/period/mission-kind (the unique
-- index is expression-based so the nullable subject participates).
-- Completion is awarded once per mission through the reward ledger with
-- event key `mission_complete:{mission_id}`.
-- user_question_missed tracks verified wrong answers until the same
-- question is answered correctly in a later verified submission.
-- mission_question_progress dedupes distinct-question counting per mission
-- and period, so repeating a quiz cannot farm mission progress.
-- user_active_days records UTC days with a completed verified submission,
-- for weekly active-day missions.
CREATE TABLE IF NOT EXISTS user_missions (
    id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period_kind TEXT NOT NULL CHECK(period_kind IN ('daily', 'weekly')),
    period_key TEXT NOT NULL,
    mission_kind TEXT NOT NULL,
    subject TEXT,
    target INTEGER NOT NULL CHECK(target > 0),
    progress INTEGER NOT NULL DEFAULT 0 CHECK(progress >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed')),
    reward_coins INTEGER NOT NULL CHECK(reward_coins > 0),
    created_at INTEGER NOT NULL,
    completed_at INTEGER,
    PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_missions_period_kind
    ON user_missions(user_id, period_kind, period_key, mission_kind, IFNULL(subject, ''));
CREATE INDEX IF NOT EXISTS ix_user_missions_user_period
    ON user_missions(user_id, period_kind, period_key);
CREATE TABLE IF NOT EXISTS user_question_missed (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    first_missed_at INTEGER NOT NULL,
    last_missed_at INTEGER NOT NULL,
    times_missed INTEGER NOT NULL DEFAULT 1 CHECK(times_missed >= 1),
    resolved_at INTEGER,
    PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS ix_user_question_missed_user_unresolved
    ON user_question_missed(user_id, resolved_at);
CREATE TABLE IF NOT EXISTS mission_question_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id INTEGER NOT NULL REFERENCES user_missions(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    counted_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, mission_id, question_id)
);
CREATE TABLE IF NOT EXISTS user_active_days (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day_key TEXT NOT NULL,
    first_active_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, day_key)
);
