# Phase 2.4 | Question reports and teacher review

31 December 2026 · [PR #144](https://github.com/AmoakoBarnie/KwizBox/pull/144) · [Independent audit](PHASE_2_AUDIT.md#4-question-reports-and-teacher-review) · [Design](../07-project-history/decisions/ADR-023-question-reports.md)

## Change and project status

Learners and online guests can report a question from their own completed Free Play or Daily result. Teachers with question access can check the issued material, record a decision and track a correction through retesting. The report omits the learner’s identity, answer, score and attempt ID. Repeating a report for the same reason and version leaves one case. Scores and the question bank stay unchanged.

The software addresses the reporting part of [BUG-070](BUG_TRACKER.md). The issue remains open for editorial review and production verification. This change makes no deployment or production data changes.

## Session handoff

- Assign teachers with the existing questions permission. Use a separate staff browser profile for **Admin → Question reports**. Learner cookies take precedence in the same browser. Follow the [review procedure](../APP_DOCUMENTATION.md#review-a-question-as-a-teacher) and keep corrections in separate reviewed changes. Staff confirm each retest and its PR number. KwizBox does not verify the PR.
- Follow the [release procedure](../06-deployment/RUST_CUTOVER_RUNBOOK.md#release-procedure) before rollout. Verify the running image, the live inventory, a private backup and its restore. Keep all learner data private.
- Check for both question reports (0009) and avatar styles (0010). Migration 0010 reached main first. A database can have version 10 without the report table. The combined schema has 27 application tables, excluding SQLx metadata.

## Release and rollback

Use the restore checker from the matching pre-upgrade release first. The new checker expects both question reports (0009) and avatar styles (0010). Test the upgrade on an isolated copy, even if 0010 is already installed. Startup applies missing tables without replaying the baseline.

Verify 27 application tables excluding SQLx metadata, unchanged scores and saved avatar choices, and an empty report queue when first added. Make a synthetic report and decision, restart and check that both the report and its audit entry remain intact. Repeat the restore check with the updated tools.

Ship the web app and Rust service together. Confirm a test learner can report a completed item and a separate staff profile can review it. Verify a failed receipt can be retried and a stale decision rejected. Use synthetic accounts on a test copy. Preserve the added table and audit rows on rollback. Earlier clients cannot display the queue.

## Integration with main at `53f9612`

The original [11 GitHub checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52910433888) passed on `40b83eb`. After integrating the avatar migration and the expanded catalogue, the following checks ran on a local subset of the updated files.

- `node --test frontend/tests/{calculations,classLevels,curriculum,interactiveAnswers,offlinePractice,practiceVisual,questionReports,quizRules}.test.js` passed 46 tests. `node --check frontend/tests/e2e-rust-gameplay.mjs` passed.
- `python3 -B -m unittest -q scripts.tests.test_verify_rust_image scripts.tests.test_verify_restore scripts.tests.test_nine_class_reconciliation` passed 20 tests. The regression starts with migration 0010 present and 0009 absent. It checks the saved avatar on upgrade and the review and audit entry after a repeat migration. The fresh database check rejects a missing version 9 or 10. `python3 -B scripts/build_reviewed_topics.py --check` passed.
- A disposable SQLite rehearsal applied the additive startup SQL to a 26-table fixture with an avatar and progress. It added one empty report table. A correction, retest and duplicate report left one case and two audit entries. Reapplying the migrations preserved every row. [Restore verification](../../scripts/verify_restore.py) matched all 27 tables, with 5,669 reviewed questions and 5,662 mapped to practice. Integrity, foreign keys and the unchanged source checksum passed. No production data or SQLx metadata was in this fixture.
- The [independent integration review](PHASE_2_AUDIT.md#4-question-reports-and-teacher-review) and [GitHub checks](https://github.com/AmoakoBarnie/KwizBox/pull/144/checks) cover the additional review and full build.

## Original branch checks

On the changes from [PR #144](https://github.com/AmoakoBarnie/KwizBox/pull/144) against `fea017d`, the following checks passed locally on a source subset.

- `node --test frontend/tests/{curriculum,offlinePractice,practiceVisual,quizRules,questionReports}.test.js` passed 35 tests. `node --check frontend/tests/e2e-rust-gameplay.mjs` passed. The synthetic learner and staff database setup ran successfully.
- `python3 -B -m unittest -q scripts.tests.test_verify_rust_image scripts.tests.test_verify_restore scripts.tests.test_nine_class_reconciliation` passed 18 tests. `python3 -B scripts/build_reviewed_topics.py --check` passed.
- A disposable Python SQLite restore included a review, an audit entry, synthetic progress and 5,561 reviewed records. All 26 application tables matched, 5,554 IDs mapped, integrity passed, the checksum stayed unchanged and foreign-key violations were zero. This fixture had no SQLx ledger.
- The [independent audit](PHASE_2_AUDIT.md) covers additional SQL concurrency and component checks. The initial Rust formatting check requested one test layout correction, which passed on rerun.

The [backend CI job](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52909541552/job/163803563764) on `913b477` passed Rust formatting, Clippy with warnings denied, all non-ignored tests under `cargo test --locked --all-targets --no-fail-fast` and the locked binary build. The [PR checks](https://github.com/AmoakoBarnie/KwizBox/pull/144/checks) record the integrated run. In `backend-rust`, use `cargo test --locked --test gameplay_integrity reports_use_completed_owned_questions` and `cargo test --locked --test schema`. With the debug server and frontend built, run `node tests/e2e-rust-gameplay.mjs` from `frontend`. It covers a lost receipt, retry, separate question-manager login, correction and retest, and an unchanged score. No live accounts or production data were used.
