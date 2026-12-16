# KwizBox, Rust Backend Migration: Phase 0 Investigation Report

| | |
|---|---|
| **Date** | 2026-12-10 |
| **Repository** | `/media/stephen/FILES/My Projects/KwizBox` (authoritative; see §0) |
| **Commit** | `95d1c32` — `docs(testing): record live admin UI re-verification` |
| **Branch** | `feat/rust-backend-migration` (created; working tree clean) |
| **Scope** | Phase 0 only: investigation, baseline, contract, risk, and plan. No Rust application code was written. |
| **Status** | Phase 0 complete. Phase 1, the Rust infrastructure, was proposed and awaited owner approval. |
| **Artifacts** | `docs/04-development/RUST_MIGRATION_INVESTIGATION.md` (this file), `docs/04-development/RUST_MIGRATION_TRACKER.md`, `/home/stephen/kwizbox_phase0/main-openapi.json`, `/home/stephen/kwizbox_phase0/main-runtime.db` (probe copy), `/home/stephen/kwizbox_phase0/probe_main.py` |

---

## 0. Repository correction (read first)

The directive's assumptions match GitHub `main`, not the frozen copy at `~/Desktop/KwizBoz Andriod`.

- The authoritative working copy is `/media/stephen/FILES/My Projects/KwizBox` (per `AGENTS.md`, ADR-002 repository location, ADR-003 GitHub canonical remote). It is clean on `main` at `95d1c32`.
- `~/Desktop/KwizBoz Andriod` is a **frozen pre-upgrade snapshot** (7,710 questions, no XP/leagues, no offline endpoint, no duel WebSocket, older governance files). `AGENTS.md` §9 says these historical copies must not be modified or republished. A local branch was created there during the first reconnaissance and has been removed; no source files were changed.
- A fresh clone at `/home/stephen/kwizbox_main` was used only for cross-checking and matches `95d1c32`.
- All probes below ran against **copies** of `backend/trivia.db`; the live development database and production volume were not modified.
- The directive's mention of `xp.py`, `middleware.py`, `duel.js`, `/quiz/offline-pack`, `/quiz/leaderboard/schools`, and `/ws/duel/{code}` is now accurate for `main`: those files/endpoints exist. Several findings in the earlier snapshot (anonymous `/quiz/pack` 401, missing XP/leagues, missing offline/duel) are already fixed.

---

## 1. Existing architecture

### 1.1 Clients and delivery

- **Web:** React 18.3 + Vite 5.4 + React Router 6, PWA plugin (service worker currently disabled), 3D mascot via three/react-three-fiber, Framer Motion.
- **Mobile:** Capacitor 6 Android (`com.kwizbox.app`), same web build.
- **Deployment:** multi-stage Docker build (Node builds `frontend/dist`, Python runtime serves API + SPA same-origin), Fly.io single Machine in `jnb`, 512 MB, persistent volume at `/data`, SQLite at `/data/trivia.db`, port 8080, `/health` check, manual `flyctl deploy`. No horizontal scaling while one volume/SQLite is used.
- **Dev:** backend `:8001`, Vite `:5173`/`:5174` via same-origin proxy; production same-origin.

### 1.2 Backend

FastAPI 0.115, Uvicorn, SQLAlchemy 2.0, Pydantic 2.9, python-jose (HS256), passlib 1.7.4 + bcrypt 4.0.1, slowapi 0.1.10. SQLite (3 available). User sessions are HttpOnly `kwizbox_access` cookies (Secure, SameSite=Strict, 30 days); admin sessions are Bearer tokens from `/admin/token` (2 h) stored in the admin UI's `localStorage`. Python 3.11/3.12 venv present.

Current backend modules (all inspected): `main.py`, `config.py`, `database.py`, `models.py`, `schemas.py`, `schemas_admin.py`, `auth.py`, `scoring.py`, `mastery.py`, `progress.py`, `periods.py`, `question_types.py`, `xp.py`, `middleware.py`, `rate_limit.py`, `seed_admin.py`, and routes `auth`, `quiz`, `admin`, `challenge`, `curriculum`, `duel`.

### 1.3 Current features that the directive calls for

- **XP levels and weekly leagues:** `backend/src/xp.py` — 10 levels (Spark 0 → Kwiz Master 4,500) and 5 leagues (Bronze 0 → Diamond 1,500), cumulative triangular thresholds.
- **Offline practice:** `POST /quiz/offline-pack` returns `answer_index` + `explanation` as an explicit ADR-0003 exception; creates no session/progress/seen rows; refuses `daily: true` with 400; 20/min. Frontend caches packs in IndexedDB/localStorage and grades locally.
- **Live duel:** `GET /ws/duel/{code}` display-only WebSocket relay (ADR-0002), 32-room cap, 4 KB messages, 24-char nickname, in-memory room, no scoring writes; scores still via challenge submit.
- **Proxy/rate-limit correctness:** `middleware.py` trusts validated `Fly-Client-IP`/`X-Forwarded-Proto`, fixing the shared-bucket issue behind Fly.
- **Frontend auth:** user calls rely on the HttpOnly cookie (`auth.jsx` keeps `token` null and calls `/auth/me`); admin calls use a Bearer token from `/admin/token` in `localStorage`.
- **Tests:** 12 backend tests pass (including offline and WebSocket), 4/4 offline unit tests pass; all named frontend e2e/unit files exist.

### 1.4 Governance/documentation

`AGENTS.md`, `PROJECT_STATUS.md`, `SESSION_HANDOFF.md`, `CHANGELOG.md`, `README.md`, `brain.md`, `project-log.md`, `Master P`, `docs/01`–`docs/07`, ADRs 0001–0006, and ADR-0002/0003 (duel/offline) are present in the authoritative copy. Naming collision: `docs/07/.../ADR-002-repository-location-ntfs.md` is not the duel ADR; the duel ADR is `docs/adr/0002-live-duel-relay.md`. Use the `docs/adr` numbers for runtime decisions.

---

## 2. Complete API endpoint inventory

OpenAPI export: **49 paths / 36 schemas** (includes `/health`, `/docs`, `/openapi.json`, `/redoc`, `/sw.js`, `/workbox-{version}`, `/manifest.webmanifest`, `/` SPA catch-all, plus the application routes). The functional API is 42 HTTP routes + 1 WebSocket.

### 2.1 Auth (`/auth`) — 7

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | `TokenResponse`-style cookie + `{detail:"ok", user}`; no JWT in body |
| POST | `/auth/login` | public | user login; **admin credentials also fall back to an admin token in the same cookie** (code inspection) |
| POST | `/auth/guest` | public | creates guest, cookie |
| GET | `/auth/me` | user (cookie/Bearer) | public user shape |
| PATCH | `/auth/me/avatar` | user | validated avatar fields |
| PUT | `/auth/me/password` | user | guests rejected |
| DELETE | `/auth/me` | user | 204; deletes related rows (see §6 orphan finding) |

### 2.2 Quiz (`/quiz`) — 7

| Method | Path | Auth | Rate | Notes |
|---|---|---|---|---|
| POST | `/quiz/check` | optional | 30/min | single-answer check; returns `correct_index`/explanation (answer key for that one question) |
| POST | `/quiz/pack` | optional | 120/min | array; logged-in responses carry `X-Session-Id`/`X-Question-Ids`; no answer keys |
| POST | `/quiz/offline-pack` | optional | 20/min | **includes** `answer_index`/`explanation`; no side effects; `daily:true` → 400 |
| POST | `/quiz/submit` | optional (user for progress) | 120/min | server grading, progress, XP/league/periods; **duplicate IDs currently inflate score** |
| GET | `/quiz/leaderboard` | public | — | global/daily/weekly/monthly/class/school filters |
| GET | `/quiz/progress` | user | — | overall/subjects/topics/mastery/XP/league/calendar |
| GET | `/quiz/leaderboard/schools` | public | — | school aggregation (list) |

### 2.3 Challenge (`/quiz/challenge`) — 4

| Method | Path | Auth | Rate | Notes |
|---|---|---|---|---|
| POST | `/quiz/challenge/create` | user | 15/min | 12 deterministic questions, 24 h, 6-char code |
| GET | `/quiz/challenge/{code}/questions` | optional | 15/min | binds player via `ChallengeSession`; public question shape |
| POST | `/quiz/challenge/{code}/submit` | user | 15/min | authoritative grading, one submission per player, completes at 2 players |
| GET | `/quiz/challenge/{code}/compare` | optional | 30/min | leaderboard/`my_rank` |

`POST /quiz/challenge/{code}/join` returns **405** (no route). `frontend/src/api.js` still defines a `join` helper, but `Challenge.jsx` now calls `GET /questions` directly, so the active flow works. The dead helper should be removed in a cleanup change.

### 2.4 Curriculum (`/curriculum`) — 2

`GET /curriculum/manifest`, `GET /curriculum/topics` — public; manifest served from `backend/curriculum/output/nacca_manifest.json` (container-relative).

### 2.5 Admin (`/admin`) — 22

All require an admin Bearer token and a role permission scope; mutations write audit rows.

`POST /token` (5/min), `POST /logout`, `GET /me`, `GET /admins`, `POST /admins` (10/min), `POST /admins/{id}/status` (10/min), `GET /dashboard`, `GET /users` (30/min), `GET /users/{id}`, `POST /users/{id}/status` (10/min), `GET /questions` (30/min), `POST /questions` (10/min), `PUT /questions/{id}` (10/min), `DELETE /questions/{id}` (10/min), `POST /questions/{id}/active` (10/min), `POST /school-codes` (10/min), `GET /school-codes`, `PATCH /school-codes/{id}` (10/min), `GET /leaderboard`, `GET /monitor`, `GET /settings`, `PUT /settings/{key}` (10/min), `GET /audit`, `GET /export/{users,leaderboard,game-history,questions}`, `DELETE /cleanup/guests` (10/min, dry-run by default).

Roles/permissions: `super_admin` {users, questions, schools, leaderboard, monitor, settings, export, audit}; `question_manager` {questions, leaderboard, monitor}; `school_manager` {schools, users, leaderboard, monitor}; `moderator` {users, leaderboard, monitor}.

### 2.6 WebSocket — 1

`GET /ws/duel/{code}` — display-only relay; `joined`, `presence`, `progress`, `finished`, `left`, `ping`/`pong`; no authoritative writes.

---

## 3. Database schema and integrity

- 13 application tables: `users`, `questions`, `quiz_sessions`, `subject_progress`, `topic_progress`, `leaderboard_periods`, `school_codes`, `user_question_seen`, `admin_users`, `audit_logs`, `system_settings`, `challenges`, `challenge_sessions`.
- Live dev DB: **7,922 questions** (7,827 `mcq`, 81 `image_mcq`, 14 `true_false`), **280 users** (221 registered, 59 guests; includes deployment/test accounts), 4–5 admins (IDs 2–5), 13 tables, `PRAGMA integrity_check` = `ok`.
- `true_false` stores True/False in `option_a`/`option_b` with empty C/D and `answer_index` 0/1; `image_mcq` uses four options plus `image_url`; `mcq` four options. This matches `question_types.py`.
- `users` includes historically ALTER-added columns (`avatar_*`, `last_ip`, `last_login`, `security_*`, `age`, `gender`); `quiz_sessions` includes `max_streak` and `challenge_code`. `database.py` runs idempotent ALTERs and inserts 3 demo typed questions at startup — the Rust bootstrap must not repeat those inserts.
- **Integrity:** `PRAGMA foreign_keys` is **0** (off), `journal_mode` is **delete** (no WAL), `busy_timeout` is **5000**, and `PRAGMA foreign_key_check` reports **2,101 violations**:
  - `audit_logs` 2,093 (historically `admin_id = 0`)
  - `admin_users` 3 (`created_by = 0`)
  - `challenges` 1 (`creator_id = 0`)
  - `system_settings` 2 (`updated_by = 0`)
  - `leaderboard_periods` 2 (orphaned rows)
  These are sentinel-zero/legacy rows. **Do not enable SQLite FK enforcement until they are cleaned or explicitly handled**, or legitimate writes will start failing. This is a Phase 2 acceptance gate, not a reason to change production data now.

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

The frontend is not being migrated. Any Rust response must preserve cookie/Bearer behavior, JSON keys, headers (`X-Session-Id`, `X-Question-Ids`), CSV downloads, WebSocket messages, and the SPA/static routing.

---

## 5. Business-logic inventory

### 5.1 Scoring (`scoring.py`, exact)

- Base: Easy 10, Medium 15, Hard 25.
- Speed bonus: up to 5; ratio = clamp((36 − seconds) / 24, 0, 1); bonus = Python `round(5 × ratio)` (banker's rounding).
- Streak multiplier: 1→1.0, 2→1.1, 3→1.25, 4→1.5, ≥5→2.0; applies to `(base + bonus)`.
- Per-question points = `round((base + bonus) × multiplier)` using Python `round` (ties-to-even).
- Wrong answers score 0 and reset the streak.

### 5.2 Mastery (`mastery.py`)

`confidence = min(attempts/10, 1.0)`; `mastery = accuracy × confidence`; 0 below 5 attempts; mastered when mastery ≥ 0.80 and attempts ≥ 5. Topic rows store `mastery_score` and `mastered`.

### 5.3 XP/leagues (`xp.py`)

Levels: cumulative thresholds 0, 100, 300, 600, 1,000, 1,500, 2,100, 2,800, 3,600, 4,500. Leagues by current-week points: 0/100/300/700/1,500. Progress payload includes level/league/next thresholds; submit returns XP/league/best-streak fields.

### 5. progress, periods, leaderboards

`progress.py` builds overall/subject/topic/mastery aggregates. `periods.py` uses ISO weeks (`YYYY-Www`) and `YYYY-MM`. `quiz.py` upserts weekly/monthly `LeaderboardPeriod` rows and computes leaderboards; `/leaderboard/schools` aggregates monthly points by `school_code`.

### 5.4 Challenge scoring

Uses difficulty base points only (10/15/25), **no** speed bonus or streak multiplier; server-authoritative; one submission per player via unique `(challenge_code, player_id)`; challenge completes when two distinct players have completed sessions. Duration is stored from challenge creation (existing quirk).

### 5.5 Offline grading (`offlinePractice.js`)

Mirrors base/speed/streak with JS `Math.round` and a streak map (1–4 plus ≥5→2); builds an `offline:true`, `session_id:0` result; no server writes.

### 5.6 Daily packs and seen questions

Daily uses `random.Random(YYYYMMDD)` seeded by UTC date, shuffled over the pool; registered users prefer unseen and recycle least-recently-seen; guests use plain random; offline reuses the same selection but with `daily=False` and refuses daily. `_mark_seen` is idempotent.

### 5.7 Rounding/language parity

Python `round` is ties-to-even; JS `Math.round` is ties-up for positive values; Rust `f64::round` is ties-away-from-zero. The Rust scorer must implement explicit ties-to-even (or integer arithmetic) and be proven against Python fixtures. Do not blindly use Rust `round()`.

---

## 6. Security findings and evidence

| # | Finding | Status | Evidence / impact | Proposed Rust treatment |
|---|---|---|---|---|
| 1 | Duplicate `question_ids` in `/quiz/submit` inflate score | **Reproduced** | 3 distinct correct = 67; same 3 + first duplicated = 97 with total 4. `set(qids) == {answer ids}` allows repeats; `total = len(answers)` | Reject duplicate IDs with 400 (or dedupe explicitly); add differential/security test. Owner approval needed because it changes accepted input |
| 2 | Account deletion leaves `leaderboard_periods` rows | **Reproduced** | Guest with a submitted quiz deleted: user/sessions/progress 0, `leaderboard_periods` left = 2 | Delete leaderboard periods (and any remaining orphans) in the same transaction; add integrity test |
| 3 | Admin JWT accepted by user extractor | **Latent / code-verified** | `get_current_user` loads `User` by `sub` and never rejects an `admin` claim. Current IDs do not collide (admins 2–5, users 9–288), so not currently exploitable; an isolated fixture with overlapping IDs returned a user for an admin token | Separate extractors: reject `admin` claim on user routes and non-admin claims on `/admin/*`; add tests |
| 4 | `/auth/login` admin fallback | Code inspection | Admin username/password also issues an admin token into the user cookie; `/admin/me` then succeeds. This is the documented fallback, but it blurs account types | Decide: keep for compatibility with explicit admin-type response, or remove and require `/admin/token`; document token/cookie semantics |
| 5 | `/quiz/challenge/{code}/join` 405 | Existing mismatch, frontend fixed | Backend has no POST /join; `api.js` helper remains unused; `Challenge.jsx` uses `GET /questions` | Do not add a duplicate route; remove the dead helper in cleanup; test the active flow |
| 6 | Anonymous `/quiz/pack` 401 | **Fixed on main** | `optional_user` returns `None` without a credential (BUG-009); probe returned 200 for an anonymous pack | Preserve `optional_user` semantics; do not reintroduce `Depends(get_token)` |
| 7 | Offline answer key | Intentional (ADR-0003) | `/quiz/offline-pack` returns keys; `/quiz/pack` does not; no side effects; daily 400 | Preserve the exception and its guard; never leak keys in `/quiz/pack` |
| 8 | FK enforcement off + 2,101 legacy violations | Reproduced | `PRAGMA foreign_keys=0`, violations in audit/admin/challenge/settings/leaderboard rows with sentinel 0 | Clean/handle orphans in a rehearsal copy, then decide enforcement; document why production was not changed |
| 9 | CSV formula injection | Code inspection | Admin CSV exports write raw nickname/field values via `csv.writer` with no leading-character guard | Prefix `= + - @` (and tab/CR) on export cells; add a test; preserve columns |
| 10 | Rate limiting / proxy | Implemented | slowapi per-route limits; `FlyClientIPMiddleware` uses validated Fly headers; 429 via slowapi handler | Port per-route limits (governor or equivalent), trust only the configured proxy chain, return API-shaped 429 |
| 11 | Cookie/CSRF | Implemented for users | `kwizbox_access` is HttpOnly/Secure/SameSite=Strict/path=/; admin uses Bearer. No CSRF token, but SameSite=Strict + same-origin reduces cross-site risk | Preserve flags; document CSRF posture; do not weaken SameSite |
| 12 | Test/deployment data in dev DB | Observed | 280 users include deployment/test accounts; production volume is separate | Before production cutover, decide cleanup/approval and use a fresh backup; never commit the DB |

Not reproduced/changed: no secret leakage found in the tracked tree; `.env`/`trivia.db` are gitignored. The old snapshot's documented test credentials are not present in the current docs per the 2026-11-13 changelog.

---

## 7. Existing bugs and documentation discrepancies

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

---

## 8. Proposed Rust architecture

Modular monolith, single binary, SQLite only, no new infrastructure. Suggested layout (adapt, do not create empty files):

```
backend-rust/
  Cargo.toml / Cargo.lock / rust-toolchain.toml
  src/{main.rs, lib.rs, app.rs, config.rs, state.rs, error.rs}
  database/{mod,connection,bootstrap,migrations}.rs
  models/ repositories/ routes/ services/ schemas/ middleware/ websocket/ utils/
  migrations/ tests/{contract,integration,fixtures}/ benches/
```

- **Routes** transport; **schemas** validation/serialization; **services** business rules; **repositories** SQL; **middleware** cross-cutting; **models** domain rows.
- **HTTP:** Axum 0.8 + Tokio; Tower/Tower-HTTP for CORS, timeout, body limits, security headers, tracing, compression where safe. Graceful shutdown; request timeouts; SPA/static serving with traversal protection; unknown API paths return JSON 404, not `index.html`.
- **DB:** SQLx + SQLite, pool sized conservatively (single writer), WAL + busy_timeout after integrity cleanup, foreign keys on only after orphan remediation; transactions for multi-row writes (submit, challenge submit, deletion, cleanup). Support the existing Python-style URL and `/data/trivia.db`; never run destructive DDL automatically; fresh DB and upgraded existing DB are separate tested paths.
- **Auth:** separate user/admin extractors; reject wrong account type; verify user/admin still exists and is active every request; preserve HS256 claims (`sub` string, `guest`, `admin`, `exp`) and cookie/Bearer precedence; 30-day user / 2 h admin tokens; document logout/revocation (stateless JWT; optional token version if approved). Hash passwords with a Rust bcrypt verifier compatible with `$2b$12$`; test Unicode/72-byte edge cases against synthetic Python hashes.
- **Quiz:** pack selection (seen/recycle, daily seed), no answer keys in `/pack`; `/offline-pack` with keys/no side effects/daily 400; submit validates IDs, rejects duplicates, grades server-side, updates progress/XP/leagues/periods in one transaction; deterministic daily selection via a documented cutover (see risks).
- **Scoring:** port exact formulas with explicit ties-to-even/integer arithmetic; unit tests against Python fixtures; separate challenge scoring (base only).
- **Challenge:** transactions/uniqueness for one submission per player; 2-player completion; server-authoritative grading; no client scores.
- **Duel:** Axum/Tokio WebSocket, display-only in-memory room, 32 cap, 4 KB cap, 24-char sanitized nickname, cookie identity, reconnect/late-join snapshots, empty-room cleanup; no DB/scoring writes. Single-process limitation is acceptable on one Fly Machine; no Redis without approval.
- **Admin:** permission guards, audit rows, CSV exports with formula-injection guard, inactive-admin rejection, no hash/secret exposure, dry-run cleanup with full cascade.
- **Offline:** optional auth for seen history only; no session/progress/seen/XP; daily 400; answer keys only on this route.
- **Cross-cutting:** governor-style per-route limits, trusted proxy headers, security headers/CSP appropriate to the built frontend, redacted logs, structured tracing, central error type producing `{"detail": ...}`.
- **Docs/ADR:** add the Rust ADR, API contract, migration plan/tracker, parity/benchmark/deploy/rollback docs required by the directive.

---

## 9. Dependency register (proposed; verify before locking)

| Crate | Purpose | Proposed | Verification |
|---|---|---|---|
| axum | HTTP/WebSocket | 0.8 | docs.rs/MSRV/advisories |
| tokio | Async runtime | 1.x | MSRV/features |
| tower, tower-http | middleware/CORS/static | 0.6 | compatibility |
| sqlx (sqlite, runtime-tokio) | DB access | 0.8 | `query!` offline/macros strategy |
| serde, serde_json | serialization | 1.x | — |
| validator | request validation | 0.18 | compatibility with axum extractor |
| jsonwebtoken | HS256 JWT | 9.x | claims/expiry |
| bcrypt | password verification | 0.15 | `$2b$`/72-byte/Unicode |
| chrono | dates/periods | 0.4 | ISO week/leap/timezone |
| rand | random packs | 0.9 | daily strategy |
| thiserror | typed errors | 2.x | — |
| tracing, tracing-subscriber | logging | 0.1/0.3 | redaction |
| utoipa (+ axum integration) | OpenAPI | 5.x | route coverage |
| csv | admin exports | 1.3 | formula guard |
| governor | rate limiting | 0.8 | proxy/429 |
| dotenvy | local config | 0.15 | secrets handling |

Toolchain: Rust **1.100.1** installed; pin in `rust-toolchain.toml`, commit `Cargo.lock`. No PostgreSQL runtime driver; the directive's "PostgreSQL via SQLx" is an assessment-only compatibility note, not a migration (owner rejected M1). Verify every crate's maintenance status/license/advisory before `cargo fetch`; run `cargo audit`/`cargo deny` in CI.

---

## 10. Risk assessment

| Risk | Impact | Mitigation / gate |
|---|---|---|
| Scoring/rounding/daily divergence | Wrong scores/leaderboards | Golden fixtures, ties-to-even, frozen clocks, differential tests, explicit daily cutover |
| SQLite write concurrency/locking | Failed submits/timeouts | Single writer, WAL, busy_timeout, pooled connections, concurrency tests; no horizontal scale |
| Legacy FK/orphan data | Writes fail after enforcement | Rehearse on copies, clean sentinel/orphan rows with approval, then enable constraints |
| Auth/claim confusion | Account escalation | Separate extractors/tests, active-user checks, documented cookie/Bearer semantics |
| Frontend contract drift | Broken UI/Android | Contract tests, headers/status/error shapes, browser/Capacitor checks |
| WebSocket single-process | Duels not shared across workers | Keep one Machine; document; no Redis without approval |
| Performance assumptions | Unnecessary risk | Measure Python vs Rust on identical DB/hardware; benchmark realistic ops |
| Deployment/rollback | Outage/data loss | Backup/restore rehearsal, single writer, rollback image, no blind restore over newer data |
| Test/production data mixing | Privacy/cleanup | Use copies; decide cleanup of 280 dev users; never commit DB/secrets |

---

## 11. Testing strategy

**Existing baseline (run now):**
- Backend: `12 passed` (`backend/tests`, including offline and WebSocket).
- Frontend offline unit: `4/4` pass (`node --test tests/offlinePractice.test.js`).
- OpenAPI: 49 paths / 36 schemas exported.
- Full browser/e2e, Docker, Fly, and benchmarks were not run in Phase 0; they belong to Phases 12–15 and need the deployed/stack environment.

**Planned:** unit (scoring/rounding/mastery/XP/leagues/validation/JWT/bcrypt/periods), integration (DB init/existing DB/quiz lifecycle/challenge/concurrency/deletion/rate limits), differential (Python vs Rust on identical fixtures; normalize tokens/timestamps/IDs; freeze clock/random), frontend regression (existing suites + Android), security (auth isolation, duplicates, orphans, injection, CSV, CORS/WS origins, rate limits), Rust gates (`fmt --check`, `check --locked --all-targets`, `clippy -- -D warnings`, `test --locked`, `build --release --locked`, `audit`), and performance measurement. Do not delete or weaken existing tests.

---

## 12. Implementation roadmap

Phase 0 is complete. Phases 1–15 are proposed; each requires a proposal/approval where it changes contracts or data, then small reviewable changes, tests, review, docs, and a status update. "Implemented" ≠ "tested" ≠ "deployed".

| Phase | Scope | Status |
|---|---|---|
| 0 | Investigation/baseline/contract/risk/plan | **Complete** |
| 1 | Rust scaffold: toolchain, Cargo, config, state, error, logging, health, CORS/timeouts/body limits/headers, graceful shutdown, SQLite pool bootstrap | Proposed |
| 2 | DB compatibility: schema inventory, fresh/existing paths, transactions, WAL/timeouts/FK decision, backup/restore rehearsal, integrity cleanup plan | Not started |
| 3 | Auth/authorization: cookie/Bearer, separate extractors, claims/revocation, password verification, profile/avatar/password/delete | Not started |
| 4 | Quiz engine: pack/check/offline-pack/submit/leaderboard/progress/schools; seen/recycle; daily | Not started |
| 5 | Scoring/XP/mastery/periods: exact parity, rounding, challenge distinction | Not started |
| 6 | Challenge + WebSocket: create/questions/submit/compare, one-submission race, display-only relay | Not started |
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

1. **Phase 0:** this report, tracker, OpenAPI export, baseline test counts, integrity findings, owner decision log. ✅
2. **Phase 1:** `cargo check/test` green on skeleton; `/health` returns the exact `{"status":"ok","service":"KwizBox"}`; config/env validation; graceful shutdown; middleware tests; no behavior change.
3. **Phase 2:** fresh DB and populated existing DB both start; row counts/checksums match; backup restore verified; no destructive DDL; transactions/rollback tests; FK enforcement decision recorded and, if enabled, legacy rows handled.
4. **Phase 3:** all 7 auth endpoints parity; legacy bcrypt hashes verify; guest/registered/admin flows; wrong-token-type rejection; inactive accounts rejected; deletion cascades correctly (no orphan periods).
5. **Phase 4:** pack/check/submit/leaderboard/progress/schools parity; seen/recycle/daily behavior; no answer keys in `/pack`; offline rules isolated; duplicate submissions rejected or explicitly handled.
6. **Phase 5:** scoring/mastery/XP/league parity within 0.0001/integer exactness; rounding fixtures incl. ties; challenge scoring distinct; timezone/ISO-week/leap-year tests.
7. **Phase 6:** challenge lifecycle/races pass (one submission, 2-player completion, expiry); WebSocket protocol/limits/no-authoritative-writes tests.
8. **Phase 7:** offline pack returns keys only there; no side effects; daily 400; frontend offline flow unchanged.
9. **Phase 8:** manifest/topics match active-question content in dev/container; path works in Docker.
10. **Phase 9:** permission matrix, audit rows, CSV columns/format, formula-injection test, cleanup cascade, no hash/secret leakage.
11. **Phase 10:** security tests pass (authz, injection, CSRF/cookie posture, CORS/WS origins, body/timeouts, rate limits/429, secrets redaction, dependency audit).
12. **Phase 11:** existing frontend and Android flows pass against Rust with minimal/no frontend changes; headers/status/error/CSV/WS/SPA parity.
13. **Phase 12:** differential suite green with documented intentional differences; Rust quality gates green; CI runs them; existing tests not weakened.
14. **Phase 13:** measured results reported; Rust meets agreed thresholds or trade-offs documented; no correctness/security regressions.
15. **Phase 14:** production-like Docker run locally/staging; non-root; assets/media/manifest present; `/data`/8080/health correct; manual deploy verified.
16. **Phase 15:** owner-approved cutover; backup/restore and rollback rehearsed; single writer; monitoring/rollback conditions; Python retained until acceptance; docs/status/changelog updated; owner sign-off.

---

## Appendix A — Phase 0 evidence

Commands/results (authoritative repo, `main` `95d1c32`, branch `feat/rust-backend-migration`):

- `backend/venv/bin/python -m pytest tests -q` → **12 passed, 0 failed** (with `JWT_SECRET`/throwaway `ADMIN_PASSWORD`; `tests/conftest.py` uses a temp DB).
- `frontend`: `node --test tests/offlinePractice.test.js` → **4 pass / 0 fail**.
- OpenAPI export → **49 paths / 36 schemas** (`/home/stephen/kwizbox_phase0/main-openapi.json`).
- DB: 7,922 questions (7,827 mcq / 81 image / 14 true-false), 280 users (221 registered / 59 guests), admins IDs 2–5, 13 tables, `integrity_check=ok`, `foreign_keys=0`, `journal_mode=delete`, `busy_timeout=5000`, `foreign_key_check=2,101` (audit 2,093; admin_users 3; challenges 1; system_settings 2; leaderboard_periods 2).
- Runtime probes against a **copy** of the DB (`main-runtime.db`), server on `:8003`:
  - Anonymous `POST /quiz/pack` → **200**, 3 questions (BUG-009 fixed).
  - Guest 3 correct distinct: total 3, score 67; same 3 with first duplicated: total 4, score 97 → **duplicate inflation reproduced**.
  - `POST /quiz/offline-pack` → 200 with `answer_index`/`explanation`; session/seen/progress counts **unchanged**; `daily:true` → **400**.
  - `GET /quiz/leaderboard/schools` → **200** (list).
  - `POST /quiz/challenge/ABC123/join` → **405** (dead helper; frontend uses GET questions).
  - Delete a guest after submitting → user/sessions/progress 0, **2 `leaderboard_periods` orphaned**.
- Not run in Phase 0: full Playwright/e2e suites, Docker/Fly deployment, load/benchmark, Android. These are Phase 12–15 items.

Artifacts: `/home/stephen/kwizbox_phase0/main-openapi.json`, `main-runtime.db` (probe copy), `probe_main.py`, `BASELINE.md` (old snapshot, superseded), `schema.json` (old snapshot, superseded).

## Appendix B — Decisions required from the owner

1. Approve Phase 1 scaffold (no application behavior changes).
2. Duplicate submit policy: reject with 400, or dedupe/score first occurrence (recommend reject).
3. Deletion policy: delete `leaderboard_periods` (and any remaining orphan tables) in the same transaction; approve the data cleanup rehearsal.
4. When to enable SQLite FK enforcement after cleaning sentinel/orphan rows.
5. Daily-pack strategy: port Python's exact RNG/order, or a hash-based cutover with a freeze date for any live competition.
6. Admin logout/revocation: stateless 2 h tokens vs a token-version/revocation list.
7. Remove the dead `/join` helper and any unused directive-only endpoints; keep the active GET-based join flow.
8. Whether to clean the 280 dev users/test accounts before production (backup + approval required).
9. Confirm Rust 1.100.1 pin and SQLite-only runtime (no PostgreSQL).
10. Confirm the production DB path/backup procedure (`/data/trivia.db` on Fly) and that the dev DB is not the production artifact.