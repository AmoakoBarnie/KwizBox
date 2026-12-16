# ROADMAP.md

Part of `docs/01-project-planning/`. A milestone view with acceptance criteria.

The day-to-day board (Now, Next, Done, Later, Blocked) lives at the repo root in `roadmap.md`. Append-only history is in `project-log.md`.

## Milestone overview

| ID | Milestone | Status | Depends on |
|---|---|---|---|
| M0 | Professional initialization and governance | Done 2026-11-10 | — |
| M1 | SQLite to Postgres (Supabase) migration | Rejected by the owner on 2026-11-11 | — |
| M2 | Public backend deployment on Fly.io | Done 2026-11-14, at <https://kwizbox-gh.fly.dev> | — |
| M3 | Android APK rebuild against the public backend | In progress on the M3 branch | M2 |
| M4 | Play Store submission | Not started | M3, owner accounts |
| M5 | Post-release stabilization | Not started | M4 |

## M0, Initialization and governance, done 2026-11-10

Delivered: an authoritative repo at `/media/stephen/FILES/My Projects/KwizBox`; full history and branches; gitignored data copied and checksum-verified; and governance docs (AGENTS, STATUS, HANDOFF, CHANGELOG, CONTRIBUTING, the docs tree, ADRs, and traceability).

Acceptance: the owner approves the initialization report.

## M1, Database migration to Postgres, rejected 2026-11-11

The original plan was to move production off the SQLite file with zero data loss.

The steps were:

1. The owner provides a Supabase connection URI from Settings, Database, Connection string, URI, on port 5432 rather than 6543.
2. Back up `backend/trivia.db` using `BACKUP_AND_RECOVERY.md`.
3. Run `backend/scripts/migrate_sqlite_to_pg.py "<uri>"`. The script had been proven on 9,276 rows with three bug fixes for VARCHAR, booleans, and self-referencing foreign keys.
4. Verify that all 13 tables match their row counts between SQLite and Postgres.
5. Run the API against Postgres on a temporary port such as 8002 and exercise the core loop: guest, pack, submit, leaderboard.

The original acceptance criteria were identical row counts for all 13 tables, a passing `smoke-auth.mjs`, a `/health` response of `{"status":"ok","service":"kwizbox"}`, and a working rollback with the SQLite file untouched and a backup present.

The owner rejected the migration. The app stays on SQLite.

## M2, Backend deployment on Fly.io, done 2026-11-14

Completed work: created the app `kwizbox-gh` with a 1 GB volume in `jnb`; set `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULLNAME`, and `DATABASE_URL` as Fly secrets; deployed with `flyctl deploy --remote-only --ha=false`; installed a sanitized questions-only seed on first boot; and served the same-origin frontend from FastAPI.

Acceptance criteria met:

- `https://kwizbox-gh.fly.dev/health` returns 200 from the public internet.
- Rate limits and security headers were verified on the public URL, using the per-client `Fly-Client-IP`. `smoke-auth` passed 30 of 30.
- Secrets exist only in Fly secrets, with none in `fly.toml` or Git.

## M3, Android APK rebuild, in progress

The M3 branch carries the rebuild. Work includes pointing `VITE_API_URL` at the public backend, rebuilding debug and release variants, running an emulator sanity check on the Android 11 AVD in TCG mode, and signing the release build.

Acceptance criteria:

- Guest, quiz, and submit work in the rebuilt APK against the public backend.
- The release artifact is signed and archived, with the keystore backed up safely.

## M4, Play Store submission, not started

Tasks: a developer account ($25, with identity verification), listing assets (screenshots exist as slide PNGs in `~/Desktop/KwizBox`), a linked privacy policy, and upload of a signed AAB or APK.

Acceptance criteria:

- The listing is submitted and its review status is recorded in PROJECT_STATUS.
- Policy pages are reachable from both the listing and the app.

## M5, Post-release stabilization, not started

Remaining hardening from the REMEDIATION_PLAN P1 and P2 items, question bank growth through reviewed PRs, and backup automation for the production database. Then reopen the "Later" queue: offline packs, push, multi-language, and analytics, each through the scope-change rule.