-- Add-only gameplay integrity migration. No existing user/question/session rows
-- are rewritten. Also applied idempotently to verified Python-era databases,
-- which have no SQLx baseline migration record.
CREATE TABLE IF NOT EXISTS quiz_attempts (
    attempt_id TEXT PRIMARY KEY NOT NULL CHECK(length(attempt_id) = 64),
    user_id INTEGER,
    session_id INTEGER UNIQUE,
    config_json TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    request_json TEXT,
    response_json TEXT,
    completed_at INTEGER,
    CHECK (
        (request_json IS NULL AND response_json IS NULL AND completed_at IS NULL)
        OR
        (request_json IS NOT NULL AND response_json IS NOT NULL AND completed_at IS NOT NULL)
    ),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(session_id) REFERENCES quiz_sessions(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ix_quiz_attempts_user_id ON quiz_attempts(user_id);
CREATE INDEX IF NOT EXISTS ix_quiz_attempts_expires_at ON quiz_attempts(expires_at);
