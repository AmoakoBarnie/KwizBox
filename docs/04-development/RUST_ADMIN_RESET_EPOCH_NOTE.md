# Superadmin password reset and epoch bump, local Rust backend

Date: 2026-12-11.

Scope: the local Rust backend in `backend-rust`, the database `/tmp/ui_rust.db`, and the admin `superadmin` (id 1).

Clarification: the reset itself was a small Python script using the standard library `sqlite3` and `bcrypt`, not a Rust script. The Rust backend is the system being operated. It owns bcrypt hashing and verification and the JWT epoch and revocation logic. This note covers both: the Python script and the Rust code paths it has to match. If you meant a different Rust code change, tell me and I will write that note instead.

## 1. Why a direct database update was needed

The old admin password was forgotten, so the normal change-password endpoint, which requires the current password, could not be used. The Rust backend reads `admin_users.password_hash` on every admin login, so replacing the hash with a fresh bcrypt hash is a valid reset.

The catch is that existing JWTs carry a `ver` epoch claim and stay valid after a hash change unless the epoch is bumped. So the reset has two steps:

1. Replace the bcrypt hash for `superadmin`.
2. Bump `auth.epoch.admin.1` so old tokens fail the epoch check.

## 2. The Rust backend auth model, what the script must match

- Table: `admin_users` with `id`, `username`, `password_hash`, `role`, `is_active`, and other columns. The live row is id 1, `superadmin`, `super_admin`, active.
- Hashing and verification live in `backend-rust/src/auth.rs`.
  - `hash_password` calls `bcrypt::hash(password, bcrypt::DEFAULT_COST)`, which is cost 12.
  - `verify_password` calls `bcrypt::verify(password, hash)`.
  - Python `bcrypt` with `rounds=12` produces the same `$2b$12$...` format and verifies in Rust.
- Admin login at `POST /admin/token` in `backend-rust/src/routes/auth.rs` looks up the admin by username, checks `is_active`, verifies the bcrypt hash, and mints a JWT with claims including `sub` (admin id), `ver` (epoch), `jti`, `role`, and `exp`.
- Epoch and revocation logic also lives in `backend-rust/src/auth.rs`.
  - `token_version` reads `system_settings."key" = 'auth.epoch.admin.{subject}'`, defaulting to `"0"`.
  - `bump_token_version` increments that integer.
  - `ensure_token_active` compares the token's `ver` string with the current epoch and rejects a mismatch with `401 "Token has been revoked"`.
  - `revoke_token` and `token_is_revoked` handle per-token `auth.rev.*` entries for logout. The epoch is a bulk revoke; the jti is a single-token revoke.
- The key format is `auth.epoch.admin.{subject}`, for example `auth.epoch.admin.1` for superadmin id 1. It is an integer string, and the token `ver` is compared as a string.

So a new hash alone does not kill old tokens. The epoch bump is what invalidates them.

## 3. The reset script, Python, exact approach used

Reason: no current password, a direct hash update, then an epoch bump. The script backs up the database, generates a strong password, hashes at cost 12, updates the row, commits, and verifies the hash.

```python
import sqlite3, bcrypt, secrets, shutil, time

db = '/tmp/ui_rust.db'
backup = f'/tmp/ui_rust.db.bak_superadmin_{int(time.time())}'
shutil.copy2(db, backup)

pw = secrets.token_urlsafe(18)
h = bcrypt.hashpw(pw.encode(), bcrypt.gensalt(rounds=12)).decode()

c = sqlite3.connect(db)
c.execute('PRAGMA foreign_keys=ON')
c.execute("UPDATE admin_users SET password_hash=? WHERE username='superadmin'", (h,))
c.commit()

row = c.execute(
    "SELECT id,username,role,is_active,length(password_hash) FROM admin_users WHERE username='superadmin'"
).fetchone()
print('backup:', backup)
print('row:', row)
print('NEW_PASSWORD:', pw)
print('verify_hash:', bcrypt.checkpw(pw.encode(), h.encode()))
```

Actual run results:

- backup: `/tmp/ui_rust.db.bak_superadmin_1797011032`
- row: `(1, 'superadmin', 'super_admin', 1, 60)`
- `verify_hash: True`

Notes:

- Cost 12 matches the Rust `bcrypt::DEFAULT_COST`.
- The script prints the new password because the operator needs it. The actual password was shown in chat and is not written to this note or the repository.
- Do not hardcode passwords in the repository. For reuse, take the database path and username from argv or environment and print the generated password once.
- The hash is not printed, only its length (60) and a local `checkpw` verification.

To rerun against a different target, change `db` or the username, or parameterize them, and run it with the project's virtualenv Python that has `bcrypt` (`backend/venv/bin/python`).

## 4. Epoch bump, invalidating old admin tokens

Reason: the token issued before the reset has `ver=0`. After bumping the epoch to `1`, `ensure_token_active` rejects it.

Backup before bumping: `/tmp/ui_rust.db.bak_epoch_1797011296`

SQL, using the same key format the Rust code uses:

```sql
INSERT INTO system_settings("key","value",updated_at,updated_by)
VALUES ('auth.epoch.admin.1','1',CURRENT_TIMESTAMP,NULL)
ON CONFLICT("key") DO UPDATE SET
  value = CAST(system_settings.value AS INTEGER) + 1,
  updated_at = CURRENT_TIMESTAMP;
```

Result: before `0`, after `1`.

The key is per admin id. Only `superadmin` (id 1) was bumped. To invalidate every admin session, bump each `auth.epoch.admin.{id}` for the active admin ids, or use the existing admin password or status flows, which bump the epoch in code.

Verification, run after the bump:

- An old token issued with `ver=0` gets `401 {"detail":"Token has been revoked"}` from `GET /admin/me`.
- A fresh login via `POST /admin/token` returns 200, and `GET /admin/me` returns 200 for superadmin, with permissions including audit, export, leaderboard, monitor, questions, schools, settings, and users.

So the reset and bump did exactly what was intended: the new password works and old sessions are dead.

## 5. Rollback, backups, and scope

- `/tmp/ui_rust.db.bak_superadmin_1797011032` is the pre-password-reset backup (old hash, epoch 0).
- `/tmp/ui_rust.db.bak_epoch_1797011296` is the post-reset, pre-epoch backup (new hash, epoch 0).
- Restoring a backup reverts everything in that backup, password and epoch together. Restoring the pre-reset backup returns you to the old password, which was forgotten, and old tokens; do not do that unless you reset again. Restoring the pre-epoch backup keeps the new password but reopens old tokens.
- The live process was PID 60167 (`./target/debug/kwizbox-backend`, working directory `backend-rust`, `PORT=8001`, `DATABASE_URL=sqlite:////tmp/ui_rust.db`). This reset is local only.
- The Docker and Fly host at `kwizbox-gh.fly.dev` is a separate deployment. Its Dockerfile is `python:3.12-slim` plus `uvicorn src.main:app` on port 8080 with its own `/data` volume. This password reset does not change the Fly or Python deployment. Deploying the Rust image there is Phase 14 or 15, not done, and cutover needs approval plus a backup and rollback rehearsal.

## 6. Checklist and security

- Confirm you are resetting the database and process you think you are, by checking the running process environment: `DATABASE_URL` and `PORT`.
- Store the new password securely, and change it again after saving if you want. It was displayed in chat.
- Never commit passwords or password hashes. This note contains no secret.
- After a reset, log in again on all devices. Old admin tokens are intentionally dead.
- For a single-token revoke, use logout or jti revocation. The epoch is account-wide.
- If you later deploy Rust to Fly, rerun the reset and epoch logic against that environment's database and verify it with the same old-token and new-token test.