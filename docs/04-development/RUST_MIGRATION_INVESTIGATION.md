<<<<<<< HEAD
# KwizBox, Rust Backend Migration: Phase 0 Investigation Report
=======
# KwizBox: Rust Backend Migration, Phase 0 Investigation Report
>>>>>>> docs/human-voice-c

| | |
|---|---|
| **Date** | 2026-12-10 |
| **Repository** | `/media/stephen/FILES/My Projects/KwizBox` (authoritative; see §0) |
| **Commit** | `95d1c32`, commit `docs(testing): record live admin UI re-verification` |
| **Branch** | `feat/rust-backend-migration` (created; working tree clean) |
<<<<<<< HEAD
| **Scope** | Phase 0 only: investigation, baseline, contract, risk, and plan. No Rust application code was written. |
| **Status** | Phase 0 complete. Phase 1, the Rust infrastructure, was proposed and awaited owner approval. |
=======
| **Scope** | Phase 0 only: investigation, baseline, contract, risk, and plan. No Rust application code written. |
| **Status** | Phase 0 complete. Phase 1 (Rust infrastructure) is proposed and awaiting owner approval. |
>>>>>>> docs/human-voice-c
| **Artifacts** | `docs/04-development/RUST_MIGRATION_INVESTIGATION.md` (this file), `docs/04-development/RUST_MIGRATION_TRACKER.md`, `/home/stephen/kwizbox_phase0/main-openapi.json`, `/home/stephen/kwizbox_phase0/main-runtime.db` (probe copy), `/home/stephen/kwizbox_phase0/probe_main.py` |

---

## 0. Repository correction (read first)

The directive's assumptions match GitHub `main`, not the frozen copy at `~/Desktop/KwizBoz Andriod`.

The authoritative working copy is `/media/stephen/FILES/My Projects/KwizBox`, per `AGENTS.md`, ADR-002 repository location, and ADR-003 GitHub canonical remote. It is clean on `main` at `95d1c32`. `~/Desktop/KwizBoz Andriod` is a frozen pre-upgrade snapshot: 7,710 questions, no XP or leagues, no offline endpoint, no duel WebSocket, and older governance files. `AGENTS.md` §9 says these historical copies must not be modified or republished. A local branch was created there during the first reconnaissance and removed; no source files were changed.

A fresh clone at `/home/stephen/kwizbox_main` was used only for cross-checking and matches `95d1c32`. All probes below ran against copies of `backend/trivia.db`; the live development database and production volume were not modified.

The directive mentions `xp.py`, `middleware.py`, `duel.js`, `/quiz/offline-pack`, `/quiz/leaderboard/schools`, and `/ws/duel/{code}`. Those files and endpoints now exist on `main`. Several findings from the earlier snapshot (anonymous `/quiz/pack` 401, missing XP and leagues, missing offline and duel) are already fixed.

---

## 1. Existing architecture

### 1.1 Clients and delivery

The web client is React 18.3 with Vite 5.4 and React Router 6. It uses the PWA plugin (the service worker is currently disabled), a 3D mascot through three/react-three-fiber, and Framer Motion. The mobile build is Capacitor 6 Android (`com.kwizbox.app`), using the same web build.

Deployment is a multi-stage Docker build. Node builds `frontend/dist`, and the Python runtime serves the API and the SPA on the same origin. Fly.io runs a single Machine in `jnb` with 512 MB and a persistent volume at `/data`. SQLite lives at `/data/trivia.db`, the port is 8080, and `/health` is the check. Deploys are manual with `flyctl deploy`. There is no horizontal scaling while one volume and SQLite are in use.

For development, the backend listens on `:8001` and Vite runs on `:5173` or `:5174` through a same-origin proxy. Production is same-origin as well.

### 1.2 Backend

FastAPI 0.115, Uvicorn, SQLAlchemy 2.0, Pydantic 2.9, python-jose for HS256, passlib 1.7.4 with bcrypt 4.0.1, and slowapi 0.1.10. SQLite is available (version 3). User sessions are HttpOnly `kwizbox_access` cookies with `Secure` and `SameSite=Strict`, lasting 30 days. Admin sessions are Bearer tokens from `/admin/token` (2 hours) stored in the admin UI's `localStorage`. Python 3.11 and 3.12 virtualenvs are present.

The modules inspected were `main.py`, `config.py`, `database.py`, `models.py`, `schemas.py`, `schemas_admin.py`, `auth.py`, `scoring.py`, `mastery.py`, `progress.py`, `periods.py`, `question_types.py`, `xp.py`, `middleware.py`, `rate_limit.py`, and `seed_admin.py`, plus the `auth`, `quiz`, `admin`, `challenge`, `curriculum`, and `duel` route modules.

### 1.3 Current features that the directive calls for

XP and weekly leagues live in `backend/src/xp.py`. There are 10 levels (Spark at 0 through Kwiz Master at 4,500) and 5 leagues (Bronze at 0 through Diamond at 1,500), with cumulative triangular thresholds.

Offline practice is `POST /quiz/offline-pack`. It returns `answer_index` and `explanation` as an explicit ADR-0003 exception, creates no session, progress, or seen rows, and refuses `daily: true` with 400. The limit is 20 per minute. The frontend caches packs in IndexedDB or `localStorage` and grades locally.

The live duel is `GET /ws/duel/{code}`, a display-only WebSocket relay under ADR-0002. It has a 32-room cap, 4 KB messages, a 24-character nickname, and an in-memory room. It writes no scores; scores still come from challenge submit.

`middleware.py` trusts validated `Fly-Client-IP` and `X-Forwarded-Proto` headers. That fixes the shared-bucket problem behind Fly.

Frontend auth works in two ways. User calls rely on the HttpOnly cookie; `auth.jsx` keeps `token` null and calls `/auth/me`. Admin calls use a Bearer token from `/admin/token` held in `localStorage`.

The test baseline is 12 backend tests passing, including the offline and WebSocket tests, and 4 of 4 offline unit tests passing. All named frontend e2e and unit files exist.

### 1.4 Governance and documentation

`AGENTS.md`, `PROJECT_STATUS.md`, `SESSION_HANDOFF.md`, `CHANGELOG.md`, `README.md`, `brain.md`, `project-log.md`, `Master P`, `docs/01` through `docs/07`, ADRs 0001 through 0006, and ADR-0002 and ADR-0003 (duel and offline) are all present in the authoritative copy.

There is a naming collision. `docs/07/.../ADR-002-repository-location-ntfs.md` is not the duel ADR. The duel ADR is `docs/adr/0002-live-duel-relay.md`. Use the `docs/adr` numbers for runtime decisions.

---

## 2. Complete API endpoint inventory

The OpenAPI export has 49 paths and 36 schemas. It includes `/health`, `/docs`, `/openapi.json`, `/redoc`, `/sw.js`, `/workbox-{version}`, `/manifest.webmanifest`, and the `/` SPA catch-all, plus the application routes. The functional API is 42 HTTP routes and 1 WebSocket.

### 2.1 Auth (`/auth`), 7 endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | `TokenResponse`-style cookie + `{detail:"ok", user}`; no JWT in body |
| POST | `/auth/login` | public | user login; **admin credentials also fall back to an admin token in the same cookie** (code inspection) |
| POST | `/auth/guest` | public | creates guest, cookie |
| GET | `/auth/me` | user (cookie/Bearer) | public user shape |
| PATCH | `/auth/me/avatar` | user | validated avatar fields |
| PUT | `/auth/me/password` | user | guests rejected |
| DELETE | `/auth/me` | user | 204; deletes related rows (see §6 orphan finding) |

### 2.2 Quiz (`/quiz`), 7 endpoints

| Method | Path | Auth | Rate | Notes |
|---|---|---|---|---|
| POST | `/quiz/check` | optional | 30/min | single-answer check; returns `correct_index`/explanation (answer key for that one question) |
| POST | `/quiz/pack` | optional | 120/min | array; logged-in responses carry `X-Session-Id`/`X-Question-Ids`; no answer keys |
| POST | `/quiz/offline-pack` | optional | 20/min | **includes** `answer_index`/`explanation`; no side effects; `daily:true` → 400 |
| POST | `/quiz/submit` | optional (user for progress) | 120/min | server grading, progress, XP/league/periods; **duplicate IDs currently inflate score** |
| GET | `/quiz/leaderboard` | public | n/a | global/daily/weekly/monthly/class/school filters |
| GET | `/quiz/progress` | user | n/a | overall/subjects/topics/mastery/XP/league/calendar |
| GET | `/quiz/leaderboard/schools` | public | n/a | school aggregation (list) |

### 2.3 Challenge (`/quiz/challenge`), 4 endpoints

| Method | Path | Auth | Rate | Notes |
|---|---|---|---|---|
| POST | `/quiz/challenge/create` | user | 15/min | 12 deterministic questions, 24 h, 6-char code |
| GET | `/quiz/challenge/{code}/questions` | optional | 15/min | binds player via `ChallengeSession`; public question shape |
| POST | `/quiz/challenge/{code}/submit` | user | 15/min | authoritative grading, one submission per player, completes at 2 players |
| GET | `/quiz/challenge/{code}/compare` | optional | 30/min | leaderboard/`my_rank` |

`POST /quiz/challenge/{code}/join` returns **405** because no route exists. `frontend/src/api.js` still defines a `join` helper, but `Challenge.jsx` now calls `GET /questions` directly, so the active flow works. The dead helper should be removed in a cleanup change.

### 2.4 Curriculum (`/curriculum`), 2 endpoints

`GET /curriculum/manifest` and `GET /curriculum/topics` are public. The manifest is served from `backend/curriculum/output/nacca_manifest.json` (container-relative).

### 2.5 Admin (`/admin`), 22 endpoints

All admin routes require a Bearer token and a role permission scope. Mutations write audit rows.

`POST /token` (5/min), `POST /logout`, `GET /me`, `GET /admins`, `POST /admins` (10/min), `POST /admins/{id}/status` (10/min), `GET /dashboard`, `GET /users` (30/min), `GET /users/{id}`, `POST /users/{id}/status` (10/min), `GET /questions` (30/min), `POST /questions` (10/min), `PUT /questions/{id}` (10/min), `DELETE /questions/{id}` (10/min), `POST /questions/{id}/active` (10/min), `POST /school-codes` (10/min), `GET /school-codes`, `PATCH /school-codes/{id}` (10/min), `GET /leaderboard`, `GET /monitor`, `GET /settings`, `PUT /settings/{key}` (10/min), `GET /audit`, `GET /export/{users,leaderboard,game-history,questions}`, and `DELETE /cleanup/guests` (10/min, dry-run by default).

Roles and permissions: `super_admin` covers users, questions, schools, leaderboard, monitor, settings, export, and audit. `question_manager` covers questions, leaderboard, and monitor. `school_manager` covers schools, users, leaderboard, and monitor. `moderator` covers users, leaderboard, and monitor.

### 2.6 WebSocket, 1 endpoint

`GET /ws/duel/{code}` is a display-only relay. Frames are `joined`, `presence`, `progress`, `finished`, `left`, and `ping`/`pong`. There are no authoritative writes.

---

## 3. Database schema and integrity

The database has 13 application tables: `users`, `questions`, `quiz_sessions`, `subject_progress`, `topic_progress`, `leaderboard_periods`, `school_codes`, `user_question_seen`, `admin_users`, `audit_logs`, `system_settings`, `challenges`, and `challenge_sessions`.

The live dev database holds 7,922 questions: 7,827 `mcq`, 81 `image_mcq`, and 14 `true_false`. It has 280 users (221 registered and 59 guests, including deployment and test accounts), 4 to 5 admins (IDs 2 to 5), 13 tables, and `PRAGMA integrity_check` returns `ok`.

`true_false` stores True and False in `option_a` and `option_b`, leaves C and D empty, and uses `answer_index` 0 or 1. `image_mcq` has four options plus `image_url`. `mcq` has four options. This matches `question_types.py`.

The `users` table includes columns added by historical `ALTER` statements: `avatar_*`, `last_ip`, `last_login`, `security_*`, `age`, and `gender`. `quiz_sessions` includes `max_streak` and `challenge_code`. `database.py` runs idempotent `ALTER` statements and inserts 3 demo typed questions at startup. The Rust bootstrap must not repeat those inserts.

Integrity is weak. `PRAGMA foreign_keys` is 0 (off), `journal_mode` is `delete` (no WAL), `busy_timeout` is 5000, and `PRAGMA foreign_key_check` reports 2,101 violations. They break down as `audit_logs` 2,093 (historically `admin_id = 0`), `admin_users` 3 (`created_by = 0`), `challenges` 1 (`creator_id = 0`), `system_settings` 2 (`updated_by = 0`), and `leaderboard_periods` 2 (orphaned rows).

These are sentinel-zero and legacy rows. Do not enable SQLite FK enforcement until they are cleaned or explicitly handled, or legitimate writes will start failing. This is a Phase 2 acceptance gate, not a reason to change production data now.

---

## 4. Frontend dependency map

| File | Role |
|---|---|
| `src/api.js` | Thin `fetch` client; `BASE` from `VITE_API_URL` (empty = same-origin); cookie-first user calls, Bearer for admin; defines unused `challenge.join` helper |
| `src/auth.jsx` | Auth context; keeps `token` null, relies on cookie, calls `/auth/me` on mount; exposes register/login/guest/avatar/logout |
| `src/pages/Quiz.jsx` | Pack/check/submit, seen IDs, streak, challenge mode via router state |
| `src/pages/Challenge.jsx` | Create/join via `GET /questions`, play, compare; no `/join` call |
| `src/pages/Admin.jsx` | Admin Bearer token in `localStorage`, tabs for dashboard/users/questions/schools/leaderboard/monitor/settings/audit/admins, CSV links |
| `src/pages/Profile.jsx`, `Summary`-related pages | Progress/XP/league/badges/share card |
| `src/duel.js` | `useDuelRoom` WebSocket hook, reconnect/backoff, display-only state |
| `src/offlinePractice.js` | IndexedDB/localStorage pack cache, media cache, local scoring parity with server |
| `vite.config.js` | Dev proxy for API/`/ws`; build to `dist`; PWA plugin present but SW disabled |
| `frontend/tests/*` | All named suites exist (smoke-auth, full-e2e, register/guest/engagement/duel/offline/mascot-share, route-smoke, settings-clear, offline unit) |

The frontend is not being migrated. Any Rust response must preserve cookie and Bearer behavior, JSON keys, headers (`X-Session-Id`, `X-Question-Ids`), CSV downloads, WebSocket messages, and the SPA and static routing.

---

## 5. Business-logic inventory

### 5.1 Scoring (`scoring.py`, exact)

Base points are Easy 10, Medium 15, and Hard 25. The speed bonus is up to 5. The ratio is `clamp((36 − seconds) / 24, 0, 1)`, and the bonus is Python `round(5 × ratio)`, which uses banker's rounding.

The streak multiplier is 1 → 1.0, 2 → 1.1, 3 → 1.25, 4 → 1.5, and 2.0 at five or more. It applies to `(base + bonus)`. Per-question points are `round((base + bonus) × multiplier)` using Python `round`, so ties go to even. Wrong answers score 0 and reset the streak.

### 5.2 Mastery (`mastery.py`)

`confidence = min(attempts/10, 1.0)` and `mastery = accuracy × confidence`. A topic scores 0 below 5 attempts. It is mastered when mastery is at least 0.80 and attempts are at least 5. Topic rows store `mastery_score` and `mastered`.

### 5.3 XP and leagues (`xp.py`)

Levels use cumulative thresholds of 0, 100, 300, 600, 1,000, 1,500, 2,100, 2,800, 3,600, and 4,500. Leagues are set by current-week points: 0/100/300/700/1,500. The progress payload includes the level, league, and next thresholds. Submit returns XP, league, and best-streak fields.

### progress, periods, and leaderboards

`progress.py` builds overall, subject, topic, and mastery aggregates. `periods.py` uses ISO weeks (`YYYY-Www`) and `YYYY-MM`. `quiz.py` upserts weekly and monthly `LeaderboardPeriod` rows and computes the leaderboards. `/leaderboard/schools` aggregates monthly points by `school_code`.

### 5.4 Challenge scoring

Challenge scoring uses difficulty base points only (10, 15, or 25). It has no speed bonus and no streak multiplier. Grading is server-authoritative. A player may submit only once, enforced by the unique `(challenge_code, player_id)` pair. A challenge completes when two distinct players have completed sessions. Duration is stored from challenge creation, an existing quirk.

### 5.5 Offline grading (`offlinePractice.js`)

Offline grading mirrors base, speed, and streak with JS `Math.round` and a streak map (1 through 4, plus 2.0 at five or more). It builds an `offline:true`, `session_id:0` result and writes nothing to the server.

### 5.6 Daily packs and seen questions

Daily packs use `random.Random(YYYYMMDD)` seeded by the UTC date, then shuffle over the pool. Registered users prefer unseen questions and recycle the least-recently-seen one. Guests use plain random. Offline reuses the same selection with `daily=False` and refuses daily. `_mark_seen` is idempotent.

### 5.7 Rounding and language parity

Python `round` is ties-to-even. JS `Math.round` is ties-up for positive values. Rust `f64::round` is ties-away-from-zero. The Rust scorer must implement explicit ties-to-even or integer arithmetic, and it must be proven against Python fixtures. Do not blindly use Rust `round()`.

---

## 6. Security findings and evidence

| # | Finding | Status | Evidence / impact | Proposed Rust treatment |
|---|---|---|---|---|
| 1 | Duplicate `question_ids` in `/quiz/submit` inflate score | **Reproduced** | 3 distinct correct = 67; same 3 + first duplicated = 97 with total 4. `set(qids) == {answer ids}` allows repeats; `total = len(answers)` | Reject duplicate IDs with 400 (or dedupe explicitly); add a differential/security test. Owner approval is needed because it changes accepted input |
| 2 | Account deletion leaves `leaderboard_periods` rows | **Reproduced** | Guest with a submitted quiz deleted: user/sessions/progress 0, `leaderboard_periods` left = 2 | Delete leaderboard periods (and any remaining orphans) in the same transaction; add an integrity test |
| 3 | Admin JWT accepted by user extractor | **Latent / code-verified** | `get_current_user` loads `User` by `sub` and never rejects an `admin` claim. Current IDs do not collide (admins 2–5, users 9–288), so it is not currently exploitable; an isolated fixture with overlapping IDs returned a user for an admin token | Separate extractors: reject `admin` claim on user routes and non-admin claims on `/admin/*`; add tests |
| 4 | `/auth/login` admin fallback | Code inspection | Admin username and password also issue an admin token into the user cookie; `/admin/me` then succeeds. This is the documented fallback, but it blurs account types | Decide: keep for compatibility with an explicit admin-type response, or remove and require `/admin/token`; document token and cookie semantics |
| 5 | `/quiz/challenge/{code}/join` 405 | Existing mismatch, frontend fixed | Backend has no POST /join; `api.js` helper remains unused; `Challenge.jsx` uses `GET /questions` | Do not add a duplicate route; remove the dead helper in cleanup; test the active flow |
| 6 | Anonymous `/quiz/pack` 401 | **Fixed on main** | `optional_user` returns `None` without a credential (BUG-009); the probe returned 200 for an anonymous pack | Preserve `optional_user` semantics; do not reintroduce `Depends(get_token)` |
| 7 | Offline answer key | Intentional (ADR-0003) | `/quiz/offline-pack` returns keys; `/quiz/pack` does not; no side effects; daily 400 | Preserve the exception and its guard; never leak keys in `/quiz/pack` |
| 8 | FK enforcement off + 2,101 legacy violations | Reproduced | `PRAGMA foreign_keys=0`, violations in audit, admin, challenge, settings, and leaderboard rows with sentinel 0 | Clean and handle orphans in a rehearsal copy, then decide enforcement; document why production was not changed |
| 9 | CSV formula injection | Code inspection | Admin CSV exports write raw nickname and field values via `csv.writer` with no leading-character guard | Prefix `= + - @` (and tab/CR) on export cells; add a test; preserve columns |
| 10 | Rate limiting / proxy | Implemented | slowapi per-route limits; `FlyClientIPMiddleware` uses validated Fly headers; 429 via slowapi handler | Port per-route limits (governor or equivalent), trust only the configured proxy chain, return API-shaped 429 |
| 11 | Cookie/CSRF | Implemented for users | `kwizbox_access` is HttpOnly/Secure/SameSite=Strict/path=/; admin uses Bearer. No CSRF token, but SameSite=Strict plus same-origin reduces cross-site risk | Preserve flags; document CSRF posture; do not weaken SameSite |
| 12 | Test and deployment data in dev DB | Observed | 280 users include deployment and test accounts; production volume is separate | Before production cutover, decide cleanup and approval and use a fresh backup; never commit the DB |

No secret leakage was found in the tracked tree. `.env` and `trivia.db` are gitignored. The old snapshot's documented test credentials are not present in the current docs, per the 2026-11-13 changelog.

---

## 7. Existing bugs and documentation discrepancies

<<<<<<< HEAD
1. **Duplicate score inflation** (§6.1) — real; fix requires a contract decision.
2. **Deletion orphaned leaderboard periods** (§6.2) — real.
3. **Admin claim not rejected in user extractor** (§6.3) — real latent design flaw; current IDs do not collide.
4. **Dead `/join` helper** — backend 405, frontend no longer calls it; remove later.
5. **Legacy FK violations/sentinel zeros** — 2,101 rows; FK enforcement off. Must be handled before enabling constraints.
6. **Docs vs DB counts** — `PROJECT_STATUS.md` references 7,890 questions; the dev DB has 7,922. The DB is authoritative; docs need a synced count at cutover. (The production volume is separate and must be counted at deployment.)
7. **Directive versus main:** the directive's missing XP, leagues, offline, duel, and middleware items are present, and its anonymous-pack and `/join` flow issues are fixed on the frontend. Only duplicate scoring, deletion orphans, admin-claim isolation, dead helper, and FK/integrity cleanup remain as confirmed defects.
8. **Test baseline** — current authoritative backend: **12 passed, 0 failed**; frontend offline unit: **4/4 pass**. The old snapshot's 4 errors/failures were caused by its frozen code/temp-DB setup and are superseded.
9. **ADR numbering** — `docs/07/.../ADR-002` (repository location) vs `docs/adr/0002` (duel). Clarify in docs to avoid confusion.
10. **`main.py` startup** runs `init_db()` (create_all + ALTERs + 3 demo inserts) and `seed_super_admin()` (requires `ADMIN_PASSWORD`, exits if absent). Rust bootstrap must replicate only the safe parts and never insert demo rows or require a password to start read-only.
=======
1. Duplicate score inflation (§6.1) is real. The fix needs a contract decision.
2. Deletion orphaned leaderboard periods (§6.2) is real.
3. The admin claim is not rejected in the user extractor (§6.3). That is a real latent design flaw, though the current IDs do not collide.
4. The dead `/join` helper is a backend 405, and the frontend no longer calls it. Remove it later.
5. Legacy FK violations and sentinel zeros total 2,101 rows, and FK enforcement is off. They must be handled before enabling constraints.
6. Docs and database counts disagree. `PROJECT_STATUS.md` references 7,890 questions, but the dev database has 7,922. The database is authoritative, and docs need a synced count at cutover. The production volume is separate and must be counted at deployment.
7. The directive and `main` differ. The directive's "missing" XP, leagues, offline, duel, and middleware are present. Its anonymous-pack and `/join` flow issues are fixed on the frontend. Only duplicate scoring, deletion orphans, admin-claim isolation, the dead helper, and FK and integrity cleanup remain as confirmed defects.
8. The test baseline on the current authoritative backend is 12 passed and 0 failed. The frontend offline unit suite is 4 of 4 passing. The old snapshot's 4 errors and failures came from its frozen code and temporary-DB setup, so they are superseded.
9. ADR numbering needs clarity: `docs/07/.../ADR-002` is about repository location, while `docs/adr/0002` is about the duel.
10. `main.py` startup runs `init_db()` (create_all, ALTERs, and 3 demo inserts) and `seed_super_admin()` (requires `ADMIN_PASSWORD` and exits if it is absent). The Rust bootstrap must replicate only the safe parts. It must never insert demo rows or require a password to start in read-only mode.
>>>>>>> docs/human-voice-c

---

## 8. Proposed Rust architecture

A modular monolith in a single binary, SQLite only, with no new infrastructure. Suggested layout (adapt it; do not create empty files):

```
backend-rust/
  Cargo.toml / Cargo.lock / rust-toolchain.toml
  src/{main.rs, lib.rs, app.rs, config.rs, state.rs, error.rs}
  database/{mod,connection,bootstrap,migrations}.rs
  models/ repositories/ routes/ services/ schemas/ middleware/ websocket/ utils/
  migrations/ tests/{contract,integration,fixtures}/ benches/
```

Routes transport. Schemas validate and serialize. Services hold business rules. Repositories own SQL. Middleware handles cross-cutting concerns. Models hold domain rows.

For HTTP, use Axum 0.8 with Tokio. Tower and Tower-HTTP cover CORS, timeout, body limits, security headers, tracing, and compression where it is safe. Keep graceful shutdown and request timeouts. Serve the SPA and static files with traversal protection. Unknown API paths return JSON 404, not `index.html`.

Use SQLx with SQLite. Size the pool conservatively because there is one writer. Enable WAL and `busy_timeout` after integrity cleanup. Turn foreign keys on only after orphan remediation. Use transactions for multi-row writes such as submit, challenge submit, deletion, and cleanup. Support the existing Python-style URL and `/data/trivia.db`. Never run destructive DDL automatically. A fresh database and an upgraded existing database are separate tested paths.

For auth, use separate user and admin extractors and reject the wrong account type. Verify that the user or admin still exists and is active on every request. Preserve HS256 claims (`sub` string, `guest`, `admin`, `exp`) and the cookie and Bearer precedence. Use 30-day user tokens and 2-hour admin tokens. Document logout and revocation: stateless JWTs, with an optional token version if approved. Hash passwords with a Rust bcrypt verifier compatible with `$2b$12$`. Test Unicode and 72-byte edge cases against synthetic Python hashes.

For the quiz engine, pack selection must handle seen and recycled items and the daily seed. `/pack` carries no answer keys. `/offline-pack` carries keys, has no side effects, and returns 400 for daily. Submit validates IDs, rejects duplicates, grades server-side, and updates progress, XP, leagues, and periods in one transaction. Deterministic daily selection needs a documented cutover, as noted in the risks.

Port the scoring formulas exactly, with explicit ties-to-even or integer arithmetic. Add unit tests against Python fixtures. Keep challenge scoring separate and base-only.

For challenges, use transactions and uniqueness to enforce one submission per player. Support 2-player completion and server-authoritative grading. The client never submits scores.

The duel needs an Axum and Tokio WebSocket, a display-only in-memory room, a 32 cap, a 4 KB cap, a 24-character sanitized nickname, cookie identity, reconnect and late-join snapshots, and empty-room cleanup. It writes nothing to the database and produces no scores. A single-process limitation is acceptable on one Fly Machine. Do not add Redis without approval.

For admin routes, add permission guards, audit rows, CSV exports with a formula-injection guard, inactive-admin rejection, no hash or secret exposure, and a dry-run cleanup with a full cascade.

For offline, allow optional auth for seen history only. Write no session, progress, seen, or XP data. Return 400 for daily. Give answer keys only on this route.

Across the app, use governor-style per-route limits, trusted proxy headers, security headers and a CSP appropriate to the built frontend, redacted logs, structured tracing, and a central error type that produces `{"detail": ...}`.

Finally, add the Rust ADR, the API contract, the migration plan and tracker, and the parity, benchmark, deployment, and rollback docs the directive calls for.

---

## 9. Dependency register (proposed; verify before locking)

| Crate | Purpose | Proposed | Verification |
|---|---|---|---|
| axum | HTTP/WebSocket | 0.8 | docs.rs/MSRV/advisories |
| tokio | Async runtime | 1.x | MSRV/features |
| tower, tower-http | middleware/CORS/static | 0.6 | compatibility |
| sqlx (sqlite, runtime-tokio) | DB access | 0.8 | `query!` offline/macros strategy |
| serde, serde_json | serialization | 1.x | not applicable |
| validator | request validation | 0.18 | compatibility with axum extractor |
| jsonwebtoken | HS256 JWT | 9.x | claims/expiry |
| bcrypt | password verification | 0.15 | `$2b$`/72-byte/Unicode |
| chrono | dates/periods | 0.4 | ISO week/leap/timezone |
| rand | random packs | 0.9 | daily strategy |
| thiserror | typed errors | 2.x | not applicable |
| tracing, tracing-subscriber | logging | 0.1/0.3 | redaction |
| utoipa (+ axum integration) | OpenAPI | 5.x | route coverage |
| csv | admin exports | 1.3 | formula guard |
| governor | rate limiting | 0.8 | proxy/429 |
| dotenvy | local config | 0.15 | secrets handling |

The installed toolchain is Rust 1.100.1. Pin it in `rust-toolchain.toml` and commit `Cargo.lock`. There is no PostgreSQL runtime driver. The directive's "PostgreSQL via SQLx" is an assessment-only compatibility note, not a migration, and the owner rejected M1. Verify every crate's maintenance status, license, and advisories before `cargo fetch`. Run `cargo audit` and `cargo deny` in CI.

---

## 10. Risk assessment

| Risk | Impact | Mitigation / gate |
|---|---|---|
| Scoring, rounding, or daily divergence | Wrong scores and leaderboards | Golden fixtures, ties-to-even, frozen clocks, differential tests, explicit daily cutover |
| SQLite write concurrency or locking | Failed submits and timeouts | Single writer, WAL, busy_timeout, pooled connections, concurrency tests; no horizontal scale |
| Legacy FK and orphan data | Writes fail after enforcement | Rehearse on copies, clean sentinel and orphan rows with approval, then enable constraints |
| Auth and claim confusion | Account escalation | Separate extractors and tests, active-user checks, documented cookie and Bearer semantics |
| Frontend contract drift | Broken UI and Android | Contract tests, headers, status and error shapes, browser and Capacitor checks |
| WebSocket single-process | Duels not shared across workers | Keep one Machine, document it, no Redis without approval |
| Performance assumptions | Unnecessary risk | Measure Python versus Rust on identical DB and hardware; benchmark realistic operations |
| Deployment or rollback | Outage and data loss | Backup and restore rehearsal, single writer, rollback image, no blind restore over newer data |
| Test and production data mixing | Privacy and cleanup problems | Use copies; decide cleanup of 280 dev users; never commit DB or secrets |

---

## 11. Testing strategy

Existing baseline, to run now:

- Backend: `12 passed` in `backend/tests`, including the offline and WebSocket tests.
- Frontend offline unit: `4/4` pass with `node --test tests/offlinePractice.test.js`.
- OpenAPI: 49 paths and 36 schemas exported.
- Full browser and e2e suites, Docker, Fly, and benchmarks were not run in Phase 0. They belong to Phases 12 through 15 and need the deployed stack environment.

Planned coverage: unit tests for scoring, rounding, mastery, XP, leagues, validation, JWT, bcrypt, and periods; integration tests for DB init, an existing database, the quiz lifecycle, challenges, concurrency, deletion, and rate limits; differential tests comparing Python and Rust on identical fixtures with normalized tokens, timestamps, and IDs and a frozen clock and random; frontend regression using existing suites plus Android; security tests for auth isolation, duplicates, orphans, injection, CSV, CORS and WebSocket origins, and rate limits; Rust quality gates of `fmt --check`, `check --locked --all-targets`, `clippy -- -D warnings`, `test --locked`, `build --release --locked`, and `audit`; and performance measurement. Do not delete or weaken existing tests.

---

## 12. Implementation roadmap

Phase 0 is complete. Phases 1 through 15 are proposed. Each requires a proposal and approval where it changes contracts or data, then small reviewable changes, tests, review, docs, and a status update. "Implemented" does not mean "tested". "Tested" does not mean "deployed".

| Phase | Scope | Status |
|---|---|---|
| 0 | Investigation/baseline/contract/risk/plan | **Complete** |
| 1 | Rust scaffold: toolchain, Cargo, config, state, error, logging, health, CORS/timeouts/body limits/headers, graceful shutdown, SQLite pool bootstrap | Proposed |
| 2 | DB compatibility: schema inventory, fresh/existing paths, transactions, WAL/timeouts/FK decision, backup/restore rehearsal, integrity cleanup plan | Not started |
| 3 | Auth/authorization: separate extractors, claims/revocation, password verification, profile/avatar/password/delete | Not started |
| 4 | Quiz engine: pack/check/offline-pack/submit/leaderboard/progress/schools; seen/recycle; daily | Not started |
| 5 | Scoring/XP/mastery/periods: exact parity, rounding, challenge distinction | Not started |
| 6 | Challenge plus WebSocket: create/questions/submit/compare, one-submission race, display-only relay | Not started |
| 7 | Offline practice: endpoint parity/no side effects/daily guard/frontend cached flow | Not started |
| 8 | Curriculum: manifest/topics from active questions, path resolution | Not started |
| 9 | Admin: full matrix, audit, settings, cleanup cascade, CSV injection guard | Not started |
| 10 | Security: rate limits, proxy trust, headers/CSP, secrets/redaction, dependency audit, abuse controls | Not started |
| 11 | Frontend/Android compatibility: contract/headers/status/CSV/WS/SPA; no UI redesign | Not started |
| 12 | Regression/differential testing: Python vs Rust, existing suites, CI gates | Not started |
| 13 | Performance: startup/memory/latency/throughput/p99/SQLite write contention vs Python | Not started |
| 14 | Docker/Fly: multi-stage release image, non-root, assets/media/manifest, `/data`, port 8080, health, manual deploy | Not started |
| 15 | Production cutover/rollback: backup/restore, endpoint/security/performance gates, single writer, rollback conditions, owner approval | Not started |

---

## 13. Acceptance criteria by phase

1. Phase 0: this report, the tracker, the OpenAPI export, baseline test counts, integrity findings, and the owner decision log. Complete.
2. Phase 1: `cargo check` and `cargo test` green on the skeleton; `/health` returns the exact `{"status":"ok","service":"KwizBox"}`; config and environment validation; graceful shutdown; middleware tests; no behavior change.
3. Phase 2: a fresh database and a populated existing database both start; row counts and checksums match; backup restore is verified; no destructive DDL; transaction and rollback tests pass; the FK enforcement decision is recorded and, if enforcement is enabled, legacy rows are handled.
4. Phase 3: all 7 auth endpoints match parity; legacy bcrypt hashes verify; guest, registered, and admin flows work; wrong token types are rejected; inactive accounts are rejected; deletion cascades correctly with no orphaned periods.
5. Phase 4: pack, check, submit, leaderboard, progress, and schools match parity. Seen, recycle, and daily behavior is correct. `/pack` has no answer keys. Offline rules are isolated. Duplicate submissions are rejected or explicitly handled.
6. Phase 5: scoring, mastery, XP, and league parity within 0.0001 or integer exactness. Rounding fixtures cover ties. Challenge scoring is distinct. Timezone, ISO-week, and leap-year tests pass.
7. Phase 6: the challenge lifecycle and races pass, including one submission, 2-player completion, and expiry. WebSocket protocol, limits, and no-authoritative-writes tests pass.
8. Phase 7: the offline pack returns keys only there, has no side effects, returns 400 for daily, and the frontend offline flow is unchanged.
9. Phase 8: the manifest and topics match the active-question content in dev and in the container. The path works in Docker.
10. Phase 9: the permission matrix and audit rows pass. CSV columns and format are correct. A formula-injection test passes. The cleanup cascade works. No hash or secret leaks.
11. Phase 10: security tests pass for authz, injection, CSRF and cookie posture, CORS and WebSocket origins, body and timeouts, rate limits and 429, secrets redaction, and dependency audit.
12. Phase 11: the existing frontend and Android flows pass against Rust with minimal or no frontend changes. Headers, status, errors, CSV, WebSocket, and SPA parity hold.
13. Phase 12: the differential suite is green with documented intentional differences. Rust quality gates are green. CI runs them. Existing tests are not weakened.
14. Phase 13: measured results are reported. Rust meets the agreed thresholds or trade-offs are documented. There are no correctness or security regressions.
15. Phase 14: a production-like Docker run passes locally or in staging. The process runs as non-root. Assets, media, and the manifest are present. `/data`, 8080, and health are correct. The manual deploy is verified.
16. Phase 15: the owner approves the cutover. Backup, restore, and rollback are rehearsed. A single writer is confirmed. Monitoring and rollback conditions are defined. Python stays available until acceptance. Docs, status, and the changelog are updated. The owner signs off.

---

## Appendix A: Phase 0 evidence

Commands and results from the authoritative repo, on `main` at `95d1c32`, branch `feat/rust-backend-migration`:

- `backend/venv/bin/python -m pytest tests -q` → **12 passed, 0 failed** (with `JWT_SECRET` and a throwaway `ADMIN_PASSWORD`; `tests/conftest.py` uses a temp database).
- `frontend`: `node --test tests/offlinePractice.test.js` → **4 pass / 0 fail**.
- OpenAPI export → **49 paths / 36 schemas** (`/home/stephen/kwizbox_phase0/main-openapi.json`).
- Database: 7,922 questions (7,827 mcq, 81 image, 14 true-false), 280 users (221 registered, 59 guests), admins IDs 2–5, 13 tables, `integrity_check=ok`, `foreign_keys=0`, `journal_mode=delete`, `busy_timeout=5000`, `foreign_key_check=2,101` (audit 2,093; admin_users 3; challenges 1; system_settings 2; leaderboard_periods 2).

Runtime probes against a copy of the database (`main-runtime.db`), with the server on `:8003`:

- Anonymous `POST /quiz/pack` → **200**, 3 questions (BUG-009 fixed).
- A guest answering 3 distinct questions correctly: total 3, score 67. The same 3 with the first duplicated: total 4, score 97. This reproduced duplicate inflation.
- `POST /quiz/offline-pack` → 200 with `answer_index` and `explanation`. Session, seen, and progress counts were unchanged. `daily:true` → **400**.
- `GET /quiz/leaderboard/schools` → **200** (a list).
- `POST /quiz/challenge/ABC123/join` → **405** (dead helper; the frontend uses GET questions).
- Delete a guest after submitting: user, sessions, and progress go to 0, leaving **2 `leaderboard_periods` orphans**.

Not run in Phase 0: the full Playwright and e2e suites, Docker and Fly deployment, load and benchmark tests, and Android. Those are Phase 12 through 15 items.

Artifacts: `/home/stephen/kwizbox_phase0/main-openapi.json`, `main-runtime.db` (probe copy), `probe_main.py`, `BASELINE.md` (old snapshot, superseded), and `schema.json` (old snapshot, superseded).

---

## Appendix B: Decisions required from the owner

1. Approve the Phase 1 scaffold, which changes no application behavior.
2. Duplicate submit policy: reject with 400, or dedupe and score the first occurrence. Recommend reject.
3. Deletion policy: delete `leaderboard_periods` (and any remaining orphan tables) in the same transaction. Approve the data cleanup rehearsal.
4. When to enable SQLite FK enforcement after cleaning sentinel and orphan rows.
5. Daily-pack strategy: port Python's exact RNG and order, or use a hash-based cutover with a freeze date for any live competition.
6. Admin logout and revocation: stateless 2-hour tokens, or a token-version and revocation list.
7. Remove the dead `/join` helper and any unused directive-only endpoints. Keep the active GET-based join flow.
8. Whether to clean the 280 dev users and test accounts before production. A backup and approval are required.
9. Confirm the Rust 1.100.1 pin and a SQLite-only runtime with no PostgreSQL.
10. Confirm the production database path and backup procedure (`/data/trivia.db` on Fly) and that the dev database is not the production artifact.