# KwizBox — Rust Backend Migration Tracker

Branch: `feat/rust-backend-migration`
Base: `95d1c32` (`main`, authoritative repo `/media/stephen/FILES/My Projects/KwizBox`)
Last updated: 2026-12-10

Statuses: Not started · Investigating · In progress · Implemented · Tested · Reviewed · Accepted · Blocked
"Implemented" does not mean "tested"; "tested" does not mean "production-deployed".

## Phases

| Phase | Name | Status | Evidence / note | Next |
|---|---|---|---|---|
| 0 | Investigation and baseline | **Tested** (investigation complete) | 19/19 backend tests pass (12 existing + 7 new regression guards); 4/4 offline unit tests; OpenAPI 49/36; integrity/FK findings; probes reproduced duplicate scoring, deletion orphans, offline side effects and anonymous pack | Phase 1 delivered; owner review |
| 1 | Rust infrastructure | **Tested** (scaffold) | `backend-rust/`: Axum/Tokio/SQLx 0.9.1, config, logging, CORS/timeouts/body limits/security headers, `/health` exact payload, `/ready` 503, graceful shutdown; 5 Phase 1 tests, clippy -D warnings clean, release build/smoke OK, `cargo audit` clean (31 total after the Phase 2 maintenance/restore and Phase 3 auth tests) | Phase 2 database compatibility |
| 2 | Database compatibility | **Tested** | backend/trivia.db 2,099 -> 0; runtime.db 3 -> 0; the frozen Android copy (outside the authoritative repo, owner-approved) 1 -> 0. Backups retained; restore/rollback tests pass; FK enabled in local `.env`; app starts on cleaned DBs (200/200) while the pre-clean backup refuses with 2,099; restored pre-clean -> clean == cleaned original across 13 tables; 31 Rust tests, clippy/fmt clean | Phase 3 auth parity |
| 3 | Authentication and authorization | **Tested** (core/profile/admin auth; rate limits/revocation) | JWT HS256 claims/extractors, bcrypt parity (Python hash verified), admin/user scoping, inactive-admin rejection, register/login/guest/admin login, `/auth/me`, avatar/password updates, admin list/create/status with audit writes, account-deletion cascade, invalid/expired rejection, per-IP rate limits (429), per-token logout revocation and account-epoch revocation on password/admin status; 13 auth integration + 2 unit tests; 31 total. Remaining: Phase 5 scoring/XP/mastery | Phase 4 quiz engine implemented; Phase 5 next |
| 4 | Quiz engine | **Tested** (pack/check/submit parity) | Rust `src/routes/quiz.rs` mirrors the Python oracle; live harness (`tests/common/parity_harness.rs`) drives every fixture scenario on a temp seeded DB; 8 live + 12 parity + 5 unit tests green, clippy/fmt clean. Fixed: QueryBuilder placeholders, microsecond seen timestamps for the LRU tie-break, id/created_at snapshot normalization | Daily hash cutover (decision 5); production cutover approval (decision 10) |
| 5 | Scoring, XP and mastery | **Tested** | Rust `scoring.rs`/`xp.rs`/`progress.rs` mirror `scoring.py`/`mastery.py`/`xp.py`/`progress.py`; golden fixtures generated from the Python oracle (378 scoring cases incl. 16.5/22.5/37.5 half-even ties, 100 mastery cases, 33 XP levels, 17 leagues, seeded progress DB); `/quiz/progress` and `/auth/me` (plus register/login/guest/avatar) expose the XP/league payload; 6 golden + 1 live parity test green, full suite 67 passed, clippy/fmt clean. Fixed: `round_to` double-rounding (0.00125 -> 0.0012 vs Python 0.0013) by formatting/parsing instead of scaling; `/auth/me` now builds progress like Python `to_public` | Production cutover approval (decision 10) |
| 6 | Challenges and WebSockets | Not started | Dead `submitScore` helper removed; `/join` was already a comment; relay parity not started | Implement relay parity |
| 7 | Offline practice | **Tested** | Rust `POST /quiz/offline-pack` mirrors the Python oracle: same pool/selection (seen-aware, least-recently-seen recycle), returns `OfflineQuestionOut` (question fields + `answer_index` + non-null `explanation`), writes no session/progress/seen rows, `daily: true` -> 400 with the exact Python detail, empty pool -> 404; oracle fixtures captured from Python (`tests/fixtures/quiz/offline_*.json` via `capture_offline_fixtures.py`) + live harness scenario (`scenario_offline_pack`) green. Fixed: none (endpoint matched the oracle field-for-field on the first run). | Per-route rate limit (Python 20/min) not implemented in Rust; production cutover approval (decision 10) |
| 8 | Curriculum system | **Tested** | Rust `/curriculum/manifest` + `/curriculum/topics` mirror the Python oracle (`backend/src/routes/curriculum.py`): the manifest artifact is served with the same missing (`{"subjects": []}`) / invalid (500 detail) branches; topics are grouped from active questions with the Python truthiness quirk (blank `subject`/`class_level` = no filter), NULL/empty sub-topics skipped, duplicates deduped, and topics with no sub-topic kept as `[]`. 13-case / 21-row fixture generated from Python (inactive-only subjects, empty topic, BINARY sub-topic ordering, URL-encoded subject) + 4 live tests (artifact parity, empty DB, missing/invalid manifest); Phase 1-5 targets green | Production manifest path for the Rust image (Phase 14) |
| 9 | Administrator system | Not started (CSV fix done) | Permission matrix/audit inspected; CSV formula injection mitigated with a regression test; Rust admin not started | Implement + security tests |
| 10 | Security engineering | Not started | Rate limits/proxy/headers in place; CSV/FK/authz gaps | Threat model + tests |
| 11 | Frontend compatibility | Not started | Cookie/Bearer contract mapped; Android not retested | Contract tests |
| 12 | Regression and differential testing | Not started | Existing suites green; Python-vs-Rust differential not run | Build differential harness |
| 13 | Performance benchmarking | Not started | Not measured | Benchmark vs Python |
| 14 | Docker and Fly.io preparation | Not started | Not run | Multi-stage image/staging |
| 15 | Production cutover and rollback | Not started | Not started | Owner-approved cutover only |

## Decisions needed

1. ~~Approve Phase 1.~~ **Approved** 2026-12-10; scaffold implemented and tested.
2. ~~Duplicate submit: reject vs dedupe.~~ **Reject with 400** implemented.
3. ~~Deletion cascade `leaderboard_periods` and remaining orphans.~~ Implemented
   in one transaction with challenge/school-code handling; regression test added.
4. FK enforcement timing after cleaning sentinel/orphan rows. **Approved** 2026-12-10: local `.env` sets `true` after cleanup; backend/trivia.db 2,099 -> 0, runtime.db 3 -> 0, frozen Android copy 1 -> 0 (owner-approved, outside the authoritative repo); app starts with FK true; pre-clean backup refuses with 2,099. Production still requires a verified backup/rollback rehearsal and 0 violations.
5. Daily-pack strategy: exact Python RNG port vs hash-based cutover with freeze date. **Open** — implemented as a SHA-256 UTC-date seed (`daily_pack_ids`), stable per day but with different order/selection than the Python `random` RNG (the manifest expects this); a freeze date/cutover is still needed.
6. Admin logout/revocation: implemented with a per-token `jti` revocation plus a per-account `ver` epoch in `system_settings` (`auth.rev.*`, `auth.epoch.user.*`/`auth.epoch.admin.*`); `/auth/logout` and `/admin/logout` revoke the current token (admin logout audits `admin.logout`), `PUT /auth/me/password` and `POST /admin/admins/{id}/status` bump the account epoch, and old tokens return 401 "Token has been revoked". Tokens issued before this slice have no `ver`/`jti` and remain valid at epoch 0 until the first bump. Rate limits are per-process fixed windows matching the Python slowapi limits; multi-worker deployments need a shared store. The Python `/admin/settings` GET still lists internal `auth.*` keys (non-secret; filter in the admin UI if desired). **Implemented; accepted.**
7. ~~Remove dead `/join` helper; keep active GET-based flow.~~ Done: `api.js`
   `submitScore` removed; no active `/join` caller remains.
8. Cleanup/approval for 280 dev users before production. **Open**
9. Confirm Rust 1.100.1 and SQLite-only runtime (no PostgreSQL). **Confirmed**
   for Phase 1; production runtime still Python.
10. Confirm `/data/trivia.db` backup/rollback procedure for production. **Partially verified** 2026-12-10: local restore/rollback rehearsal on copies (pre-clean -> restore -> clean == cleaned original across 13 tables; post-clean restore 0); production `/data/trivia.db` still needs owner-approved rehearsal.

## Blockers

None for Phase 0. Production cutover requires owner approval and a verified backup/rollback rehearsal.