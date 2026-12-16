# Rust backend cutover and rollback runbook (owner-approved only)

> Decision 10: nothing is cut over to production without the owner's explicit approval. This runbook is the rehearsal plus execution plan. The rehearsal below ran on throwaway copies, not production.

## 1. Pre-cutover (owner gates)

1. Full serial suite green (`cargo test --no-fail-fast -- --test-threads=1`), clippy and fmt clean, and differential 13/13 (including `/quiz/pack`, `/quiz/submit`, `/admin/audit`, `/admin/export/users`).
2. Production backup: `sqlite3 /data/trivia.db ".backup '/data/trivia.db.bak_$(date +%s)'"`, and record the sha256. Stop writes and put the app in maintenance mode first.
3. The rehearsal result on a copy (§4) must match the production smoke. If it does not, stop and investigate.

## 2. Cutover (one step, owner-approved)

1. Deploy the Rust image or tag to Fly with `flyctl deploy -c fly-rust.toml` (same app, volume, port, and health contract; `/health` 200, internal_port 8080, volume `kwizbox_data` mounted at `/data`). Record the previous release and image (v2 / `kwizbox-gh:deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`) for rollback.
2. Smoke from outside: `/health`, `/curriculum/manifest`, `/admin/settings`, `/auth/me` (user), `/quiz/pack` plus `/quiz/submit` (grading), `/admin/export/users`.
3. If any smoke fails, go to §3 immediately. Do not "fix forward" on production.

## 3. Rollback

1. Stop the Rust machine and start the previous Python image or tag (same volume).
2. Restore the backup only if the new backend wrote data that Python cannot read or roll back: `sqlite3 /data/trivia.db ".restore '/data/trivia.db.bak_<stamp>'"`, after stopping the app. SQLite backup and restore is consistent when the system is quiescent.
3. Re-run the smoke from §2.2. If the new backend had accepted writes, reconcile the backup with the new data before restoring, or accept losing those writes if the backup is the approved point.
4. Record the incident: timestamp, what changed, what was restored, and who approved.

## 4. Rehearsal (copy-based, done 2026-12-11)

- Copy `deploy/trivia-seed.db` to `rehearsal.db`. Start Rust on 8097 with it. Smoke `/health`, `/curriculum/topics`, `/admin/settings`, `/quiz/pack`.
- Stop Rust. Restore the backup over the copy. Re-smoke `/health` and `/admin/settings`. Verify row counts (`questions`, `users`, `settings`) match.
- Result: rehearsal PASS. Backup and restore, plus the Rust smoke, both work on copies. Production was not touched. Log: `docs/04-development/benchmarks/rehearsal.log`.

### Production backup and copy-based rehearsal (2026-12-11)

- Back up `/data/trivia.db` to `/data/trivia.db.bak_20261211T180923Z` through the running app's SQLite online backup. The local copy sha256 is `decd4d4d980023fba4bbdf6f882a0b95263e04265112cb7cbdb73bc66872ac73`. `PRAGMA integrity_check` returns ok. Counts: 38 users, 7,890 questions, 28 quiz sessions, 1 admin.
- Rehearsal on the production copy: admin login (`Pblack`) → `/admin/settings` 200 → `/admin/export/users` 200 CSV. User register and login 200, then `/quiz/pack` 200 with 5 B7/Computing questions, then `/quiz/submit` 200 with 5/5 correct, score 96, accuracy 1.0. This was a rehearsal copy only. The production volume was not modified by the rehearsal.
- A production deploy of the Rust image is running (`flyctl deploy -c fly-rust.toml`). Public smoke is the remaining gate. If it fails, go to §3 with release v2 / `kwizbox-gh:deployment-01M7CT6JANFVJSKH6CZKGZ8PAG` as the rollback target.

### Production incident and v5 live (2026-12-11)

- v3 (`deployment-01M9K4Z859J3WTS3538BBV2DVK`) was live but `/curriculum/manifest` returned `{"subjects":[]}` while `/curriculum/topics` worked. The Rust image did not include `backend/curriculum/output/nacca_manifest.json`, so `manifest_path()` returned `None` and the empty-subjects branch ran. It was rolled back to the v2 Python image (v4) with the full registry reference (`registry.fly.io/kwizbox-gh:deployment-01M7...`). Python smoke passed: manifest 140,138/13, `/profile` 1,540, `/api/*` 404 JSON. Database counts (7,890 questions, 38 users, 28 sessions) matched the backup. No restore was needed.
- v5 (`deployment-01M9K5KFGCPNFP7RNEZSAGWZTD`) fixes the Dockerfile. It copies the manifest to `/app/backend/curriculum/output/` and sets `CURRICULUM_MANIFEST_PATH`. Public smoke: `/health` 200, manifest 140,138/13 subjects, `/curriculum/topics` 200, `/profile` and SPA asset 200, `/media/questions/body-organs.svg` 200, `/api/*` 404 JSON. User register, login, pack, and submit return 200 (4/5, 67 pts, accuracy 0.8). The test user was deleted (204). Production is live on Rust v5 for the user-facing flows.
- Admin password reset plus `/admin/settings`, `/admin/dashboard`, `/admin/export/users`, and `/admin/audit` verification: DONE on v5/v9. The Rust image has no `python3`, `sqlite3`, or maintenance binary, so the reset was done through a temporary Python v2 image (deploy, reset, redeploy v5). The admin smoke then passed: `/admin/token` 200, `/admin/settings` 200, `/admin/dashboard` 200, `/admin/export/users` 200 CSV, `/admin/audit` 200. The new password was reported to the owner and is deliberately not recorded in these docs or commits.

## 5. Decision gates

- Owner approval of this runbook and a rehearsal PASS (decision 10).
- The One-Machine/SQLite constraint stays. Do not scale to multiple Machines.