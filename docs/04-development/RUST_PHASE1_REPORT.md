# KwizBox — Phase 1: defect fixes and Rust infrastructure

Date: 2026-12-10
Branch: `feat/rust-backend-migration`
Base: `95d1c32` (`main`, `/media/stephen/FILES/My Projects/KwizBox`)

## Scope

Phase 1 fixes the four confirmed production defects plus the adjacent CSV
formula-injection and dead-helper issues, and creates the Rust scaffold with
configuration, SQLite access, logging, HTTP hardening, health/readiness and
tests. No business routes exist yet; the Python backend remains live.

## Defect fixes

| Defect | Change | Regression test |
|---|---|---|
| Duplicate question IDs inflated scores (`3/67` → `4/97`) | `/quiz/submit` rejects duplicate IDs and duplicate answer entries with HTTP 400 before grading | `test_submit_rejects_duplicate_question_ids`, `test_submit_rejects_duplicate_answer_entries` |
| Account deletion left `leaderboard_periods` (and other) rows | Deletion now runs one transaction: deletes the user's challenge sessions/challenges, detaches shared school codes, deletes leaderboard periods, question-seen, topic/subject progress and quiz sessions; rolls back on error | `test_delete_account_removes_progress_leaderboard_challenges_and_school_code` |
| Admin JWT was accepted by user extractors (latent ID-collision escalation) | `get_current_user` rejects `admin: true` with 401; `optional_user` treats it as anonymous. Admin routes still require an admin claim | `test_admin_token_is_rejected_on_user_routes`, `test_user_token_is_rejected_on_admin_routes` |
| `/auth/login` accepted administrator credentials and issued an admin token from the user endpoint | Removed the admin fallback; administrators use `/admin/token` | `test_auth_login_rejects_administrator_credentials` |
| CSV exports were vulnerable to spreadsheet formula injection | `_csv` prefixes `=`, `+`, `-`, `@`, tab and CR cells with an apostrophe | `test_csv_export_escapes_formula_injection` |
| Dead frontend helper `submitScore` sent an object to an array endpoint | Removed the unused helper; the active flow uses `challenge.submit` | Frontend build; no runtime caller |

The old `/join` helper was already a comment in `api.js` (the active flow is
`GET /challenge/{code}/questions`); no dead join code remained.

## Rust Phase 1

`backend-rust/` contains a compilable, tested Axum scaffold:

- `src/main.rs` — startup, tracing, graceful SIGINT/SIGTERM shutdown.
- `src/config.rs` — env config with required `JWT_SECRET`, port, DB URL,
  CORS origins, timeout and body limit; no secrets in code.
- `src/database.rs` — SQLx SQLite pool, WAL, 5s busy timeout, foreign keys
  intentionally off pending the Phase 2 cleanup/rehearsal.
- `src/error.rs` — typed JSON errors (404, 503, 500) without leaking internals.
- `src/app.rs` — CORS allow-list with credentials, request timeout, body limit,
  security headers (CSP/HSTS/nosniff/frame denial/referrer/permissions/COOP/COEP),
  JSON 404 fallback.
- `src/routes/health.rs` — `/health` (exact Python payload) and `/ready`
  (SQLite ping; 503 when unavailable).
- `tests/health.rs` — health contract, readiness, closed-database 503, JSON 404,
  CORS preflight.

## Verification

Backend:

```text
19 passed, 0 failed   (12 existing + 7 new regression tests)
```

Frontend:

```text
npm run build — succeeded (1,396 kB bundle; pre-existing chunk warning)
```

Rust:

```text
cargo fmt --check        clean
cargo clippy --all-targets -- -D warnings   clean
cargo test               5 passed, 0 failed
cargo build --release    succeeded
cargo audit              exit 0, no vulnerabilities (188 dependencies)
```

Smoke test (release binary, temporary SQLite, port 8099):

```text
GET /health  -> 200 {"status":"ok","service":"KwizBox"}
GET /ready   -> 200
GET /nope    -> 404 {"detail":"Not Found"}
security headers and CORS preflight present
```

The live/production database was not modified. Tests use a temporary SQLite
database. No production deployment was attempted and the Python rollback path
is untouched.

## Dependency verification

The initial advisory scan flagged `libsqlite3-sys 0.30.1` (CVE-2026-119375,
patched in 0.39.0+) and an unreachable `rsa 0.9.10` Marvin Attack entry.
The scaffold now uses **sqlx 0.9.1**, which resolves `libsqlite3-sys 0.40.0`;
the refreshed lock no longer contains the `rsa` entry. `cargo audit` exits 0
with no vulnerabilities across 188 dependencies. Toolchain is pinned to
Rust 1.100.1 and `Cargo.lock` is committed.

## Deliberate decisions

1. Duplicate submissions are rejected (400), not silently deduplicated: silent
   deduplication would change historical scoring behavior.
2. Account deletion removes challenges created by the user and all sessions for
   them, and detaches (not deletes) school codes they created. This prevents
   orphaned children while preserving shared school resources.
3. Admin credentials are not accepted on `/auth/login`; `/admin/token` remains
   the administrator login. User extractors reject admin claims; optional routes
   treat an admin token as anonymous rather than resolving a user by ID.
4. CSV cells beginning with formula characters are prefixed with an apostrophe
   (standard spreadsheet text guard). This is an export-only change.
5. Foreign-key enforcement remains off until the 2,101 historical violations are
   cleaned and rehearsed (Phase 2). The Rust scaffold documents this rather
   than silently changing enforcement.

## Remaining risks / next

- 2,101 `PRAGMA foreign_key_check` violations (mostly sentinel-zero audit/admin
  rows, plus historical orphans). Phase 2 must rehearse cleanup on copies, then
  decide enforcement timing.
- `/quiz/check` and `/quiz/offline-pack` answer-key behavior is intentional per
  ADR 0003 / the duel design; not changed in Phase 1.
- No migrations, business routes, WebSockets, OpenAPI or static hosting yet.
- No production cutover; rollback remains Python until the full parity suite.