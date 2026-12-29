-- Store a directed preference, never chat content. A report also blocks chat.
CREATE TABLE IF NOT EXISTS duel_chat_blocks (
    blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reported_at INTEGER,
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS duel_chat_blocks_target ON duel_chat_blocks(blocked_id);
