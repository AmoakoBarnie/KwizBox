# Rust backend cutover & rollback runbook (owner-approved only)

> Decision 10: **nothing is cut over to production without the owner's
> explicit approval.** This runbook is the rehearsal + execution plan; the
> rehearsal below was run on throwaway copies, not production.

## 1. Pre-cutover (owner gates)

1. Full serial suite green (`cargo test --no-fail-fast -- --test-threads=1`),
   clippy/fmt clean, differential 13/13 (including `/quiz/pack`, `/quiz/submit`,
   `/admin/audit`, `/admin/export/users`).
2. Production backup: `sqlite3 /data/trivia.db ".backup '/data/trivia.db.bak_$(date +%s)'"`
   and record the sha256. **Stop writes / put the app in maintenance mode first.**
3. Rehearsal result on a copy (§4) must match the production smoke; if not,
   stop and investigate.

## 2. Cutover (one step, owner-approved)

1. Deploy the Rust image/tag to Fly with `flyctl deploy -c fly-rust.toml`
   (same app/volume/port/health contract; `/health` 200, internal_port 8080,
   volume `kwizbox_data` → `/data`). Record the previous release/image
   (v2 / `kwizbox-gh:deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`) for rollback.
2. Smoke from outside: `/health`, `/curriculum/manifest`, `/admin/settings`,
   `/auth/me` (user), `/quiz/pack` + `/quiz/submit` (grading), `/admin/export/users`.
3. If any smoke fails: go to §3 immediately; do not "fix forward" on production.

## 3. Rollback

1. Stop the Rust machine; start the previous Python image/tag (same volume).
2. Restore the backup only if the new backend wrote data that Python cannot
   read/roll back: `sqlite3 /data/trivia.db ".restore '/data/trivia.db.bak_<stamp>'"`
   (after stopping the app; SQLite backup/restore is consistent when quiescent).
3. Re-run the smoke from §2.2. If the new backend had accepted writes, reconcile
   the backup with the new data **before** restoring (or accept losing those
   writes if the backup is the approved point).
4. Record the incident: timestamp, what changed, what was restored, who approved.

## 4. Rehearsal (copy-based, done 2026-12-11)

- Copy `deploy/trivia-seed.db` → `rehearsal.db`; start Rust on 8097 with it;
  smoke `/health`, `/curriculum/topics`, `/admin/settings`, `/quiz/pack`.
- Stop Rust; restore the backup over the copy; re-smoke `/health` and
  `/admin/settings`; verify row counts (`questions`, `users`, `settings`) match.
- Result: **rehearsal PASS** — backup/restore and the Rust smoke both work on
  copies; production was not touched. Log: `docs/04-development/benchmarks/rehearsal.log`.

### Production backup + copy-based rehearsal (2026-12-11)

- Backup `/data/trivia.db` → `/data/trivia.db.bak_20261211T180923Z` via the
  running app's SQLite online backup; local copy sha256
  `decd4d4d980023fba4bbdf6f882a0b95263e04265112cb7cbdb73bc66872ac73`,
  `PRAGMA integrity_check` = ok, counts 38 users / 7,890 questions /
  28 quiz sessions / 1 admin.
- Rehearsal on the production copy: admin login (`Pblack`) → `/admin/settings`
  200 → `/admin/export/users` 200 CSV; user register/login 200 →
  `/quiz/pack` 200 (5 B7/Computing questions) → `/quiz/submit` 200 with
  5/5 correct, score 96, accuracy 1.0. Rehearsal copy only; production
  volume was not modified by the rehearsal.
- Production deploy of the Rust image is running (`flyctl deploy -c
  fly-rust.toml`); public smoke is the remaining gate. If it fails, go to
  §3 with release v2 / `kwizbox-gh:deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`
  as the rollback target.

### Production incident + v5 live (2026-12-11)

- v3 (`deployment-01M9K4Z859J3WTS3538BBV2DVK`) was live but
  `/curriculum/manifest` returned `{"subjects":[]}` while `/curriculum/topics`
  worked: the Rust image did not include `backend/curriculum/output/nacca_manifest.json`
  (`manifest_path()` returns `None` → the empty-subjects branch). Rolled back
  to the v2 Python image (v4) with the full registry reference
  (`registry.fly.io/kwizbox-gh:deployment-01M7...`); Python smoke passed
  (manifest 140,138/13, `/profile` 1,540, `/api/*` 404 JSON; DB counts
  7,890 questions / 38 users / 28 sessions matched the backup — no restore).
- v5 (`deployment-01M9K5KFGCPNFP7RNEZSAGWZTD`) fixes the Dockerfile: copies
  the manifest to `/app/backend/curriculum/output/` and sets
  `CURRICULUM_MANIFEST_PATH`. Public smoke: `/health` 200, manifest
  140,138/13 subjects, `/curriculum/topics` 200, `/profile`/SPA asset 200,
  `/media/questions/body-organs.svg` 200, `/api/*` 404 JSON; user
  register/login/pack/submit 200 (4/5, 67 pts, accuracy 0.8), test user
  deleted (204). Production is live on Rust v5 for the user-facing flows.
- Admin password reset + `/admin/settings`, `/admin/dashboard`,
  `/admin/export/users`, `/admin/audit` verification: DONE on v5/v9.
  The Rust image has no `python3`/`sqlite3`/maintenance binary, so the reset
  was done via a temporary Python v2 image (deploy → reset → redeploy v5),
  then the admin smoke passed: `/admin/token` 200, `/admin/settings` 200,
  `/admin/dashboard` 200, `/admin/export/users` 200 CSV, `/admin/audit` 200.
  The new password was reported to the owner and is deliberately **not**
  recorded in these docs/commits.

## 5. Decision gates

- Owner approval of this runbook + rehearsal PASS (decision 10).
- One-Machine/SQLite constraint stays: do not scale to multiple Machines.
