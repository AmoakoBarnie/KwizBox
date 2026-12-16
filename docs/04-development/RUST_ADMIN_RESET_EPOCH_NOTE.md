# Superadmin password reset plus epoch bump (local Rust backend)

Date: 2026-12-11
Scope: local Rust backend (`backend-rust`), DB `/tmp/ui_rust.db`, admin `superadmin` (id 1).

> Clarification: the reset was a small Python script (stdlib `sqlite3` + `bcrypt`), not a Rust script. The Rust backend is the system being operated. It owns bcrypt hashing/verification and the JWT epoch/revocation logic. This note covers both: the Python script and the Rust code paths it has to match. If you meant a different Rust code change, tell me and I'll write that note instead.

---

## 1. Why a direct DB update was needed

The old admin password was forgotten, so the normal "change password" endpoint could not be used. That endpoint requires the current password. The Rust backend reads `admin_users.password_hash` on every admin login, so replacing the hash with a fresh bcrypt hash is a valid reset.

The catch: existing JWTs carry a `ver` (epoch) claim. They stay valid after a hash change unless the epoch is bumped. So the reset is two steps:

1. Replace the bcrypt hash for `superadmin`.
2. Bump `auth.epoch.admin.1` so old tokens fail the epoch check.

## 2. The Rust backend auth model (what the script must match)

The `admin_users` table has `id`, `username`, `password_hash`, `role`, `is_active`, and more. The live row is id 1, `superadmin`, `super_admin`, active.

Hashing and verification live in `backend-rust/src/auth.rs`:

- `hash_password` calls `bcrypt::hash(password, bcrypt::DEFAULT_COST)`, which is cost 12.
- `verify_password` calls `bcrypt::verify(password, hash)`.
- Python `bcrypt` with `rounds=12` produces the same `$2b$12$...` format, and Rust verifies it.

Admin login goes through `POST /admin/token` in `backend-rust/src/routes/auth.rs`. It looks up the admin by username, checks `is_active`, verifies the bcrypt hash, and mints a JWT with claims including `sub` (admin id), `ver` (epoch), `jti`, `role`, and `exp`.

Epoch and revocation are also in `backend-rust/src/auth.rs`:

- `token_version` reads `system_settings."key" = 'auth.epoch.admin.{subject}'`, defaulting to `"0"`.
- `bump_token_version` increments that integer value.
- `ensure_token_active` compares the token's `ver` string to the current epoch and rejects mismatches with `401 "Token has been revoked"`.
- `revoke_token` and `token_is_revoked` handle per-token `auth.rev.*` entries, which is logout. The epoch is a bulk revoke; the jti is a single-token revoke.

The key format is `auth.epoch.admin.{subject}` (for example `auth.epoch.admin.1` for superadmin id 1). It is an integer string, and the token `ver` is compared as a string.

So a new hash alone does not kill old tokens. The epoch bump is what invalidates them.

## 3. The reset script (Python, exact approach used)

Why: no current password, direct hash update, then epoch bump. The script backs up the DB, generates a strong password, hashes at cost 12, updates the row, commits, and verifies the hash.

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
- The script prints the new password because the operator needs it. The actual password was shown in chat and is not written to this note or the repo.
- Do not hardcode passwords in the repo. For reuse, take the DB path and username as argv/env and print the generated password once.
- The hash is not printed. Only its length (60) and a local `checkpw` verification.

To rerun with a different target, change `db`/username (or parameterize them) and run with the project's venv Python that has `bcrypt` (`backend/venv/bin/python`).

## 4. Epoch bump (invalidate old admin tokens)

Why: the token issued before the reset has `ver=0`. After bumping the epoch to `1`, `ensure_token_active` rejects it.

Backup before bumping: `/tmp/ui_rust.db.bak_epoch_1797011296`

SQL (same key format the Rust code uses):

```sql
INSERT INTO system_settings("key","value",updated_at,updated_by)
VALUES ('auth.epoch.admin.1','1',CURRENT_TIMESTAMP,NULL)
ON CONFLICT("key") DO UPDATE SET
  value = CAST(system_settings.value AS INTEGER) + 1,
  updated_at = CURRENT_TIMESTAMP;
```

Result: before `0`, after `1`.

The key is per admin id. Only `superadmin` (id 1) was bumped. To invalidate every admin session, bump each `auth.epoch.admin.{id}` for the active admin ids, or use the existing admin password/status flows, which bump the epoch in code.

Verification (run after the bump):

- Old token (issued with `ver=0`) → `GET /admin/me` → `401 {"detail":"Token has been revoked"}`
- Fresh login → `POST /admin/token` → `200`; `GET /admin/me` → `200` (superadmin, permissions including audit/export/leaderboard/monitor/questions/schools/settings/users)

So the reset and bump did exactly what was intended: new password works, old sessions are dead.

## 5. Rollback / backups / scope

- `/tmp/ui_rust.db.bak_superadmin_1797011032` is the pre-password-reset backup (old hash, epoch 0).
- `/tmp/ui_rust.db.bak_epoch_1797011296` is the post-reset, pre-epoch backup (new hash, epoch 0).
- Restoring a backup reverts everything in that backup, password and epoch. Restoring the pre-reset backup puts you back at the old password (which was forgotten) and old tokens. That is not recommended unless you reset again. Restoring the pre-epoch backup keeps the new password but re-opens old tokens.
- The live process is PID 60167 (`./target/debug/kwizbox-backend`, cwd `backend-rust`, `PORT=8001`, `DATABASE_URL=sqlite:////tmp/ui_rust.db`). This reset is local only.
- The Docker/Fly host (`kwizbox-gh.fly.dev`) is a separate deployment. Its Dockerfile is `python:3.12-slim` + `uvicorn src.main:app` on 8080 with its own `/data` volume. This password reset does not change the Fly/Python deployment. Deploying the Rust image there is Phase 14/15 (not done). Cutover needs approval plus a backup/rollback rehearsal.

## 6. Checklist / security

- Confirm you are resetting the DB/process you think you are. Check the running process env: `DATABASE_URL`, `PORT`.
- Store the new password securely, and change it again after saving if you want. It was displayed in chat.
- Never commit passwords or password hashes. This note contains no secret.
- After a reset, re-login on all devices; old admin tokens are intentionally dead.
- For a single-token revoke, use logout/jti revocation. The epoch is account-wide.
- If you later deploy Rust to Fly, rerun the reset/epoch logic against that environment's DB and verify with the same old-token/new-token test.