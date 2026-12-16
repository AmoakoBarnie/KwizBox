<<<<<<< HEAD
# KwizBox, Phase 1: defect fixes and Rust infrastructure
=======
# KwizBox: Phase 1, defect fixes and Rust infrastructure
>>>>>>> docs/human-voice-c

Date: 2026-12-10.

Branch: `feat/rust-backend-migration`.

Base: `95d1c32` on `main`, in `/media/stephen/FILES/My Projects/KwizBox`.

## Scope

<<<<<<< HEAD
Phase 1 fixes the four confirmed production defects plus the adjacent CSV formula-injection and dead-helper issues. It also creates the Rust scaffold with configuration, SQLite access, logging, HTTP hardening, health and readiness checks, and tests. No business routes exist yet, and the Python backend remains live.
=======
Phase 1 fixes the four confirmed production defects plus the adjacent CSV formula-injection and dead-helper issues. It also creates the Rust scaffold with configuration, SQLite access, logging, HTTP hardening, health and readiness, and tests. No business routes exist yet. The Python backend remains live.
>>>>>>> docs/human-voice-c

## Defect fixes

| Defect | Change | Regression test |
|---|---|---|
<<<<<<< HEAD
| Duplicate question IDs inflated scores (`3/67` became `4/97`) | `/quiz/submit` rejects duplicate IDs and duplicate answer entries with HTTP 400 before grading | `test_submit_rejects_duplicate_question_ids`, `test_submit_rejects_duplicate_answer_entries` |
| Account deletion left `leaderboard_periods` and other rows behind | Deletion now runs in one transaction: it deletes the user's challenge sessions and challenges, detaches shared school codes, deletes leaderboard periods, question-seen rows, topic and subject progress, and quiz sessions, and rolls back on error | `test_delete_account_removes_progress_leaderboard_challenges_and_school_code` |
| An admin JWT was accepted by user extractors, a latent ID-collision escalation | `get_current_user` rejects `admin: true` with 401, and `optional_user` treats it as anonymous. Admin routes still require an admin claim | `test_admin_token_is_rejected_on_user_routes`, `test_user_token_is_rejected_on_admin_routes` |
| `/auth/login` accepted administrator credentials and issued an admin token from the user endpoint | Removed the admin fallback. Administrators use `/admin/token` | `test_auth_login_rejects_administrator_credentials` |
| CSV exports were vulnerable to spreadsheet formula injection | `_csv` prefixes cells starting with `=`, `+`, `-`, `@`, tab, or CR with an apostrophe | `test_csv_export_escapes_formula_injection` |
| A dead frontend helper, `submitScore`, sent an object to an array endpoint | Removed the unused helper. The active flow uses `challenge.submit` | Frontend build; no runtime caller |

The old `/join` helper was already only a comment in `api.js`; the active flow is `GET /challenge/{code}/questions`. No dead join code remained.
=======
| Duplicate question IDs inflated scores (`3/67` → `4/97`) | `/quiz/submit` rejects duplicate IDs and duplicate answer entries with HTTP 400 before grading | `test_submit_rejects_duplicate_question_ids`, `test_submit_rejects_duplicate_answer_entries` |
| Account deletion left `leaderboard_periods` (and other) rows | Deletion now runs one transaction: deletes the user's challenge sessions and challenges, detaches shared school codes, deletes leaderboard periods, question-seen, topic and subject progress, and quiz sessions; rolls back on error | `test_delete_account_removes_progress_leaderboard_challenges_and_school_code` |
| Admin JWT was accepted by user extractors (latent ID-collision escalation) | `get_current_user` rejects `admin: true` with 401; `optional_user` treats it as anonymous. Admin routes still require an admin claim | `test_admin_token_is_rejected_on_user_routes`, `test_user_token_is_rejected_on_admin_routes` |
| `/auth/login` accepted administrator credentials and issued an admin token from the user endpoint | Removed the admin fallback; administrators use `/admin/token` | `test_auth_login_rejects_administrator_credentials` |
| CSV exports were vulnerable to spreadsheet formula injection | `_csv` prefixes `=`, `+`, `-`, `@`, tab and CR cells with an apostrophe | `test_csv_export_escapes_formula_injection` |
| Dead frontend helper `submitScore` sent an object to an array endpoint | Removed the unused helper; the active flow uses `challenge.submit` | Frontend build; no runtime caller |

The old `/join` helper was already a comment in `api.js`. The active flow is `GET /challenge/{code}/questions`. No dead join code remained.
>>>>>>> docs/human-voice-c

## Rust Phase 1

`backend-rust/` contains a compilable, tested Axum scaffold:

- `src/main.rs` handles startup, tracing, and graceful SIGINT and SIGTERM shutdown.
<<<<<<< HEAD
- `src/config.rs` reads environment configuration with a required `JWT_SECRET`, port, database URL, CORS origins, timeout, and body limit. No secrets are in code.
- `src/database.rs` sets up a SQLx SQLite pool with WAL, a 5-second busy timeout, and foreign keys intentionally off pending the Phase 2 cleanup and rehearsal.
- `src/error.rs` defines typed JSON errors (404, 503, and 500) without leaking internals.
- `src/app.rs` sets the CORS allow-list with credentials, request timeout, body limit, security headers (CSP, HSTS, nosniff, frame denial, referrer policy, permissions policy, COOP, and COEP), and a JSON 404 fallback.
- `src/routes/health.rs` serves `/health` with the exact Python payload and `/ready` with a SQLite ping, returning 503 when the database is unavailable.
=======
- `src/config.rs` holds env config with required `JWT_SECRET`, port, DB URL, CORS origins, timeout, and body limit. No secrets are in code.
- `src/database.rs` provides a SQLx SQLite pool with WAL, a 5s busy timeout, and foreign keys intentionally off pending the Phase 2 cleanup and rehearsal.
- `src/error.rs` provides typed JSON errors (404, 503, 500) without leaking internals.
- `src/app.rs` sets a CORS allow-list with credentials, a request timeout, a body limit, security headers (CSP, HSTS, nosniff, frame denial, referrer, permissions, COOP, COEP), and a JSON 404 fallback.
- `src/routes/health.rs` exposes `/health` with the exact Python payload and `/ready` with a SQLite ping. `/ready` returns 503 when unavailable.
>>>>>>> docs/human-voice-c
- `tests/health.rs` covers the health contract, readiness, a closed database returning 503, a JSON 404, and CORS preflight.

## Verification

Backend:

```text
19 passed, 0 failed   (12 existing + 7 new regression tests)
```

Frontend:

```text
npm run build succeeded (1,396 kB bundle; pre-existing chunk warning)
```

Rust:

```text
cargo fmt --check        clean
cargo clippy --all-targets -- -D warnings   clean
cargo test               5 passed, 0 failed
cargo build --release    succeeded
cargo audit              exit 0, no vulnerabilities (188 dependencies)
```

Smoke test with the release binary, a temporary SQLite database, and port 8099:

```text
GET /health  -> 200 {"status":"ok","service":"KwizBox"}
GET /ready   -> 200
GET /nope    -> 404 {"detail":"Not Found"}
security headers and CORS preflight present
```

<<<<<<< HEAD
The live or production database was not modified. Tests use a temporary SQLite database. No production deployment was attempted, and the Python rollback path is untouched.

## Dependency verification

The initial advisory scan flagged `libsqlite3-sys 0.30.1` (CVE-2026-119375, patched in 0.39.0 or later) and an unreachable `rsa 0.9.10` Marvin Attack entry. The scaffold now uses sqlx 0.9.1, which resolves `libsqlite3-sys 0.40.0`, and the refreshed lock file no longer contains the `rsa` entry. `cargo audit` exits 0 with no vulnerabilities across 188 dependencies. The toolchain is pinned to Rust 1.100.1, and `Cargo.lock` is committed.

## Deliberate decisions

1. Duplicate submissions are rejected with 400 rather than silently deduplicated, because silent deduplication would change historical scoring behavior.
2. Account deletion removes challenges the user created and all sessions for them, and detaches rather than deletes school codes they created. This prevents orphaned children while preserving shared school resources.
3. Admin credentials are not accepted on `/auth/login`; `/admin/token` remains the administrator login. User extractors reject admin claims, and optional routes treat an admin token as anonymous instead of resolving a user by ID.
4. CSV cells beginning with formula characters are prefixed with an apostrophe, the standard spreadsheet text guard. This is an export-only change.
5. Foreign-key enforcement stays off until the 2,101 historical violations are cleaned and rehearsed in Phase 2. The scaffold documents this rather than silently changing enforcement.

## Remaining risks and next steps

- `PRAGMA foreign_key_check` reports 2,101 violations, mostly sentinel-zero audit and admin rows plus historical orphans. Phase 2 must rehearse cleanup on copies and then decide when to enforce.
- `/quiz/check` and `/quiz/offline-pack` answer-key behavior is intentional under ADR 0003 and the duel design. Phase 1 did not change it.
- There are no migrations, business routes, WebSockets, OpenAPI, or static hosting yet.
- There is no production cutover. Rollback stays on Python until the full parity suite passes.
=======
The live and production databases were not modified. Tests use a temporary SQLite database. No production deployment was attempted, and the Python rollback path is untouched.

## Dependency verification

The initial advisory scan flagged `libsqlite3-sys 0.30.1` (CVE-2026-119375, patched in 0.39.0+) and an unreachable `rsa 0.9.10` Marvin Attack entry. The scaffold now uses **sqlx 0.9.1**, which resolves `libsqlite3-sys 0.40.0`. The refreshed lock no longer contains the `rsa` entry. `cargo audit` exits 0 with no vulnerabilities across 188 dependencies. The toolchain is pinned to Rust 1.100.1 and `Cargo.lock` is committed.

## Deliberate decisions

1. Duplicate submissions are rejected with 400 rather than silently deduplicated. Silent deduplication would change historical scoring behavior.
2. Account deletion removes the challenges the user created and all sessions for them. It detaches, rather than deletes, the school codes they created. This prevents orphaned children while preserving shared school resources.
3. Admin credentials are not accepted on `/auth/login`. `/admin/token` remains the administrator login. User extractors reject admin claims, and optional routes treat an admin token as anonymous instead of resolving a user by ID.
4. CSV cells that begin with formula characters are prefixed with an apostrophe, the standard spreadsheet text guard. This is an export-only change.
5. Foreign-key enforcement stays off until the 2,101 historical violations are cleaned and rehearsed (Phase 2). The Rust scaffold documents this rather than silently changing enforcement.

## Remaining risks and next steps

- 2,101 `PRAGMA foreign_key_check` violations remain, mostly sentinel-zero audit and admin rows plus historical orphans. Phase 2 must rehearse cleanup on copies and then decide enforcement timing.
- `/quiz/check` and `/quiz/offline-pack` answer-key behavior is intentional per ADR 0003 and the duel design. Phase 1 did not change it.
- There are no migrations, business routes, WebSockets, OpenAPI, or static hosting yet.
- There has been no production cutover. Rollback remains Python until the full parity suite.
>>>>>>> docs/human-voice-c
