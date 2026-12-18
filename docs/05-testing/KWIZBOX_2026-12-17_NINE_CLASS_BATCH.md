# Nine-class question candidate, December 17, 2026

**Pending release.** PR #59 still governs the 2,322 verified live practice
questions. The next candidate contains 27 original questions: three each
for Basic 4 through Basic 9 and SHS 1 through SHS 3. It also restores three
genuine, same-grade archive repairs (two Computing and one Economics).
The 27 are new original questions, not former held rows counted as new.
All 2,322 incumbent catalogue entries are unchanged.

[Exact academic evidence](KWIZBOX_2026-12-17_NINE_CLASS_EVIDENCE.json)
records the Ghana NaCCA class indicators, worked keys, difficulty and
distinctness checks. Held and unadjudicated originals remain unserved.
Difficulty is editorial, not calibrated from student responses.

## Release requirements

- Verify current main, all required hosted checks, exact image and latest
  live Fly image. Preserve the current frontend, machine and volume.
- Refresh the new IDs' first Daily date if necessary so no same-day
  Daily pool changes. The incumbent date map is unchanged.
- Once the tested image is running, use its operator-only
  `kwizbox-db-maintenance install-reviewed-authored` command on the same
  volume. First check with the existing database URI and `?mode=ro`.
  Use batch `2026-12-17-nine-classes`. Require a plan of 27 rows.
- Apply once using the same URI ending in `?mode=rw`, with `--apply`
  and `--backup <new on-volume backup path>`. The command backs up and
  verifies first. It only inserts the compile-time vetted authored
  batch; an occupied ID or partial insert aborts. Do not replay an
  ambiguous apply until reconciling read-only state.
- The catalogue remains behind the existing reviewed-only SQLite view.
  New IDs live in a reserved negative range so normal positive SQLite
  ID allocation, admin withdrawals and existing score data are unaffected.
  The app does not auto-install or re-create withdrawn/deleted questions
  on restart.
- Verify service health, all 30 exact learner payloads via stateless
  practice, and deployed immutable image. Do not create a scored Daily
  or overwrite archive rows. If the insert fails, report verified content
  availability without assuming the authored set is live.
