# JHS English reading

Choose **Free Play**, **JHS 1**, **JHS 2** or **JHS 3**, then **English**. Turn on **Reading comprehension** while online. There are eight original passages per class. A full round uses four passages, each followed by three questions. The questions stay out of ordinary packs, Daily Challenge, offline practice and duels.

## Content review

[The editorial record](JHS_READING_72.json) lists the answer, exact passage excerpt, NaCCA English curriculum indicator and source page for each question. The fictional examples and assessment items are original. The mapping is an editorial judgement.

| Class | Passages | Questions | Skills practised |
| --- | ---: | ---: | --- |
| JHS 1 | 8 | 24 | Predicting outcomes, following a sequence and supporting an inference |
| JHS 2 | 8 | 24 | Interpreting non-fiction, comparing perspectives and applying evidence |
| JHS 3 | 8 | 24 | Analysing sources, evaluating claims and interpreting figurative language |

No exact normalised match was found among 6,912 comparison prompts. Each class has six correct answers at each of the four option positions.

## Local checks

- The reviewed topic check and 76 Python tests passed. The frontend build and 141 frontend unit tests passed.
- 278 Rust tests passed, including two full non-overlapping rounds per JHS class. The separate daily rotation simulation, formatting and Clippy passed.
- The reading browser suite graded all 252 questions across the six classes and checked retries, Perfect Run, revision and the notebook.
- Rapid automated checks across classes ran into the per-minute answer-check limit. All 72 new questions then passed with a disposable server for each class, a 320 px viewport and 21 px passage text. The rate limit is unchanged.
- A temporary installation preserved all 3,331 existing database rows, added 72 active rows, verified the backup and passed integrity and foreign key checks. A second installation was rejected.

## Trying this batch

Use the [disposable reading demo](../06-deployment/ENVIRONMENT_SETUP.md#try-reading-comprehension) with batch `2026-12-27-jhs-reading-72` and class B7, B8 or B9. Expect 72 planned and inserted questions. Use `node tests/e2e-reading.mjs` from the frontend directory after building both Rust binaries and the frontend. A live release requires a separate rebuild and backed-up database installation.
