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

1. Deploy the Rust image/tag to Fly (`fly deploy`), same volume/port/health
   contract (`/health` 200, internal_port 8080).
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

## 5. Decision gates

- Owner approval of this runbook + rehearsal PASS (decision 10).
- One-Machine/SQLite constraint stays: do not scale to multiple Machines.
