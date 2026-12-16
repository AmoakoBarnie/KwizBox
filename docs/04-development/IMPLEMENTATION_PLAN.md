# IMPLEMENTATION_PLAN.md

Part of `docs/04-development/`. The task breakdown for the current milestone. M1, the Postgres migration, is rejected. M2, hosting, completed on 2026-11-14. Next is M3, the Android APK rebuild. Milestone definitions and acceptance criteria are in `docs/01-project-planning/ROADMAP.md`.

## M0, Initialization, complete 2026-11-10

All tasks are delivered; see `PROJECT_STATUS.md`. The approval gate is closed.

## M1, SQLite to Postgres, rejected 2026-11-11

Kept here for history. The owner rejected the migration, and the app runs on SQLite. Do not execute these tasks unless the owner explicitly reopens M1.

| # | Task | Depends on | Done when |
|---|---|---|---|
| 1.1 | Owner provides a Supabase connection URI on port 5432 | Owner action | The URI is stored in `backend/.env` only |
| 1.2 | Back up `backend/trivia.db` with a copy and checksum, per `BACKUP_AND_RECOVERY.md` | — | A backup exists and its md5 is recorded |
| 1.3 | Run `backend/scripts/migrate_sqlite_to_pg.py "<uri>"` | 1.1, 1.2 | The script exits 0 |
| 1.4 | Verify row counts; all 13 tables must match | 1.3 | Counts are recorded in TEST_RESULTS |
| 1.5 | Start the API against Postgres on a temporary port (8002) with `DATABASE_URL` | 1.4 | `/health` returns OK |
| 1.6 | Run core-loop checks (`smoke-auth.mjs`, `route-smoke.mjs`, `e2e-guest.mjs`) against 8002 | 1.5 | Results are in TEST_RESULTS |
| 1.7 | Update the environment docs and add a DECISION_LOG entry marking ADR-004 executed | 1.6 | Docs are updated |
| 1.8 | Decide the SQLite fallback policy, keeping the file read-only as rollback | 1.6 | Documented in an ADR-004 addendum |

## M2, Backend deployment on Fly.io, complete 2026-11-14

| # | Task | Done when | Status |
|---|---|---|---|
| 2.1 | Set Fly secrets (`JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULLNAME`, `DATABASE_URL`) | The secrets exist only in Fly | Done |
| 2.2 | Deploy with `flyctl deploy --remote-only --ha=false`, manually, with no GitHub workflow | The deployment is green | Done |
| 2.3 | Verify public `/health` 200, security headers, and per-client rate limits | curl evidence in TEST_RESULTS | Done |
| 2.4 | Confirm the same-origin frontend, CSP allowing blob textures and fonts, and the curriculum manifest | Verified from the public URL | Done |
| 2.5 | Set the frontend environment: production web is same-origin with `VITE_API_URL` empty; the native build uses the public URL | Committed | Done |

## M3, Android APK rebuild, in progress

| # | Task | Done when |
|---|---|---|
| 3.1 | Rebuild with the public `VITE_API_URL` | The APK builds |
| 3.2 | Emulator sanity check on the Android 11 AVD in TCG mode: guest, quiz, submit | Recorded in TEST_RESULTS |
| 3.3 | Sign the release build and back up the keystore outside the repo | A signed artifact is archived |

## M4, Play Store submission, not started

| # | Task | Done when |
|---|---|---|
| 4.1 | Developer account and identity verification | An active account |
| 4.2 | Listing: screenshots (the existing slide PNGs can be sourced), description, and a privacy policy link | A complete listing |
| 4.3 | Upload a signed AAB or APK | Submitted for review |
| 4.4 | Record the review status | PROJECT_STATUS is updated |

## Standing rules

- One milestone at a time. No feature work from the "Later" queue during M1 through M4.
- Each completed task updates `PROJECT_STATUS.md` and, if code changed, the CHANGELOG and the relevant docs.
- Any surprise found mid-task becomes a BUG_TRACKER entry before work continues.