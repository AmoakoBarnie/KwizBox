# Rust Phase 1 — SQLite schema and maintenance

## Scope

This adds the schema baseline and the operator tooling that must exist before
the Rust backend can be switched on with foreign-key enforcement:

- Fresh databases run `migrations/0001_initial_sqlite_schema.sql` (13 tables).
- Existing databases are baseline-verified by table/column inventory and are
  never re-migrated.
- `kwizbox-db-maintenance` reports, back up, dry-run, applies and verifies
  SQLite cleanup.
- `ENABLE_FOREIGN_KEYS=true` refuses to start while any foreign-key violation
  remains, so the enforcement switch cannot be flipped onto dirty data.

## Invariants

1. **Fresh only migrates.** `ensure_schema` creates the schema only when the
   `users` table is absent; a populated database takes the baseline path.
2. **Baseline is explicit.** `verify_schema` checks all 13 tables and the
   critical columns used by routes. A missing table/column is a startup error.
3. **FK enforcement is off in code** (`ENABLE_FOREIGN_KEYS=false` default), but
   the local `.env` sets it to `true` after the cleanup. The pre-cleanup
   `backend/trivia.db` had historical orphan rows; they were cleaned (backup
   preserved) and `verify` reports 0. The app logs the violation count and
   starts in permissive mode when the switch is false; with enforcement on, it
   exits before accepting traffic while any violation remains.
4. **Cleanup is narrow.** Safe operations are NULLing nullable
   `audit_logs.admin_id`, `system_settings.updated_by`,
   `admin_users.created_by`, `school_codes.created_by` and
   `quiz_sessions.challenge_code` values with no parent, and deleting orphan
   `challenges` with no `challenge_sessions`/`quiz_sessions` children plus
   orphan `leaderboard_periods`. Any non-null user/question/challenge child
   relationship blocks the entire apply.
5. **Backup first, transaction second.** `--apply` requires an existing backup
   (or creates one), verifies the backup integrity, applies all changes in one
   transaction, checks `pragma_foreign_key_check` before commit, and re-checks
   integrity/violations after commit.
6. **Idempotent.** A second apply with the same backup changes zero rows.

## Commands

```bash
cargo build --bin kwizbox-db-maintenance

kwizbox-db-maintenance init "$DATABASE_URL"          # new/empty file only
kwizbox-db-maintenance audit "$DATABASE_URL"
kwizbox-db-maintenance clean "$DATABASE_URL"          # dry run
kwizbox-db-maintenance backup "$DATABASE_URL" backup.db
kwizbox-db-maintenance restore <backup> <destination>
kwizbox-db-maintenance clean "$DATABASE_URL" --apply --backup backup.db
kwizbox-db-maintenance verify "$DATABASE_URL"
```

`init` reports `Fresh` on a new file and `Existing` on a populated one; it does
not rewrite data. `verify` exits non-zero when integrity is not `ok` or any
foreign-key violation remains.

## Rehearsal and applied cleanup

Before cleanup (3,301,376-byte backup created first):

- 2,099 foreign-key violations:
  - `audit_logs.admin_id` → 2,093
  - `system_settings.updated_by` → 2
  - `admin_users.created_by` → 3
  - 1 orphan `challenges` row with no sessions/quizzes
- No blocked non-null user/question/challenge rows, and no challenge children,
  so the plan was safe.

Plan: 2,099 safe rows (2,098 NULLs + 1 delete). After apply:

- `foreign_key_check`: 0 violations; `integrity_check`: ok
- Counts preserved: users 280, questions 7,922, quiz_sessions 217,
  subject_progress 27, topic_progress 71, leaderboard_periods 56,
  school_codes 7, user_question_seen 293, admin_users 4, audit_logs 2,093,
  system_settings 2, challenges 27 (only the orphan removed),
  challenge_sessions 38.
- A second apply is a zero-row no-op.

Application checks:

- Cleaned copy with FK off: `/health` 200 and `/ready` 200.
- Fresh database: schema created from migrations, `/health` 200, `/ready` 200.
- Pre-clean copy with `ENABLE_FOREIGN_KEYS=true`: process exits before serving
  with `2099 foreign-key violations`.

Applied to the real `backend/trivia.db`:

- Only challenge `UHAYGK` was removed (creator 2, no children); all other table
  counts are unchanged: 280 users, 7,922 questions, 217 quiz sessions, 2,093
  audit rows, 38 challenge sessions.
- The pre-clean backup at
  `backend/backups/trivia-20261210-pre-fk-cleanup.db` still has 2,099
  violations as the rollback point.
- Cleaned DB with FK off and FK on: `/health` 200 and `/ready` 200.

## Phase 2 — restore, rollback and enforcement gate

- `restore <backup> <destination>` verifies the backup (`integrity_check=ok`
  and the 13-table schema) before copying it to a destination that must not
  exist. It refuses an existing destination and a corrupt/missing backup.
- The transaction rollback test forces a statement failure after the first
  NULL update inside the cleanup transaction; the apply returns an error and
  the orphan reference remains unchanged, proving the transaction rolled back.
- Restore rehearsal on the authoritative backup:
  - Restore `backend/backups/trivia-20261210-pre-fk-cleanup.db` to a new path:
    integrity ok, 2,099 violations.
  - Back up that restored copy, apply cleanup: 2,093 audit NULLs + 2 settings
    NULLs + 3 admin NULLs + 1 orphan challenge delete = 2,099; verify 0.
  - Compare all 13 tables' counts and row hashes to the cleaned
    `backend/trivia.db`: 0 mismatches; the restored cleaned copy is identical.
  - Restore the post-clean backup: integrity ok, 0 violations; the app starts
    with FK enabled (`/health` 200, `/ready` 200).
  - The pre-clean backup still has 2,099 and the app refuses to start with FK
    enabled, so the rollback point is proven.
- Local `.env` now sets `ENABLE_FOREIGN_KEYS=true` against the cleaned
  `backend/trivia.db`; the app starts with `/health` 200 and `/ready` 200. The
  pre-clean backup remains the rollback point until a post-clean backup is
  promoted.

## Tests and gates

`cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and
`cargo test` pass. 16 Phase 1/2 tests pass (28 total with the Phase 3 auth slice):

- fresh schema (13 tables), existing baseline preservation, missing table,
  and FK enforcement on an existing file;
- backup creation, safe cleanup preserving valid rows, blocked orphan
  challenge refusal, backup requirement, idempotence, restore of a verified
  backup (including refusing an existing destination), and transaction
  rollback leaving the orphan unchanged after a forced statement failure;
- health/readiness/CORS/404 contracts.

The two CLI unit tests cover refusing the live database as its own backup and
accepting a distinct backup path.

## Rollout

1. Backup the production database.
2. Run `clean` (dry run) and review every count and blocked item.
3. Apply with the backup, then `verify` must report 0 violations.
4. Run staging smoke tests and keep the Python rollback path available.
5. The local `.env` now sets `ENABLE_FOREIGN_KEYS=true` after the clean verify;
   restart and monitor `/ready` and the logs for the refusal path. Production
   still requires an owner-approved backup/rollback rehearsal and 0 violations
   before flipping.

Status: cleanup is applied to `backend/trivia.db` with `verify` reporting 0;
the local `.env` runs with FK enabled and the app starts with `/health` and
`/ready` 200. The pre-clean backup still has 2,099 and refuses to start with
FK enabled. Restore and rollback are rehearsed; production cutover still needs
owner approval and the `/data/trivia.db` rollback rehearsal.