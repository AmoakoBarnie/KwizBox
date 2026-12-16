# Rust backend cutover and rollback runbook (owner-approved only)

Decision 10: nothing is cut over to production without the owner's explicit approval. This runbook is the rehearsal and execution plan. The rehearsal below ran on throwaway copies, not production.

## 1. Pre-cutover gates (owner)

1. The full serial suite is green: `cargo test --no-fail-fast -- --test-threads=1`. Clippy and fmt are clean, and the differential suite is 13/13, including `/quiz/pack`, `/quiz/submit`, `/admin/audit`, and `/admin/export/users`.
2. Take a production backup: `sqlite3 /data/trivia.db ".backup '/data/trivia.db.bak_$(date +%s)'"`, and record the sha256. Stop writes or put the app in maintenance mode first.
3. The rehearsal result on a copy (section 4) must match the production smoke. If it does not, stop and investigate.

## 2. Cutover (one step, owner-approved)

1. Deploy the Rust image or tag to Fly with `flyctl deploy -c fly-rust.toml`. It uses the same app, volume, port, and health contract, with `/health` returning 200, `internal_port` 8080, and the volume `kwizbox_data` mounted at `/data`. Record the previous release and image (`v2`, `kwizbox-gh:deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`) for rollback.
2. Smoke from outside: `/health`, `/curriculum/manifest`, `/admin/settings`, `/auth/me` as a user, `/quiz/pack` and `/quiz/submit` for grading, and `/admin/export/users`.
3. If any smoke fails, go to section 3 immediately. Do not fix forward on production.

## 3. Rollback

1. Stop the Rust machine and start the previous Python image or tag on the same volume.
2. Restore the backup only if the new backend wrote data that Python cannot read or roll back: `sqlite3 /data/trivia.db ".restore '/data/trivia.db.bak_<stamp>'"`, after stopping the app. SQLite backup and restore is consistent when the app is quiescent.
3. Re-run the smoke from section 2.2. If the new backend had accepted writes, reconcile the backup with the new data before restoring, or accept losing those writes if the backup is the approved point.
4. Record the incident: timestamp, what changed, what was restored, and who approved it.

## 4. Rehearsal (copy-based, done 2026-12-11)

- Copy `deploy/trivia-seed.db` to `rehearsal.db`, start Rust on port 8097 with it, and smoke `/health`, `/curriculum/topics`, `/admin/settings`, and `/quiz/pack`.
- Stop Rust, restore the backup over the copy, re-smoke `/health` and `/admin/settings`, and verify row counts for `questions`, `users`, and `settings` match.
- Result: rehearsal PASS. Backup and restore both work, and the Rust smoke works on copies. Production was not touched. The log is at `docs/04-development/benchmarks/rehearsal.log`.

### Production backup and copy-based rehearsal (2026-12-11)

- Backed up `/data/trivia.db` to `/data/trivia.db.bak_20261211T180923Z` using the running app's SQLite online backup. The local copy has sha256 `decd4d4d980023fba4bbdf6f882a0b95263e04265112cb7cbdb73bc66872ac73`, passes `PRAGMA integrity_check`, and has 38 users, 7,890 questions, 28 quiz sessions, and 1 admin.
- Rehearsed on the production copy: admin login as `Pblack`, `/admin/settings` returned 200, `/admin/export/users` returned 200 as CSV, user register and login returned 200, `/quiz/pack` returned 200 with five B7/Computing questions, and `/quiz/submit` returned 200 with 5/5 correct, a score of 96, and accuracy 1.0. This was a rehearsal copy only; the production volume was not modified.

### Production incident and v5 live (2026-12-11)

- v3 (`deployment-01M9K4Z859J3WTS3538BBV2DVK`) was live, but `/curriculum/manifest` returned `{"subjects":[]}` while `/curriculum/topics` worked. The Rust image did not include `backend/curriculum/output/nacca_manifest.json`, so `manifest_path()` returned `None` and the empty-subjects branch ran. The app rolled back to the v2 Python image (v4) with the full registry reference (`registry.fly.io/kwizbox-gh:deployment-01M7...`). Python smoke passed: the manifest had 140,138 entries across 13 subjects, `/profile` returned 1,540, `/api/*` returned 404 JSON, and the database counts of 7,890 questions, 38 users, and 28 sessions matched the backup. No restore was needed.
- v5 (`deployment-01M9K5KFGCPNFP7RNEZSAGWZTD`) fixes the Dockerfile by copying the manifest to `/app/backend/curriculum/output/` and setting `CURRICULUM_MANIFEST_PATH`. Public smoke: `/health` 200, the manifest 140,138 entries across 13 subjects, `/curriculum/topics` 200, `/profile` and a SPA asset 200, `/media/questions/body-organs.svg` 200, and `/api/*` 404 JSON. User register, login, pack, and submit returned 200 (4/5, 67 points, accuracy 0.8), and the test user was deleted with 204. Production is live on Rust v5 for the user-facing flows.
- The admin password reset and verification of `/admin/settings`, `/admin/dashboard`, `/admin/export/users`, and `/admin/audit` are done on v5 and v9. The Rust image has no `python3`, `sqlite3`, or maintenance binary, so the reset ran through a temporary Python v2 image: deploy, reset, then redeploy v5. The admin smoke then passed: `/admin/token` 200, `/admin/settings` 200, `/admin/dashboard` 200, `/admin/export/users` 200 as CSV, and `/admin/audit` 200. The new password was reported to the owner and is deliberately not recorded in these docs or commits.

## 5. Decision gates

- The owner approved this runbook and the rehearsal PASS (decision 10).
- The one-Machine, SQLite constraint stays. Do not scale to multiple Machines.