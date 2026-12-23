-- Family / guardian controls. Add-only: no existing user, question or session
-- row is rewritten. Applied to fresh databases by SQLx and to existing
-- databases by the idempotent ensure_schema path.
--
-- Default private: a user with no family_members row has every social
-- permission off. Permissions default to 0 and are only enabled by an adult
-- authorization (short-lived, hashed token).
CREATE TABLE IF NOT EXISTS family_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    alias TEXT NOT NULL UNIQUE,
    pin_hash TEXT NOT NULL,
    pin_failures INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER,
    created_at INTEGER NOT NULL,
    revoked_at INTEGER,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS family_members (
    family_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('guardian', 'child')),
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (family_id, user_id),
    FOREIGN KEY(family_id) REFERENCES family_accounts(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS family_permissions (
    family_id INTEGER PRIMARY KEY,
    leaderboard INTEGER NOT NULL DEFAULT 0,
    challenges INTEGER NOT NULL DEFAULT 0,
    duels INTEGER NOT NULL DEFAULT 0,
    sharing INTEGER NOT NULL DEFAULT 0,
    profile_visible INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(family_id) REFERENCES family_accounts(id) ON DELETE CASCADE
);

-- Authorization tokens are stored only as SHA-256 hashes. A leaked database
-- cannot be used to impersonate the guardian.
CREATE TABLE IF NOT EXISTS family_authorizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    guardian_user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY(family_id) REFERENCES family_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_family_members_user ON family_members(user_id);
CREATE INDEX IF NOT EXISTS ix_family_auth_family ON family_authorizations(family_id);
CREATE INDEX IF NOT EXISTS ix_family_auth_expires ON family_authorizations(expires_at);
