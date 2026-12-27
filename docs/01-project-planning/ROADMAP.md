# ROADMAP.md

> Part of `docs/01-project-planning/`. Milestone view with acceptance criteria.
> The day-to-day board (Now/Next/Done/Later/Blocked) lived at the repo root in
> `roadmap.md`; that file was removed on 2026-11-11. Current status and pending
> decisions are in `PROJECT_STATUS.md`, and append-only history is in
> `project-log.md`.

## Milestone overview

| ID | Milestone | Status | Depends on |
|---|---|---|---|
| M0 | Professional initialization and governance | Done and approved 2026-11-10 | - |
| M1 | SQLite to Postgres (Supabase) migration | Rejected by owner 2026-11-11 | - |
| M2 | Backend public deployment (Fly.io) | Done 2026-11-14: https://kwizbox-gh.fly.dev | - |
| M3 | Android APK rebuild against public backend | Not started | M2 |
| M4 | Play Store submission | Not started | M3, owner accounts |
| M5 | Post-release stabilization | Not started | M4 |

Production moved to a Rust backend on 2026-12-11 (release v9). FastAPI stays in the repository for parity checks and rollback. That move does not change the milestones above.

## M0: Initialization and governance (2026-11-10)

Delivered: the authoritative repo at `/media/stephen/FILES/My Projects/KwizBox`; full history and branches; gitignored data copied and checksum-verified; governance docs (AGENTS, STATUS, HANDOFF, CHANGELOG, CONTRIBUTING, the docs tree, ADRs, and traceability). **Acceptance:** the owner approved the initialization report on 2026-11-10.

## M1: Database migration to Postgres (Supabase)

Goal: the production database comes off the SQLite file with zero data loss. The owner rejected this milestone on 2026-11-11, so the tasks and acceptance criteria below record what the migration would have involved.

Tasks:

1. The owner provides the Supabase connection URI (`Settings` > `Database` > `Connection string` > `URI`, port 5432, not 6543).
2. Back up `backend/trivia.db` (see BACKUP_AND_RECOVERY.md).
3. Run `backend/scripts/migrate_sqlite_to_pg.py "<uri>"` (the script was already proven on 9,276 rows with 3 bug fixes: VARCHAR, booleans, self-ref FK).
4. Verify **all 13 tables** match row counts between SQLite and Postgres.
5. Run the API against Postgres (temporary port, for example 8002) and exercise the core loop (guest, pack, submit, leaderboard).

Acceptance criteria:

- [ ] Row counts identical for all 13 tables (script output recorded).
- [ ] Smoke test (`smoke-auth.mjs`) passes against the Postgres-backed API.
- [ ] `/health` returns `{"status":"ok","service":"kwizbox"}`.
- [ ] Rollback possible: SQLite file untouched plus backup exists.

## M2: Backend deployment (Fly.io), done 2026-11-14

Tasks completed: created app `kwizbox-gh` plus a 1 GB volume in `jnb`; set `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULLNAME`, and `DATABASE_URL` as Fly secrets; deployed with `flyctl deploy --remote-only --ha=false`; installed a sanitized questions-only seed on first boot; serve the frontend same-origin from FastAPI.

Acceptance criteria:

- [x] `https://kwizbox-gh.fly.dev/health` returns 200 from the public internet.
- [x] Rate limits and security headers verified on the public URL (per-client `Fly-Client-IP`; smoke-auth 30/30).
- [x] Secrets only in Fly secrets, none in `fly.toml` or Git.

## M3: Android APK rebuild

Tasks: set `VITE_API_URL` to the public backend; rebuild debug and release builds; emulator sanity check (Android 11 AVD, TCG); sign the release build.

Acceptance criteria:

- [ ] Guest, quiz, and submit work in the rebuilt APK against the public backend.
- [ ] Release artifact signed and archived, with the keystore backed up safely.

## M4: Play Store submission

Tasks: developer account ($25, identity verification); listing assets (screenshots exist as `~/Desktop/KwizBox` slide PNGs); privacy policy linked; upload signed AAB/APK.

Acceptance criteria:

- [ ] Listing submitted and review status recorded in PROJECT_STATUS.
- [ ] Policy pages reachable from the listing and from the app.

## M5: Post-release stabilization

Hardening remainder (REMEDIATION_PLAN P1/P2), question bank growth through reviewed PRs, backup automation for the production database, then reopen the "Later" queue (push, multi-language, analytics). Each one goes through the scope-change rule.

Offline practice packs shipped first as a single saved pack, then grew into
the Offline Library: multiple subject packs (up to 36 questions each) saved
on the device with download progress, per-pack updates and removal, total
storage usage, per-pack revision history, low-data mode, and optional
Wi-Fi-only downloads. Offline results remain device-local and never affect
official scores.