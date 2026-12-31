-- Optional dressing-room choices. The four existing users.avatar_* fields
-- retain their meanings. Accounts with no row wear the original school look.
CREATE TABLE IF NOT EXISTS user_avatar_style (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    hair TEXT NOT NULL DEFAULT 'original',
    outfit TEXT NOT NULL DEFAULT 'classic'
);
