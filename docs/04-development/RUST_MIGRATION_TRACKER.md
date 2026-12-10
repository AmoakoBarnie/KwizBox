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
| 1 | Rust infrastructure | **Tested** (scaffold) | `backend-rust/`: Axum/Tokio/SQLx 0.9.1, config, logging, CORS/timeouts/body limits/security headers, `/health` exact payload, `/ready` 503, graceful shutdown; 5 Rust tests, clippy -D warnings clean, release build/smoke OK, `cargo audit` clean | Phase 2 database compatibility |
| 2 | Database compatibility | Not started | 2,101 FK violations; FK off; journal=delete; busy_timeout=5000; integrity ok | Rehearse on copies; decide cleanup/enforcement |
| 3 | Authentication and authorization | Not started (Python fixes done) | Admin claim rejection and account-deletion cascade implemented in Python with regression tests; Rust extractors/parity not started | Rust auth parity |
| 4 | Quiz engine | Not started (Python fix done) | Duplicate-submit 400 guard implemented with tests; Rust quiz engine not started | Build golden fixtures / parity |
| 5 | Scoring, XP and mastery | Not started | `xp.py`/`scoring.py`/`mastery.py` inspected; rounding risk noted | Build golden fixtures |
| 6 | Challenges and WebSockets | Not started | Dead `submitScore` helper removed; `/join` was already a comment; relay parity not started | Implement relay parity |
| 7 | Offline practice | Not started | Endpoint/ADR/tests exist; probe confirms no side effects and daily 400 | Parity in Rust |
| 8 | Curriculum system | Not started | Manifest/topics inspected | Implement path/parity |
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
4. FK enforcement timing after cleaning sentinel/orphan rows. **Open** — Phase 2 rehearsal.
5. Daily-pack strategy: exact Python RNG port vs hash-based cutover with freeze date. **Open**
6. Admin logout/revocation: stateless vs token version. **Open**
7. ~~Remove dead `/join` helper; keep active GET-based flow.~~ Done: `api.js`
   `submitScore` removed; no active `/join` caller remains.
8. Cleanup/approval for 280 dev users before production. **Open**
9. Confirm Rust 1.100.1 and SQLite-only runtime (no PostgreSQL). **Confirmed**
   for Phase 1; production runtime still Python.
10. Confirm `/data/trivia.db` backup/rollback procedure for production. **Open**

## Blockers

None for Phase 0. Production cutover requires owner approval and a verified backup/rollback rehearsal.