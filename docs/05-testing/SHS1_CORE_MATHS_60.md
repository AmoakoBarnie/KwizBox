# SHS 1 Core Mathematics: 60 original MCQs

Base: `ec78b550e88fe810bb65d86b704eadff2bcbe4da` (31 December 2026).
PR #143 established that 199 of 271 classic SHS 1 Maths items used the same equation pattern; it changed selection, not content. The pinned catalogue contains 5,669 total reviewed rows and 272 SHS 1 Mathematics rows (271 classic + one diagram). The proposed catalogue has 5,729 rows, 332 SHS 1 Mathematics rows (331 classic + one diagram) and 5,722 mapped rows. No existing question payload or mapping assignment changes.

| Curriculum sub-strand | Before | Added | After |
|---|---:|---:|---:|
| Real Number System | 9 | 8 | 17 |
| Proportional Reasoning | 0 | 16 | 16 |
| Applications of Expressions, Equations and Inequalities | 215 | 0 | 215 |
| Patterns and Relations | 5 | 9 | 14 |
| Spatial Sense | 19 | 5 | 24 |
| Measurement | 10 | 9 | 19 |
| Statistical Reasoning and Its Application in Real Life | 11 | 8 | 19 |
| Probability/Chance | 3 | 5 | 8 |
| Total | 272 | 60 | 332 |

There are 16 Easy, 36 Medium and 8 Hard items. Each option position is correct exactly 15 times. The 60 items target 29 standard/indicator combinations in the September 2023 [official NaCCA Mathematics curriculum](https://www.nacca.gov.gh/wp-content/uploads/2025/04/Mathematics-Curriculum.pdf) covering seven less-represented sub-strands. Existing paths are broad sub-strands; baseline indicator-level counts cannot be inferred exactly from those paths. Evidence includes indicator, printed pages and actual PDF anchor per question; the printed number is two less than the one-based PDF page. The Year One statistical-reasoning section has a printed identifier inconsistency at page 138; it is recorded rather than silently assigned to another year/strand.

## Reviews and duplicate scope

Two independent blind AI reviewers solved 60 initial items with separately scrambled choices, 27 revisions, and two final improvements to Q4 and Q44. Both independently selected the intended final answer on all 60. Two further blind reviewers solved all 60 again and agreed with every key. Eight ratings were recalibrated, six distractor sets were strengthened and independently rechecked by both reviewers, and Q4’s explanation was corrected to be independent of option order. No stems or correct options were changed in this revision. Difficulty is an editorial estimate rather than measured student performance. Q8 remains Medium; Q7’s source reference was refined previously. Q51 presents the coordinates of a line graph in text, so it assesses interpretation of the described data rather than visual reading. All items are text MCQs. No new diagram or protected source question is reproduced.

The local review screened 5,669 current catalogue records and 8,289 archive / pending / backup records (including 13 nonmatching catalogue stems in open PR #66; records overlap). PR #148 has no question files. The final screen found no exact or number-normalized stem matches. Character n-grams shortlist 3,947 unique mathematical/unclassified stems; a conceptual adjudication distinguishes skill and reasoning demanded by close candidates. Some foundations legitimately overlap across levels, but questions require distinct reasoning. For example, a prior area conversion calculation is distinguished from the new grid-based explanation of a squared conversion factor. Exact and purely renumbered templates are excluded. An authorized production database and private/unsubmitted drafts were unavailable, so production-only duplicates and ID collisions must be checked before release. This is alignment review, not formal NaCCA or teacher approval.

## Release safety and verification

- Append-only IDs -1146001 to -1146060, existing curriculum assignment intact; new Proportional Reasoning path only, with cited sources.
- Existing reviewed installer is explicit and idempotent (`ON CONFLICT(id) DO NOTHING`); do not run until release approved. Rehearsal uses a temporary database only; checks score/history/attempt/challenge snapshot equality and withdrawal persistence.
- Keep the 60 additions excluded from all named and Mixed Daily selections using `99991231` (a deliberately held eligibility date). Existing 3,390 dates and named launches remain unchanged. Set a real UTC eligibility date only on separate approval and after verifying the actual installation and current Daily schedule.
- Python tests: `python -m unittest scripts.tests.test_shs1_core_maths_60 scripts.tests.test_reviewed_topics scripts.tests.test_nacca_alignment scripts.tests.test_daily_catalogue_compatibility scripts.tests.test_shs1_accounting_12 scripts.tests.test_coverage_605 -v`. 18 focused tests, 4 selected release tests and 3 historical coverage regression tests passed in the locally reconstructed, file-hash-verified snapshot (25 total). The historical regression checks all prior frozen releases without modifying their evidence.
- The full repository Rust suite and browser tests are not run here: the available workspace has no Rust toolchain or complete checkout. The appended Rust hold test is included for CI.
- Full-bank audit cannot complete in the partial local snapshot because prior image assets are absent; the 60 new questions pass the repository structural audit. Run full CI before merging. Verify the live inventory and a current backup before any installation.

The owner approved publication and merge after passing checks. Production installation, deployment and Daily activation remain separate.

## Follow-up audit on 1 January 2027

The PR was rebased onto 4b9c20c. Two separately shuffled blind solves agreed with all keys. Two independent follow-up audits reviewed class, difficulty, correctness and curriculum fit. Q2 now gives the exact prime-factor condition for a terminating decimal. Q49 states that the school includes both day learners and boarders. Q60 specifies the necessary and sufficient operating condition and independence within each design. Both reviewers confirmed the clarifications. Options, correct keys, existing rows and Daily schedules are unchanged.

The evidence now points to the Pythagoras applications for Q37–38, area conversion for Q44, validation of survey methods for Q49, statistical inference for Q55 and the independence test for Q57. Notes preserve the source numbering issues on printed pages 99 and 138. Difficulty remains an estimate for SHS 1.
