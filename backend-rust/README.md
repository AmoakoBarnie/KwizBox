# KwizBox Rust backend: Phase 1 infrastructure and Phase 3 auth

Phase 1 delivers the Rust process skeleton: configuration, SQLite access, structured logging, HTTP hardening, health and readiness probes, graceful shutdown, and tests. The Phase 3 auth slice is implemented and parity-tested. The quiz engine is intentionally not implemented yet. The Python backend stays the live implementation until a feature passes parity testing.

## Quick start

```bash
cd backend-rust
cp .env.example .env
# Set a long random JWT_SECRET before starting.
cargo run
```

Default: `0.0.0.0:8001` (`PORT` overrides it; Fly sets `PORT=8080`).

```bash
curl -s localhost:8001/health
# {"status":"ok","service":"KwizBox"}

curl -s localhost:8001/ready
# {"status":"ready","service":"KwizBox"}
```

`/health` is the exact Python contract. `/ready` additionally checks SQLite and returns HTTP 503 when the database is unavailable.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `JWT_SECRET` | required | Shared signing secret; no default is accepted |
| `PORT` | `8001` | TCP bind port |
| `DATABASE_URL` | `sqlite:///./trivia.db` | Existing SQLite database |
| `ALLOWED_ORIGINS` | Python allow-list | Comma-separated CORS origins |
| `REQUEST_TIMEOUT_SECS` | `15` | Total request timeout |
| `MAX_BODY_BYTES` | `2097152` | Request body limit |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `43200` (30 days) | User token lifetime |
| `ADMIN_TOKEN_EXPIRE_MINUTES` | `120` (2h) | Admin token lifetime |
| `ENABLE_FOREIGN_KEYS` | `false` (code default); local `.env` true after cleanup | Phase 2 gate; refuses startup while orphan FK rows remain |

## Database schema and maintenance

Fresh databases come from `migrations/0001_initial_sqlite_schema.sql` (13 tables). Existing databases are baseline-verified (required tables and critical columns) and are never re-migrated. Build the maintenance binary with:

```bash
cargo build --bin kwizbox-db-maintenance
```

Commands:

```bash
kwizbox-db-maintenance init "$DATABASE_URL"          # new/empty database only
kwizbox-db-maintenance audit "$DATABASE_URL"
kwizbox-db-maintenance clean "$DATABASE_URL"          # dry run
kwizbox-db-maintenance backup "$DATABASE_URL" backup.db
kwizbox-db-maintenance restore <backup> <destination>
kwizbox-db-maintenance clean "$DATABASE_URL" --apply --backup backup.db
kwizbox-db-maintenance verify "$DATABASE_URL"
```

`init` is for a new or empty file; against a populated database it reports the schema as existing. Cleanup is deliberately narrow: it may NULL nullable admin, settings, school, and quiz-challenge references and delete orphan challenges with no sessions or quizzes plus orphan leaderboard periods. Any non-null user, question, or challenge child relationship blocks the whole apply. Every apply runs in one transaction, requires a verified backup, and re-checks `PRAGMA foreign_key_check` and `PRAGMA integrity_check` after commit.

`ENABLE_FOREIGN_KEYS=true` is the local rollout setting. The cleaned authoritative database verifies 0 and the app starts with enforcement on. The pre-clean backup restores with 2,099 and refuses to start, proving the rollback point. Production still requires a verified backup and rollback rehearsal, plus 0 violations, before flipping the switch.

Restore: `restore <backup> <destination>` verifies the backup and copies it to a non-existing destination. Rehearsal: the pre-clean backup restores with 2,099; cleaning that restored copy produces a database identical to the cleaned original across all 13 tables (counts and row hashes); the post-clean backup restores with 0. A forced mid-transaction failure rolls back and leaves the orphan unchanged.

## Authentication (Phase 3 slice)

- HS256 JWT: user tokens carry `sub` (user id), `guest`, `jti`, `ver`, and `exp` (30-day default). Admin tokens carry `sub` (admin id), `admin: true`, `jti`, `ver`, and `exp` (2-hour default). `jti` is the token id and `ver` the account epoch used for revocation.
- bcrypt cost 12. The Rust verifier accepts Python-generated hashes, tested with a Python-produced hash.
- Credentials come from the `kwizbox_access` HttpOnly/Secure/SameSite=Strict cookie or an `Authorization: Bearer` header; the cookie is read first.
- Routes: `/auth/register`, `/auth/login`, `/auth/guest`, `/auth/logout`, `/auth/me`, `DELETE /auth/me`, `/admin/token`, `/admin/logout`, `/admin/me`.
- Scoping: admin tokens are rejected on user routes with 401 "Admin tokens cannot access user accounts"; user tokens on admin routes with 401 "Admin login required". Inactive admins are rejected.
- Deletion runs in one transaction: challenge sessions and challenges, school-code detachment, leaderboard, question-seen, topic, subject, and quiz rows, then the user. Guests skip the password check; non-guests must supply it.
- `PATCH /auth/me/avatar` accepts optional `skin`, `hat`, `accessory`, and `gender` from the fixed avatar sets. It returns the updated public user, treats an empty body as a no-op, and returns 400 with the allowed list on an invalid value.
- `PUT /auth/me/password` requires the current password, rejects guests, limits the new password to 6–100 characters, and returns a success detail.
- `/admin/admins` is `GET` (users permission) and `POST` (settings permission). `/admin/admins/{id}/status` is `POST` (settings permission). Create and status write `admin.create` and `admin.status` audit rows. Duplicates and invalid roles return 400; missing admins return 404.

### Rate limits and revocation (implemented)

- Per-IP fixed windows (60s, in-memory per process): `POST /auth/register` 10/min, `/auth/login` 15/min, `/auth/guest` 20/min, `/admin/token` 5/min, `/admin/admins` 10/min, and `/admin/admins/{id}/status` 10/min. Excess returns 429 with `Retry-After: 60` and `{"detail":"Too many requests"}`. This mirrors the Python slowapi limits for a single worker. Multi-worker deployments need a shared store.
- User and admin tokens carry a `jti` (token id) and `ver` (account epoch). `/auth/logout` and `/admin/logout` revoke the current jti (admin logout writes an `admin.logout` audit row). `PUT /auth/me/password` bumps the user epoch. `POST /admin/admins/{id}/status` bumps the admin epoch. A password change or status change invalidates every existing token for that account; old tokens return 401 `"Token has been revoked"`.
- Epochs and revocations live in `system_settings` under `auth.epoch.*` and `auth.rev.*` (internal, non-secret). The Python `/admin/settings` GET lists those keys. Filter them in the admin UI if the noise matters. Tokens issued before this slice have no `ver` or `jti` and stay valid at epoch 0 until the first bump.

## Hardening in this phase

- CORS allow-list with credentials, matching the Python configuration.
- Global request timeout and request body size limit.
- Security headers: CSP, HSTS, nosniff, frame denial, referrer policy, permissions policy, COOP, and COEP.
- Structured `tracing` logs with an `RUST_LOG` or env filter.
- Graceful shutdown on SIGINT and SIGTERM; in-flight requests are allowed to finish.
- SQLite WAL and a 5-second busy timeout. The local `.env` runs with foreign-key enforcement enabled after the cleanup. The pre-cleanup `backend/trivia.db` had 2,099 orphan violations. They were cleaned on 2026-12-10 with the backup at `backend/backups/trivia-20261210-pre-fk-cleanup.db`, and `verify` now reports 0. With enforcement on, the process refuses to start while any violation remains (verified: the pre-clean backup exits with 2,099), so flip it only after a clean verify and staging smoke.

## Tests and quality gates

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo build --release
cargo audit
```

`tests/health.rs` covers the `/health` contract, `/ready`, JSON 404s, and CORS preflight. `tests/schema.rs` covers fresh and existing schemas, missing tables, and FK enforcement. `tests/maintenance.rs` covers backup, safe cleanup, blocked orphan challenges, idempotence, restore, and transaction rollback. `tests/auth.rs` covers register, login, guest, and admin login, token scoping, inactive-admin rejection, avatar and password flows, admin CRUD and status and audits, deletion cascade, bcrypt parity, invalid and expired tokens, and register validation. 28 tests pass: 24 integration tests, 2 CLI backup-guard tests, and 2 unit tests.

## Deliberately not in Phase 1

The authentication core is implemented in the Phase 3 slice: JWT issuance, bcrypt verification, extractors, register, login, guest, admin login, profile, avatar and password updates, admin CRUD, and deletion. Rate limits, server-side revocation, quiz scoring, challenges, WebSockets, OpenAPI, static file hosting, and the PostgreSQL compatibility path remain later phases. See `docs/04-development/RUST_MIGRATION_INVESTIGATION.md` and `docs/04-development/RUST_MIGRATION_TRACKER.md` for the phase plan and acceptance criteria.

This scaffold is not a production replacement by itself. Rollback stays on the Python backend until Rust passes the full parity suite.