# Nine-class practice candidate

19 December 2026 · Batch `2026-12-19-nine-class-practice` · Draft

The [item evidence](KWIZBOX_NINE_CLASS_PRACTICE_EVIDENCE.json) links each new question to its curriculum indicator and PDF page. It records the assessed skill, answer check, difficulty judgement and a digest of the catalogue entry. The digest uses SHA-256 of the UTF-8 JSON object with sorted keys, Python's default separators and unescaped Unicode.

| Classes | Per class | Total |
| --- | --- | ---: |
| B4, B5, B6 | 4 Mathematics, 4 Science, 4 Computing | 36 |
| B7, B8, B9 | 4 Mathematics, 4 Science, 4 Computing | 36 |
| S1, S2, S3 | 6 Mathematics, 6 English | 36 |

Each class has 3 Easy, 6 Medium and 3 Hard questions. Each letter is correct three times per class. Easy asks for recognition or a direct calculation. Medium requires applying a rule in context or interpreting linked information. Hard requires several connected decisions, comparing alternatives or reconciling constraints. These are editorial estimates. Learner performance has yet to be measured.

The multiple-choice tasks sample skills. For example, selecting an appropriate response in a written exchange cannot establish spoken fluency. The original items received AI-assisted editorial review, with no independent teacher sign-off. The [NaCCA Instructional Resources Directorate](https://nacca.gov.gh/instructional-resources-directorate-2/) assesses digital materials. Curriculum mapping does not confer approval. Keep this batch in draft until formal approval can be verified.

The baseline at `b5f039d0` has 2,392 reviewed entries, including 43 Hard items. The README's larger database figures do not describe the embedded catalogue. All prior payloads and 983 prior Daily dates are unchanged. This work does not certify the older questions. All new questions reuse existing class, subject and topic combinations. The B7 reflection task uses the Geometry and Measurement strand despite the older Position and Transformation item being tagged Number and Algebra.

The new IDs run from `-1100000` through `-1100107`. They stay separate from the recent sequence of authored batches. The draft sets the earliest Daily date to 20 December 2026 UTC. Before release, ensure it falls after the actual installation day, adjusting the new entries and evidence together. Follow the [existing installation procedure](KWIZBOX_2026-12-17_NINE_CLASS_BATCH.md#release-requirements) with this batch name and 108 planned inserts. The 2,500 catalogue rows are a candidate count. Live availability depends on active matching sources.

## Quiz badge

The badge showed topic and subtopic before an answer. For example, question 17 asks learners to name evaporation while its subtopic says “Evaporation of Water”. The card now waits for checked feedback before displaying these fields. Selection filters and scoring are unchanged. The rule test covers both correct and incorrect answers.

## Verification

- `python -m unittest discover -s scripts/tests -q` passed 35 tests. The new cases check the 108 items, evidence digests, grade and difficulty distributions, Daily entries, explicit SQL installation and withdrawals.
- `node --test frontend/tests/quizRules.test.js` passed 4 tests, including topic visibility before and after feedback.
- `python scripts/review_question_bank.py audit --bank backend-rust/src/reviewed_questions.json` checked 2,500 entries and flagged zero structural issues.
- A separate in-memory SQLite rehearsal used the initial migration and release SQL. With all 2,392 original source rows simulated as active, installation added 108, a repeat inserted zero and rollback restored the original rows and counters. An occupied ID gave 107 inserts before rollback, preserving the occupied row. Existing Daily eligibility was unchanged through 19 December UTC.
- These checks used the relevant GitHub files at `b5f039d0` and the proposed changes. They did not use a live database. No local Rust build or browser session was run.
