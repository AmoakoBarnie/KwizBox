# KwizBox Phase 1 audit

29 December 2026 · [Test results and individual review notes](TEST_RESULTS.md)

The first six pull requests merged separately after independent review and 11 successful GitHub checks each. The seventh adds repeatable checks on top of [49ba74f](https://github.com/AmoakoBarnie/KwizBox/commit/49ba74f47acd0c08cd4403780865835943960592), including [the 605-question expansion](COVERAGE_605.md). See the [final pull request](https://github.com/AmoakoBarnie/KwizBox/pulls?q=is%3Apr+head%3Afix%2Fphase1-catalogue-regressions) for its review and [GitHub checks](https://github.com/AmoakoBarnie/KwizBox/actions?query=branch%3Afix%2Fphase1-catalogue-regressions).

The independent checks were performed by separate AI reviewers using source review, fixtures and selected test reruns. The implementation and checks used a local browser and disposable data. No production deployment, database installation or external human sign-off is claimed.

## Findings and evidence

| Work | Independent review and resolution | GitHub evidence |
| --- | --- | --- |
| 1. Guest progress | Confirmed the server record, separate signup and local practice. Rechecked wording after the home layout changed, including 320px screens. | [#111](https://github.com/AmoakoBarnie/KwizBox/pull/111) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52354572320) |
| 2. Inventory and recovery | Retested the checker against changed progress, incomplete schemas, absent migrations and duplicate IDs. The rehearsal passed. Private Fly evidence remains open. | [#115](https://github.com/AmoakoBarnie/KwizBox/pull/115) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52356895747) |
| 3. Duel chat | Resolved guest cleanup, moderation controls and sender labels. Verified a pending report cannot move to a replacement player, including a reused ID. The first CI run timed out waiting for worker control. The unchanged rerun passed. | [#121](https://github.com/AmoakoBarnie/KwizBox/pull/121) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52480871045) |
| 4. Subject choices | Confirmed valid activity links survive and stale choices require a replacement. Mixed counts only standard subject pools. | [#122](https://github.com/AmoakoBarnie/KwizBox/pull/122) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52484330750) |
| 5. Offline Practice | Confirmed failed downloads preserve questions and history. Restoring images recovers play. The worker test now requires a controlled page before a cold restart. | [#123](https://github.com/AmoakoBarnie/KwizBox/pull/123) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52486343408) |
| 6. Daily and Perfect Run | Rechecked UTC release eligibility, complete passages, eligible recordings and shorter practice rounds. The 12/12 rule remains intact. | [#124](https://github.com/AmoakoBarnie/KwizBox/pull/124) · [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52489351250) |
| 7. Catalogue regression coverage | Compare the teaching map with selectable paths, validate actual packs and exercise Daily launches in the normal Rust suite. | [Pack tests](../../backend-rust/src/database/catalogue_tests.rs) · [Daily tests](../../backend-rust/src/routes/quiz/rotation/tests.rs) |

## Final rehearsal

The isolated database contained all 4,781 reviewed entries. The teaching map made 4,774 available across nine classes, 28 subjects and 123 class–subject combinations. Seven records remained outside the map. The counts below include broad selections, individual topics and subtopics. Each mode was checked separately, so the same subject can appear in several rows.

| Check | Result |
| --- | --- |
| Standard Offline Practice | 1,666 selections returned a pack |
| Low-data Offline Practice | 1,666 selections returned a text-only pack |
| Free Play including activities | 1,684 selections returned a pack |
| Daily | 4,224 cases across 132 groups and 32 dates, including nine Mixed groups. Of these, 3,871 returned 12 questions, 14 returned shorter rounds and 339 were still closed. |
| Recovery | Both restore checks matched all 26 tables, including migration metadata and synthetic progress. Integrity passed, foreign-key violations were zero and the snapshot checksum was unchanged. |

All 5,016 non-Daily selections returned the expected length up to 12, with distinct IDs and the requested scope. The suite checks all 58 distinct referenced image files. The independent reviewer also verified the 60 referenced audio files. Browser tests cover image decoding and recovery on a fixture. The Daily simulation had 76 named groups available on 29 December 2026. The 47 additional groups in the new expansion open on 1 January 2027 UTC in this fixture. This schedule assumes the rows are installed and active.

## Before a production release

- Confirm the deployed image, installed batches, active row counts, backup schedule and a current private restore. The public health and menu observations in [#115](https://github.com/AmoakoBarnie/KwizBox/pull/115) were made on 28 December before later catalogue changes. No private Fly snapshot was used.
- Coordinate the web and Rust rollout, including migration 0008, around the UTC boundary. Keep the [curriculum compatibility plan](../07-project-history/decisions/ADR-020-nacca-alignment.md) and [chat rollback precautions](../07-project-history/decisions/ADR-021-duel-controls.md).
- Assign a staff member to review reports. Every player uses preset replies. The family switch is reversible and browser-specific. Anyone using that browser can change it.
- The evidence covers the web app, local SQLite and GitHub CI. Physical Android devices and the production release need separate verification.

See the [test strategy](TEST_STRATEGY.md) for reproduction commands.
