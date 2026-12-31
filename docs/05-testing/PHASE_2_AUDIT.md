# Phase 2 educational quality audit

## 1. Two full rounds after the curriculum remap

On 29 December 2026, [the baseline](https://github.com/AmoakoBarnie/KwizBox/commit/7809032e265d0edcb8af16e97a066462685b78f9) already included the [two batches in #110](https://github.com/AmoakoBarnie/KwizBox/pull/110). We checked both against the current teaching map. No question was reinserted.

| Group | New items checked blind | Keys matched | Classic pool after later additions and transfers |
| --- | ---: | ---: | ---: |
| BS4 French | 12 | 12 | 24 |
| BS4 History | 12 | 12 | 24 |
| BS4 Physical Education | 12 | 12 | 25 |
| BS5 French | 12 | 12 | 25 |
| BS5 Physical Education | 12 | 12 | 25 |
| BS6 Physical Education | 12 | 12 | 25 |
| SHS 1 Computing | 57 | 57 | 73 |
| SHS 1 Elective Mathematics | 81 | 81 | 96 |

Three independent AI reviewers recorded their answers before comparing with the keys. Each checked explanations, placement and evidence for one group of items. They found no blocking errors. See the [primary](PRIMARY_72.json) and [SHS](SHS1_138.json) item records. Teacher review and formal approval remain open. The six primary groups have 12 single-question subtopics in the current map. The earlier finding of zero referred to the original assignments.

Of 4,857 reviewed records, 4,850 were mapped and 4,040 were classic questions. Counting every format gives 70 of 123 class–subject combinations at or above 24. Counting only classic questions gives 64. The other 59 need 627 additional classic questions to reach 24 each. A passage, recording or calculation activity cannot fill a gap in a classic round.

Run `cargo test --locked --lib every_two_round -- --nocapture` in `backend-rust`. The test loads a temporary installation, requests 12 questions from each eligible pool and excludes those IDs in a second request. It exercises Free Play and Offline Practice separately. The test protects the eight groups above from dropping below 24. An independent SQLite rehearsal confirmed the 64 pairs and showed that withdrawing one BS4 French item reduces its pool to 23.

This measures capacity with explicit exclusions and all mapped rows active. It does not promise every pair of downloads will differ, or establish which questions are active on Fly. Check the installed IDs, backups, private restore and scheduled Daily dates before any production action. [Test record](TEST_RESULTS.md) · [Production checks](PHASE_1_AUDIT.md#outstanding-production-evidence)

## 2. Resolving the nine-class draft

[Draft #66](https://github.com/AmoakoBarnie/KwizBox/pull/66) is superseded by [#67](https://github.com/AmoakoBarnie/KwizBox/pull/67). Keep #67 and skip the old installer. The [108 decisions](PR66.csv) trace each proposal to the [original upload review](KWIZBOX_UPLOAD_108_REVIEW_EVIDENCE.json) by class and source ordinal. IDs in the draft are alternative identities for the same upload. Do not remap learner history to them.

For each [draft record](https://github.com/AmoakoBarnie/KwizBox/blob/0514ee6eb942d5fb36d55cb3dbe3ba2b093999b8/backend-rust/src/reviewed_questions.json), we checked its stored SHA-256 using UTF-8 JSON with sorted keys, ordinary Python separators and unescaped Unicode. We matched the retained payloads to their evidence the same way. An independent AI reviewer reproduced the comparison.

- 88 proposals have the same question, four choices, key, explanation and difficulty. Another 18 received revisions in #67. Of the 106 retained questions, 95 have identical stems. Comparing prompts alone misses 11 revisions and seven changes with identical stems.
- Keep −1000112, which fixes the garbled trolley question. Keep −1000155, which asks for a conditional probability. Of 45 pairs, 30 contain a prefect and six contain two. The answer is 6/30 or 1/5. The draft asks for 6/45 or 2/15 without that condition. Question −1132935 already practises this latter calculation with tokens.
- The upload review recorded two overlapping exclusions. Our assessment keeps BS5 Computing item 11 (−1100022) on hold because 36948898 already tests spreadsheet addresses and −1132911 includes B1 to B2. BS6 Science item 5 (−1100028) overlaps 36948916 on levers and −1132735 on fulcrums. These are skill overlaps. The exact settings differ.
- The [quiz badge](../../frontend/src/quizRules.js) already withholds detailed labels until feedback. Keep the current component and test. Replacing them with the draft would lose newer class-aware labels.

The [regression](../../scripts/tests/test_nine_class_reconciliation.py) checks every retained payload, teaching scope and held source slot. It rejects the 108 draft IDs in the bank and Daily schedule. No content, scoring, history or production data changed.

## 3. SHS 1 Mathematics practice

Of the original 271 SHS 1 Mathematics questions, 199 vary only the numbers in one equation. Removing them would shrink the bank and disturb issued attempts. Instead, [the chooser](../04-development/ADAPTIVE_PRACTICE.md#variety-in-shs-1-mathematics) keeps them for focused practice and prefers other tasks in broad rounds. After an incorrect attempt, learners can see what their own value produces alongside the original explanation.

An independent review caught an early version that could repeat old questions ahead of fresh drills. We corrected the order. A second independent AI review tested the revised chooser in 80,512 combinations covering pack length, uniqueness and preference for fresh material. All passed. Across all 24 permutations of every drill, 14,328 incorrect choices gave the expected arithmetic and direction and all 4,776 correct choices suppressed the hint. The rule can defer a third due drill or allow more drills when fresh alternatives run short. No answer keys, past grades or Daily selections change.

## 4. Question reports and teacher review

31 December 2026 · [PR #144](https://github.com/AmoakoBarnie/KwizBox/pull/144) · [Design](../07-project-history/decisions/ADR-023-question-reports.md) · [Test record and handoff](PHASE_2_4_CHECKS.md)

A separate AI reviewer inspected the migration, [Rust handlers](../../backend-rust/src/routes/quiz/reports.rs), learner control, [staff inbox](../../frontend/src/components/QuestionInbox.jsx) and tests before merge. The review used synthetic data. The reviewer found no blocking issue in the implementation.

| Independent check | Observed result |
| --- | --- |
| Replay and ownership | Twelve concurrent inserts for the same version and reason yielded one case. Foreign, missing, anonymous and unfinished attempts failed the ownership query. Separate reasons and changed versions remained distinct. |
| Decision history | Two competing updates produced one decision and one audit row. A simulated audit failure rolled back both writes. Stale decisions failed. Reopening preserved the prior audit trail. |
| Storage and paging | Reapplying the migration preserved all 25 earlier application tables. Fresh and upgraded schemas agreed. Three pages returned 51 distinct cases. Integrity and foreign keys passed. |
| Teacher display | The reviewer checked the component output with stubbed child components and reconstructed catalogue data for all 5,554 mapped IDs in 13 formats. These covered 81 images, 120 audio items, 252 reading questions, 120 calculations and 128 paired tasks. All 400 decision, checkbox and PR input combinations matched the expected rules. |

The reviewer noticed that the teacher screen omitted calculation precision. It now shows the required number format. The guide explains separate staff profiles because learner cookies take precedence on the same browser. The duplicate requirement identifier was corrected to REQ-QUIZ-014.

The SQL rehearsal and component checks complement the [Rust and browser integration run](https://github.com/AmoakoBarnie/KwizBox/pull/144/checks). The review covers software behaviour. It does not certify educational accuracy, PR contents, private recovery, release or teacher acceptance. BUG-070 stays open.

### Integration review on 31 December 2026

A second independent AI reviewer checked the combined changes from `40b83eb` and `main` at `53f9612`. The reviewer found no blocker. The review caught outdated catalogue totals in the [schema guide](../02-architecture/DATABASE_SCHEMA.md#reviewed-content). The guide now includes the 12 additional SHS 1 Accounting questions.

| Check | Result |
| --- | --- |
| Existing databases | Five starting schemas, each with foreign keys on and off, passed 10 upgrade, restart and backup checks. All 27 application tables matched. Saved avatar choices and existing reports survived. |
| Reports and decisions | Sixteen simultaneous submissions yielded one case. Six competing decisions yielded one revision and one audit entry. A failed audit insert rolled back the decision. Filtering and paging returned 47 open cases over three pages. |
| Teacher view | The component displayed 5,662 mapped questions in 13 formats, including 141 image references, 252 reading questions, 120 audio items, 120 calculations and 188 paired tasks. |
| Form rules | All 480 decision input combinations and 512 eligibility combinations passed. |

The reviewer used the SQL from the Rust handlers, synthetic data and reconstructed question snapshots with a simulated React runtime. The [integrated CI checks](https://github.com/AmoakoBarnie/KwizBox/pull/144/checks) exercise the compiled service and browser. Teacher sign-off, private recovery and production verification remain open.
