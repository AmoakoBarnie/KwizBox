-- A challenge session belongs to one (room, player). Keep only pending choices.
CREATE TABLE IF NOT EXISTS duel_progress (
    session_id INTEGER PRIMARY KEY REFERENCES challenge_sessions(id) ON DELETE CASCADE,
    answers_json TEXT NOT NULL DEFAULT '[]',
    question_started_ms INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_duel_progress_expiry ON duel_progress(expires_at);

-- Older installations can run without foreign-key enforcement.
CREATE TRIGGER IF NOT EXISTS delete_duel_progress AFTER DELETE ON challenge_sessions
BEGIN
    DELETE FROM duel_progress WHERE session_id = OLD.id;
END;
