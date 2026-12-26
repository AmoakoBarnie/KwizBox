# KwizBox Rust backend

Axum serves the React build, account and admin endpoints, quiz attempts, leaderboards, curriculum, challenges and the duel WebSocket. SQLx connects to SQLite. The FastAPI implementation in `../backend/` supports compatibility checks.

## Quick start

For a playable example, follow the [temporary English demo](../docs/06-deployment/ENVIRONMENT_SETUP.md#local-demo). For an empty service, run from the repository root in a fresh shell.

```bash
cd backend-rust
export JWT_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
DATABASE_URL="sqlite://$(mktemp -d)/empty.db" cargo run --locked --bin kwizbox-backend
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
| `DATABASE_URL` | `sqlite:///./trivia.db` | SQLite file, created if missing |
| `ALLOWED_ORIGINS` | Python allow-list | Comma-separated CORS origins |
| `REQUEST_TIMEOUT_SECS` | `15` | Total request timeout |
| `MAX_BODY_BYTES` | `2097152` | Request body limit |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `43200` (30 days) | User token lifetime |
| `ADMIN_TOKEN_EXPIRE_MINUTES` | `120` (2h) | Admin token lifetime |
| `ENABLE_FOREIGN_KEYS` | `false` | Fly enables this. Startup then refuses foreign-key violations. |
| `FRONTEND_DIST` | `./frontend/dist` | Use `../frontend/dist` from this crate. |
| `STATIC_QUESTIONS_DIR` | `./static/questions` | Use `../backend/static/questions` from this crate. |
| `KWIZBOX_REVIEWED_ONLY` | unset | Any value enables reviewed mode, including `0`. The Fly app name `kwizbox-gh` also enables it. |
| `KWIZBOX_DAILY_ROTATION_START` | unset | Optional UTC start date in `YYYY-MM-DD` format. Use only with reviewed mode. |

## Selecting questions

Each reviewed connection loads the embedded catalogue and [filters it against active database rows](src/learner_questions.sql). [Practice topics](src/practice_questions.sql) come from the reviewed curriculum. [Adaptive Free Play](src/routes/quiz/practice.rs) runs before the server freezes an attempt. Offline packs include answer keys for local grading.

Daily requests use [shared UTC selection](src/routes/quiz/rotation.rs). With no start date or before that date, the original selector runs. On and after the start, the rotation spreads eligible questions across successive days. With a stable pool of at least 24 questions and a count of 12, adjacent rotation days have disjoint packs. Smaller pools can repeat questions. A configured start outside reviewed mode makes Daily selection unavailable. An invalid date fails Daily selection.

See [API contracts](../docs/02-architecture/API_DOCUMENTATION.md) for retries, challenge version checks and chat.

## Database schema and maintenance

Fresh databases run [all migrations](migrations). Existing databases undergo baseline validation before additive migrations 0002 and 0003. The [schema reference](../docs/02-architecture/DATABASE_SCHEMA.md) explains attempt snapshots and challenge versions.

Run from this crate with a disposable database URL set in your shell. Check the path first. These commands can open or create a database.

```bash
cargo build --locked --bin kwizbox-db-maintenance
tool=./target/debug/kwizbox-db-maintenance
"$tool" audit "${DATABASE_URL:?set a local database URL}"
"$tool" verify "$DATABASE_URL"
"$tool" clean "$DATABASE_URL"  # dry run
```

For backups, restore rehearsals and controlled maintenance, follow the [Rust runbook](../docs/06-deployment/RUST_CUTOVER_RUNBOOK.md). The [CLI source](src/bin/db_maintenance.rs) specifies backup requirements and collision checks.

## Authentication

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

## Request handling

- CORS allow-list with credentials, matching the Python configuration.
- Global request timeout and request body size limit.
- Security headers: CSP, HSTS, nosniff, frame denial, referrer policy, permissions policy, COOP, and COEP.
- Structured `tracing` logs with an `RUST_LOG` or env filter.
- Graceful shutdown on SIGINT and SIGTERM; in-flight requests are allowed to finish.
- SQLite WAL and a five-second busy timeout.

## Tests and quality gates

Run from `backend-rust/` with the checked-in toolchain and lockfile.

```bash
cargo fmt --all -- --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --all-targets
cargo test --locked --lib simulate_daily_rotation -- --ignored
```

The last command runs the optional 30-day catalogue comparison separately. See [test sources](tests), [CI](../.github/workflows/ci.yml) and [recorded checks](../docs/05-testing/TEST_RESULTS.md).
