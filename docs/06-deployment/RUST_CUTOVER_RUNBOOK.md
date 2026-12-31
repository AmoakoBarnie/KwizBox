# Rust release and rollback runbook

> **Historical release v12** shipped the 3D walk on December 14. See the
> [release record](RELEASE_2026-12-14_3D_WALK.md) for the exact production
> and previous images, volume snapshot and checks. V11 was its rollback target.

> **Previous release v11, deployed and verified on December 13.** All 11
> exact-source CI jobs, the real backup/restore gate, unchanged 14-table/54-object
> comparison, 15 public HTTP checks and the fresh live guest journey passed.
> See the [v11 release record](RELEASE_2026-12-13_CI_SECURITY.md). The earlier
> [v10 record](RELEASE_CHECKPOINT_2026-12-13.md) and December 11 sections below
> remain historical evidence; use the currently observed image for rollback.

## Release procedure

Use the [content and scheduling checklist](DEPLOYMENT_GUIDE.md#content-and-scheduling) for reviewed batches and Daily rotation. Prior image names and CI runs below are historical examples. Record fresh evidence for the target revision.

1. Confirm the authenticated Fly account can access **`kwizbox-gh`**. Record
   `flyctl status --app kwizbox-gh --json`,
   `flyctl image show --app kwizbox-gh --json` and
   `flyctl volumes list --app kwizbox-gh --json` privately. Match the existing
   single Machine and `kwizbox_data` volume mounted at `/data`. Do not substitute
   another similarly named app or create a fresh volume.
2. Use the exact source that passed the required CI checks and the
   **`backend-rust/Dockerfile`** selected by **`fly-rust.toml`**. The default
   `fly.toml` selects the historical Python backend and is incompatible with
   the new frontend's normal-attempt contract. Capture the currently deployed
   full image reference before changing anything; old image names below are
   historical. Prefer the exact verified image already in Fly's registry.
   Record both the tested OCI index and its selected platform manifest: Fly
   resolved v11 index `bea3e48f…` to its verified Linux/amd64 child `e1bea68f…`.
   When rebuilding, record the newly tested image identity separately.
3. The older runtime may not contain a maintenance helper. If needed, build
   `cargo build --locked --bin kwizbox-db-maintenance` from the tested source,
   preserve/hash the upload candidate and verify its architecture/shared-library
   requirements against the live Machine. Upload only that helper to a unique
   `/tmp` path with an authorized transfer method, explicitly selecting the
   observed Machine. SSH/SFTP was unavailable in the release workspace; bounded,
   checksummed transfer through Fly's documented HTTPS Machines exec API was
   used instead once normal access was permitted. Do not bypass a denied
   network policy. Verify the remote SHA-256 before executing the helper. Both
   the v10 and v11 runtimes include `/app/kwizbox-db-maintenance`.
4. Confirm `/data/trivia.db` is a nonempty existing database. Run the helper's
   `verify 'sqlite:////data/trivia.db?mode=ro'`, then
   `backup 'sqlite:////data/trivia.db?mode=ro' /data/<unique-predeploy-backup>.db`.
   The helper uses SQLite `VACUUM INTO`; it refuses an existing destination.
   Record the backup hash, download that completed snapshot outside the
   repository/build context and compare hashes. Do not download only the live
   `.db` file while WAL writes continue. `maintenance_mode` is not enforced by
   Rust gameplay and must not be treated as a write-stop guarantee.
   Verify a fresh backup through a distinct disposable copy: `VACUUM INTO`
   produces DELETE journal mode, while the helper requests WAL. Opening that
   fresh authoritative file with `mode=ro` can therefore fail. Allow WAL setup
   only on the verification copy and confirm the authoritative hash is unchanged.
5. Rehearse restoration locally into a new file and verify integrity, foreign
   keys, the complete schema and every original row. Compare the source schema with the
   [migration list](../02-architecture/DATABASE_SCHEMA.md). Current Rust startup
   verifies the legacy tables and adds the attempt and challenge version tables
   if missing. Account for those additions in the post-start comparison.
   Preserve the authoritative backup; the helper's restore opens its source
   with WAL configuration, so exercise it on a separate copy or use Python's
   SQLite backup API with the original opened read-only. A synthetic rehearsal
   is already recorded in TEST_RESULTS, but does not replace the real backup gate.
   The [local restore check](BACKUP_AND_RECOVERY.md#local-restore-check) automates
   the private comparison against a standalone snapshot.
6. Deploy the reviewed image using `flyctl deploy --app kwizbox-gh --config
   fly-rust.toml --image <full-reviewed-image-reference> --strategy immediate
   --ha=false --update-only`. Select the observed Machine where applicable.
   Keep one Machine and its existing volume. Do not put the SQLite migration in
   a release command on a temporary Machine; normal startup applies the additive
   migration when required on the mounted database. V11 changes no schema and
   adds no fresh-volume seed.
7. Verify the actual release/image and health, readiness, curriculum, built
   frontend assets/security headers, direct quiz/admin/Profile pages, public
   leaderboards and a minimal real quiz/login/logout journey. Check data
   preservation. V11 retains the attempt/session contracts; reload the frontend after finishing
   any current quiz. The earlier v10 compatibility transition required a fresh pack.
   Record actual outcomes in TEST_RESULTS, PROJECT_STATUS and the handoff before
   describing the repairs as deployed.

For v11, the captured preceding paired image is v10 manifest `9ef37444…`;
its full immutable reference is in the v11 record. If rollout fails, redeploy
the recorded preceding **paired frontend/backend
image** with the matching configuration, `--ha=false` and `--rollback`. The new
table is additive; a code rollback normally leaves it and later user writes in
place. Do not restore an older database merely because the table exists. A data
restore needs a separate, quiesced recovery operation and reconciliation of
post-backup writes.

## Question reports

Before releasing Phase 2.4, identify reviewers and verify the current Fly image, private backup and restore using the pre-upgrade schema. The current checkout’s restore script expects migration 0009. Test the upgrade on an isolated copy and repeat the restore check with the updated tools. Verify 26 application tables excluding SQLx metadata, preserved scores, empty new queue on first upgrade and unchanged reports on repeat startup.

Ship the web app and Rust service together. Confirm a test learner can report a completed item and a separate staff profile can review it. Verify a failed receipt can be retried and a stale decision rejected. Use synthetic accounts on a test copy. Preserve the added table and audit rows on rollback. Earlier clients cannot display the queue.

## Historical December 11 cutover record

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
