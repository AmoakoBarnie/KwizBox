# TEST_RESULTS.md

## 2027-01-02 | Gameplay scoring and recovery

The [original image build](https://github.com/AmoakoBarnie/KwizBox/actions/runs/53163088549/job/164627876578) failed while fetching Rust layer `288ecf7056b6` before compilation. A [later build on main](https://github.com/AmoakoBarnie/KwizBox/actions/runs/53170086898/job/164649979703) downloaded and extracted the same layer using the same manifest. The image pins and workflow are unchanged.

The integrated snapshot combines `d327c50` with `7dc8e6d`. After restoring the imported helpers and curriculum manifest to the partial checkout, the following local checks passed.

- `node --test frontend/tests/{badges-audit,duelResult,result-presentation-audit}.test.js` passed all 12 tests.
- `python3 -B -m unittest discover -s scripts/tests -p test_private_tools.py -v` passed all 14 tests with disposable fixtures.
- `node --check` passed for the five changed browser scripts, including the merged gameplay UI tests.

An independent code review of the scoring patch found no blocking issue. See [PR checks](https://github.com/AmoakoBarnie/KwizBox/pull/156/checks) for the integrated Rust, browser and image results. Production checks remain separate.

## 2027-01-01 | Gameplay score confirmation

Local checks used a source snapshot of [4b9c20c](https://github.com/AmoakoBarnie/KwizBox/commit/4b9c20c09df8af3c3424fc411c49818ad4fe8de8), synthetic learners, loopback Chromium and disposable SQLite databases. See [ADR 025](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md).

### Regression evidence

- The original Rust service failed all three new ownership and Daily tests in `gameplay_integrity.rs`. After the changes, all 23 gameplay integrity tests passed. The tests cover rejected account transitions before any write, two overlapping completions, unchanged exact retries, a zero score, different learners and selections, a simulated UTC rollover and a guarded Duo lookup before and after saving.
- `cargo test --locked --test learning -- --test-threads=1` passed all eight tests. One earlier fixture depended on repeat Daily credit. It now verifies that a replay leaves the private report unchanged, then uses two distinct UTC draw days to keep the existing historical remapping assertions.
- A local upgrade rehearsal used the original and patched binaries successively against the same synthetic database. The original credited two 312-point Daily rounds. Two open online attempts and a Duo room with 10 and 4 answers saved were still active at shutdown. Eight tables matched exactly after startup. Retrying the first submission returned its original receipt. The pending Daily and another replay added zero, leaving 624 intact. The original Free Play attempt earned 312. Both players resumed their own choices and clocks in the same order and finished 120–60.

### Build and suites

- In `backend-rust`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked --bins` passed.
- `RUST_TEST_THREADS=1 cargo test --locked --all-targets --no-fail-fast` passed 327 tests across 32 targets. The four catalogue tests that timed out acquiring connections in the initial concurrent run all passed. The sole ignored test was run separately below.
- In `frontend`, `npm run build` succeeded with the existing large-chunk warning. `node --test tests/*.test.js` passed 210 tests. `node tests/auth-offline.mjs` passed all 7 authentication races. `node tests/e2e-offline-start.mjs` passed all 9 offline scenarios.
- `node tests/e2e-rust-gameplay.mjs` passed 10/10 built-app scenarios. The two Duo interruptions produced one official score per player, matching screens and no provisional warning. The lost-response case also lost its first lookup. The pre-save case retried the identical choices. The original question 11 recovery still passed. Account switch, logout and guest transitions paused on a mismatched owner. Two tabs drew the same 12 of 36 questions and a third round came through the picker. Only 312 points and 12 graded questions counted. The runner spaces comparison calls and waits for the existing answer-check limit when needed. The same command passed the reviewed learning, visual, reading, calculation, listening and settings suites.
- `cargo test --locked --lib routes::quiz::rotation::tests::simulate_daily_rotation -- --ignored --exact` passed the optional 30-day rotation test including its two lead-in days.
- `node tests/run-gameplay-browser.mjs` passed 20 audit checks, 27 interface checks, 3 sound scenarios and the tutor journey using mocked local APIs. The original 120-second suite deadline stopped two runs under load. A temporary runner used 600 seconds per suite with the same assertions. The shipped runner is unchanged.
- At the repository root, `python3 -m unittest discover -s scripts/tests` ran 156 tests. 155 passed and the Docker build-context check was skipped because Docker was unavailable.

### Review and limits

One author reviewed the architecture, session checks, UI, transactions, compatibility, tests and documentation in separate passes. These checks used local services and controlled failures. Independent review, hosted CI, production and physical-device checks remain outstanding.

## 2027-01-01 | Theme previews and avatar editing

Local checks on the wardrobe and theme changes based on `1e0b979`. Browser checks used Chromium with fixtures or disposable accounts. No live learner data or balances were used.

- In `frontend`, `VITE_API_URL='' npm run build` passed with the existing chunk size advisory. `node --test tests/*.test.js` passed all 207 tests.
- `node tests/run-gameplay-browser.mjs` passed all four suites, including 19 gameplay audits, 27 UI cases, sound and tutor. The shop checks cover all six themes, keyboard navigation, a temporary light or dark preview and opening a uniform directly. `node tests/auth-offline.mjs` passed 7/7.
- `node tests/e2e-avatar.mjs` passed all three groups with the local Rust backend and SQLite. Checked drag and button turns, combined edits, cancellation without a write, undo and redo after a rejected save, a successful retry and one debit for a purchase. All six saved fields survived reload. Wearing the uniform kept the active scene.
- A separate local browser run checked the editor, shop, scene and outfit at 320, 390 and 1280 px in both modes for all six themes. All 144 layouts passed the overflow checks. Switching preview mode changed the dialog and landscape while preserving the page mode. Also checked the zoomed Kente cap with WebGL 2 via SwiftShader.

Physical Android and iOS checks and production verification remain open.

## 2027-01-01 | Legacy tool safety and repository hygiene

From a partial checkout of #152 plus main at `4b9c20c`, `python3 -m unittest discover -s scripts/tests -p test_private_tools.py -v` passed 14 tests with disposable SQLite files and mocked HTTP. The tests cover 56 invalid-path cases, a failed write and failed export, read-only verification, repeat runs, manifest protection and response validation. The targeted SHS generator compatibility test passed. See [PR checks](https://github.com/AmoakoBarnie/KwizBox/pull/152/checks) for full-checkout evidence. No production migration or live API import was run.

## 2027-01-01 | Live Duel restart protection

Local checks against a disposable database, based on `06b8335`.

- In `backend-rust`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked --bins` passed. Both new cases in `cargo test --locked --test gameplay_integrity duel_` passed, including conflicting tabs, a changed account, a new guest, retry timing, expiry and a changed submission.
- In `frontend`, `npm run build` passed with the existing size warning. `node --test tests/*.test.js` passed 204 tests. With local Chromium, `node tests/run-gameplay-browser.mjs` passed all four suites and `node tests/auth-offline.mjs` passed 7/7.
- `node tests/e2e-rust-gameplay.mjs` passed 6/6 with Rust, SQLite and two isolated browser sessions. Both reached Question 11. The guest refreshed before and after answering, then again after Question 12. The host lost a response after a wrong answer and rejoined by code. Both original scores (120 and 60), the full review and the guest’s 12-answer streak survived.
- `python3 -m unittest discover -s scripts/tests` passed 150 tests. Two independent code reviews passed after checks for changed accounts and replacement guests were added. Physical device and production verification remain open.

## 2026-12-31 | Phase 1 handoff

On `ec78b55`, `git merge-base --is-ancestor` confirmed all seven [Phase 1 merges](PHASE_1_AUDIT.md) in `main`. The command `python3 -m unittest discover -s scripts/tests -p 'test_verify_restore.py' -v` passed all eight recovery tests with disposable data. The [production checks](../../SESSION_HANDOFF.md#phase-1-release-checks) remain open.
## 2026-12-31 | Public project overview and repository hygiene

Historical checks from the combined work that preceded #148 and #152 follow. At the earlier 31 December revision before the new Science and Accounting additions, we checked the catalogue with the migration configuration change. The [count commands](../02-architecture/DATABASE_SCHEMA.md#reviewed-content) returned 5,609 unique IDs, 5,602 mapped, seven held, 1,069 paths and 123 class–subject pairs across 28 subjects. Upper Primary, JHS and SHS had 1,595, 1,674 and 2,333 mapped records respectively.

- `python3 scripts/build_reviewed_topics.py --check` passed. `python3 scripts/review_question_bank.py audit --bank backend-rust/src/reviewed_questions.json` flagged zero entries.
- `python3 -m unittest discover -s scripts/tests` passed 145 tests on the local text snapshot with all 60 original listening recordings. The first run exposed import-time validation in the SHS generator, a self-match in the new check and missing local audio. Moved validation to database use, fixed the synthetic test and restored the unchanged recordings for the rerun.
- `python3 -m compileall -q backend scripts`, `node --check frontend/tests/shoot-live.mjs` and `node --test frontend/tests/supportEmail.test.js` passed. The legacy migration utility rejected missing settings and a missing source before connecting. No migration ran.
- Public web check in a clean browser session reached Free Play, BS6, Mathematics, Mathematical calculations, Start quiz and Hint. The first question matched the notebook example and hint. No scored result was submitted. A local Markdown check resolved the project and documentation links against the tracked tree.

On the later main revision `ec78b55`, a recount found 5,669 unique IDs and 5,662 mapped. Seven remain held. The local snapshot excluded unrelated binary assets. Use GitHub CI for the full build, browser checks and Rust tests. File checks do not certify historical removal or credential rotation.

## 2026-12-31 | Optional tutor steps and skill selection

Local checks on a branch based on `5be87e6` used `VITE_API_URL='' npm run build` and `node --test tests/*.test.js` in `frontend`. The build passed with the existing chunk size warning and 204 tests passed. With `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium` (Chromium 158), `node tests/run-gameplay-browser.mjs` passed all four suites and `node tests/auth-offline.mjs` passed 7/7. The 320 px tutor fixture covers invalid and correct entries, coaching, Enter, skipping a step, resetting between questions, equation feedback and no score requests.

Across 5,669 reviewed items, an independent arithmetic check verified 318 intermediate steps and 328 walkthrough answers. Of 4,873 classic prompts, the number using the broad subject method fell from 1,638 to 1,302. Independent review found some matches based on the wrong skill, including a French speech question under travel and a spring energy question receiving a force formula. After corrections, `node --test tests/learningTutor.test.js tests/tutorPractice.test.js` passed 19/19. The bank checks cover hint length and answer overlap. They do not assess every hint for teaching quality. No live or physical device checks were run.

## 2026-12-31 | AI Tutor hints

On the tutor branch based on `aeb50d3`, the web build (`VITE_API_URL='' npm run build`) and `node --test tests/*.test.js` passed all 198 tests from `frontend`. Run the build first, as four asset checks require its output. The 5,657 reviewed rows and the 12 Accounting questions added on `50ff337` each produced two distinct concise hints using question data without options, keys or explanations. Regression tests cover intermediate arithmetic, short answers and method selection. An independent AI review identified routing errors including fixed-work versus unit-price questions and a Boolean answer in a hint. The fixes have dedicated tests.

With `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium` (Chromium 158), `node tests/run-gameplay-browser.mjs` passed all four suites, including two-step hint disclosure, a retry and a fresh follow-up at 320 px. `node tests/auth-offline.mjs` passed 7/7. These were local fixtures. The catalogue checks do not establish the teaching quality of every hint or verify a live release.

## 2026-12-31 | Second SHS 1 Accounting round

[Review evidence and reproduction commands](SHS1_ACCOUNTING_12.md) cover the 12 new questions. The 5,669-row audit found zero flags. Topic validation, all 149 Python tests, Rust formatting, Clippy and all 21 active Daily rotation tests passed. The separate simulation also passed. Across 4,224 comparisons covering 132 groups, all 1,320 before 4 January 2027 matched the previous build. Only SHS 1 Accounting and SHS 1 Mixed changed after eligibility began. No Accounting question repeated on consecutive days from 4 to 25 January.

Chromium graded 12/12 correctly using touch at 320 px and keyboard input at 390 px. Neither emulated width showed horizontal overflow. All 288 answer permutations had one valid key. A disposable SQLite rehearsal inserted 12 rows on the first pass and zero on the second. All 5,657 prior questions and counters, sample results and a saved attempt stayed intact. A withdrawn row remained inactive. Integrity and foreign key checks passed. Production installation and full production duplicate screening remain pending.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

See [commands, scope and release checks](SHS_GENERAL_SCIENCE_48.md). The 5,657-row audit returned zero flags. Topic validation, 146 Python tests, the web build, 195 frontend tests, formatting, the locked Rust build, Clippy and 320 Rust tests passed. The normally ignored Daily simulation passed separately. An earlier historical test included a future batch in its reference pool. Its reconstruction was corrected and all frozen assertions passed. Three registration timeouts on the first successful library run were resolved in a serial rerun of all 221 integration tests. The final all-target run passed with two test threads and optimised password-hashing dependencies.

Chromium exercised all 36 classic items at 320 px and the 12 new visual items with touch at 320 px, keyboard at 390 px and blocked images at 320 px. All 48 markers aligned at fit and zoom. Each visual earned four correct matches. A separate regression checked both previous 24-item sets at 320 and 390 px. These were emulated viewports. Physical devices and assistive technology were not tested.

A disposable migrated SQLite database retained all 5,609 previous question rows and counters, a completed session, a saved attempt, progress, score and reward fixtures in both installation orders. Repeating each batch inserted zero rows, inactive rows stayed inactive, an occupied ID was preserved, and integrity and foreign-key checks passed.

## 2026-12-31 | SHS diagram practice

The [diagram checks and commands](SHS_SCIENCE_24.md) used `fea017d` as the base. The curriculum check and 5,609-row bank audit passed with zero flags. All 141 Python tests and 195 frontend tests passed. Rust formatting, the locked binary build and three interactive grading tests passed. For both sets, Chromium submitted the 24 questions by touch at 320 px and by keyboard at 390 px. The four runs checked all 192 markers at fit and zoom, equivalent descriptions, withheld answers and correct scores. These were emulated viewports with local data.

A disposable SQLite exercise applied the two batches in both orders. It inserted 24 then 24 and zero on each retry. All 5,561 earlier question rows and counters, 4,744 mapped classic rows, test scores and leaderboard rows stayed identical. Withdrawing one item per batch reduced the mapped total from 5,602 to 5,600. Reinstalling preserved both withdrawals. Integrity and foreign key checks passed. No production data was used.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

In backend-rust, cargo test --locked passed with --lib general_maths (1), --lib quiz::practice (6), and --test gameplay_integrity --test curriculum_parity_live (21). Clippy with --locked --all-targets -- -D warnings passed. In frontend, npm ci, npm run build, node --test tests/*.test.js (195) and node tests/run-gameplay-browser.mjs (all local suites, including 18 audit and 27 UI cases) passed. An [independent review](PHASE_2_AUDIT.md) checked 80,512 selector cases and 19,104 substitutions or suppressions.

## 2026-12-30 | Second rounds for seven groups

The [review](SECOND_ROUNDS_84.md) covers 84 additions against `0b9b675`.

- `python3 -B scripts/build_reviewed_topics.py --check` and all 127 tests in `python3 -B -m unittest discover -s scripts/tests -v` passed. The new evidence check initially exposed different JSON separators. Evidence now uses the same compact canonical encoding as the existing test helper.
- `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked --all-targets --no-fail-fast` passed in backend-rust. The default run passed 312 tests. The sole ignored simulation passed separately via `cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture`.
- The simulation covered 132 pools over 30 days plus two lead-in days. Across the 24 simulated days starting 2 January, all seven expanded groups used every ID and had zero overlap between consecutive rotated 12-item draws.
- The 89 focused frontend Node tests passed across quiz rules, class levels, interactive answers, listening, learning, both tutor helpers, offline practice, pair answers, curriculum, reading, calculations, perfect runs and rewards.
- The local SQLite tests checked both install orders, repeat installs, withdrawal, existing history and all 2,016 permutations of the new answer choices. No production writes.

## 2026-12-30 | Quiz book, sharing and preview

Based on `42f0a46`. Local tests ran from `frontend` using a Chromium executable with WebGL disabled.

- [CI for the first revision](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52702679046) passed all eleven jobs. A follow-up PNG check on a light background caught a gap at pixel (0, 515) where the illustration stopped above the rounded panel. The new browser assertion failed there before the fix and passed on both edges after extending the illustration. The production build and 190 Node tests passed again. The downloaded Chromium and WebKit cards were fully opaque and the offline export passed.
- `node build/brandIcons.mjs` regenerated the web and Android exports. The initial foreground reached 34.01 dp from the centre. After increasing its inset, all five densities fit inside the 33 dp radius (maximum measured 32.06 dp at alpha above 16/255). The drawable XML and SVG files parsed successfully.
- `npm run build` passed with the existing large-chunk advisory. `node --test tests/*.test.js` passed 190/190. A new metadata assertion initially caught missing image links. Registering the Vite plugin fixed the built HTML.
- `node tests/run-gameplay-browser.mjs` passed 17 gameplay, 27 UI, three sound groups and the tutor suite. The landing test initially caught changed homepage copy. Restored the original description and kept the social description separate. The saved 1080 × 1350 PNG matched the preview bytes. `node tests/auth-offline.mjs` passed all seven scenarios.
- Additional Playwright checks on the production build exercised 320, 390 and 1366 px widths in Chromium and WebKit. The nickname switch, copied text, simulated file share, cancellation, download fallback and close passed. A Chromium offline reload exported an offline pack with the correct subject. No room codes, player results or account requests entered the public shell cache.
- `git diff --cached --check` and a redacted Gitleaks scan of the staged diff passed. Physical mobile share sheets, installed launcher appearance and third-party link previews after release remain unverified.

## 2026-12-29 | Game audio

The [npm audit on the integrated branch](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52622661113/job/162840874917) flagged `tar` 8.0.2. Only the existing Capacitor CLI override changed to 8.2.3. From `frontend`, `npm ci --no-audit --no-fund` applied the CLI 6.2.2 patch and `npm audit --audit-level=high` reported zero vulnerabilities. `node --test tests/capacitor-tar.test.js` passed 3/3, including extraction of both bundled Android templates. `node --test tests/*.test.js` passed 182/182 and `npm run build` passed with the existing bundle-size warning.

After integrating `d4e4e9e` from main, `npm run build` passed with a chunk-size advisory and the frontend Node suite passed 182/182. The three Chromium audio groups passed against the new production preview. A 320 px account fixture exercised the shared speaker and Settings controls, the Audio tab, effect preferences, Quiet mode, reload, reset, family controls and clear confirmation. Account export, deletion and password changes were outside this fixture. The earlier [complete CI run](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52569040692) passed on `d991dd5` before that integration.

A separate local simulated duel exercised arrival, messages, mute and reconnection against fixture responses. Duplicate presence updates and previously fetched messages produced no extra notification.

Tested the audio branch based on `5827ed9`. From `frontend`, `npm run build` passed with the existing large-chunk advisory. `node --test tests/*.test.js` passed 178/178, including 17 audio tests. The MP3 integrity check matched the 384,812-byte asset.

Using loopback Vite preview, Chromium 143 with WebGL disabled and local API fixtures, the following scripts ran with the preview origin as their argument.

- `node tests/e2e-sound.mjs` passed three groups. A real analyser detected sound, zero signal after mute, and cached playback offline. Tests also exercised no playback before interaction, effect preview, keyboard dismissal, 320–414 px layouts, retained mute, single checked-answer cues, question changes and a real bundled listening clip.
- `node tests/e2e-gameplay-audit.mjs` passed 17 cases covering attempts, answer timing, practice, challenges, submission, score integrity and progress.
- `node tests/e2e-gameplay-ui.mjs` passed 27 cases covering mobile controls, accounts, learning, themes, sharing, badges and the fallback mascot renderer.

The preinstalled browser launcher had no binary. A separate local Chromium install supplied the executable. The slower development-server run missed a transient score and another run reached the runner timeout. The production preview runs above used the same case scripts without that runner deadline. The new sound tests are included in `node tests/run-gameplay-browser.mjs` for CI.

An initial CI run identified a wider Play modes label at 320 px and flagged a long dummy question identifier in two test assertions. Bound that button's width and replaced the duplicate literal with a short fixture. No scan exemptions were added. Rebuilt and repeated 178/178 frontend tests. The separate `node tests/auth-offline.mjs` passed all seven authentication race scenarios.

The offline music check on the Vite development server initially disconnected while the mascot module was still loading. Awaiting both canvas elements before the network cut fixed the race without excluding page errors. All three audio groups passed on that server in isolated Chromium. They also passed on a WebKit 27.2 production preview using local API fixtures supplied by the preview server for requests that bypass Playwright routing under the service worker.

The [Rust job](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52566749907/job/162647956443) tested the same Rust files on the initial draft. The MP3 MIME and missing-file case passed, along with 9/9 built-worker, Rust and offline scenarios. The local environment had no Cargo. Physical iPhone and Android playback, Bluetooth interruptions, live two-player audio and production deployment remain unverified.

## 2026-12-29 | Phase 2.2 | Nine-class draft review

On `0a09de0` plus this change, `python3 -m unittest discover -s scripts/tests` passed 121 tests. `node --test frontend/tests/quizRules.test.js` passed six tests. In-memory mutations confirmed the new test rejects an extra draft ID, a changed key, a draft Daily entry and a released hold. An independent AI reviewer verified 108 draft and 106 retained hashes and reproduced the [decisions](PR66.csv).

On 30 December, after integrating `0b9b675`, the same commands passed 126 Python tests and six quiz rules tests. The results include the 60 new SHS 3 Biology questions.

## 2026-12-29 | Phase 2.1 | Two-round coverage

On `7809032` plus this change, `cargo test --locked --lib every_two_round -- --nocapture` passed for 64 class–subject combinations across both pack endpoints with explicit exclusions. `cargo fmt --check` passed. `python3 scripts/build_reviewed_topics.py --check` and `python3 -m unittest discover -s scripts/tests` passed, including all 120 Python tests. Three independent AI reviewers matched all 210 keys from #110. A separate SQLite check reproduced the 64 pairs. See the [audit](PHASE_2_AUDIT.md).

## 2026-12-29 | Calculation workspace gestures

From `frontend/`, `npm run build` succeeded with a chunk size warning. `node --test tests/*.test.js` passed 161/161. Against a local Vite preview, `node tests/e2e-gameplay-ui.mjs http://127.0.0.1:5182` passed 27/27 using mock responses. The regression covers both stroke boundaries, lifting a second finger, cancellation and separate swipes starting above and below the workspace.

Additional Chromium checks across six themes used simulated touch and pen input at 320 or 390 CSS pixels wide. Erasing, undo, clearing, typed notes, keypad entry and reset on the next question passed. No physical device was used.

On the first run of PR #129, Chromium continued scrolling after the test reset the viewport. The test now waits for the first swipe's `scrollend` event before resetting. The gesture test passed ten consecutive local runs, and `node tests/run-gameplay-browser.mjs` passed all 17 audit and 27 UI tests.

## 2026-12-29 | Learner interface preview

The frontend built on the 7234f67 snapshot with `npm run build`. Vite reported the existing large chunk warning. The following commands passed from the frontend folder using Chromium and a local preview with fixture APIs.

- `node --test tests/*.test.js` passed 161 tests.
- `node tests/auth-offline.mjs` passed 7 cases.
- `node tests/e2e-quiz-setup.mjs` passed 3 cases covering the saved class, late account response and offline save.
- `node tests/e2e-gameplay-audit.mjs` passed 17 cases.
- `node tests/e2e-gameplay-ui.mjs` passed 26 cases, including current-topic selection, six shop previews and unscored revision.

Additional local checks covered 92 screen layouts on the initial design build and 32 interactions on the updated catalogue. The latter included all six themes, a 320 px viewport, distinct subject icons, choice expansion, Daily feedback, mission links and score preservation. Fixture testing does not verify a deployed server or a physical phone.

## 2026-12-29 | Phase 1 production checks

All 11 [main checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52530865325) passed for `e12be34`. See the [public comparison](PHASE_1_AUDIT.md#public-production-checks) for scope and counts.

- Used `curl -fsS` on [KwizBox](https://kwizbox-gh.fly.dev) for health, readiness, page HTML, the worker, its eight files and the public curriculum. Compared HTTP 200 bodies against the local build. Used the query parameters in [the web client](../../frontend/src/api.js) for the manifest, both offline trees and nine pairs of class previews. Compared parsed JSON with a local Rust server using all 4,781 reviewed entries. All 21 matched after checking the variable Daily countdown separately.
- Compared each referenced diagram and listening clip with its build source. All 58 SVG and 60 MP3 responses matched byte for byte, with the expected content types.
- In `frontend`, ran `node tests/e2e-rust-gameplay.mjs` on a disposable Rust and SQLite instance. All six core browser scenarios passed, including guest previews, quiz retries, duel controls, report and block, registration, sign-out and return login.
- Repeated `kwizbox-db-maintenance backup`, `python3 scripts/verify_restore.py "$SNAPSHOT" --sha256 "$RECORDED_SHA256"`, then `kwizbox-db-maintenance restore` on a disposable copy and `verify` on its output with synthetic progress. All 26 tables matched, integrity passed, foreign-key violations were zero and the original checksum held. No production backup was accessed.

Independent review — A separate AI reviewer recomputed menu counts from the teaching map and checked the saved public responses. The reviewer verified the offline shell against its integrity entries and compared all 118 media responses with the source files.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

On `49ba74f` plus this patch, `cargo test --locked --lib every_ -- --nocapture` passed five tests including 1,666 standard offline, 1,666 low-data and 1,684 Free Play selections. `cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture` passed 4,224 group/date cases. Rust formatting, all-target Clippy with warnings denied and a locked binary build passed. The Rust and Python restore rehearsal on synthetic progress and 4,781 entries matched all 26 tables. Integrity and checksum passed, with zero foreign-key violations.

`python3 -m unittest discover -s scripts/tests` passed 114 tests. `npm run build`, `node --test tests/*.test.js` (159), `node tests/run-gameplay-browser.mjs` (41), `node tests/e2e-offline-start.mjs` (nine), `node tests/policy-check.mjs` (three pages) and `node tests/policy-facts.mjs` (33 assertions) passed.

Independent review — Pass. The independent reviewer reproduced the 5,016 selections, 4,224 Daily cases, 4,774 mapped IDs, seven withheld entries, 58 images and 60 audio files. They checked the 26-table restore log, test commands and [consolidated audit](PHASE_1_AUDIT.md). Production data and physical devices were outside this test run.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

On `e59d686` plus this patch, `cargo test --locked --test round_availability --test curriculum_parity_live --test reading --test listening --test calculations --lib` passed 104 tests. The separate `cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture` passed 2,720 draws. Rust formatting, build and Clippy with warnings denied passed.

`npm run build`, `node --test tests/*.test.js` (159) and `node tests/run-gameplay-browser.mjs` (41) passed. The midnight fixture now waits for the first menu before changing the day, since development mode can request a menu twice. The built Rust app passed `node tests/e2e-reading.mjs`, `node tests/e2e-calculations.mjs` and `node tests/e2e-listening.mjs` with disposable data.

Independent review — Pass. The independent reviewer ran 31 Node tests, three Rust integration tests and the date boundary check. Separate browser fixtures confirmed that three reading questions and 11 calculations allow practice, 12 distinct recordings enable the goal and an empty assisted pool prevents starting. Shared Daily eligibility was checked separately.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

On `f783982` plus this patch, `cargo test --locked --test curriculum_parity_live --test gameplay_integrity` passed 21 tests after adding the required strand to the synthetic B8 fixture. Rust formatting, locked build and Clippy with warnings denied passed. `npm run build`, `node --test tests/*.test.js` (158) and `node tests/run-gameplay-browser.mjs` (38) passed. `node tests/e2e-offline-start.mjs` passed all nine scenarios twice, including invalid image data, eviction, repair and a cold restart using Chromium, Rust and isolated SQLite.

Independent review — Pass. A separate reviewer ran 23 Node tests and verified failed updates preserved the previous questions and practice history in a browser. Missing images blocked play, restoration recovered the original pack and low-data mode prevented image requests. The worker test still requires a real cold restart.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

On `acc1fd3` plus this patch, `npm run build` passed. `node --test tests/*.test.js` passed 157 tests. `node tests/run-gameplay-browser.mjs` passed 14 gameplay and 24 UI checks with local fixtures, including 320px stale-link recovery, class changes, empty menus and retry. `cargo test --locked --test curriculum_parity_live` passed four tests against the disposable database.

Independent review — Pass. The independent reviewer ran all five curriculum unit tests and four chooser scenarios, then separately checked reading, listening, calculation links and unavailable Daily and Offline subjects in a browser. No blockers.

## 2026-12-29 | Phase 1.3 | Duel chat controls

On `74dc41d` plus this patch, `cargo test --locked --test admin_parity --test admin_smoke --test duel_chat --test schema --test auth` passed 43 tests. `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked` passed. `python3 -m unittest discover -s scripts/tests` passed 111 tests.

`npm run build`, `node --test tests/*.test.js` (156), `node tests/run-gameplay-browser.mjs` (36), `node tests/policy-check.mjs` (three pages) and `node tests/policy-facts.mjs` (33 assertions) passed. The six core `node tests/e2e-rust-gameplay.mjs` scenarios passed with a local Rust server, SQLite and Chromium, including guests, mute, the browser preference, reporting, blocks and scoring.

Independent review — Passed after corrections. The independent reviewers checked the moderation toggle, guest links and cleanup, message labels and stale confirmations. The final reviewer reran all four chat tests and independently verified the timestamp checks in SQLite, including legacy nulls and ID reuse.

## 29 December 2026 | NaCCA curriculum alignment

Local results against the full e714eb3 catalogue and disposable SQLite, including the 210 additions scheduled for Daily on 30 December. These results cover the local test database only.

- The 3,962 original records yield 3,955 placements. All 308 class-specific topics and 692 sub-topics returned the exact expected IDs. All 76 subject pools still had at least 12 classic questions. No new duplicate stems appeared after whitespace and case normalization within a class and subject.
- From the root, `python scripts/build_reviewed_topics.py --check` passed and `python -m unittest discover -s scripts/tests -v` passed 107 tests. Source checks covered the register, subject, class range and page bounds.
- In backend-rust, `cargo fmt --all -- --check` and `cargo clippy --offline --locked --all-targets -- -D warnings` passed. `cargo test --offline --locked --all-targets --no-fail-fast -- --test-threads=1` passed 296 tests with the large simulation run separately. On the previous 3,752-question base a parallel run had five HTTP 504 timeouts. All 34 tests in those suites passed when rerun serially. The final full run above also passed.
- `cargo test --offline --locked --lib simulate_daily_rotation -- --ignored --nocapture` passed 2,720 draws across 85 groups and 32 dates. Release gates reduce some earlier pools. Every group drew 12 distinct items each day from 29 December 2026 through 25 January 2027 in this fixture.
- In frontend, `npm run build` passed with the bundle size advisory. `node --test tests/*.test.js` passed 156 tests. `node tests/e2e-rust-gameplay.mjs` passed the six base scenarios, learning, practice, diagrams, reading, calculations and listening. `node tests/e2e-gameplay-audit.mjs` against the local preview passed 12 checks. `node tests/e2e-gameplay-ui.mjs` passed 24 checks on the updated layout. `JHS_DIAGRAMS=1 JHS_WIDTH=320 node tests/e2e-jhs.mjs` passed 18 items with 72 marker positions at fit and zoom. With JHS_WIDTH=390 the original 45 and the 18 extensions passed separately, covering all 108 diagram markers by keyboard.
- A separate Python solution check confirmed all 72 marker answers for the 18 additions and one full-credit assignment per diagram across 432 permutations. Screening the other 3,944 reviewed prompts, available draft and archived files, PR 66 and the other additions found no identical normalized prompt. The JHS shortest-route diagram counts hops. The newer SHS route question minimises total time over weighted links. These test related but distinct decisions.
- `node tests/e2e-offline-start.mjs` passed nine scenarios. Earlier runs hit a worker-control race and a download wait timeout. The current no-pack check requires a controlled navigation, visible ready signal and cold offline restart. The shipping service worker is unchanged.
- A local upgrade rehearsal using the original e714eb3 binary and the updated binary on the same test database completed two outstanding Free Play attempts with 7/7 and 8/8 and identical retry responses. Both old and new duels graded 12/12. A modified digest was rejected. A stored completed session remained identical. Class and topic selection passed at 320 and 390 CSS pixels. The 320-pixel subject menus matched the expected sets for all nine classes. Four complete filter selections were checked and captured.

The counts describe a full test installation. Existing downloads retain the labels stored on the device. Review the [decision](../07-project-history/decisions/ADR-020-nacca-alignment.md) before scheduling any approved release.

## 2026-12-28 | Phase 1.2 | Snapshot verification

`python3 -m unittest discover -s scripts/tests` passed 103 tests including eight new recovery tests. In `backend-rust`, `cargo test --locked --test maintenance` passed seven. With a disposable database containing 3,962 reviewed questions and synthetic progress, both the Rust restore and `python3 scripts/verify_restore.py` matched all 25 tables including migration metadata. Integrity passed with zero foreign key violations and unchanged backup SHA-256.

Public GET requests on 28 December 2026 returned a healthy service and 76 pairs across 18 subjects. Comparing distinct subject, class, topic and subtopic paths under the all-active assumption, `/curriculum/topics` returned 2,387 of 2,430 classic paths. With `practice_catalogue`, `interactive_formats` and `pair_formats` true it returned 668 of 670 general practice paths. Specialist formats are separate. These are menu paths, not row counts. The app image, current active rows, last backup and private recovery remain unverified. No live accounts, attempts or writes.

Independent review — Pass after corrections. The independent reviewer reproduced incomplete schemas, a view replacing a required table, absent migration files and duplicate question or curriculum IDs. The fixes rejected each case. All eight checks passed independently on Python 3.12 and 3.13. A separate synthetic run correctly distinguished 3,962 reviewed entries, 3,961 stored, 3,960 active and 3,959 matched.

## 2026-12-28 | Phase 1.1 | Guest progress

In `frontend`, `VITE_API_URL='' npm run build` passed, `node --test tests/*.test.js` passed 152 tests and `node tests/run-gameplay-browser.mjs` passed 12 gameplay and 18 UI cases using local Chromium 158 via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. In `backend-rust`, `cargo test --locked --test auth --test gameplay_integrity` passed 17 + 16 tests. No live data used. Integration base `d3ef600`. Two browser runs caught a lazy mascot import interrupted when the test switched offline. Waiting for both canvases before the switch preserved all offline assertions and the full rerun passed. On local Vite, `node tests/policy-check.mjs` rendered all three pages and `node tests/policy-facts.mjs` passed 33 assertions.

Independent review — Pass after a separate review of the integrated campus layout, visibility, guest scoring and policy consistency. The revised guide distinguishes persisted points from public rankings and Rust IP handling from the Python reference. On the original branch a separate reviewer checked guest registration and grading, local offline results, 24 offline tests and the notice at 320 × 600. No data collection changed. Corrected the architecture guide’s incomplete description of optional guest fields. The system browser was missing and the Playwright download failed, so the local run used a standalone Chromium binary.

## 2026-12-28 | Upgrade 6 English listening

### Live verification

[PR #112](https://github.com/AmoakoBarnie/KwizBox/pull/112) shipped to [KwizBox](https://kwizbox-gh.fly.dev/) as v61. All 11 jobs passed on the [pull request](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52327752692) and [main](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52329339748). The deployed image uses commit `3ac18245b89874db25b91d0d580faa818ef55010` and Linux/amd64 manifest `sha256:10cd31daa7c445399067c93e6cbe536d93100e83dcf3e36861d43cd1ab061daa`.

- [Two runs](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52324270401) failed on a cold offline restart without a saved pack. The test now checks a worker-controlled navigation and the ready signal before shutdown. All nine offline scenarios passed locally three times after the change. The cold restart still requires a service worker response with networking disabled.
- Verified the production backup checksum and restored all 24 tables. Both the rehearsal and the production dry run planned exactly 120 new rows. The installer made a second backup and inserted only `2026-12-28-listening-120`. SQLite integrity passed with zero foreign key violations.
- The post-install snapshot contained 9,310 active rows. The reviewed and practice views each matched the full 3,752-question catalogue. All 9,190 earlier questions retained their content and activation state. All previous account and quiz session IDs were present.
- All 129 public page, endpoint and asset checks passed before installation. The first post-install pass timed out fetching `u6-48.mp3`. All 129 checks passed on a full rerun. All 60 MP3s matched the reviewed bytes, including a separate check of media headers and partial requests. Chromium also played all 60 recordings to the end within 150 ms of the expected durations. A 320px Chromium run played each clip, checked all 120 answers, transcripts and explanations, and tested all three playback speeds across BS4–BS6. Each class also passed headphone-control, assisted-mode and Perfect Run setup checks.
- The live checks created no learner accounts or scores. The released binary passed scoring, replay, recall, revision and notebook checks on disposable SQLite. Daily English and Mathematics samples matched their pre-release packs. Ordinary, classic and offline packs and duel subject availability passed compatibility checks.

### Development checks

Tested against `202b0a9` using disposable data.

- [Review manifest](UPGRADE_6_REVIEW.json) binds 120 original questions to 60 recordings and 18 indicator pages in the English curriculum. Two independent AI reviewers solved all prompts from scripts without answer keys, checked the indicator pages and confirmed the six clarified items. The fishing-boat recording uses “The” instead of “A” at the start. Both answers depend on the repair and the palm tree. No exact normalised prompt matches were found against 8,620 previous texts.
- Reviewed narration by ear for transcript agreement, clarity, pacing and answers. Checked four replacement takes, retained the clearer Kofi and sports-field readings, edited the boat story using portions of the two boat takes and a conjunction from the festival clip, and retained the original editor reading. Voices and accents vary. This was AI-assisted editorial review without a Ghanaian teacher or NaCCA endorsement. Spelling dictation supports written work and interpreting game rules prepares for giving instructions. These exercises do not test pronunciation production.
- FFmpeg decoded every 24 kHz mono MP3. The set totals 3,911,244 bytes and about eight minutes. The review file includes individual durations, levels and SHA-256 hashes. Chromium decoded all 60 files from the built app. The player fetches audio on demand.
- `python3 scripts/build_reviewed_topics.py --check` passed. The question bank audit flagged zero of 3,752 rows. `python3 -m unittest discover -s scripts/tests -v` passed 86 tests. The SQLite installation rehearsal preserved 806 prior rows, inserted 120 active exact matches, checked integrity and foreign keys and rejected a repeated installation.
- Rust formatting, locked binary builds, Clippy with warnings denied and `RUST_TEST_THREADS=2 cargo test --locked --offline --all-targets --no-fail-fast` passed 295 tests. The optional daily simulation passed separately with 2,720 records. Tests cover frozen grading, assisted-mode exclusions, rotation, no speed bonus, notebook, retries, rewards, admin withdrawal, cache headers and byte ranges.
- The Python reference suite passed 21 tests with ten warnings. The differential harness passed eight tests and all 14 shared contracts.
- The Vite production build passed with its bundle-size advisory. `node --test tests/*.test.js` passed 152 tests. Gameplay UI and authentication race suites passed. `node tests/e2e-rust-gameplay.mjs` exercised six full-stack scenarios plus reviewed activities including all 120 listening answers. A separate `node tests/e2e-listening.mjs` run passed at 320px with headphone check, replay, speed, media retry, assisted transcripts, typed answers, Perfect Run, recall, revision and notebook. Visual inspection at 375px covered setup, playback and transcript feedback. All nine offline-start and service-worker migration cases passed. Both JHS browser runs passed at 320px, including all 45 previous items and the 18 diagrams in #108. Verified the 3,632 prior questions and 668 previous curriculum assignments remained unchanged. All 60 built MP3s matched the reviewed files byte for byte.

## 2026-12-28 | Upgrade 5 mathematical calculations

Based on `225cacc`. All tests used local fixtures or disposable databases.

- [Editorial records](UPGRADE_5_REVIEW.json) cover 120 original items, 29 curriculum indicators, 240 hints and 251 solution steps. Two independent AI reviewers solved each question from its prompt without keys or solutions. They checked the referenced pages, grade, wording and unit, then rechecked seven revisions. All answers agree under the requested format. This is an editorial review without external teacher endorsement.
- `python3 scripts/build_reviewed_topics.py --check` and `python3 -m unittest discover -s scripts/tests -v` passed (81 tests). Recomputed every value with exact fractions and checked strict decimal places and simplest fractions. All 3,494 earlier question records, assignments and sources were preserved. The normalised duplicate check found no exact matches against 8,482 prior texts.
- `kwizbox-db-maintenance install-reviewed-authored` planned and inserted 120 matching, active rows in a temporary database with 668 prior items. The backup comparison confirmed all prior rows were unchanged. The duplicate install was refused and integrity and foreign-key checks passed.
- In `backend-rust`, formatting, locked offline binary builds, Clippy with warnings denied and `RUST_TEST_THREADS=2 cargo test --locked --offline --all-targets --no-fail-fast` passed 287 tests. The optional `simulate_daily_rotation` also passed separately.
- In `frontend`, `VITE_API_URL='' npm run build` passed with the bundle size advisory. `node --test tests/*.test.js` passed all 147 tests after the tutor fixture was updated to include the public hints. The gameplay browser runner passed 24 checks, `auth-offline.mjs` passed seven and `e2e-offline-start.mjs` passed nine.
- `node tests/e2e-calculations.mjs` covered 120 responses, replay, private notes, drawing, keypad, hints, Perfect Run, recall, revision and notebook practice. A separate 320px exercise entered all 120 answers through the built app, including equivalent forms, checked both hints and every solution line, and found no horizontal overflow.
- With disposable test credentials, Python reference `pytest -q tests` passed 21 tests with ten warnings. The first run without the required test secret failed during setup. Differential harness discovery passed eight tests and `run_differential.py` passed all 14 shared contracts.
- The built-app browser runs covered the six core Rust scenarios, previous Free Play formats, all four reading batches (84 passages and 252 answers), learning and all 18 Upgrade 3 diagrams. The JHS suite passed 45 items and 36 marker checks. Interrupted combined runs were repeated in separate processes. My Learning used its existing retry after the answer-check rate limit.

## 2026-12-27 | Reading Discovery for BS4–BS6

Checked the second batch against 6f80017. See [READING_DISCOVERY_45.json](READING_DISCOVERY_45.json) for source pages, answer keys, excerpts and hashes.

- `python scripts/build_reviewed_topics.py --check` passed. `python -m unittest discover -s scripts/tests` passed all 75 tests. Each 45-item evidence report is checked against its own IDs and the full 180-item reading set is checked for complete passage links.
- `cargo test --offline --locked --all-targets` passed 277 tests. The ignored rotation simulation passed separately. Rust formatting and Clippy with warnings denied passed.
- `node tests/e2e-reading.mjs` covered all 180 answers in three batches, including grading, answer visibility, retries, Perfect Run and notebook checks. The separate offline preview passed 45 answer and excerpt checks with enlarged text at 320 px.
- Two disposable SQLite runs of `install-reviewed-authored` applied both batches in opposite orders. Both finished with 3,331 rows. All 90 new rows matched the catalogue. The 3,241 original rows and test counters were unchanged, both backups matched their pre-install state and integrity checks passed. A repeat installation was rejected.
- The 45 latest prompts had no exact normalised matches among the 6,867 comparison prompts. Similar wording was reviewed and a repeated prefix question was replaced.

## 2026-12-27 | Reading extension for BS4–BS6

Tested the proposed 45 questions on 0a0110c. The source report is [READING_EXTENSION_45.json](READING_EXTENSION_45.json).

- `python -m unittest discover -s scripts/tests` passed 75 tests.
- Rust tests passed 277 cases. The ignored daily rotation simulation passed separately. Formatting and Clippy passed.
- `node tests/e2e-reading.mjs` in frontend passed both batches, covering 45 passages and 135 answers, grading, retries and notebook behaviour. All 45 new questions also passed a separate 320 px browser run with enlarged text.
- Rehearsed `install-reviewed-authored` on temporary SQLite data with 3,241 prior records. The backup matched, 45 rows were added, all prior rows were unchanged, a duplicate install was refused and integrity and foreign key checks passed.

## 2026-12-27 | Upgrade 4 reading comprehension

Base `dd98ac5`. All local checks used disposable data.

- Two independent AI reviewers checked 30 original passages and all 90 questions against the cited NaCCA pages. Both solved 90/90 without keys, explanations or excerpts, reviewed language and readability, then rechecked the four revised sets. See [item evidence](UPGRADE_4_REVIEW.json). BS4 texts have 52–67 words, BS5 80–100 and BS6 94–122. This editorial review carries no external educator endorsement.
- `python3 scripts/build_reviewed_topics.py --check` and `python3 -m unittest discover -s scripts/tests` passed (71 tests). The first 3,141 question records matched the base. All 90 additions match the reviewed keys and unique evidence excerpts.
- Rehearsed `kwizbox-db-maintenance install-reviewed-authored` with a backup and batch `2026-12-27-reading-90`. The first concurrent rehearsal hit a pool timeout. The isolated rerun preserved 315 prior rows, inserted exactly 90 active matching records, passed integrity checks and refused a duplicate installation.
- In `backend-rust`, `cargo fmt --all -- --check`, locked offline builds of both binaries, Clippy across all targets with warnings denied and `RUST_TEST_THREADS=2 cargo test --locked --offline --all-targets --no-fail-fast` passed (276 tests). Two database tests that timed out under concurrent load passed on rerun.
- Ran the ignored `simulate_daily_rotation` separately. Reproduced the [scheduled expansion assumption](BUG_TRACKER.md) on unchanged main. Compared the corrected harness on the base and branch with `--ignored --nocapture`. All 2,624 ordered Daily exports matched across 82 selectors and 32 dates including the two lead-in days.
- In `frontend`, `VITE_API_URL='' npm run build` passed with a bundle size warning. `node --test tests/*.test.js` passed 141 tests. The gameplay browser runner passed 24 checks, `auth-offline.mjs` passed seven and `e2e-offline-start.mjs` passed nine.
- `node tests/e2e-rust-gameplay.mjs` passed the six core scenarios, earlier formats, learning, diagrams and reading. The reading suite exercised all 90 answers, retry handling and a 320px Perfect Run with revision and notebook practice. Fixed a test that assumed shuffled choice order. The combined run includes the upstream correction for an ambiguous answer locator. `node tests/e2e-jhs.mjs` passed its 45-item fixture.
- Python reference `pytest -q tests` passed 21 tests with ten warnings. Differential harness discovery passed eight tests and `run_differential.py` passed all 14 shared contracts.

## 2026-12-27 | JHS interactive practice proposal

Base `633c76b`. All checks used local code and disposable test data.

- Content review. The [45 records](JHS_INTERACTIVE_45.json) bind the item text, answer, explanation, indicator and source page to each question. Diagram hashes bind the nine drawings. A comparison against 6,647 distinct normalised prompts found no exact repeats. Similar questions were reviewed, with revisions to overlapping tasks. A separate calculation and ordering check covered 27 items.
- From the repository root, `python3 scripts/build_reviewed_topics.py --check` passed and `python3 -m unittest discover -s scripts/tests` passed 62 tests. The new tests check all 24 permutations for each of 27 sequence and pair tasks, all 16 masks for each multiple-answer item, and all four keys for each blank.
- From `backend-rust/`, `cargo fmt --all -- --check`, `cargo clippy --locked --offline --all-targets -- -D warnings` and `cargo build --locked --bins` passed. `cargo test --locked --offline --all-targets --no-fail-fast` passed 269 tests. `cargo test --locked --lib simulate_daily_rotation -- --ignored` passed separately.
- From `frontend/`, `node --test tests/*.test.js` passed 137 tests. `npm run build` passed with a chunk-size warning. `node tests/e2e-jhs.mjs` passed all nine five-question rounds at a 320-pixel viewport, including 36 marker positions.
- The maintenance CLI rehearsal preserved all 3,066 previous rows, verified the temporary backup and inserted 45 active rows. A second installation was rejected. The quiz API returned all 45 expected questions and all nine images. Correct and deliberately incorrect responses scored 45/45 and 0/45, respectively. No production database was used for the rehearsal.

## 2026-12-27 | Upgrade 3 matching and diagram labelling

Tested the paired client and Rust build against disposable data. The [review record](UPGRADE_3_REVIEW.json) covers all 90 prompts, 360 answer mappings and all 120 numbered targets across 18 original diagrams. Two independent blind AI reviews agreed with each final key and checked the citations and artwork. This is an editorial review. External teacher sign-off remains separate.

- `python3 scripts/build_reviewed_topics.py --check` passed. `python3 -m unittest discover -s scripts/tests -v` passed 59 tests. The bank audit returned zero issues across 3,066 items. Compared every earlier row to the 2,976-row baseline at `52dfa33`. Checked new stems against 7,964 normalized prior texts.
- Exercised `kwizbox-db-maintenance install-reviewed-authored` in plan and apply modes with backups and foreign keys on. The 150 previous upgrade rows stayed unchanged. All 90 new rows matched, were active and passed integrity checks. The CLI refused a duplicate installation.
- From `backend-rust/`, formatting, locked binary build and Clippy with warnings denied passed. `cargo test --locked --offline --all-targets --no-fail-fast` passed 269 tests. The ignored Daily simulation passed separately. Rust tested all 2,160 permutations, pack compatibility, admin validation, correction and replay.
- From `frontend/`, `npm run build` succeeded with a chunk-size warning. `node --test --test-reporter=tap tests/*.test.js` passed 136 tests after removing an answer word from a hint. Chromium fixtures verified both admin previews and save payloads, touch drag, keyboard, reset and missing-image fallback.
- `node tests/e2e-visual.mjs` submitted all 90 through the reviewed API, compared the served bytes of all 18 SVGs and checked a 320px Science round with Perfect Run, revision and notebook practice. A separate rewards-enabled fixture replayed submissions across all 240 questions in the three Free Play batches. Each earned one first-correct record, with no duplicates or foreign key errors.
- `node tests/run-gameplay-browser.mjs` passed 12 audit and 12 UI scenarios. `node tests/auth-offline.mjs` passed all seven auth race tests.
- From `backend/`, `./venv/bin/python -m pytest -q tests` passed 21 tests with ten warnings. The eight differential harness tests and 14 shared contract checks in `backend-rust/tests/differential/run_differential.py` passed.
- `node tests/e2e-rust-gameplay.mjs` passed six built-app browser journeys and the reviewed learning checks across all three batches. The combined shell stopped during offline startup. A standalone `node tests/e2e-offline-start.mjs` rerun passed all nine scenarios.

## 2026-12-27 | Interface icons

Frontend checks from `frontend/` on the branch based on `52dfa33` used Node 24 and Chromium with local API fixtures.

- `VITE_API_URL='' npm run build` succeeded. Vite retained the chunk size advisory.
- `node --test tests/*.test.js` passed 131/131, including an interface emoji regression check.
- `node tests/run-gameplay-browser.mjs` passed 12 gameplay checks and 12 UI checks. These include legacy XP and league icons, result copying and the PNG download.
- The built app showed no emoji in rendered text, empty icon SVGs or horizontal overflow in 14 sample views across the landing page, profile, badges, shop, leaderboard, challenge, settings, data preview, admin login, summary and share modal. The landing page, profile and leaderboard were checked in both themes.

## 2026-12-27 | Upgrade 2 with PR #94

The original Upgrade 2 branch passed [all 11 CI jobs](https://github.com/AmoakoBarnie/KwizBox/actions/runs/52070867017) at `27b0af5`. The branch then incorporated `e2d99c4` from main. Verify CI on the combined head separately.

- Rebuilt the paired client and server. Formatting, Clippy, 130 frontend tests, 55 catalogue and script tests, 21 Python reference tests, eight differential harness tests and 14 shared contracts passed.
- Repeated the batch installation rehearsal against the migrated schema. All 60 earlier items remained unchanged. All 90 new rows matched the reviewed catalogue. Duplicate installation was refused.
- Enabled rewards for one temporary test account with foreign keys on. Nine mixed packs covered all 150 items. After replaying every submission, each question still had a single correct response and one first-correct record. There were no foreign key violations. No production switches were changed.

## 2026-12-27 | Upgrade 2 interactive Free Play

Tested the combined feature through `f51a94e` against local disposable databases. The [review record](UPGRADE_2_REVIEW.json) covers all 90 items. Two independent AI reviewers checked each option and sequence without seeing the keys, matched the printed indicators on the cited pages and rechecked edits. No external teacher certification is claimed. A normalised screen found no matching stem among 7,874 earlier texts at `d8a74cf`.

- `python3 scripts/build_reviewed_topics.py --check` passed. `python3 -m unittest discover -s scripts/tests -v` passed 55 tests, including review hashes, class and subject balance, invalid keys and preservation of stored values.
- `kwizbox-db-maintenance install-reviewed-authored` planned and installed 90 reviewed rows with a backup after seeding the previous 60. It refused repeat installation. Both databases passed integrity and foreign key checks. All 60 earlier rows and all 90 new rows matched. A separate nine-pack Rust check submitted and replayed all 150 answers across both batches. Each question received exactly one credit.
- From `backend-rust/`, `cargo fmt --all -- --check`, `cargo clippy --locked --offline --all-targets -- -D warnings` and `cargo build --locked --offline --bins` passed. `cargo test --locked --offline --all-targets --no-fail-fast` passed 202 tests. The ignored Daily simulation passed separately. Coverage includes malformed selections, frozen keys, retry identity, notebook history, admin validation and legacy modes.
- From `frontend/`, `npm run build` passed with the existing large-chunk warning. `node --test --test-reporter=tap tests/*.test.js` passed 105 tests. A Chromium admin fixture verified both answer previews and save payloads. The mobile fixture checked drag, keyboard, reset and feedback at 320px.
- `node tests/run-gameplay-browser.mjs` passed 12 audit and 10 UI scenarios. `node tests/auth-offline.mjs` passed seven. `node tests/e2e-offline-start.mjs` passed nine. `node tests/e2e-learning.mjs` verified the 60 and 90 question batches, short Perfect Run results, revision and notebook practice. The browser part uses a four-question Science topic to stay within the unchanged 30-check limit, with all 90 new items also graded via submission.
- In `backend/`, with a disposable test secret, `./venv/bin/python -m pytest -q tests` passed 21 tests with ten warnings. The eight Python differential harness tests and 14 shared contract checks in `backend-rust/tests/differential/run_differential.py` passed.
- A standalone rerun of `node tests/e2e-rust-gameplay.mjs` completed all six built-app scenarios and the reviewed learning checks after the first combined shell process was terminated. An additional BS4 Science browser fixture scored 12/12 on Perfect Run with ten interactive and two picture items.

## 2026-12-27 | Offline library and rewards

- The combined candidate passed 261 tests with `cargo test --locked --all-targets --no-fail-fast`, plus `cargo fmt --all -- --check`, `cargo build --locked --bins` and `cargo clippy --locked --all-targets -- -D warnings`. Regression cases cover a quiz spanning the 21-day threshold and ineligible mission questions.
- The frontend production build and all 126 tests in `node --test tests/*.test.js` passed. The low-data regression simulates an older server ignoring the text-only filter. All 52 tests in `python3 -m unittest discover -s scripts/tests -v` passed.
- Browser checks use disposable fixture accounts and SQLite databases. Live verification is a separate release step.

## 2026-12-26 | Upgrade 1 Free Play formats

- Verified all 60 records against the cited pages in the Mathematics, English and Science curriculum PDFs. Two independent AI reviewers solved the questions without keys, checked the rendered diagrams, then rechecked all seven affected items after revisions. See [per-item evidence](UPGRADE_1_REVIEW.json). No external teacher approval is claimed.
- `python3 scripts/build_reviewed_topics.py --check` passed. `python3 -m unittest discover -s scripts/tests -v` passed 52 tests. Verified the immutable question and artwork hashes, both reviewers’ answers, topic paths and balanced coverage. No normalized duplicates were found in the baseline text screen.
- On a fresh database, `kwizbox-db-maintenance install-reviewed-authored` planned 60 inserts for `2026-12-26-free-play-60`, applied all 60 with a backup, and rejected a second installation. Integrity passed with zero foreign-key violations.
- In `backend-rust/`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked --bins` passed. `cargo test --locked --all-targets --no-fail-fast` passed 198 tests. The one ignored simulation passed separately with `cargo test --locked --lib simulate_daily_rotation -- --ignored`.
- In `frontend/`, `npm run build` passed with the existing chunk warning. `node --test tests/*.test.js` passed 101. `node tests/e2e-learning.mjs` exercised all 60 questions on Rust and temporary SQLite. Browser checks included a 320px quiz, rejected forged indices, save retries, mistake revision, the notebook and tutor. The fixture reported Python SQLite binding deprecation warnings.
- `node tests/run-gameplay-browser.mjs` passed 12 audit and 10 UI cases. `node tests/auth-offline.mjs` passed 7, `node tests/e2e-rust-gameplay.mjs` passed 6 and `node tests/e2e-offline-start.mjs` passed 9.
- In `backend/`, `./venv/bin/python -m pytest -q tests` passed 21 with 10 warnings. From the root, `python3 -m unittest discover -s backend-rust/tests/differential -p 'test_*.py' -v` passed 8 and `backend/venv/bin/python backend-rust/tests/differential/run_differential.py` passed 14/14 contract checks. No live content installation or physical Android testing was performed.

## 2026-12-26 | My Learning

Checked the application tree in `3e0df1b`, including Perfect Run from `400995f`. All database checks used disposable SQLite files.

- In `backend-rust/`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked --bins` passed. `cargo test --locked --all-targets --no-fail-fast` passed 197 with one ignored. `cargo test --locked --lib simulate_daily_rotation -- --ignored` passed the remaining test.
- In `frontend/`, `npm run build` passed with the chunk size warning. `node --test tests/*.test.js` passed 101/101. Tutor tests checked hint structure and independence from answer keys on all 2,826 reviewed questions and sampled retrieval behaviour. This does not assess the teaching quality of every hint.
- With Chromium 158 selected through `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`, `node tests/e2e-learning.mjs` passed with the reviewed catalogue. It exercises an SHS 1 guest, a short graded round, reload, notebook retry, hints, unchanged marks, plan credit, revision, report, map, journey, class switching, 320 and 1366 pixel widths and offline identity clearing.
- `node tests/run-gameplay-browser.mjs` passed 12 audit and 10 UI cases. `node tests/auth-offline.mjs` passed 7/7, `node tests/e2e-rust-gameplay.mjs` passed 6/6 and `node tests/e2e-offline-start.mjs` passed 9/9. The system Chromium launcher was missing its binary, so the checks used a separate local Chromium executable.
- Production, Android hardware and large account histories were outside these local checks.

## 2026-12-26 | Local Perfect Run and revision checks

- In `frontend/`, `npm run build` passed with the existing chunk size warning. `node --test tests/*.test.js` passed 90/90.
- `node tests/run-gameplay-browser.mjs` passed 12 audit and 10 UI cases. `node tests/auth-offline.mjs` passed 7/7. A parallel rerun caused a port 5173 conflict and a chooser timeout. Running the suites sequentially resolved both.
- `node tests/e2e-rust-gameplay.mjs` passed 6/6 and `node tests/e2e-offline-start.mjs` passed 9/9. The full 12/12 case checks that retrying a lost response credits one quiz.
- A fixture round scored 10/12, then 1/2 in revision with no extra quiz requests. Reload kept the original score and hid revision. The retry preserved all filters, used a different attempt ID and labelled a 5/5 result as practice. Checked the revision layout in Chromium at 320 pixels in both themes.
- In `backend-rust/`, `cargo fmt --all -- --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked --bins` passed. `cargo test --locked --all-targets --no-fail-fast` passed 191 with one ignored. `cargo test --locked --lib simulate_daily_rotation -- --ignored` passed the remaining test.
- In `backend/`, `./venv/bin/python -m pytest -q tests` passed 21 with 10 warnings. Against a disposable Python server, `node frontend/tests/smoke-auth.mjs` passed 37/37.
- From the root, `python3 -m unittest discover -s scripts/tests -v` passed 50 and `python3 -m unittest discover -s backend-rust/tests/differential -p 'test_*.py' -v` passed 8. `backend/venv/bin/python backend-rust/tests/differential/run_differential.py` passed 14/14 contract checks.
- Local Docker daemon access was unavailable. Container verification runs separately in GitHub Actions.

## 2026-12-26 | Local documentation checks against a4f6d86

- Built both Rust binaries with `cargo build --locked --bins`. A temporary database initialized with no foreign-key violations. The B6 English dry run planned 12 inserts and the local apply inserted 12. On port 18761, health and readiness returned success, Duel listed B6 English and a practice request returned 12 questions.
- `cargo fmt --all -- --check` and `cargo clippy --locked --offline --all-targets -- -D warnings` passed. `cargo test --locked --offline --all-targets --no-fail-fast` passed 191 tests with one ignored. The optional `cargo test --locked --lib simulate_daily_rotation -- --ignored` passed separately.
- The initial offline npm install lacked cached dependencies. After `npm ci --no-audit --no-fund`, running tests before building failed on missing `dist/sw.js`. `npm run build` succeeded with a large-chunk warning. Then `node --test tests/*.test.js` passed 85/85.
- From `frontend/`, `node tests/run-gameplay-browser.mjs` passed 11 audit and 10 UI cases. `node tests/e2e-rust-gameplay.mjs` passed 6/6 and `node tests/e2e-offline-start.mjs` passed 9/9.
- Reproduced 2,826 unique reviewed IDs across 73 class–subject pools. Checked relative Markdown links and anchors in the edited files. These local checks did not inspect Fly, run an Android build or establish hosted CI status.

## 2026-12-25 | Adaptive Free Play and recall

- Rust `cargo test --locked --offline --all-targets --no-fail-fast` passed 185 tests. Coverage includes due boundaries, topic and level matching, cross-player isolation, exclusions, Daily stability and single credit. Clippy passed with warnings denied.
- Frontend `node --test tests/*.test.js` passed 85 tests. `node tests/run-gameplay-browser.mjs` passed both suites including the new delayed-recall case. The initial run caught BUG-075. A 390px production-build check also confirmed Next works after recall.
- Local `node tests/e2e-rust-gameplay.mjs` passed 6/6 on the initial build. `node tests/e2e-offline-start.mjs` passed 9/9 on the rebuilt worker. Run CI on the exact final tree before release.

## 2026-12-25 | Basic 6 English candidate

- Local `python -m unittest discover -s scripts/tests`: 50 passed, including content/mapping, exact evidence, additive install and Daily projection regression. Integrated CI and production proof remain pending.

> Part of `docs/05-testing/`. **Evidence log** — commands run, date, actual
> outcome. Never record an expectation as a result. Append only.

## 2026-11-10 — Initialization session

*No application tests were run this session* — the runtime environment
(`backend/venv`, `frontend/node_modules`) was deliberately not carried to the
new repository home (regenerate per ENVIRONMENT_SETUP.md before first run).
The session's verifications were repository-level:

| Check | Command | Result |
|---|---|---|
| Local vs GitHub divergence | `git fetch origin && git log origin/main..main` | local ahead 4, behind 0 (pre-migration) |
| Repo clone integrity | `git clone` (608 files) | success, working tree clean |
| Question bank copy integrity | `md5sum` both copies | identical: `510732c34ee9893b65723a218d121bb9` |
| Branch tracking fix | `git branch --set-upstream-to=origin/main main` | success |
| NTFS symlink risk | `find . -type l` | none found |
| DB facts for docs | `python3 -c "import sqlite3 …"` | 7,710 questions; 38 users; 141 sessions; 16 subjects; 12 class levels; 13 model classes in `models.py` |
| Loose work capture | `git add … && git commit` | `cf1d9be`, 5 files, tree clean |

## 2026-11-10 — PR #2 review, merge, and question import

| Check | Command | Result |
|---|---|---|
| PR branch structural QA (180 questions) | `python3` analysis of extracted branch JSON | 180/180 valid: answer letters match `answer_index`, 4 distinct options, explanations present, classes B4–B9, subjects Math/Science/Computing |
| Intra-batch duplicates | normalized-text comparison | 0 duplicates |
| Cross-DB duplicates (vs live bank) | normalized text vs all DB questions | 0 of 180 already present (bank was 7,710) |
| Content sample review | 12 random questions read | all correct & curriculum-aligned; explanations match answers; Ghanaian context present |
| Merge PR #2 | `git merge --no-ff origin/manus/add-180-questions-546-725` | clean 'ort' merge (commit `40e155d`), 3,241 insertions in `scripts/questions.json`, no conflicts |
| Pre-import backup (mandatory) | `cp trivia.db <private-snapshot>` + `md5sum` | identical hashes `510732c34ee9893b65723a218d121bb9` |
| Import into live DB | `python3 scripts/import_pr2_180.py` | before 7,710 → added 180, skipped 0 → after **7,890**; all 180 verified present; distribution B4–B9 ×30, Math/Science/Computing ×60 |
| Post-import spot-check | direct row query (id 36948846) | options mapped in order, `answer_index` 0 = "7,402" ✓, explanation intact, `is_active`=1, `question_type`='mcq' |
| New bank totals | DB queries | **7,890 questions** — mcq 7,816 + image_mcq 74; Math 3,395 · Science 1,415 · Computing 724; B4 559 · B5 586 · B6 595 · B7 900 · B8 574 · B9 644 |

> Note: app-level tests (backend serving the new questions) were **not** run —
> no runtime environment exists yet (M1 deferred by owner). DB-level
> verification only. Run `smoke-auth.mjs` + a quiz-pack spot check when M1
> environment setup is authorized.

## 2026-11-10 — First GitHub push, first CI run, CI repair

| Check | Command / method | Result |
|---|---|---|
| Push 9 local commits to GitHub | `git push origin main` (after pre-flight: ahead 9 / behind 0, no `.env`/DB files in diff) | fast-forward `9077758..e0366a9`; local `main` = `origin/main` |
| PR #2 state on GitHub | PR page check | auto-marked **Merged** (closed) once `40e155d` landed — no manual close needed |
| CI run #1 (first-ever run of `ci.yml`) | Actions run `42805071620` on `e0366a9` | **failure** — `frontend` ✅ build; `secret-scan` ❌ at "Install gitleaks" (0s); `smoke` ❌ at "Start backend" (~41s health-poll timeout) |
| gitleaks asset name | GitHub release API for v8.18.0 | no `linux_amd64` asset exists → download 404; actual asset is `linux_x64` |
| smoke root cause | code read: `seed_admin.py` + `ci.yml` env block | `seed_super_admin()` calls `sys.exit(1)` when `ADMIN_PASSWORD` unset; job set only `DATABASE_URL` + `JWT_SECRET` → backend exited at startup, health poll exhausted its 40×1s |
| Local gitleaks full-history scan | `/tmp/opencode/gitleaks detect --source . -v` (binary sha256 `6e19050a…` verified against official checksums; v8.18.0) | **52 commits scanned, no leaks found**, exit 0 — pushed history contains no gitleaks-detectable secrets |
| Shallow-checkout scan coverage | depth-1 clone + same gitleaks command | only **1 commit** scanned → CI checkout needs `fetch-depth: 0` (added) or the gate covers just the latest commit |
| Fly Deploy run #1 (first-ever run) | Actions run `42805071750` | failed after 14s — `FLY_API_TOKEN` repo secret never configured; **nothing was deployed** (failed at auth, pre-deploy) |
| Workflow YAML validity after edits | `python3 -c "yaml.safe_load(…)"` | both `ci.yml` and `fly-deploy.yml` valid |
| CI run #2 (fix commits `b2dd269` + `a3a32b2`) | Actions run `42805908080` | **success** in 32s — all 3 jobs green: frontend build ✅; smoke ✅ (backend started with throwaway `ADMIN_PASSWORD`, all smoke checks passed); secret-scan ✅ (gitleaks installed + full scan clean) |
| Fly Deploy gate effective | Actions API: runs of `fly-deploy.yml` | push of `a3a32b2` triggered **no** deploy run (workflow is now manual-only, `workflow_dispatch`) |

> Fixes shipped as `b2dd269` (ci.yml: `linux_x64` asset name, `fetch-depth: 0`,
> throwaway `ADMIN_PASSWORD` for the smoke job) and `a3a32b2` (fly-deploy.yml
> gated to `workflow_dispatch` — hosting deferred by owner). Both CI failures
> were **latent workflow bugs, not regressions from the PR #2 merge**: these
> workflows had never run before this push, and nothing reads
> `scripts/questions.json` at backend startup (verified by code read).

## 2026-11-10 — BUG-007 history purge (owner-approved "remove password from public")

The repository history was checked after the approved rewrite. Historical objects can remain on the provider even after a clean branch scan. Keep the detailed incident evidence private.
## 2026-11-10 — Admin password reset + host-platform teardown (owner directives)

| Check | Command / method | Result |
|---|---|---|
| Administrator reset | Local verification against the private database | Password replacements verified. Keep records off-repository. |
| Stale Fly deployment discovered | `curl https://kwizbox-still-bush-3080.fly.dev/health` | **200 — a live KwizBox backend was still running**, deployed 2026-11-04 (pre-relocation code, pre-rotation JWT secret → forgeable tokens); no volumes (no data at risk) |
| Fly app destroyed (owner: "delete the host platforms not working") | `flyctl apps destroy kwizbox-still-bush-3080 --yes` (flyctl authenticated as owner) | "Destroyed app kwizbox-still-bush-3080"; URL now dead (curl 000). A suspended `fly-builder-*` app remains (harmless Fly infrastructure) |
| Host-platform artifacts removed from repo | `git rm` (76 files) | `fly.toml`, root `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `railway.toml`, root `.htaccess`, `_backup/php-backend/` (dead InfinityFree/PHP platform — its domain no longer resolves), `_backup/vercel.json`, `frontend/.env.production.bak_kwizbox`, `frontend/.env.production.lan_bak` |
| Dead-platform URL checks | curl | infinityfree.io: 000 (dead); fly.dev: destroyed (was 200) |
| Host-platform remote branches deleted | `git push origin --delete gh-pages flyio-new-files` | both deleted (local copies retained; gh-pages served a stale pre-rename "KwizBoz" build via GitHub Pages) |
| Docs synced to removal | DEPLOYMENT_GUIDE, brain.md, CLAUDE.md updated | no doc still claims Fly/Railway configs exist |

## Historical results (from git/brain.md evidence — not re-run today)

| Claim | Evidence | Date |
|---|---|---|
| Full E2E flow (guest → quiz → submit → leaderboard) verified | commit `59cae97` "Add full-app end-to-end smoke test" + roadmap Done | 2026 (pre-relocation) |
| Mascot locomotion: traverse span, facing flips, bob amplitude measured | `measure-locomotion.mjs` (asserts in script) | 2026 |
| Reduced-motion: mascots hold still | `verify-reduced-motion.mjs` | 2026 |
| SQLite→Postgres migration script proven (9,276 rows, 3 bugs fixed) | roadmap Done + `migrate_sqlite_to_pg.py` | 2026 |
| Emulator full guest→quiz→submit flow (Android 11, TCG) | roadmap Done | 2026 |
| CI green with smoke + gitleaks | `.github/workflows/ci.yml` (verify last run on GitHub before relying on it) | — |

> **Rule for future sessions:** every test run gets a row here with the exact
> command, the date, and the real outcome (including failures). Screenshots/
> logs for release milestones may be committed under `docs/05-testing/artifacts/`.

## 2026-11-11 — Environment repair, concurrent-agent audit, early e2e findings

| Check | Command | Result |
|---|---|---|
| Dev env rebuilt (after concurrent agent deleted venv/node_modules) | `backend/venv/bin/pip install -r requirements.txt` | OK — fastapi 0.115.0, **bcrypt 4.0.1 pin honored** |
| Backend started | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001` | UP on 8001; `/health` → `{"status":"ok","service":"KwizBox"}` (docs record `"kwizbox"` — case mismatch, cosmetic) |
| DB backup before e2e | `cp trivia.db → <private-snapshot>`; md5 | md5 `c22ca0788cae366550f7ab3fbbb54952` (matches live DB; 3,489,792 bytes; 7,890 questions, 4 admin accounts verified present) |
| Backend pytest | `ADMIN_PASSWORD=<throwaway> ./venv/bin/python -m pytest tests/ -q` | **4/4 FAILED** — `/quiz/pack` and `/quiz/submit` return **401 "Not authenticated"** to cookie-less callers (live curl confirms submit 401); one response-shape mismatch (`KeyError: 'correct'`); tests also need `pytest`+`httpx` installed manually (absent from requirements.txt). Probable link to the 2026-11-10 guest-form submit bug → BUG-009. Full e2e paused at owner request |
| Concurrent agent (Hermes) audit | `~/.hermes/logs/process-results/*.json`, `git status`, `stat` | Purge 08:52–08:57 (284 tracked files in 4 batches: venv/node_modules/DB backups → `_backup models scripts` → root docs → `.agents .hermes .vite`); **re-executed 09:01–09:21 after restore**; deleted both DB safety backups + untracked `INITIALIZATION_REPORT.md` + 5 `frontend/debug-*.mjs`; broke host system-Python fastapi (user-site files stamped 09:09:23). Working tree restored to `89cbee7` **twice** via `git restore .` (all 281–284 tracked deletions recovered; nothing committed by it) |
| System Python integrity | `/usr/bin/python3 -c "import fastapi"` | **BROKEN** — `ImportError: cannot import name 'PYDANTIC_V2'` from `~/.local/lib/python3.12/site-packages` (BUG-008). Repo venv unaffected. |
| Protected-files verification | `for f in README.md AGENTS.md … scripts/questions.json models/README.md _backup/preview …` | All OK after second restore |

## 2026-11-11 — Engagement upgrade session (owner approved all 6): Group A challenge-flow fix

Context: owner approved all six engagement upgrades. Pre-flight DB backup taken before any
backend change (md5 verified). Playwright browser still unavailable (version mismatch —
BUG-012), so verification = live-server curl chains + `npm run build` + synthetic unit checks.

| Check | Command | Result |
|---|---|---|
| DB backup before engagement work | `cp backend/trivia.db backend/<private-snapshot>`; `md5sum` both | md5 `445abb45c02fbf8b511ff6971efddf5b` — **matches live DB** (3,489,792 bytes) |
| Frontend production build (all Group A client edits) | `npm run build` (frontend/) | **OK** — 1058 modules, built in 19.77 s (pre-existing >500 kB chunk warning, unchanged) |
| Backend imports with Group A edits | `venv/bin/python -c "import src.main"` | OK |
| Challenge chain e2e — pack determinism | curl: `POST /auth/register` ×2 users, `POST /quiz/challenge/create` (B4/Science → code `73MSSD`), `GET /quiz/challenge/{code}/questions` as both users | Both players get the **same 12 question IDs in the same order**; no `answer_index` leak in payload; 12 questions returned |
| Challenge chain e2e — server-authoritative grading + duplicate guard | curl: `/quiz/check` per question (client flow), `POST /quiz/challenge/73MSSD/submit` ×2 players, resubmit | B: 12/12 correct → **150 pts** (session 480); A: 7/12 → **95 pts** (session 481); second submit by same player → **HTTP 409**; `GET /compare` ranks both (150 > 95) |
| Challenge completion flip (autoflush bug fix) | curl chain on fresh code `746MAV` after `db.flush()` fix; DB inspected via `python3 -c "import sqlite3 …"` | Before fix: 2 players completed but `challenges.status` stayed `open` (pending `existing_cs.status` invisible to the count query — `autoflush=False`). After fix: second submit flips status → **`completed`** in DB and `/compare` |
| Challenge T/F option packing | synthetic `Question(question_type='true_false', option_c='', option_d='')` through `q_to_public_dict` | `['True','False']` (2 options) — matches `/quiz/pack` packing; mcq → 4 options. Live DB has 0 T/F rows (BUG-004), so verified synthetically |
| Backend pytest regression check | `git stash` → `pytest tests/ -q` → `git stash pop` | **4 errors both with and without my changes** (TestClient lifespan `CancelledError`, environment-level) — pre-existing, not caused by Group A. `pytest`+`httpx` were installed into the venv for this check only (requirements.txt untouched) |
| System Python (BUG-008 recheck) | `/usr/bin/python3 -c "import fastapi, pydantic"` | **OK now** — fastapi 0.162.4 / pydantic 2.9.2 imports clean (the broken user-site install was repaired by the concurrent session; BUG-008 marked Resolved) |
| Test-users cleanup | admin status endpoint | Two `e2e-chal-a/b-*` users + 4 quiz sessions (480–483) left in dev DB — dev-only data, harmless; delete via admin users screen if the owner wants them gone |

## 2026-11-12 — Full end-to-end test pass (owner request: "test the app end to end")

Context: Group B (XP/levels/leagues, streak calendar, school leaderboard, avatar fix) was
code-complete but unverified in a browser. Playwright was unblocked by installing the
matching headless-shell build. Dev API access moved to the **same-origin Vite proxy**
(`VITE_API_URL=` empty) because Chrome drops the cross-site `Secure` cookie between
`localhost:5174` and `127.0.0.1:8001` — the app appeared to register but had no session.

| Check | Command | Result |
|---|---|---|
| Backend test suite | `backend/venv/bin/python -m pytest tests/ -q` | **4 passed** (5 warnings) — BUG-009 regression coverage now green |
| Frontend production build | `npm run build` (frontend/) | **OK**, 1,371.13 kB JS / 38.91 kB CSS (pre-existing >500 kB chunk warning only) |
| Route smoke — all pages render, no fatal errors | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes** (landing, chooser, play, challenge, quiz, summary, leaderboard, profile, settings, admin, 3 policy pages) |
| UI journey — register → play → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS** — sign-up with class/age/sex, `/auth/me` cookie session, 9 questions answered, summary rendered |
| UI journey — guest | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** — guest session, age/gender persisted, `is_guest` |
| UI journey — engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS** — Best-streak card + day-streak chip; Profile XP bar (`20 / 100 pts → Level 2`), Bronze league chip, 56-cell streak calendar with today lit; new badges listed; avatar PATCH 200 + persisted `skin=deep` + selected after reload; 5 leaderboard tabs; Schools board rows; **0 page errors** |
| API end-to-end | `KWIZBOX_ADMIN_USERNAME="$ADMIN_USERNAME" KWIZBOX_ADMIN_PASSWORD=… node tests/full-e2e.mjs` | **37/37 PASS** — register/login cookies (HttpOnly/Secure/SameSite=Strict), `/auth/me`, guest, anonymous 401 guard, 7 security headers, register rate-limit 429, quiz pack/check, admin token (good + bad creds), full challenge create→questions→submit→compare |
| Dev-cookie origin fix | `curl -X POST http://localhost:5174/auth/register` | 200 through the Vite proxy with `Set-Cookie: kwizbox_access=…; HttpOnly; SameSite=strict; Secure` — session stored first-party, browser `/auth/me` 200 |
| New bug found during the pass | Playwright page-error capture | **BUG-013**: `/profile` crashed with *"Rendered more hooks than during the previous render"* — `useState` calls sat below the `if (!user) return` early exit. Fixed by hoisting avatar state above the return and syncing it from `user.avatar`; re-ran the engagement suite 18/18 |
| Suite re-run after the fix | route-smoke + all 4 UI/API suites + build + pytest | All green as recorded above |

Notes:
- Admin credentials are no longer hardcoded in `full-e2e.mjs`; supply `KWIZBOX_ADMIN_USERNAME` / `KWIZBOX_ADMIN_PASSWORD`. The dev DB's `admin` account has an older local password, so the run used the `<admin-user>` super-admin account from the 2026-11-10 reset.
- Rate-limited suites need a ~60 s quiet window before re-running (register 10/min, admin token 5/min).
- Test users created this session: `e2e_mwdo…`, `e2e_eng_…`, `dbg…`, `proxytest_…` in the dev DB (harmless; dev-only).

## 2026-11-12 — Engagement Group C: mascot animation/style/gender + PNG share card

Context: the GLB clips were inspected directly before coding — the exports name
clips `idle_youth_Mascot_Rig`, `celebrate_shs_Mascot_Rig`, … while only `walk`
is bare — confirming why every non-walking 3D mascot T-posed (BUG-015).

| Check | Command | Result |
|---|---|---|
| Clip-name resolver unit checks | `node tests/verify-mascot-clips.mjs` | **9/9 PASS** — exact `walk`, suffix `idle`/`celebrate`/`encourage`, `Armature|idle` style, case-insensitivity, null/empty safety |
| GLB clip inventory | GLB JSON-chunk parse | `walk`; `idle_*_Mascot_Rig`; `celebrate_*`; `encourage_*`; `blink_*` in all four models (youth/shs × male/female) |
| Group C browser e2e | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS** — 3D resolves `idle_youth_Mascot_Rig`; 2D toggle unmounts canvases, persists `kwiz_mascot_style=2d` across reload; back to 3D; gender PATCH 200 + server `female` + reload uses `data-model="female"`; Summary walking clip = `walk`; **Save PNG** downloads `kwizbox-<nick>-2026-11-12.png`, 658,479 bytes, signature PNG, **1080×1350**; **Share Image** falls back to download where File Share is unsupported; 0 page errors |
| Summary refresh fallback (new bug BUG-014) | browser repro + rerun | Seeded `kwizbox_last_result` then opened `/summary`: previously rendered “No results to show.” because the component called `setTriedStorage()` during render (tree discarded) and its effects sat below the early return. Fixed with a lazy `useState` read + unconditional effects. Now renders and the PNG test above passes |
| Regression — engagement UI | `node tests/e2e-engagement.mjs` | **18/18 PASS** |
| Regression — routes | `node tests/route-smoke.mjs` | **13/13 PASS** |
| Regression — register journey | `node tests/e2e-register.mjs` | **15/15 PASS** |
| Regression — backend | `./venv/bin/python -m pytest tests/ -q` | **4 passed** |
| Production build | `npm run build` | **OK** (same pre-existing chunk warning) |



## 2026-11-12 — Engagement Group D: live duel room (display-only WebSocket)

Context: a duel reuses the existing challenge code and deterministic question
pack. The new `/ws/duel/{code}` relay carries presence/progress/finish only;
scores remain server-authoritative via `/quiz/challenge/{code}/submit` (see
`docs/adr/0002-live-duel-relay.md`).

| Check | Command | Result |
|---|---|---|
| Duel relay backend tests | `./venv/bin/python -m pytest tests/test_duel_ws.py -q` | **3/3 PASS** — two clients share presence; progress/finished relayed to the rival only; numeric fields clamped; a late `progress` cannot un-finish a player; `joined` snapshot includes peers' last progress; `<script> Ada` sanitises to `script Ada`; invalid room code closes with 1008 |
| Full backend suite | `./venv/bin/python -m pytest tests/ -q` | **7 passed** (4 existing + 3 duel) |
| Two-player browser e2e | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS** — two isolated contexts register; creator makes code `39EJQE`; creator lobby goes live and waits; joiner sees creator; creator sees joiner arrive; 2 lobby avatars; both enter the quiz and see each other in `.duel-strip`; rival advance reads `1/12`; after the joiner answers all 12 and reaches Summary the creator sees `🏁 … Finished · 8/12`; **0 page errors** |
| Dev transport | Vite proxy `/ws → ws://127.0.0.1:8001` (`ws: true`) | Handshake is same-origin so the HttpOnly `kwizbox_access` cookie authenticates the room; nickname comes from the account, not the query string |
| New bug found (BUG-016) | browser repro | Creator page showed **“Not signed in”** despite a valid cookie session: `Challenge.jsx` still checked the now-always-null `token` state. Guard removed; creator flow green in the e2e above |
| Regression — engagement UI | `node tests/e2e-engagement.mjs` | **18/18 PASS** |
| Regression — mascot/share UI | `node tests/e2e-mascot-share.mjs` | **18/18 PASS** |
| Regression — routes | `node tests/route-smoke.mjs` | **13/13 PASS** |
| Regression — register journey | `node tests/e2e-register.mjs` | **15/15 PASS**, exit 0 |
| Production build | `npm run build` | **OK** (same pre-existing >500 kB chunk warning) |

Notes:
- Restart the backend after deploying: the relay lives in process memory and is
  registered in `main.py`. Restart Vite after editing `vite.config.js` so the
  `/ws` proxy is active.
- Rooms are single-worker by design; a multi-worker deployment would need a
  shared pub/sub layer (documented in the ADR).
- Test users from this pass: `e2e_duel_a_…`, `e2e_duel_b_…`, `dbg_duel_…`
  (dev-only, harmless).

## 2026-11-13 — Restore `models/` + `scripts/` and documentation sync

Owner decision: restore the two documented source libraries from before
`e013937` (the unrelated `.agents/skills` deletions stay deleted).

| Check | Command | Result |
|---|---|---|
| Restored file count | `git checkout e013937^ -- models scripts` | **70 files** (26 MB models + 2.4 MB scripts), staged as additions; no other paths touched |
| Manifest integrity | `models/README.md` verification one-liner | **26/26 assets OK** — after recording the committed md5/bytes for the four masters and preserving the export checksums as `source_md5`/`source_bytes` |
| Runtime copy parity | `cmp models/models/<slug>.glb frontend/public/assets/mascots-v2/animated/<shipped>` | **4/4 identical** (`shs_male`, `shs_female`, `youth_male`, `youth_female`) |
| Docs reference check | grep for `models/`, `scripts/`, `VITE_API_URL`, `localStorage` auth, Fly URL | All restored paths resolve; dev guides now describe cookie auth + same-origin proxy; only the known `.env.production` Fly URL remains, flagged for M3/M4 |
| Code impact | none — assets/docs only | No backend/frontend source changed; earlier Group A–D test results remain valid |

Notes:
- `scripts/seed.py` was never at the repo root; it lives at `backend/scripts/seed.py`
  and resolves `../scripts/questions.json`, which is back.
- `frontend/.env.production` still points at the retired Fly URL; replacing it
  requires an approved production backend URL.

### Follow-up — hardcoded admin password scrub (BUG-017)

| Check | Command | Result |
|---|---|---|
| Hardcoded password gone | `grep -rn "Admin@1234" backend/curriculum` | **No matches** — 8 scripts now use `admin_auth.admin_token()` / `ADMIN_PASSWORD`; docs table replaced with a no-credentials note (the value appears only in BUG-017's description) |
| Helper compiles | `python -m py_compile admin_auth.py check_*.py update_topics.py push_questions.py` | **OK** (9 files) |
| Graceful failure | inspect `admin_auth.admin_token()` | Raises `SystemExit("Set KWIZBOX_ADMIN_PASSWORD…")` when the env var is missing; no default secret |
| Docs | `docs/APP_DOCUMENTATION.md`, `docs/UPGRADE_PLAN_AVATAR_CHALLENGE.md` | Plaintext test-account passwords removed |

The `password123` string still appears as a distractor option inside a quiz
question (`scripts/incoming_204_303.json`); it is question content, not a
credential.

## 2026-11-13 — Full end-to-end regression (post-restore)

Environment: dev stack at `98b69b9` — backend `:8001` (SQLite dev DB), Vite
`:5174` with the same-origin proxy and `/ws`. Suites were run sequentially with
65 s gaps so the register rate limit (10/min) reset between them. Admin checks
used `KWIZBOX_ADMIN_USERNAME="$ADMIN_USERNAME"` + `KWIZBOX_ADMIN_PASSWORD` from the local
credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay tests | `./venv/bin/python -m pytest tests/ -q` | **7 passed** (3.61 s) |
| 2 | Production build | `npm run build` | **OK** (17.04 s; only the pre-existing >500 kB chunk warning) |
| 3 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 4 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors |
| 5 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** (cookie session, age/gender persisted, `is_guest`) |
| 6 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 7 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 8 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `8YJZ7S`; lobby presence, rival strip `1/12`, `Finished`; 0 page errors |
| 9 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” (auth/cookie, headers, rate limits, quiz, admin, challenge compare) |

**Outcome:** 9/9 suites green, no new bugs found (BUG-017 remains the only
change since the last full pass). Test users created during this run:
`e2e_mwestgyd`, `e2e_eng_mwesxmou`, `e2e_mascot_mwet07ud`, duel pair
`e2e_duel_*`, plus full-e2e `fullci_*` (dev DB only, harmless).

Raw log: `/tmp/opencode/e2e-2026-11-13.log` (local, not committed).

## 2026-11-13 — Offline practice (device-local packs + local grading)

Environment: dev stack with the offline changes — backend `:8001` (SQLite dev
DB), Vite `:5174` (same-origin proxy incl. `/quiz/offline-pack`). The backend
test suite uses an isolated temp SQLite DB, so the live dev DB is untouched.

| Check | Command | Result |
|---|---|---|
| Backend suite (incl. new offline test) | `./venv/bin/python -m pytest tests/ -q` | **8 passed** (5.94 s first run; 2.06 s in the regression) |
| Answer key only on the offline endpoint | `test_offline_pack_returns_answer_key_without_side_effects` | `/quiz/pack` has no `answer_index`/`explanation`; `/quiz/offline-pack` returns `answer_index=2` + explanation + 4 options |
| No live side effects | same test, DB assertions | **0** `QuizSession` and **0** `UserQuestionSeen` rows after an authenticated download |
| Daily challenge refusal | same test, `daily: true` | **HTTP 400** |
| Frontend unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** — scoring parity (base/speed/streak), result shape, unknown-question rejection, storage fallback |
| Production build | `npm run build` | **OK** (7.55 s first run; 5.25 s in the regression; only the pre-existing >500 kB chunk warning) |
| Offline browser e2e | `node tests/e2e-offline.mjs http://127.0.0.1:5174` | **19/19 PASS** |
| Live endpoint spot check | `curl POST /quiz/offline-pack` | 200; keys include `answer_index` + `explanation`; `/quiz/pack` still leaks neither |

Offline e2e details (headless Chromium, 412×915, one context):
1. `/choose-quiz` renders the offline card; save downloads exactly one pack.
2. The selected topic (B4 Mathematics / Algebraic Expressions) had **9**
   questions, so the test asserts against the actual pack size, not a hardcoded
   12.
3. `context.setOffline(true)` switches the card status to offline; the saved
   pack starts at `/quiz?offline=true` and shows the device-only banner.
4. All 9 questions are answered and graded locally; Summary shows the offline
   banner, lists all 9 reviews, shows a score (sample run: 20 pts), hides the
   leaderboard action, and stores `offline: true` / `session_id: 0` / `total: 9`.
5. **Zero** `/quiz/*` or `/auth/*` requests were made after going offline; no
   uncaught page errors.

Notes:
- Storage: IndexedDB `kwizbox-offline-practice` / store `packs` / key `active`;
  localStorage fallback `kwizbox_offline_practice_pack`; media cache
  `kwizbox-offline-media` (removed by “Remove”).
- Pack size is capped at 12 but depends on the pool; a topic may yield fewer.
- Web caveat: with the PWA service worker disabled, an offline page reload needs
  a connection even though an open app keeps working. Native/Capacitor bundles
  the shell.
- No product bugs found. The first e2e run failed only because the test assumed
  12 questions; the assertion now uses the real pack size.

## 2026-11-13 — Full end-to-end regression (offline practice)

Environment: dev stack with the offline changes — backend `:8001` (SQLite dev
DB), Vite `:5174` with the same-origin proxy incl. `/quiz/offline-pack` and
`/ws`. Suites ran sequentially with 65 s gaps so the register rate limit
(10/min) reset. Admin checks used `KWIZBOX_ADMIN_USERNAME="$ADMIN_USERNAME"` +
`KWIZBOX_ADMIN_PASSWORD` from the local credentials file.

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay/offline tests | `./venv/bin/python -m pytest tests/ -q` | **8 passed** (2.06 s) |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** (63 ms) |
| 3 | Production build | `npm run build` | **OK** (5.25 s; only the pre-existing >500 kB chunk warning) |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | **19/19 PASS** — download, `setOffline(true)`, 9-question pack played, Summary device-only banner, zero quiz/auth requests offline |
| 6 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors (`e2e_mweulfm2`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** (cookie session, age/gender persisted, `is_guest`) |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors (`e2e_eng_mweupll7`) |
| 9 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors (`e2e_mascot_mweus9k1`) |
| 10 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `AAGXHE`; lobby presence, rival strip, `Finished`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” |

**Outcome:** 11/11 suites green; no new bugs. Test users created this run:
`e2e_mweulfm2`, `e2e_eng_mweupll7`, `e2e_mascot_mweus9k1`, duel pair
`e2e_duel_*`, plus full-e2e `fullci_*` (dev DB only, harmless).

Raw log: `/tmp/opencode/e2e-offline-2026-11-13.log` (local, not committed).

## 2026-11-14 — Extra verification suites (policy, storage, mascot)

Environment: dev stack (backend `:8001`, Vite `:5174`) after BUG-018/019/020/021
fixes. Playwright Chromium with SwiftShader; each script run from `frontend/`.

| Check | Command | Result |
|---|---|---|
| Policy pages render | `node tests/policy-check.mjs` | **3/3 pages** — 10/11/14 sections, 886/840/748 words, Back button present, 0 page errors |
| Policy claims match code | `node tests/policy-facts.mjs` | **30/30 PASS** — cookie name/flags/expiry, real localStorage keys, offline IndexedDB/Cache Storage, SQLite, B4–S3, minors |
| Policy Back buttons | `node tests/back-button.mjs` | **3/3 PASS** — each policy returns to `/`; footer links correct |
| Settings → Clear Cache | `node tests/settings-clear.mjs` | **6/6 PASS** — guest session; 9 localStorage keys + IndexedDB pack + media cache seeded, all removed, success toast shown |
| 3D mascot render | `node tests/mascot-render-check.mjs` | **PASS** — 2 WebGL2 canvases, 4 GLBs HTTP 200, 143/1123 sampled pixels non-blank; no failed requests |
| Walk clip playing | `node tests/verify-walk-plays.mjs` | **2/2 canvases ANIMATING** (25 distinct frames each) |
| Reduced motion | `node tests/verify-reduced-motion.mjs` | **2/2 mascots STILL**, `no-motion` class applied |
| Stride geometry | `node tests/stride-geometry.mjs` | **PASS** — male leg band 7px + silhouette 113.3 cells; female silhouette 108.8 cells (dress hides leg width) |
| Stride silhouette | `node tests/stride-shape.mjs` | **PASS** — 140 frames; 16.0% of silhouette changes over half a cycle |
| Mascot clip resolver | `node tests/verify-mascot-clips.mjs` | **9/9 PASS** |

**Test-script corrections:** `mascot-render-check.mjs` now reads the WebGL
framebuffer directly (the old `drawImage()` path returned a blank bitmap), and
`stride-geometry.mjs` accepts either a leg-band swing or silhouette deformation
(the female model's dress masks leg width). Both were false failures; app code
was not changed. Details: BUG-021.

Raw logs: `/tmp/opencode/{policy-check,policy-facts,back-button,settings-clear,mascot-render-check,verify-walk-plays,verify-reduced-motion,stride-geometry,stride-shape,verify-mascot-clips}.log` (local, not committed).

## 2026-11-14 — Final full end-to-end regression (all green)

Environment: dev stack (backend `:8001`, Vite `:5174`), Playwright Chromium
with SwiftShader, 65 s between suites so IP rate limits reset. Admin checks used
`KWIZBOX_ADMIN_USERNAME="$ADMIN_USERNAME"` + `KWIZBOX_ADMIN_PASSWORD` from the local
credentials file.

First run this day was **10/11**: the duel journey failed 9/10 while waiting for
the rival strip to advance to `1/12`. Root cause was a duplicate WebSocket
(reconnect/StrictMode) resetting the opponent's progress — **BUG-022**. After
the relay fix, backend tests passed **9/9**, the duel journey passed **13/13 on
three consecutive runs**, and the full regression was rerun clean:

| # | Check | Command | Result |
|---|---|---|---|
| 1 | Backend unit/relay/offline tests | `./venv/bin/python -m pytest tests/ -q` | **9 passed** (1.62 s) — includes the new reconnect test |
| 2 | Offline unit tests | `node --test tests/offlinePractice.test.js` | **4/4 pass** |
| 3 | Production build | `npm run build` | **OK** (only the pre-existing >500 kB chunk warning) |
| 4 | Route smoke | `node tests/route-smoke.mjs http://localhost:5174` | **13/13 routes**, no fatal errors |
| 5 | Offline practice e2e | `node tests/e2e-offline.mjs http://localhost:5174` | **19/19 PASS** |
| 6 | Register → quiz → summary | `node tests/e2e-register.mjs http://localhost:5174` | **15/15 PASS**, 0 page errors (`e2e_mwg1x8rv`) |
| 7 | Guest journey | `node tests/e2e-guest.mjs http://localhost:5174` | **5/5 PASS** |
| 8 | Engagement surfaces | `node tests/e2e-engagement.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 9 | Mascot + PNG share | `node tests/e2e-mascot-share.mjs http://localhost:5174` | **18/18 PASS**, 0 page errors |
| 10 | Live duel (two contexts) | `node tests/e2e-duel.mjs http://localhost:5174` | **13/13 PASS**; challenge `FULGM4`; 0 page errors |
| 11 | Full API e2e | `KWIZBOX_TEST_URL=http://127.0.0.1:8001 node tests/full-e2e.mjs` | **37 passed, 0 failed** — “FULL APP END-TO-END PASSED” |
| 12 | Security smoke (last, trips limits) | `node tests/smoke-auth.mjs` | **28 passed, 0 failed** — cookie flags, `/auth/me`, headers, 429s, bad admin creds |

**Outcome:** 11/11 regression suites + 12/12 including the security smoke; all
extra policy/storage/mascot suites recorded above are green on the same code.
No product failures remain.

**Test isolation:** backend pytest ran against its throwaway SQLite DB.
Live dev DB question count stayed **7,922** (including the 32 probe rows from
the earlier isolation bug); probe users stayed at **4**. E2E journeys added
test accounts to the dev DB as expected (270 users total after the runs).

Raw logs: `/tmp/opencode/e2e-final-2026-11-14.log`,
`/tmp/opencode/e2e-full-2026-11-14.log` (first 10/11 run),
`/tmp/opencode/smoke-auth.log`, `/tmp/opencode/duel-rerun*.log` (local, not
committed).

## 2026-11-14 — Static-build CSP fix (BUG-023)

The backend-served build at `:8001` showed both hero mascots as untextured gray
figures. Diagnosis: GLTFLoader decodes embedded textures to `blob:` URLs, but
the API's CSP allowed only `img-src 'self' data:` / `connect-src 'self'`; the
browser blocked every texture (and the Google Fonts stylesheets). Vite dev at
`:5174` was unaffected because it does not send the API CSP.

Fix: allow `blob:` for `img-src`, `connect-src`, and `worker-src`, and allow
`fonts.googleapis.com` / `fonts.gstatic.com`. Verified:

| Check | Result |
|---|---|
| Backend tests | **9 passed** |
| Mascot colours at `:8001` | **Restored** — screenshot shows skin tones, white/blue uniform, brown bag, striped socks; no blob/connect CSP errors, no failed requests |
| Routes at `:8001` | **13/13** |
| Guest journey at `:8001` | **5/5** |
| Security smoke | **30 passed, 0 failed** — includes new assertions that CSP allows blob textures and Google Fonts |

Raw logs: `/tmp/opencode/smoke-auth-csp.log`,
`/tmp/opencode/route-smoke-8001.log`, `/tmp/opencode/guest-8001.log`;
screenshots `/tmp/opencode/mascot-5174.png` (correct dev), `mascot-8001.png`
(gray before fix), `mascot-csp-fixed.png` (correct after fix).

## 2026-11-14 — Fly.io production deployment

**Result: LIVE at <https://kwizbox-gh.fly.dev>.** Fly Machine
`<machine-id>` in `jnb`, `shared-cpu-1x` / 512 MB, volume
`kwizbox_data` (1 GB) mounted at `/data`, image 75 MB, health check 1/1
passing. Deployment command:
`flyctl deploy --app kwizbox-gh --remote-only --ha=false`.

### Sanitized seed

`scripts/build_production_seed.py` built `deploy/trivia-seed.db` from
`backend/trivia.db`:

| Check | Result |
|---|---|
| Questions in seed | **7,890** (32 probe rows excluded) |
| Probe topics remaining | **0** |
| Users / admins / sessions / audit logs / school codes | **0 each** |
| Settings | `maintenance_mode=false`, `max_class_level=B9` |
| Answer counters | reset to 0 |
| SQLite integrity | **ok** |
| Seed size | 2.9 MiB |

The entrypoint installs this seed only when `/data/trivia.db` is absent.
Startup then seeds the super-admin from Fly secrets. Public dashboard after
first boot: **7,890 questions, 0 registered users**.

### Pre-deploy simulation (local, `:8090`, production seed)

| Check | Result |
|---|---|
| Backend pytest (incl. 3 new middleware tests) | **12 passed** |
| Admin login | **200**, role `super_admin` |
| Curriculum manifest | **13 subjects** |
| Routes (production build) | **13/13** |
| Guest journey | **5/5** |
| Rate limits with 11 distinct `Fly-Client-IP` values | **11 × 200**; `last_ip` matched each header |
| Playwright | both mascots animate; full colours; no CSP/font errors |

### Public verification

| Check | Result |
|---|---|
| `GET /health` | **200** `{"status":"ok","service":"KwizBox"}` |
| `/admin` + policies | **200 / 200 / 200 / 200** |
| Admin login (`<admin-user>`) | **200**, role `super_admin` |
| `/curriculum/manifest` | **13 subjects** |
| Security headers | CSP, HSTS, XFO, COOP, COEP all present |
| Routes | **13/13** |
| Guest journey | **5/5** |
| Security smoke (`smoke-auth.mjs`) | **30 passed, 0 failed** |
| Full API e2e | **37/37** (first run 35/37 only because `KWIZBOX_ADMIN_PASSWORD` was unset; rerun with it passed 37/37) |
| Register UI e2e | **15/15** |
| Duel WebSocket e2e | **13/13** (challenge `8TPQTM`) |
| Playwright home page | 2 canvases, both mascots `walk`, full colour; only expected signed-out `/auth/me` 401 |
| Machine restart | volume persisted: **26 test users / 7,890 questions** before and after; no re-seed; health 200 |

### Deployment fixes found during verification

- **BUG-024:** `FlyClientIPMiddleware` restores per-client rate limits and
  `last_ip` behind the Fly proxy.
- **BUG-025:** curriculum manifest path made container-relative; manifest
  copied into the image.
- **BUG-026:** asset cache-busting now rewrites every built JS/CSS URL; CSP
  includes the inline SW-kill script hash.

### Test data note

The verification suites intentionally create accounts (the full e2e fires a
15-call register burst to prove rate limiting). Public dashboard after all
runs: **26 registered test users, 5 games played**. They are test artifacts;
removing them requires owner approval plus an md5-verified SQLite backup (see
`PROJECT_STATUS.md`).

Raw logs: `/tmp/opencode/fly-deploy.log`,
`/tmp/opencode/uvicorn_8090.log`, `/tmp/opencode/route-smoke-8090.log`,
`/tmp/opencode/guest-8090.log`, `/tmp/opencode/public-route-smoke.log`,
`/tmp/opencode/public-guest.log`, `/tmp/opencode/public-smoke-auth.log`,
`/tmp/opencode/public-full-e2e-2.log`,
`/tmp/opencode/public-e2e-register-2.log`,
`/tmp/opencode/public-e2e-duel-2.log`,
`/tmp/opencode/public-dashboard-after.json` (local, not committed).
Screenshots: `/tmp/opencode/prod-sim-home.png`, `/tmp/opencode/public-home.png`.

## 2026-11-14 — Admin UI token fix (BUG-027)

The owner reported that the production admin login “not working”. The API was
healthy (`POST /admin/token` 200), but the browser returned to the login screen:

- `GET /admin/me` with the freshly issued token → **401 Not authenticated**
- Cause: `frontend/src/api.js` had stopped sending its `token` argument after
  user auth moved to the HttpOnly cookie, so admin requests carried no
  `Authorization` header.
- Fix: send `Authorization: Bearer <token>` when a token is passed (the backend
  still prefers the user cookie), and download CSVs with an authenticated
  `fetch` + Blob instead of an `<a href>`.

Verification (Playwright, frontend on `:5174`, admin/API requests forwarded to
the live backend):

| Check | Result |
|---|---|
| Admin login → dashboard | **Pass** — 26 registered users, 7,890 questions |
| Admin tabs (Users, Questions, Schools, Leaderboards, Monitor, Settings, Audit, Admins) | **8/8 load** |
| Leaderboard CSV export | **Pass** — `leaderboard-global.csv` (65 bytes) |
| Only HTTP errors | expected signed-out `/auth/me` 401 |
| Production build | **Pass** (`vite build`, exit 0) |

Redeployed to Fly (`kwizbox-gh`, image `deployment-01M7CT6JANFVJSKH6CZKGZ8PAG`)
and re-verified against <https://kwizbox-gh.fly.dev> with a real browser:

- Admin login reaches the dashboard: **26 registered users, 7,890 questions**.
- All 8 admin tabs load; the audit log records the `<admin-user>` login.
- Leaderboard **Export CSV** downloads `leaderboard-global.csv` (65 bytes).
- Volume data survived the redeploy (same 26 test users; no re-seed).


## 2026-12-13 — Gameplay audit repair (review branch)

Base: `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`. No production database writes, deployment or live gameplay performed by this change.

| Check | Outcome |
|---|---|
| Pure shared scoring vectors | 14/14 assertions passed in the editing JavaScript runtime using the exact helper functions emitted into quizRules.js (including Rust half-even ties). |
| Curriculum selection vectors | 5/5 passed in the same runtime, including empty curriculum. |
| Node repository regression tests | Added quizRules.test.js; existing offlinePractice.test.js retained; not executed in repository runtime (GitHub clone unavailable in this environment). |
| Browser regression | Added e2e-gameplay-audit.mjs with mocked local API failure, retry, frozen timer, two-answer submit and deep-link selection; not run. |
| Build / full suite | Not run locally; require CI and real Rust-backed browser tests before merge. |

Acceptance commands from frontend/: `node --test tests/quizRules.test.js tests/offlinePractice.test.js`, `npm run build`, `node tests/e2e-gameplay-audit.mjs http://127.0.0.1:5174`, and existing `e2e-offline.mjs`, `e2e-guest.mjs`, `e2e-duel.mjs` against an isolated test instance. Run with supported Node/npm dependencies and installed Playwright Chromium. Verify no quiz check failure can change question index, point preview matches final feedback in normal and challenge modes, and offline practice is device-local. Full browser-offline cold start remains open (BUG-035); separately verify service-worker migration, auth/API bypass, asset caching, and Rust/Python rollback before implementing it.

## 2026-12-13 — second audit and follow-up validation

Source: main `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`; earlier repair head `a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7`. Full methods, reproduction and limits: [GAMEPLAY_AUDIT_2026-12-13.md](GAMEPLAY_AUDIT_2026-12-13.md).

- Live browser: homepage returned a global React error for failed WebGL context creation, reproduced on one reload. This is conditional on WebGL failure, not a claim that every device fails.
- Live direct routes: `/quiz` and `/admin` each returned HTTP 404 with `{"detail":"Not Found"}`.
- Actual command in fetched PR frontend snapshot: `node --test tests/quizRules.test.js tests/offlinePractice.test.js` — **7 passed, 0 failed**, exit 0. This supersedes the earlier “Node test runner not run” status for those two files.
- [CI run 49100148040](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49100148040) completed successfully: frontend build, Python authentication smoke and gitleaks. The earlier “build not run” referred to this editing runtime; GitHub has now built the exact repair commit successfully.
- `node frontend_audit/probe.mjs` — exit 0, reproduced actual Profile effect TypeError; actual badge evaluator omitted cumulative awards after 120 correct answers/1500 lifetime points; actual share-text builder used day streak 1 instead of best answer streak 12 and a legacy destination.
- `node logout-probe.mjs` — exit 0, actual AuthProvider body with hook/API stubs made zero logout API calls; remount restored the synthetic account. Not a live-cookie test.
- `python3 backend_audit/probes.py` — exit 0, five isolated source/SQL probes. Exact Rust SQL on in-memory baseline schema: identical 15-point result twice created sessions 1/2 and 30 lifetime points; exact nickname lookup chose an older guest. Equivalent challenge/daily algorithms showed duplicate answer credit and a daily pack changed by exclusions. Optional-auth source inspection confirmed missing revocation/active guards. **No Rust HTTP route was executed.**
- `python3 routing_audit/path-containment-probe.py` — exit 0, temporary synthetic marker outside dist passed the current join/file-read algorithm; production path reachability untested.
- `node --check routing_audit/sw-kill.js` — exit **1**, `SyntaxError: Unexpected token ';'`. This expected failure demonstrates the Rust BUG-026 regression; it is not a passing regression test.
- Official Axum 0.8.4 layer semantics checked against router ordering; HTML/static header verification still pending.
- Audit diagnostic runtime: Node v24.24.0. Diagnostic scripts used temporary source snapshots and are not shipped CI tests.
- **Not run:** gameplay browser regression, Rust build/integration suite, authenticated live journey, actual mobile device tests, production scoring/security probes, whole-bank content validation.
- **Changes in this follow-up:** documentation only; BUG-036–051 open, BUG-026 Rust regression reopened. No application fixes, merge, deployment, accounts, messages to users, or production data writes.

## 2026-12-13 — implemented repair batch: final local validation

Starting snapshot: `13b27daca65762267ba9807c9bba245e6465afda` on
`fix/gameplay-audit-2026-12-13`. This entry supersedes the previous audit's
“not run” status for the explicitly listed checks. Every database/browser
fixture here is isolated; production data and production accounts were not used.

### Executed gates

| Gate | Actual command / environment | Outcome |
|---|---|---|
| Rust formatting | `cd backend-rust && cargo fmt --all -- --check` | Passed, exit 0 |
| Rust static warnings | `cargo clippy --locked --all-targets -- -D warnings` | Passed, exit 0 |
| Complete Rust test targets | `cargo test --locked --all-targets` | **169 passed, 0 failed, 0 ignored**, across 20 target reports (including the zero-test main target); exit 0 |
| Rust server build | `cargo build --locked --bin kwizbox-backend` | Passed, exit 0; debug test server used below |
| Frontend helper/recovery tests | `cd frontend && node --test tests/*.test.js` | **17 passed, 0 failed**, exit 0 |
| Built frontend | `npm run build` | Passed, exit 0. Vite still reports a non-fatal large lazy 3D chunk warning. |
| Frontend browser journeys with fixture API | `node tests/run-gameplay-browser.mjs` | **14/14 scenarios passed**: seven gameplay audit and seven UI cases; exit 0 |
| Built frontend + actual Rust HTTP + temporary SQLite | `node tests/e2e-rust-gameplay.mjs` | **4/4 scenarios passed**, exit 0, including the final refresh guard, real leaderboard UI and corrected default token lifetime. |
| Patch whitespace | `git diff --check` | Clean |

Local runtime: Rust **1.100.1**, Node **24.24.0**, exact npm lockfile. Playwright's
browser download was unavailable in this environment; an external temporary
Chromium **158.0.8127.0** binary was used via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium`. It is not a project dependency
or committed binary. Browser launch used the ordinary `--no-sandbox` option;
no disabled web-security setting was used. One scenario deliberately disabled
WebGL. CI installs Chromium from the locked Playwright package instead.

### What the Rust tests prove

The complete count includes the existing library, authentication, admin,
curriculum, duel, offline, progress, scoring/parity and maintenance targets.
The new integrity target and expanded targets exercise the actual Axum router
with disposable SQLite:

- A repeated or simultaneous identical normal submission returns the stored result and credits one bound session. Two open packs cannot complete one another's sessions. Wrong owner, altered/reordered/missing IDs, changed configuration, invalid options/times and changed replay are rejected.
- A valid issued snapshot keeps grading/feedback stable after bank edits or deletion. An injected write failure rolls back usage, session, progress, period and completion writes. Anonymous results do not credit an account; registered guests retain their existing behavior.
- Initial attempt expiry is enforced. An identical completed retry remains available after expiry. Daily packs ignore exclusions, including populated history.
- Challenge duplicate/empty/partial/extra/invalid-option sets fail before scored writes. Concurrent completions cannot create two scored sessions for one player.
- Revoked, changed-epoch and disabled credentials do not resolve an account through optional auth. Cookie logout expires the cookie and tolerates repeat/anonymous calls; registered login bypasses an older same-nickname guest. Account/guest deletion cleans owned attempts.
- Root, quiz, admin and Profile documents plus assets/API errors get the intended headers. Static lookup rejects parent/encoded/absolute/backslash/NUL and escaping-symlink fixtures. These requests target only a test-owned marker, never a production file.
- Fresh and existing schema paths preserve existing application data while adding attempts. Maintenance counts them, reports orphan references, leaves valid anonymous references alone, and can inspect a legacy database read-only without migrating it.
- Public leaderboard routes work under `/quiz` and `/api/quiz`, preserve public field/filter/period contracts and school eligibility, and share their existing alias rate quotas. The new target reports eight passes (seven new route cases plus the shared fixture check).

### What the frontend browser tests prove

The Vite runner binds loopback, disables backend proxies, pins requests to the
fixture origin and fails if an API request escapes the mock handlers. It starts
Vite and browser children in one network namespace and closes them afterwards.

- Failed/delayed answer checks do not skip a question or lose its original timing. A failed submission is retried with the identical serialized body after further time passes. Independent scoring expectations are 15+16 for the normal vector and 10+25 for the challenge vector.
- Daily mode sends no exclusions after earlier free play demonstrably populated history; chooser deep links remain selected; normal checks/submissions carry their issued attempt ID; challenge submission sends an array.
- A terminal 410 check offers restart, performs no submission, and does not offer an endless connection retry.
- A registered learner reaches a saved Summary while progress refresh is still pending, with one submission. Releasing the authoritative progress crosses the cumulative badge threshold. An older delayed refresh cannot replace newer Profile totals; the latter test reproduced 1200 reverting to 505 before the request-sequence guard and passes afterwards.
- Fresh/reloaded homepage works without WebGL; a later renderer failure is contained locally. Logout failure keeps identity visible, then retry and reload stay signed out. Guest signup failure preserves the form/guest, then success opens the signed-in flow.
- First-badge Summary-to-Profile remains usable. Share text/streak and a real PNG download are checked. At 412×915, Close is normally clickable after fixing the overflowing action row. Profile shows a refresh error and recovers on retry. Successful account deletion clears UI identity without a redundant logout of the deleted account.

### Built-app / Rust integration details

`e2e-rust-gameplay.mjs` starts the compiled Rust server with a new temporary
SQLite file, the built frontend, and test-only credentials. It does not accept
a deployed base URL. The seed begins as the legacy schema, so startup also
executes the additive upgrade path.

1. The real built homepage remains usable with WebGL disabled; its title is KwizBox. Root, quiz, admin and Profile document requests return HTML with CSP.
2. The browser receives a real 64-character attempt header. A twelve-question result commits on the server, then the test interrupts only response delivery. The UI retries the identical payload, gets the original session/score, and the account still has twelve answered questions and one quiz's points. The test observes the application's own progress response, navigates within the same SPA to Profile, deliberately fails Profile's extra refresh, and verifies that the context already contains the updated totals. The actual public player board displays the score and the school endpoint returns its expected empty fixture state.
3. The real challenge flow sends twelve unique answers as an array and receives an official 120-point result, without the unofficial fallback.
4. A real registered cookie is HttpOnly/Secure with the corrected default `Max-Age=2592000`. The Profile logout button expires it; reload stays signed out and the actual `/auth/me` returns 401.

These are controlled local fault injections around the actual Rust server,
not production tests. The two intentional faults are lost response delivery
and the later Profile refresh error.

### Verification adjustments and deliberate compatibility changes

Two existing admin parity assertions aged out because their captured seed was
fixed at December 11 while the routes use the current UTC day/week/month.
Comparison confirmed the affected production functions and seed were unchanged
from the starting snapshot; exact SQLite queries reproduced the date dependence.
Only those test setups now align period membership to today, with captured data
files and expected counts/scores preserved. A two-second auth-test timeout also
caused one bcrypt-backed test to time out under parallel load; the test fixture
now uses the existing production default of 15 seconds. Production timeout
behavior was not changed.

The recovery script intentionally has new bytes, so the strict security-parity
CSP expectation was updated to its new hash. Independent Node tests parse the
actual Rust string, compute its hash and execute cleanup/query-preservation
behavior. They retain device-local offline media and avoid reload loops on
cleanup failure.

Old unbound normal submissions and the historical partial challenge submission
are intentionally rejected. Captured Python fixtures remain unchanged; test
expectations explicitly document these stricter contracts. Historical scoring
vectors use a clearly marked disposable-snapshot ordering helper; separate
integrity tests use untouched issued order and reject client reordering. No
regression tests were ignored or removed to obtain a pass.

### Limits and remote status

This validates the checked source and isolated local runtime. It does not claim
a production rollout, real Android/iOS hardware acceptance, a container/release
image build, a whole-bank content audit, challenge-key snapshots, or web offline
cold-start support. BUG-035 remains open. The new attempt retention policy is
explicitly undefined beyond preserving stored retries; no purge was run.

The expanded workflow now adds Rust and browser gates while retaining Python
smoke and gitleaks. Remote CI for the new repair commit is pending publication;
older successful runs cover only their earlier commit snapshots. Append the
actual new run URL and result after it finishes.

## 2026-12-13 — remote repair CI and production-image preparation

Repair source: `eb14a762caceacff85edfa7efd11da12b5673007` on
`fix/gameplay-audit-2026-12-13`, [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4).
The prior entry's remote-CI-pending statement is historical.

| Check | Evidence | Actual result |
|---|---|---|
| Remote repair CI | [Run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047) | All four jobs completed successfully: `secret-scan`, `frontend`, `rust`, `smoke`. |
| Rust job | Same run, job 151046759632 | Repository-pinned toolchain, fmt, clippy, all-target tests, server/frontend builds and built-frontend/Rust/SQLite browser integration all passed. |
| Frontend job | Same run, job 151046759612 | Locked dependencies, frontend build, helper/recovery tests and isolated browser regressions all passed. |
| Clean-checkout image review | `backend-rust/Dockerfile`, repository tree and Rust startup | Found an absent, unused `deploy/trivia-seed.db` COPY (BUG-056). Removed it; no production database or seed is added to Git or the image. |
| New verifier syntax/CLI | `python3 -m py_compile scripts/verify_rust_image.py`; `python3 scripts/verify_rust_image.py --help` | Both exited 0. The verifier accepts only an already-built local image and creates its own disposable database. |
| New verifier fixture/assertions | Synthetic 13-table fixture plus migration 0002 using local Python SQLite | Legacy rows, resulting table set, indexes and foreign-key assertions passed. This validates fixture/assertion logic, not container execution. |
| Production container execution | New `rust-image` CI job | Pending on the next published head. Docker is unavailable in the editing environment; no local container pass is claimed. |
| Live release | Owner explicitly authorized deployment | Not yet deployed. Fly sign-in, a verified production backup, final image CI and live acceptance remain required. |

The image job builds `backend-rust/Dockerfile` for `linux/amd64` with locked
dependencies, then exercises the actual runtime on loopback with a temporary
legacy database. Its intended assertions cover unchanged old rows, additive
attempt migration, built SPA routes/assets, the recovery-script CSP hash,
curriculum manifest, a real registered quiz and exact replay with one credit,
backup/verify/restore helpers and restart persistence. These are planned image
checks until the corresponding CI execution is recorded.

## 2026-12-13 — final image CI, legacy restoration and merge

**Application/image source:** `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786`.
[CI run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143)
completed with **all five jobs successful**. This supersedes the preceding
image-CI-pending entry. PR #4 was then merged into main as
`6e0817920f2b367bcde05e7a15cf7a4f5a589564`.

| Job | ID | Result |
|---|---|---|
| Rust | 151049680517 | Passed fmt, clippy, all-target tests, builds and built-frontend/actual-Rust/SQLite browser journeys. |
| Frontend | 151049680676 | Passed build, helper/recovery tests and isolated browser journeys. |
| Secret scan | 151049680713 | Passed full-history gitleaks scan. |
| Production Rust image | 151049680813 | Passed clean linux/amd64 build and all actual-container assertions. |
| Python smoke | 151049680883 | Passed retained parity/rollback smoke checks. |

The image job's log records these actual passes: original legacy rows preserved
while adding attempts; built SPA routes, JS/CSS assets, recovery CSP hash and
manifest; real issued quiz/check/submit; identical replay, changed-replay
rejection and exactly one credit; runtime helper backup/verify/restore and
overwrite refusal; completed-result persistence after restart.
The tested CI image ID was
`sha256:ad13806d507ce700ff3e9b6e2ce8536e8dfd72c0ec037fb560a8f343815c9ac0`.
This is the isolated CI image, not a claim about the currently deployed image.

Separately, freshly built `cargo build --locked --bin kwizbox-db-maintenance`
was copied and stripped of debug sections for a potential temporary upload.
The tested copy's SHA-256 was
`fd6cf0940c348a5d5a6f09adb9779e1e64ca6e3404a3e2bbf74037c73b6e55fb`.
On a synthetic legacy WAL database, read-only-source verify and backup passed,
the original file bytes and all rows were unchanged, legacy restore preserved
all 13 tables and rows, and an existing restore destination was refused.
An independent Python SQLite backup-API restore also preserved the complete
schema and rows. **The earlier claim that legacy restore requires
`quiz_attempts` was incorrect.** `verify_schema` accepts the legacy schema;
`ensure_schema` separately installs/requires the new table on server startup.

Release access checks established that the authenticated Fly account cannot
access the requested `kwizbox-gh` app and its visible app listing identifies a
different app. No temporary helper was uploaded, no production backup was made,
and no production image/database or billing configuration was changed. The
remaining gate is correct app access, followed by the actual backup, rollout
and public-site verification. No production pass is claimed by these results.

## 2026-12-13 — target access resolved and verified artifact delivery

- Main documentation head `0d55cfa3022cf6b2e665f4a7ae3d4b1f99892b71` passed all five jobs in [run 49105084987](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49105084987). Application/image code remained identical to the previously tested release.
- The owner supplied the correct account and authentication completed. Fly inventory confirmed app `kwizbox-gh`, release v9, one started Machine `<machine-id>` in `jnb`, and existing encrypted `kwizbox_data` volume `<volume-id>` at `/data`. Machine, image inventory and release history agreed on preceding image digest `sha256:d1e5ddef6ff86b135873c73c90e849188747e99b03c902dec6e43d9f3e4d53a6`.
- Read-only HTTPS Machine execution confirmed x86-64, GLIBC 2.36, a nonempty 3,047,424-byte database and adequate free volume space. The official Machines API's `command`/`stdin` round-trip passed with public probe text. This is not an integrity or backup result.
- Native Fly build-only attempts failed at the BuildKit HTTP/2 upgrade with HTTP 502. No serving image was replaced. The existing GitHub image job now freezes the built image ID, tests it, and exports that same ID plus metadata/checksums only after success. The new export/upload steps still require CI execution.
- Before pushing/deploying an exported artifact, verify its source SHA and checksums, validate archive layers, and compare actual raw config and ordered uncompressed layer digests with the tested inspect metadata. Treat the engine image ID as opaque; an index ID is not necessarily the config digest. Record the Fly destination digest separately after verification.

## 2026-12-13 — image export, registry verification and interrupted backup preparation

Release artifact source `8fe1064302f3d73d38a2dc3660382afed07776da` passed all
five jobs in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
The source application and Dockerfile remain identical to the previously tested
application release; the subsequent workflow change exports the tested image.

| Check | Actual result |
|---|---|
| `rust-image`, job 151055638158 | Actual-container verifier, immutable image export and artifact upload all passed. |
| `rust`, job 151055638314 | Formatting, clippy, tests, builds and built-app/Rust/SQLite browser integration passed. |
| `secret-scan`, job 151055638340 | Passed. |
| `smoke`, job 151055638432 | Passed retained Python smoke checks. |
| `frontend`, job 151055638512 | Build, helper/recovery and isolated browser checks passed. |
| Downloaded artifact 16672812577 | ZIP 39,870,649 bytes; SHA-256 `fd3ff881e5230ad7c90bed5f7985bcb0ac2bd59bfd6eba593ba478d1463b865e` matched GitHub metadata. Expected five files only; all four internal checksums and source SHA matched. |
| Independent archive inspection | All 15 blob hashes/sizes, Linux/amd64 platform, exact runtime config and nine decompressed layer diffIDs matched the archive and Docker inspect. Full `crane validate --tarball image.tar` passed, without `--fast`. |
| Fly registry push and read-back | Original tested OCI index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` uploaded. Immutable index, runtime manifest and raw config read-back matched the archive byte-for-byte. |
| Bounded transfer probe | Read-only exact stdin/output round-trip passed at 262,144 raw bytes (349,528 base64 bytes), within the utility's 512 KiB request/response caps. This was a synthetic transport probe, not database verification. |
| Temporary helper upload | 85 of 104 earlier small chunks confirmed; the resumed process reported workspace policy blocking `https://api.machines.dev:443`. Full helper assembly, verification and execution did not occur. An interrupted chunk's remote presence is unconfirmed. |
| Production backup / restore rehearsal | **Not performed.** No new production backup was created and no real database recovery result is claimed. |
| Production rollout / live acceptance | **Not performed.** The uploaded registry image is a deployment candidate, not evidence of a serving release. |

No source or Fly credentials were sent to Depot. A previous automatic approval
review rejected that optional builder; the verified image was instead delivered
through the existing GitHub workflow, workspace and Fly registry. No Fly
credential was uploaded to GitHub. The later Machines API policy block is a
separate, unresolved execution-access issue; correct account authentication is
already resolved.

Full identities, captured production baseline and remaining gates are in the
[release checkpoint](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

## 2026-12-13 — CI implementation and dependency repairs: pre-CI execution

Starting source: `0cbcef288d784fcad2044809e3719dbeeeee8c22`, branch
`fix/rust-ci-hardening-2026-12-13`. These results concern the revised working
tree and disposable local data, not the production site.

| Check / command | Actual result |
|---|---|
| Rust 1.100.1 `cargo fmt --all -- --check` | Passed. |
| `cargo clippy --locked --all-targets -- -D warnings` | Passed, exit 0. |
| Initial `cargo test --locked --all-targets --no-fail-fast` | Test linking stopped with “No space left on device”; not a passing test run. Only reproducible target output was cleaned. A local rerun disables debug info/incremental output and limits build jobs to 2; no source test was removed. Final result is recorded subsequently. |
| Python `python -m pytest -q tests` | **19/19 passed** with patched FastAPI/Starlette/PyJWT dependencies and conftest-owned SQLite. |
| `python backend-rust/tests/differential/run_differential.py` | **14/14 live comparisons passed**, including full manifest, populated fixtures, known score15/totals515,101,81, Rust unbound-submit rejection and bidirectional Python/Rust user/admin HS256 compatibility. |
| Differential `unittest discover` | **8/8 passed**: matching-error rejection, extra keys/types, malformed/empty/leaking packs, local-only transport and failed-start/cleanup behavior. |
| `node frontend/tests/smoke-auth.mjs` | **37/37 passed against Python and 37/37 against Rust**, each on its own disposable database. Final loopback/strict-token-field version rerun. |
| Image-verifier `unittest discover` | **5/5 passed**: preserved synthetic fixture, failed Docker create cleanup, cleanup failure behavior, token-safe diagnostics and fail-closed auth assertions. |
| Native execution of image verifier's HTTP/schema assertions | Passed actual Rust migration, admin success/denial, exact cookie, grading/replay, built frontend/assets/CSP, SVG/PWA/API404 and empty schema/migration-history checks. Uses random loopback ports and synthetic SQLite; **not Docker packaging evidence**. |
| Clean frontend `npm ci` | Passed; checked-in Capacitor compatibility patch applied successfully. |
| `VITE_API_URL= npm run build` | Passed with Vite6.4.6. Existing large-chunk warnings remain advisory; no runtime build error. |
| `node --test tests/*.test.js` | **21/21 passed**, including the real Capacitor Android/Cordova template extraction, literal and explicit-glob cleanup, and refusal of five unsafe smoke target forms. |
| Disposable `cap copy android` | Passed with current built assets and a separate copy of tracked native source; no tracked Android file was changed. No APK/signing/device acceptance is claimed. |
| cargo-audit0.23.0 | **0 vulnerabilities, no warnings**, 242 locked dependencies; RustSec revision `9af89d8dc6de67777f9d58b78106c8add835ea2b`. Cargo manifest/lock unchanged. |
| npm audit, all runtime and development dependencies | Baseline17 affected package entries (2critical/6high/8moderate/1low); final **0 at every severity**, 329 dependency entries. No advisory ignores. |
| pip-audit2.10.1 `--strict -r backend/requirements-dev.txt` | Baseline advisories in four packages; final **0 known vulnerabilities across42 resolved packages**. The baseline feed contained duplicate advisory entries, so it is not reported as36 unique vulnerabilities. |
| Gitleaks8.30.1, pinned release checksum | Baseline full reachable history: **122 commits, zero leaks**. Final candidate scan is performed after committing. |
| Actionlint1.7.12, pinned release checksum | Passed workflow syntax/expression validation. It exposed a duplicate case-insensitive NO_PROXY/no_proxy environment entry, which was removed before the successful rerun. |
| Aggregate-gate failure probes | All-success returned0; injected failed, skipped and cancelled prerequisite each returned1. Needs list covers every other job, including the dependency matrix. |
| Independent code review | Preserved previous browser/runtime/image coverage and intentional API differences; loopback guard and Docker patch ordering checked. Both Dockerfiles now copy patches before npmci. |

Local toolchain: Rust1.100.1, Node24.24.0 and Python3.12.16. Full browser and
container acceptance remain GitHub Actions gates: no local Docker daemon is
available, the local Chromium launcher has no executable, and Playwright's CDN
download returned403. No alternate route around that restriction was attempted.

The source tests did not contact Fly, use a production database, create live
accounts or submit live scores. Historical public smoke results elsewhere in
this log remain historical evidence; the repaired burst smoke now refuses
non-loopback origins. The current implementation and release boundaries are
in [RUST_CI_IMPLEMENTATION.md](RUST_CI_IMPLEMENTATION.md).

### Completed local Rust rerun and candidate scan

- With local-only `CARGO_PROFILE_DEV_DEBUG=0`, `CARGO_PROFILE_TEST_DEBUG=0`,
  `CARGO_INCREMENTAL=0` and `CARGO_BUILD_JOBS=2`, the complete
  `cargo test --locked --all-targets --no-fail-fast` run passed **169 tests**
  across 20 targets: **0 failed, 0 ignored**. `cargo build --locked --bins`
  then passed for the server and maintenance CLI. The combined command exited0.
- The standard-profile formatting and warning-denying Clippy checks had already
  passed. The reduced debug output is a local disk accommodation; the CI
  workflow retains its ordinary pinned-toolchain compilation profile.
- Gitleaks8.30.1 scanned the first complete repair candidate and its reachable
  history: **123 commits, 22.97MB, no leaks**, exit0. Git CLI push lacked an
  authenticated username; repository writes use the already-authorized GitHub
  connection instead, with no password/token requested or stored locally.

## 2026-12-13 — first hosted CI execution and shell-lint correction

Implementation [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) was
published at head `6ba7885fe91f86f0622f9462565ba357133d7e1e` with a Git tree
identical to the locally tested tree. GitHub [run 49109102549](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109102549)
tests PR merge source `2520f62bba2a4fe101ce076114473b19025743a4`.

- The frontend job passed clean install, production build, 21 helper tests and
  both seven-case isolated browser journey groups.
- The Python job passed 19 pytest regressions and all 37 cookie/security smoke
  checks. The differential job passed its eight failure-path tests and all 14
  live Python/Rust shared-contract checks.
- Rust, npm and Python dependency audits passed with zero known vulnerabilities;
  full-history secret scanning also passed.
- The actual production Docker image built and passed all image-verifier
  groups: legacy preservation/migration, emitted frontend/media/PWA/security,
  admin access/export/audit, bound gameplay and replay, maintenance backup and
  restore, restart persistence and independent empty-schema startup. Export
  and upload passed; artifact `16674027370` belongs to this test-merge source.
  It is **not an approved release artifact while the full pipeline is failing**.
- Hosted Actionlint failed because ShellCheck reported two ambiguous empty
  `VITE_API_URL` assignments (SC1007) and four combined `export`/command
  substitutions (SC2155). Local Actionlint had validated syntax/expressions,
  but ShellCheck was not installed locally. The workflow now quotes the empty
  value, assigns secrets before exporting them, and explicitly checks
  `shellcheck --version` before Actionlint. No lint suppression was added.
- The hosted runner was `2.338.2`. To remove the obsolete embedded Node 20 action
  runtime, the follow-up pins checkout 7.0.1, setup-node 7.2.0, setup-python
  7.1.0 and upload-artifact 7.0.2 to independently verified commit SHAs. Each
  exact `action.yml` declares `node24`; existing used inputs and archived-image
  upload behavior are retained. See the dependency register for the versions.

This initial run is not recorded as a passing pipeline. The follow-up must
pass every job, including `kwizbox-ci-required`, before merge. Its final status
is available in PR #5's checks and review record. No production operation was
performed by either local or hosted CI.


## 2026-12-13 — production v10 deployment and acceptance completed

This entry records the completed outcome after the earlier access-blocked
checkpoint. Normal existing Fly CLI and Machines HTTPS API access resumed;
no network override, proxy, tunnel or policy bypass was used. Authentication
and the owner's deployment authorization were already established.

### Release and image identity

- Artifact source: `8fe1064302f3d73d38a2dc3660382afed07776da`; all five jobs passed
  in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
  The later documentation-only `0cbcef28` also passed all five jobs in
  [run 49107432474](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49107432474).
- Tested/uploaded OCI index:
  `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`.
- Actual serving Linux/amd64 child manifest:
  `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`.
  Fly selected the verified child of the tested index; this was not a rebuild.
- `flyctl deploy` used `fly-rust.toml`, the immutable image, immediate strategy,
  `--ha=false`, `--update-only` and the existing Machine. It exited 0. Fly
  release **v10** completed; health passed at **12:14:18 UTC**.
- Same Machine `<machine-id>`, region `jnb`, and volume
  `<volume-id>` mounted at `/data`. Both deployed Rust executable
  hashes matched the independently inspected image.
- The CLI skipped its direct DNS-resolver probe because that resolver was
  inaccessible. Subsequent public HTTPS and browser checks succeeded; the
  skipped probe itself is not counted as a pass.

### Actual production backup, restore and preservation

The live source was opened read-only, checked and backed up consistently with
SQLite `VACUUM INTO`. Fresh authoritative backups remained unchanged; helper
verification used disposable copies because its WAL initialization cannot
write to a read-only fresh DELETE-mode backup. Private downloaded bytes
matched remote hashes. No database files, credentials, account records or
response bodies are published with this evidence.

| Check | Actual result |
|---|---|
| Source integrity, foreign keys, logical orphan checks | Passed; zero violations/orphan groups. |
| Pre-deployment backup | `<private-snapshot>`, 3,051,520 bytes; SHA-256 `e6f7379423ffa8fab812a47d6f1e741eaf1f614242bf8d9b24c482c215cfa713`. |
| Local restoration rehearsal | Restored to a new file with SQLite's backup API; integrity, foreign keys, complete schema and every row matched. Original backup bytes unchanged. |
| Post-deployment snapshot, before browser QA | `<private-snapshot>`, 3,072,000 bytes; SHA-256 `92e427f7c991214b34de701367796d51396d223ad95c0c47bc355517ee8615a4`. |
| All 13 legacy application tables | Every row/value/type/multiplicity unchanged, including all 7,890 question rows; not merely a count comparison. |
| Schema inventory | All 49 pre-existing objects unchanged; exactly five reviewed attempt-table/index objects added; no SQLx migration ledger. |
| New `quiz_attempts` at comparison boundary | Empty, as expected before browser acceptance. |
| Snapshot inspection | Integrity and foreign keys passed; immutable read-only inputs, hashes unchanged, no WAL/SHM/journal sidecars. |

The snapshot comparison preceded the intentional QA guest and quiz writes.
Its equal before/after counts do not imply that production has remained frozen.

### Public HTTP acceptance — 15/15 passed

At **12:16:21 UTC**, read-only checks passed for `/health`, `/ready`, five SPA
routes (`/`, `/quiz`, `/profile`, `/leaderboard`, `/admin`), all four emitted
JavaScript/CSS bundles, and both player/school leaderboard endpoints under
`/quiz` and `/api/quiz` with `limit=3`.

Verified exact health/readiness responses, deployed HTML and bundle bytes,
MIME/cache/security headers and the recovery script's exact CSP hash. Player
leaderboards each returned two schema-valid rows; school leaderboards returned
schema-valid empty arrays, so no nonempty school row was exercised live. The
checker used no cookies, authentication, redirects or writes and retained no
player names or response bodies.

### Live browser acceptance — passed within the recorded scope

One clearly named QA guest completed B4 → Mathematics → Algebraic Expressions
→ General in cloud Chrome. The selected topic supplied nine questions. Answer
feedback and progression worked, and the timer stayed frozen after selection.
The Summary showed **297 points, 9/9 correct, 100% accuracy and best answer
streak 9**. The breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297.

- Share dialog matched the score/streak and Close worked.
- Reload retained the Summary and result.
- “Create account & continue” reached signup with the guest-progress notice;
  leaving that form preserved the same guest. No registered account was created.
- Profile showed the same 297 points, nine questions and nine correct answers.
  With 3D unavailable, its explicit 2D fallback kept the page usable.
- Logout completed; after reload and settling, guest/login/signup controls were
  present and the signed-in logout control was absent.

One QA guest and its result remain. Registered public leaderboards exclude
guests. This live check did not exercise registered-account creation/login,
physical Android/iOS hardware, production exploit attempts or deliberate
lost-response/concurrency fault injection. Those automated scenarios remain
separately described by their isolated CI evidence.

Two minor existing copy issues were found and retained as open follow-ups:
BUG-057 (chooser promises 12 when a sparse topic provides nine) and BUG-058
(Settings labels B4 as JHS). Actual gameplay/scoring and stored class values
were correct. BUG-035 offline cold-start also remains open. The live question
bank was preserved, not reseeded or content-synchronized.

Full reproducible source/image identities, snapshot counts, command, rollback
reference and boundaries are in the
[completed release record](../06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

## 2026-12-13 — completed initial run and concurrent-main reconciliation

The first CI run 49109102549 finished with **nine of ten independent job
instances passed**. The only independent failure was workflow lint; the
aggregate correctly failed with `{"workflow-lint":"failure"}`. Rust completed
**169 tests, zero failed/ignored**, formatting, Clippy, both binary builds,
lockfile preservation and **4/4 built-app/Rust/SQLite browser scenarios**.
Together with the frontend job's fourteen mocked browser scenarios, eighteen
browser scenarios passed. This does not change the initial pipeline's failure
status.

Before the follow-up could run, main advanced to
`a3b854267dd51b0c4f79944f0e3ad287829a8845`, documenting a separate successful
v10 deployment and live acceptance. GitHub could not generate a PR merge ref
until overlapping documentation was reconciled. Both evidence streams and the
complete new release checkpoint are retained. The older blocked-release status
in the initial CI session is superseded by the actual v10 evidence above.

The incoming main commit changes documentation only. V10 serves source
`8fe1064302f3d73d38a2dc3660382afed07776da`; it does not include PR #5's later
CI/dependency changes. No production test, backup or deployment was performed
by this CI reconciliation. The reconciled candidate must pass every required
job; its exact final run is recorded in PR #5's checks and review record.

## 2026-12-13 — reproduce and repair cancellation during Python duel cleanup

Reconciled PR head `1eecc6427f1b87fc2cc0ae82cce8aa004a6a4413`, test-merge
`63e7e185cf79fd2d9bdd067c1f425b596a269cce`, ran in
[49109939735](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49109939735).
Nine independent jobs passed, including hosted ShellCheck, every dependency
scan, full Rust tests/browser integration and actual image verification/export.
No deprecated Node 20 action-runtime warning appeared in those completed logs.
The Python job stalled in pytest, so neither it nor the aggregate had passed.

The earlier hosted Python suite had finished 19 tests in 2.05 seconds. One
bounded local diagnostic run also passed 19 in 3.47 seconds. A single in-memory
scheduling probe then inserted a cancellation checkpoint before the existing
Gamma departure broadcast: cleanup was interrupted by `CancelledError`, and
faulthandler showed the first duel test waiting in `alpha.receive_json()`.
The diagnostic was stopped by its 15-second process bound, exit 124. This
reproduced a real cancellation defect capable of causing the observed stall;
it does not claim that the unavailable hosted stack was captured.

| Regression / validation | Actual result |
|---|---|
| Two new deterministic tests against the old application code | **Both failed** in 0.96 seconds: missing departure notifications and no finite cleanup deadline. The failures themselves were bounded. |
| Same tests after the repair | **2/2 passed** in 0.88 seconds. |
| Complete Python suite, original 19 tests plus the two regressions | **21/21 passed** in 2.83 seconds; no skips or retries. |
| Exact CI invocation used locally | `timeout --signal=TERM --kill-after=10s 120s ./venv/bin/python -m pytest -vv -o faulthandler_timeout=30 tests` |
| Runtime used locally | Python 3.12.16, FastAPI 0.135.4, Starlette 1.3.1, AnyIO 4.16.0; hosted Python 3.11 remains a required gate. |
| Independent source/test review | No blocking finding. Synchronous room removal precedes final notifications; the shield has an aggregate one-second deadline, and cancellation still propagates. |

BUG-062 uses `anyio.move_on_after(..., shield=True)` only around final departure
and presence notifications. A stalled peer's send is actually cancelled by the
regression's shortened deadline. AnyIO 4.16.0 is now declared directly, matching
the version already resolved and audited; this is not a dependency downgrade or
an advisory exception. The workflow emits individual test names and a stack
dump after 30 seconds, and fails a process that exceeds 120 seconds plus its
10-second termination grace. The stalled run is not a successful pipeline;
the follow-up must pass every required job before merge.

## 2026-12-13 — BUG-035 isolated offline cold-start candidate

**Source and scope:** current-main base `291453e016211f51b23cf7406915592e87cc322a`, branch `fix/bug-035-secure-offline-start`, uncommitted isolated implementation. Main was confirmed unchanged during final review. No push/PR/merge/deployment or production data operation. The earlier December 13 CI/release successes belong to their recorded source, not this candidate.

| Executed check | Actual result |
|---|---|
| `VITE_API_URL='' npm run build` in `frontend` | Passed; emitted manifest, stable HTML, bundles and real worker. Existing >500kB chunk warning remains. |
| `node --test tests/*.test.js` after final build | **42 passed, 0 failed, 0 skipped.** Includes atomic install failures, exact emitted integrity, API/private/mutation/Authorization/Range bypass, scoped cleanup, media cache isolation, readiness races and bounded cache-eviction recovery. |
| `cargo test --offline --locked --test static_gameplay_audit --test security_parity --test auth --test gameplay_integrity --test challenge_parity --test quiz_parity_live` | **67 passed, 0 failed/ignored**: static 7, security 14, auth 17, integrity 14, challenge 5, quiz/offline-pack 10. Disposable test databases only. |
| `python3 -m unittest discover -s scripts/tests -p 'test_verify_rust_image.py' -v` | **9 passed**. Includes actual-image verifier failure handling and new worker/manifest/CSP/static-byte expectations. This is not a Docker execution result. |
| Updated `verify_frontend(api, dist)` through an actual local Rust executable and generated production build | Passed exact HTML/assets/worker/manifest/icon bytes, MIME/no-store/scope/security/CSP, curriculum/diagram and JSON404 contracts. Synthetic legacy migration/data-preservation checks passed and frontend verification left fixture rows unchanged. |
| `cargo fmt --all -- --check` | Passed. |
| `node --check` for new auth/cold-start and updated Rust-gameplay runners | Passed. The auth probe's actual JSX/module transformation through Vite also passed. |
| `git diff --check` | Passed. |

**Initial failing regression:** the worker initially hashed a JavaScript chunk before Vite's final rewriting. The test comparing the worker's SRI entries with actual emitted bytes failed. Moving hashing to `writeBundle` repaired the mismatch; the final test passes. A new Rust HTTP case also caught encoded/leading-dot API-prefix normalization and passed after correction. Review found and repaired an offline/challenge socket path, a pending-logout/connectivity race, and missing-cache recovery after registration survives eviction.

### Authored but not executed browser acceptance

- `node tests/e2e-offline-start.mjs`: 9 scenario groups using a private Rust server, synthetic SQLite, private build copy and persistent Chromium profiles. Covers real chooser download; complete install; cache eviction repair; full process shutdown/restart offline; preserved query/hash and diagrams; no cached identity/private/API replay; no official DB/badge writes; held `/auth/me`; valid/revoked reconnect; official attempt scoring; waiting update; no-pack recovery; legacy root-worker migration preserving other registrations/caches.
- `node tests/auth-offline.mjs`: 7 real React AuthProvider scenarios for offline startup, reconnect, reordered identity responses, login/logout races, disconnect/reconnect while logout is pending, and failed logout/confirmed retry.
- The runner reached synthetic-fixture/Rust setup, then browser launch failed: `/usr/bin/chromium` is a wrapper but `/usr/lib/chromium/chromium` is missing. Playwright's cache has no executable. Standard `npx playwright install chromium` returned HTTP 403 / Site Unavailable. No browser assertions ran, no browser pass is claimed, and no download/policy bypass was attempted.
- Both new suites are included in CI with five-minute per-step limits. Existing browser suites remain. **Actual Docker build/container execution, full hosted CI and physical Android/iOS acceptance were not performed for this candidate.**

### Reproduction and limits

The working environment reused already installed dependencies only after verifying its `package-lock.json` was byte-identical to this main. `npm ci --offline` failed with `ENOTCACHED` for a missing tarball; no package or lockfile was altered. CI/coding-agent acceptance still requires clean `npm ci` and all required pipeline jobs. Rust used the repository-pinned 1.100.1 toolchain and a separate target directory. Build outputs, dependency links, browser profiles and fixture databases are excluded from the patch.

Do not close BUG-035 until real browser acceptance passes. Do not push or deploy without the owner's explicit approval. Commands, review files and paired-release/rollback requirements are in [the implementation guide](BUG_035_OFFLINE_IMPLEMENTATION.md) and [ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md).

## 2026-12-13 — BUG-035 approved publication; hosted result pending

The owner approved commit, push and draft PR creation after the isolated review
above. [Draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6) publishes
head `544ac4c994108abefca31a3a0a9b9d9e0a6349c8`; its tree is
`21c1d92c1d37c51436c1e799db3c2f1164d8eb8c`, matching the reviewed local tree.
The published commit is distinct from any GitHub-generated test-merge SHA.

[CI run 49116756969](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49116756969)
was initially queued. This entry records publication and the run identity only;
it claims no hosted job, browser assertion or container pass. The local 42 Node,
67 targeted Rust and 9 verifier results, plus Chromium/Docker limits, retain
their original scope. Record actual hosted outcomes against their exact final
candidate separately before accepting BUG-035.

Publication approval does not authorize merge or deployment. Neither occurred,
and no production data operation was performed. The v10 release evidence remains
unchanged.

## 2026-12-13 — BUG-035 first hosted run fails no-pack recovery

[Run 49116756969](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49116756969)
completed with **failure**. PR head was
`544ac4c994108abefca31a3a0a9b9d9e0a6349c8`; GitHub tested synthetic merge
`15fb1c3b5bd411912722c1645d0f404575c5d160`. Its verified tree
`21c1d92c1d37c51436c1e799db3c2f1164d8eb8c` matched the reviewed head. Nine
independent jobs passed; the Rust job failed in its new offline browser step,
and the required aggregate failed. Earlier queued/local-blocked entries above
remain historical checkpoints.

| Hosted check | Actual outcome on the initial tree |
|---|---|
| Rust all-targets suite | **173 passed, 0 ignored**; Rust formatting and Clippy also passed. |
| Existing built frontend/real Rust browser suite | **4/4 passed**. |
| Frontend job | **42 Node tests**, both existing mocked browser suites **7/7 each**, and new AuthProvider race suite **7/7 passed**. |
| New offline browser suite before its failure | Passed real chooser download, complete install/eviction repair, full browser shutdown/reopen offline, preserved diagrams/local scores and unchanged official DB state, sensitive API isolation, valid/revoked HttpOnly reconnect, official attempt scoring, and waiting update with preserved caches. |
| No saved pack: Back to selection | **Failed**: expected `/choose-quiz`, observed `/play`. The existing recovery path stopped at the intermediate online menu. |
| Legacy root-worker migration | **Not reached** after the preceding failure; no migration pass is claimed. |
| Image-verifier unit tests | **9/9 passed**. |
| Actual production image | **7 verification groups passed**: legacy migration, exact frontend/PWA/security/media, admin authorization, issued-quiz/replay integrity, maintenance backup/restore, restart preservation, and empty-volume schema. |

The image job exported artifact `16676419620`, with tested image ID
`sha256:34f53536c34ec349d1eb4353389e5bfd52c52b796f299a13cac53d188abb4e43`.
This successful image job does not override the failed aggregate and does not
make the artifact an approved release. No merge, deployment or production data
operation followed.

The follow-up changes only the Quiz error button's destination:
`nav(offline ? '/choose-quiz' : '/play')`. The no-pack regression assertion is
unchanged. Its production build, emitted-precache integrity case (**1/1**) and
diff check passed locally; complete hosted acceptance of the follow-up remains
pending. Require the full pipeline, including no-pack recovery and the
previously unreached migration scenario, on the next exact candidate before
accepting BUG-035.

## 2026-12-13 — BUG-035 second hosted failure; migration protocol correction

[Run 49117484183](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49117484183)
tested head `3a61b2b6378cc9b10744d0142d9a4b7649173add` (head tree
`818e5fda54fe026334b8e7e0e1e8c5922b8d95e4`) through GitHub test merge
`081867d21569530c559496f8d340947a249c281a`. The run **failed**: nine other
independent jobs succeeded, while the Rust job failed in the new offline
browser step and the required aggregate failed. The first failure and original
local environment limits above remain historical evidence.

- Rust all-targets again passed **173 tests, 0 ignored**, with format/Clippy
  passing. Existing built frontend/real Rust browser scenarios passed **4/4**.
- Frontend helpers passed **42**, AuthProvider race cases **7/7**, and the
  existing frontend suites passed. The actual-image and all dependency/security
  jobs succeeded; their success does not override the failed aggregate.
- The offline suite passed install/repair, true offline process restart,
  local practice/media preservation, sensitive-path isolation, real cookie
  revalidation/revocation, official scoring, and waiting-update checks.
- **The no-pack correction passed its unchanged assertion.** The preceding
  `/play` versus `/choose-quiz` defect is no longer the observed blocker.
- **Legacy migration failed** at the first offline `page.goto('/choose-quiz')`
  after closing/reopening the browser, with `net::ERR_FAILED` at test line 476.
  The final **9/9** suite summary was not reached and is not claimed.

The migration test had waited for the new worker's `waiting.state` to become
`installed`; it had not checked the active worker's version or full shell
readiness. It captured no lifecycle inventory at failure, so the precise
runtime cause is **unproven**. Existing runtime copy already instructs users to
reopen while connected; offline availability is promised only at ready.

The follow-up corrects the acceptance protocol and adds diagnostics: verify
waiting/not-ready guidance, fully close and reopen online, assert the new active
version, no waiting worker, every precache entry, ready state and scoped cleanup,
then **fully close again** and navigate offline, requiring a service-worker
response and preserved practice. This retains the strict offline cold-start
check. Runtime code is unchanged for this follow-up. A complete hosted rerun is
pending; no complete-pipeline, physical-device, merge or deployment success is
claimed. Production v10 is unchanged.

## 2026-12-13 — BUG-035 complete hosted acceptance on the tested draft head

[Run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870)
completed **successfully: all 11 jobs passed**, including `kwizbox-ci-required`.
It tested implementation/test head
`2c4cc78883cc92b8d4113aceea3bd35f09288146`, head tree
`1b5226dc10b4346e2c35298eff90740052d03bd8`, through GitHub test merge
`438eb94ed788fb615b7a8b8090b9fb3f661b26d5` against main `291453e`.
This entry identifies the tested source; the subsequent documentation-only
commit is not attributed to this run. Both preceding failures and the original
local Chromium/Docker limits remain recorded above.

| Final hosted gate | Executed result |
|---|---|
| Rust all-targets | **173 passed; 0 failed; 0 ignored**. Format, Clippy and both binary builds passed. |
| Existing built frontend / real Rust / SQLite browser suite | **4/4 passed**. |
| New built-worker / real Rust offline suite | **9/9 passed**, including actual browser shutdown/reopen offline, saved diagrams/local-only scoring, pending-auth/mixed-challenge isolation, sensitive API bypass, real cookie revalidation/revocation, official attempts, waiting updates, no-pack recovery and legacy migration. |
| Frontend Node suite | **42 passed; 0 failed; 0 skipped**. |
| Existing mocked browser suites | **7/7 gameplay audit** and **7/7 gameplay UI** passed. |
| AuthProvider race suite | **7/7 passed**. |
| Image verifier | **9/9 unit tests** and all **7 actual-image verification groups** passed. |
| Remaining gates | Smoke/Python regressions, Rust/Python differential checks, all three dependency audits, secret scan, workflow lint and required aggregate passed. |

Migration diagnostics show the new worker version `1b53ee32e3838e164e55` active
after the connected reopen, with no waiting/installing worker. The exact legacy
root-scope Workbox cache was removed; saved media, unrelated caches and the
unrelated registration survived. The test verified all generated precache
entries and the ready message, then fully closed the browser again and passed
offline navigation with a service-worker response and saved media intact.
The earlier immediate waiting-to-offline failure's precise cause remains
unproven; this success verifies the documented **ready-state contract**, not
offline availability while an update is still waiting. Runtime code was
unchanged for the migration-protocol correction.

The verified production-image candidate is
`sha256:e89804854ef156ce497ae828fa23e196454efd9efc10ad0a253feffd3bb5cdfb`,
exported as [artifact 16677543484](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870/artifacts/16677543484).
Its seven groups cover legacy migration/data preservation, exact public
frontend/PWA/security/media, admin authorization, issued-quiz/replay integrity,
maintenance backup/restore, restart preservation and fresh empty schema.

BUG-035 is **source fixed and CI verified in draft PR #6; merge/release pending**.
Physical Android/iOS acceptance is unrun. Merge and deployment remain
unauthorized; no production operation occurred and v10 is unchanged.

## 2026-12-13 — exact-main CI/security release v11 accepted live

The owner requested “Update live”. Source `291453e016211f51b23cf7406915592e87cc322a`
was selected from current main; [run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652)
passed all 11 jobs, including the aggregate check and actual-image export.
This completes the hosted CI result that older PR #5 entries left pending;
the earlier failed/stalled runs remain historical failures.

| Gate | Actual result |
|---|---|
| Exact image artifact | Artifact 16675151622, 39,880,889-byte ZIP, SHA-256 `68bb3dc882708226b6c5c20d5a550265be84beb63b113cd5d9a0f9c158997fab`; all internal checksums/source matched. |
| Independent image inspection | All 15 blobs/descriptors and nine uncompressed layers matched; runtime config/Docker inspect and platform were consistent; full `crane validate --tarball image.tar` passed. |
| Registry publication/read-back | Tested index `sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637` and its platform/config bytes matched the archive. |
| Live preflight | Existing Machine, full config, v10 image and mounted volume unchanged before rollout. The two existing Rust binary hashes matched both tested images. |
| Real pre-deployment backup | Consistent `VACUUM INTO` snapshot, 3,104,768 bytes, SHA-256 `48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`; live source read-only; disposable-copy verification passed. |
| Restoration rehearsal | New local destination, SQLite backup API; all 14 tables/full rows/storage types/multiplicity and all 54 schema objects matched; integrity/FK passed; original snapshot unchanged. |
| Rollout | `flyctl deploy` with `fly-rust.toml`, exact immutable index, immediate strategy, `--ha=false --update-only --only-machines "${MACHINE_ID}" --depot=false`; exit 0. |
| Actual release | Fly v11 complete; same Machine and volume; health passing 13:53:58.857 UTC. Serving manifest `sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92` is the verified Linux/amd64 child. |
| Actual pre/post preservation | All 14 tables/every row and 54 schema objects identical, no additions/deletions/changes. Snapshots also byte-identical at the same size/hash above; integrity/FK clean. |
| Public acceptance | 15/15 fixed-origin GET checks passed: health/readiness, five SPA routes, four exact app bundles, both player/school leaderboards and `/api` aliases. HTML/CSP/MIME/cache/security checks passed. Two player rows and empty school arrays were valid. No credentials, redirects, write requests, player names or response bodies retained. |
| Live browser | Fresh guest completed nine questions for 297 points and 9/9 correct; best answer streak 9. Feedback, timer freeze/reset, progression, sharing/Close, Summary reload, signup navigation/return, My Progress/Profile and logout through reload/network idle passed. |

The first question's selected timer remained at six seconds; subsequent question
timers reset. Summary arithmetic was `20 + 22 + 25 + 30 + (5 × 40) = 297`.
Profile showed matching totals and an explicit usable 2D fallback where 3D was
unavailable. One new QA guest and its quiz result remain; no registered account
was created. The snapshot comparison preceded those intentional writes.

The CLI's direct DNS-resolver probe was skipped because the resolver was
inaccessible; subsequent HTTPS/browser access passed. It is not counted as a
passed DNS probe. A browser form-label locator mismatch was resolved using the
observed controls; it did not submit twice or establish an application failure.

Rust executable bytes, schema, content and attempt/session contracts are
unchanged from v10. This release ships the merged frontend dependency/build
changes. Python repairs remain CI/parity/rollback coverage. Draft offline
PR #6, new mascot behavior, Android publication, whole-bank synchronization,
physical-device testing and production fault injection were not performed.

Exact backup paths, object identities, row counts and rollback:
[v11 release record](../06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).

## 2026-12-13 — BUG-035 final draft validation and concurrent v11 reconciliation

Before reconciliation, draft head
`9528557f7ed751dffd096e3e2010f1d137399e01` passed **all 11 jobs** in
[run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528),
including the required aggregate. GitHub tested merge
`d508aa7a22f3f546512e6bff316c7d2b3bdc9b0f`. This is a separate successful run
on that exact draft head, following the complete acceptance and both failed
runs recorded above. It includes the **9/9 offline browser**, **7/7 auth race**
and **173 Rust** results; the prior evidence remains unchanged.

Its verified image candidate is
`sha256:3e2f18053403d5e3e6eb04873ee61b7e11313fb103ed6299245b0c511ce14aee`,
exported as [artifact 16677349540](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528/artifacts/16677349540).
This tested artifact is not a production deployment or release authorization.

Main subsequently advanced to
`b003e811f8cee49d753ba04bb1823c9a25a7b99b`, a documentation-only update
recording the separately authorized, completed **v11** CI/security deployment
from source `291453e016211f51b23cf7406915592e87cc322a`. The incoming v11
backup, restoration, data-preservation and live-acceptance evidence is retained
in full above. It supersedes the older BUG-035 checkpoints' view that v10 was
the current production release; those checkpoints remain historical records.
V11 does not contain the BUG-035 draft changes.

The reconciliation preserves both append-only histories. Application source,
tests and workflow are unchanged by integrating this documentation-only main
update, but **hosted CI for the new combined candidate remains pending**.
Do not attribute the preceding run or image to a new merge commit. This local
integration into the draft branch does not merge PR #6 into main, authorize a
BUG-035 deployment, or perform any production operation. BUG-035 merge and
release still require explicit owner approval.

## 2026-12-13 — 3D-only mascots, PR #7

Local Chromium 158 and Node 24 on the tree of `31fa03cf`, based on merged
`8bb3c132`. Browser checks used loopback origins and isolated account data.
Run from `frontend/` with the local Chromium executable configured.

- `VITE_API_URL='' npm run build` passed. Vite retained the large chunk warning for the lazy Three.js bundle.
- `node --test tests/*.test.js` passed 42/42. `node tests/verify-mascot-clips.mjs` passed 9/9.
- `node tests/measure-locomotion.mjs http://127.0.0.1:4291` against Vite preview passed. At 320 px the two characters each produced 70 distinct WebGL frames and 74 distinct software frames over 8.5 seconds per renderer. No sampled character was clipped. Forcing loss of one context switched only that actor to software rendering.
- `node tests/run-gameplay-browser.mjs` passed 7/7 gameplay and 9/9 UI checks. On switching to the merged offline branch an earlier run failed with a React useMemo error during Vite dependency re-optimization. Starting with a fresh Vite dependency cache passed. Coverage includes stale preferences, no WebGL, renderer initialization failure, SHS gender changes with account fields preserved, and one missing GLB.
- All four public GLBs matched their masters. Each had 14 joints and five animations. Physical phones were not tested.

[PR #7 CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49146008521)
passed all eleven jobs before merge `74171f96`. All 34 frontend files in
the image matched the local build. The extracted Rust server passed 4/4
gameplay and 9/9 offline browser scenarios with isolated databases.

## 2026-12-14 — Walking on the original 3D meshes

- From `frontend/`, `node --test tests/*.test.js` passed 48/48 on Node 24. Six new tests cover the quiz clock, paired paths, and the four model geometries. Sampled sole vertices moved under 0.1 CSS pixels during support, including turns. The opposite foot cleared the floor.
- `node tests/verify-mascot-clips.mjs` passed 9/9. `VITE_API_URL='' npm run build` passed with Vite chunk size warnings. `node tests/run-gameplay-browser.mjs` passed 7 gameplay and 9 UI checks.
- `node tests/measure-locomotion.mjs http://127.0.0.1:4291` against the production preview passed on Chromium 158 at 320 px. Travel was 90.4 px per character without clipping. WebGL recorded 68 and 65 distinct frames. Software recorded 138 each over 8.5 seconds. Context loss switched only the affected actor. Initial WebGL readback captured cleared buffers, so this test requests buffer preservation only in its own browser context.
- Inspected poses for all four models at eight points including contact, swing and turns. No physical device was tested.
- The built frontend against the Rust executable from the verified PR #7 image passed `node tests/e2e-rust-gameplay.mjs` (4/4) and `node tests/e2e-offline-start.mjs` (9/9) on disposable databases.

## 2026-12-14 — 3D walk CI and Fly v12

The initial PR #8 Rust parity run failed four checks on the week 50/51
boundary. Test-only commit `6f746394` derives expected leaderboard labels
from the session date. [All 11 checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49183401946)
then passed. The merged tree equals the verified PR tree.

The separate [v12 release](../06-deployment/RELEASE_2026-12-14_3D_WALK.md)
on the production baseline passed its 27 unit checks, 16 browser checks,
four real-server tests on disposable data, two-renderer movement checks
and 21 public read-only checks. Verified 3D travel both ways on the live
homepage. A Fly volume snapshot completed. No live row audit or database
restore rehearsal was performed for this frontend release.

## 2026-12-14 — Leg and shoe refinement (BUG-065)

- From `frontend/`, `node --test tests/*.test.js` passed 52/52. The four new tests load real GLBs, walk with either foot leading and check projected shoe separation, floor clearance, knee flexion and short fabric edges. The original planted-sole and movement tests remain in place.
- Compared enlarged WebGL poses at heel strike, mid-stride and both turns. A separate sweep of shoes up to bind height 0.32 sampled every sixteenth of a step at widths 283, 376, 400 and 624 px. The old feet overlapped during turns. The fitted feet cleared one another throughout the sample.
- `node tests/verify-mascot-clips.mjs` passed 9/9. `VITE_API_URL='' npm run build` passed with the existing chunk size warning. `node tests/run-gameplay-browser.mjs` passed all 16 scenarios.
- Two initial WebGL runs overlapping other local browser checks recorded 75.3 px on one walker, short of the 80 px travel threshold. Reran `node tests/measure-locomotion.mjs http://127.0.0.1:4291` in isolation without changing it. Both WebGL and software 3D showed 90.4 px per walker with zero clipped samples at 320 px. WebGL context loss recovery passed.
- `node tests/e2e-rust-gameplay.mjs` passed 4/4. `node tests/e2e-offline-start.mjs` passed 9/9 with disposable data. These cover the main branch. The separate Fly release keeps the v12 server and frontend baseline. Physical phone testing remains open.

## 2026-12-14 — Heel and toe contact (BUG-066)

From `frontend/`, `node --test tests/walkMotion.test.js` passed 10/10.
The sole tests include the lowest heel and toe points 0.59 step units
either side of mid-stance, including turns. A local sweep checked both
directions and both leads every 1/16 step at 240, 284, 376 and 640 px.
An early hard knee transition distorted two hems. Continuous weights
passed the original short-edge tests. Reviewed eleven enlarged WebGL
poses of all four meshes. Physical handset verification remains open.

On the v13 release baseline, the build, 31 unit tests, nine clip checks
and `node tests/measure-locomotion.mjs http://127.0.0.1:4291` passed.
The 320 px preview measured over 86 px travel for each WebGL walker
and 90.4 px on software 3D with zero clipped samples.

## 2026-12-14 — Rolling contact release

All 11 [PR checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49261438402)
passed. Locally the first unit run lacked the generated service worker.
After building, all 52 unit and 9 clip checks passed on the PR tree.
A timed 320 px WebGL run measured 70.9 px against the 80 px threshold.
An unchanged isolated rerun measured 90.0 px on WebGL and 90.4 px on
software 3D without clipping. Both the PR and release builds passed the
16 browser gameplay and UI scenarios. The release also passed all four
Rust gameplay scenarios with the v13 executable and disposable SQLite.
The [Fly v14 record](../06-deployment/RELEASE_2026-12-14_FOOT_CONTACT.md)
covers the public deployment checks.

## 2026-12-14 — BUG-067, direction changes on small screens

- Compared the public v14 site to the release build. All 21 read-only checks
  passed, including the JavaScript bundles and four animated GLBs.
- In `frontend`, the four new `knees and shins` cases failed against v14.
  With this fix, `VITE_API_URL='' npm run build` passed, `node --test tests/*.test.js`
  passed 56/56, `node tests/verify-mascot-clips.mjs` passed 9/9 and
  `node tests/run-gameplay-browser.mjs` passed 16/16.
- A separate numerical sweep of the four models at 320, 360, 390, 412 and
  430 CSS px covered both home lanes and the quiz, 40 samples per step
  for a full circuit. In 92,800 poses per version the peak projected angle
  between knee bend and calibrated shoe direction fell from 76.41° to
  7.63° or less. Peak shin-to-shoe twist was below 7.25°. No reversed
  knees or crossed knee positions. Drift was below 0.001 CSS px across
  3,060,460 flat-stance vertex samples per version, before rasterization.
- `node tests/measure-locomotion.mjs http://127.0.0.1:4291` on the built
  candidate measured 90.4 px travel on both renderers at 320 px with no
  clipping. An additional Chromium touch emulation at DPR 3 covered B4
  WebGL at 390×844 and S2 software 3D at 412×915. One concurrent run
  recorded only one reversal at 390 px. An unchanged isolated run saw
  two and three reversals respectively, 160.4 and 182.4 px travel and
  no clipping. These checks measure coverage, not handset frame rate.
- Running `node tests/e2e-rust-gameplay.mjs` from main against the live
  backend binary failed the HTML equality assertion. That binary injects
  the legacy worker cleanup which main has retired. An isolated v14
  worktree with just the rig and test changes passed the build, all 35
  unit tests and 4/4 Rust browser scenarios using the same binary and
  disposable SQLite. Main's matched server is covered separately by CI.
- Physical device review is pending. No release was made.

## 2026-12-14 — BUG-068, knee shape during swing

- A portrait iPhone 11 recording of v14 in the ChatGPT browser showed
  the youth girl’s leg bending near the sock during the advancing step
  around 17.7 and 25 seconds. The footage showed the youth pair only.
- Both added knee surface tests failed on the earlier PR #11 rig.
  At 378 px track width, 40 poses per step, the largest 3D distance
  from the skin around the knee to its expected kneecap position
  fell from 13.31 to 0.50 CSS px or less for youth and from 5.93 to
  0.62 CSS px or less for SHS. These are simulated distances scaled
  to the landing page. They are independent of phone capture quality.
- The two male rigs retained identical skin indices, weights and joint
  matrices across 640 sampled poses each compared with the first draft.
- From `frontend`, `VITE_API_URL='' npm run build` succeeded,
  `node --test tests/*.test.js` passed 58/58, `node tests/verify-mascot-clips.mjs`
  passed 9/9 and `node tests/run-gameplay-browser.mjs` passed 16/16.
  `node tests/measure-locomotion.mjs http://127.0.0.1:4291` measured
  90.4 px travel and no clipping on both renderers at 320 px.
- Chromium touch emulation at 414 × 896, DPR 2, measured 184.4 px of
  travel with no clipping. Both youth WebGL walkers reversed twice
  and both SHS software walkers reversed five times in 22 seconds.
  Review of this revision on physical hardware is still outstanding.

## 2026-12-16 — BUG-067 and BUG-068 production verification

- The 11 CI jobs passed on `526a712f` before the merge. The isolated
  release build passed 37 unit tests and 4 Rust browser scenarios.
- `bash phoneqa/iphone.sh trial` in the release workspace exercised
  414 × 896 touch emulation at DPR 2. The WebGL youth pair made four
  reversals each. The SHS software 3D pair made five each. Both pairs
  crossed 184.4 CSS px without clipping.
- `crane validate --remote` passed on the deployed digest. Both
  `python live.py` before and `python live-knee.py` after the update
  passed 21/21 public checks including health, readiness, curriculum,
  route HTML, CSP hashes and the complete set of built assets.
- `node --use-env-proxy --use-system-ca phoneqa/live.mjs https://kwizbox-gh.fly.dev/ live`
  ran in Chromium with public GET requests relayed via Node. In 22 s
  both guest walkers rendered 163 distinct frames each, traversed
  184.4 CSS px and reversed four times without clipping. WebGL loss
  triggered software 3D. A baseline run exceeded the 5 s limit while
  loading that renderer. Baseline and deployed versions passed with
  the network timeout raised to 45 s. No 2D mascot appeared.
- The deployment scripts were temporary workspace checks. These are
  emulated results. No new physical phone recording was available.

## 2026-12-16 — 3D greetings and secondary motion

- From frontend, `node --test tests/*.test.js` passed 63/63 and
  `node tests/verify-mascot-clips.mjs` passed 9/9. New tests cover each
  model's facial morphs, fixed shoes, shadow coordinates and separation
  of cached geometry from instance state. A hand continuity test caught
  a sudden rotation at step 2.25. Applying wrist rotation after elbow
  interpolation fixed it. The test samples the hand on three track widths.
- `VITE_API_URL='' npm run build` passed. `node tests/run-gameplay-browser.mjs`
  passed both suites, 16/16, using local fixtures.
- `node tests/measure-locomotion.mjs http://127.0.0.1:4291` first
  caught a clipped wave at 320 px. Lowering the hand earlier on short
  tracks fixed it. Both renderers then covered 90.4 px without clipping.
- The isolated production source at `84eb9f2c` passed the build, 42/42
  unit tests, 9/9 clip checks and 4/4 `node tests/e2e-rust-gameplay.mjs`
  scenarios using the deployed Rust binary and disposable SQLite.
- Two temporary release checks used Chromium touch emulation at 414 × 896,
  DPR 2. `bash phoneqa/iphone.sh trial` measured 184.4 px of travel and no
  clipping. Both youth walkers reversed twice in WebGL. Both SHS walkers
  reversed five times in software 3D. `node phoneqa/pause.mjs` verified
  still positions under reduced motion, active foot shadows and pause
  and resume on simulated visibility changes in both renderers.
- Results concern animation geometry and browser behaviour. Battery use
  and the revised animation on a physical iPhone have not been measured.
- GitHub Actions run 49762726150 passed 11/11 jobs. After deployment,
  `python live-knee.py` passed 21/21 checks against the new production
  distribution, including readiness, curriculum, CSP and asset bytes.
  `node --use-env-proxy --use-system-ca phoneqa/live.mjs https://kwizbox-gh.fly.dev/ liveGreeting`
  sampled 169 distinct frames per walker on the anonymous homepage.
  Both travelled 184.4 CSS px with four reversals and no clipping in
  22 seconds at 414 × 896. Forced WebGL loss switched to software 3D.

## 2026-12-16 — Open-palm wave, PR #13

- `node --test tests/*.test.js` passed 65/65 on the PR and 44/44 on
  the production branch, including 23 motion tests. Both Vite builds
  and both runs of `node tests/verify-mascot-clips.mjs` passed (9/9).
- `node tests/measure-locomotion.mjs` at 320 px found no clipping in
  WebGL or software 3D. `node tests/run-gameplay-browser.mjs` passed
  16/16 fixture checks. `node tests/e2e-rust-gameplay.mjs` passed all
  four scenarios against local Rust and SQLite on the release build.
- GitHub Actions run 49767154067 initially failed at e2e-offline-start.mjs
  line 492 with ERR_INTERNET_DISCONNECTED on the empty practice profile.
  The second attempt stopped while installing Chromium when a package
  server returned HTTP 403. The next retry passed on the same commit.
  All eleven jobs completed successfully.
- Local Playwright scripts used Chromium at 414 × 896, DPR 2 with touch.
  `phoneqa/iphone.mjs` saw three youth WebGL reversals and five senior
  software reversals, with no clipping. `phoneqa/iphonewave.mjs` delayed
  the girl by 650 ms and captured her open hand above the shoulder in
  both renderers. `phoneqa/pause.mjs` passed shadows, reduced motion and
  simulated tab hiding and resumption. A separate WebKit 27.2 Linux
  run of `phoneqa/webkitwave.mjs` at the same viewport captured the
  raised hand in WebGL and software 3D. Both covered 184.4 CSS px with
  zero clipped frames. Physical iPhone review is pending.
- `python live-knee.py` passed 21/21 checks on production. The read-only
  `phoneqa/livewave.mjs` sampled 171 frames per walker, 4 reversals,
  no clipping and the raised hand on the public homepage. Forced WebGL
  loss switched to software 3D.

## 2026-12-16 — Question-bank review and SQLite rehearsal

- `python -m unittest discover -s scripts/tests -v` passed 20/20. Eleven
  question-bank tests cover source files, grade filters, keys, generators,
  conflicting edits, rollback, duplicate safeguards and idempotence.
- Recreated the 5,439 active practice rows in a disposable SQLite database
  using the Rust migration and synthetic usage counters. The initial audit
  flagged 735 distinct rows. A practice preview reported 2,086 matches.
  Applying the patch updated 2,086 rows. Repeating it reported 2,086 already
  correct and no writes. Every content digest matched the expected result.
- The database integrity check returned `ok`. IDs, counters and all
  class/subject pairs were preserved. The 4,776 active questions had zero
  mechanical flags, with exact numeric checks on 1,882 maths prompts.
- Compared all three demo questions with the patched practice snapshot.
  Prompts, classes, choices, keys, question types and image references matched.
- The corrected basic and senior seeds contained 635 and 523 active rows
  respectively, with zero flags. No Fly database was accessed. See the
  [review record](QUESTION_BANK_REVIEW.md) for the scope of these checks.
- Updated the shared Python/Rust test data after the B6 lever change. The
  stale B4 prompt caused Python to add one more demo during startup.
  `python -m unittest discover -s backend-rust/tests/differential -p 'test_*.py' -v`
  passed 8/8. A disposable SQLite check compared all 11 question rows on
  the two seed paths, confirmed both B6 Science prompts and verified that
  a deliberately stale B4 class triggered the new fixture check.
- Ran the shipped review SQL against all 5,439 original pack records
  in a disposable database with the Rust schema. All 2,006 selected rows
  matched the reviewed fields, 3,433 were withheld, integrity returned
  `ok` and the projected audit reported no flags. The script suite passed
  24/24 and the offline practice suite passed 5/5. This was a rehearsal.

## 2026-12-16 — Sculpted hand, PR #17

- `node --test tests/*.test.js` passed 66/66 on the PR and 45/45 on
  the production branch. The 24 movement tests include paired edges,
  a connected surface and nonzero triangle areas at five curl weights.
  The local `phoneqa/digitcheck.mjs` sweep found no triangle crossings
  in 21 sampled hand shapes from open to relaxed.
- Both builds and both `node tests/verify-mascot-clips.mjs` runs passed.
  `node tests/measure-locomotion.mjs` found no clipping at 320 px.
  `node tests/run-gameplay-browser.mjs` passed all 16 fixture checks.
  `node tests/e2e-rust-gameplay.mjs` passed all four release scenarios.
- Local Playwright checks used a 414 × 896 viewport at DPR 2.
  `phoneqa/iphone.mjs` observed four WebGL reversals in 133 frames and
  five software reversals in 305 frames per walker with zero clipping.
  With the girl delayed by 650 ms, `phoneqa/iphonewave.mjs` and
  `phoneqa/webkitwave.mjs` recorded the raised hand on Chromium and
  Linux WebKit in both renderers. A physical iPhone remains untested.
- GitHub Actions 49837728422 passed 11/11 jobs. Production checks
  with `python live-knee.py` passed 21/21. The public homepage check
  `phoneqa/livewave.mjs` recorded 168 frames per walker, 4 reversals,
  no clipping and a raised palm. Forced WebGL loss switched to software.

## 2026-12-16 — Matching hands, PR #19

- `node --test tests/*.test.js` passed 67/67 on the PR and 46/46 on the
  live baseline with this change. The 25 tests in `walkMotion.test.js`
  cover all 15 joints, their influence on separate fingertips, bag hand
  texture samples, the skinned surface, wrist motion and screen clearance.
  The local `node phoneqa/allframes.mjs` triangle check found no hand
  self-intersections in 184 poses sampled every 0.02 animation units.
- `npm run build` and `node tests/verify-mascot-clips.mjs` passed on both
  branches (9/9 clip checks each). On the PR, `measure-locomotion.mjs`
  recorded zero clipping in both renderers at 320 px.
  `run-gameplay-browser.mjs` passed 7/7 and 9/9 fixture scenarios.
  On the release build, `e2e-rust-gameplay.mjs` passed 4/4 with local
  Rust and disposable SQLite.
- Local `phoneqa/iphonewave.mjs` and `phoneqa/webkitwave.mjs` exercised
  the release at 414 × 896 CSS px, DPR 2. Both Chromium and Linux WebKit
  showed a raised hand with no clipping in WebGL 2 and software 3D.
  These checks did not run on a physical iPhone.
- [GitHub Actions](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49852687452)
  passed all 11 jobs. Live `python live-knee.py` passed 21/21 health,
  route and asset checks. `phoneqa/livewave.mjs` on the public homepage
  captured 177 distinct frames for the girl, 4 reversals, a raised palm
  and no clipping. Forced loss of WebGL switched to software 3D.

## 2026-12-17 — Interactive homepage mascots

[PR #29](https://github.com/AmoakoBarnie/KwizBox/pull/29) merged at
`cd43c72a`. All 11 [GitHub checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49991016148)
passed, including Rust gameplay, offline restart and worker migration.

- In `frontend`, `node --test tests/*.test.js` passed 74/74.
  The new tests cover tap timing, touch decay, who leads each exchange,
  joint positions versus the quiz walk and fingertip bounds on four GLBs.
- `node tests/verify-mascot-clips.mjs` passed 9/9.
  `VITE_API_URL='' npm run build` succeeded with a chunk size warning.
  `node tests/run-gameplay-browser.mjs` passed 7/7 audit and 9/9 UI
  scenarios using fixtures.
- `node tests/measure-locomotion.mjs http://127.0.0.1:4291` against
  Vite preview at 320 px found zero clipped frames in both renderers.
- A local Playwright run used B4 and S2 fixtures on Chromium and WebKit,
  414 × 896, DPR 2, touch enabled. Each pair passed with WebGL 2 and
  software 3D. Tap the center of each moving button after the opening
  greeting, check the click target, sample pixels above both shoulders,
  press Enter on the boy's button, then enable reduced motion and verify
  that both buttons disappear. Zero clipped frames across all eight runs.
  Longer Chromium runs recorded 152 distinct frames per B4 walker over
  four reversals and 332 per S2 walker over five, with no clipping.
  These were emulated browsers. Physical iPhone 11 review is pending.
- Before and after the [release](../06-deployment/RELEASE_2026-12-17_INTERACTIVE.md),
  41/41 public GET checks passed for health, readiness, curriculum,
  five app routes and every public build asset. The live app shell
  and files matched the build bytes. The public Chromium run checked
  the two button centers and tapped both walkers. It recorded
  142 distinct frames per walker across 3 reversals,
  with raised hands and zero clipping. Forced WebGL context loss
  switched to software 3D. No user account or quiz was changed.

## 2026-12-17 — Hand surface and finger curl

[PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30) merged at `31767008`. All 11 jobs passed in [GitHub Actions](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49993775603).

- In `frontend`, `node --test tests/*.test.js` passed 76/76, including
  the wrist scale, material isolation, disposal and triangle overlap tests.
  `node tests/verify-mascot-clips.mjs` passed 9/9. The production build
  with `VITE_API_URL='' npm run build` succeeded.
- `node tests/run-gameplay-browser.mjs` passed all 7 audit and 9 UI
  regressions with local fixtures. `node tests/measure-locomotion.mjs
  http://127.0.0.1:4291` against the Vite preview at 320 px recorded
  68 distinct frames per walker in WebGL and 141 in software 3D,
  with no clipping.
- The shared hand passed an additional local sweep of 17 curl amounts
  and 16 wrist phases without a detected triangle crossing around the
  palm or fingers. Sampled finger bounds stayed inside 240, 267, 303,
  320, 378 and 640 px tracks for all four walkers.
- Chromium and WebKit ran at 414 × 896 and DPR 2 with touch enabled.
  Both the B4 and S2 pairs passed in WebGL and software 3D. Each
  run tapped both button centers, verified both raised hands, checked
  for clipping, pressed Enter and checked reduced motion. A physical
  iPhone 11 run remains open.
- After the [Fly release](../06-deployment/RELEASE_2026-12-17_HAND_SHAPE.md),
  41/41 public GET checks passed for health, readiness, curriculum, five
  app routes and the public files. Chromium tapped both walkers on
  the public homepage and recorded 138 distinct frames per walker
  over 3 reversals. Both hands rose and no
  clipped frames were detected. WebGL context loss switched to software 3D.

## 2026-12-17 — Matching the waving hand to the original grip

[PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) merged at `fbd189f6` after all 11 PR checks passed.

- In `frontend`, `node --test tests/*.test.js` passed 77/77 and
  `node tests/verify-mascot-clips.mjs` passed 9/9. The new checks cover
  grip texture bounds, roughness isolation and the Three.js shader hooks.
  `VITE_API_URL='' npm run build` succeeded with the existing chunk size
  warning. `node tests/run-gameplay-browser.mjs` passed 7 audit and 9
  gameplay UI checks using local fixtures.
- Local Three.js renders compared the previous wave, new wave and bag
  grip at equal scale. No triangle crossings were detected in a 17 by
  16 sweep of hand closure and wrist phase. Sampled fingers stayed on
  screen for all four walkers at widths 240, 267, 303, 320, 378 and 640.
- Chromium and WebKit ran the built frontend at 414 × 896, DPR 2.
  B4 and S2 pairs passed in WebGL and software 3D. Taps, keyboard input,
  reduced motion, context loss and clipping checks passed. The initial
  concurrent Chromium pass captured only three distinct frames in its
  first sample. The unchanged Chromium suite passed in isolation with
  22 to 58 distinct frames per walker. At 320 px,
  `node tests/measure-locomotion.mjs http://127.0.0.1:4295` recorded
  68 WebGL and 146 software frames per walker without clipping.
- Before and after [deployment](../06-deployment/RELEASE_2026-12-17_WAVE_FINISH.md),
  all 41 public GET checks passed for health, readiness, curriculum,
  five routes and public files. Chromium tapped both live walkers.
  Each walker produced 145 distinct frames over four reversals
  with zero clipping.
  Forced WebGL loss switched to software 3D. A physical iPhone 11 test
  remains open.

## 2026-12-17 — Mobile wave and landing screen

[PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) merged at [`fceb8741`](https://github.com/AmoakoBarnie/KwizBox/commit/fceb87417de1ae290f4e6b677a556809c963ee4f) after all 11 pull request checks passed.

- In `frontend`, `node --test tests/*.test.js` passed 78/78 and
  `node tests/verify-mascot-clips.mjs` passed 9/9. Coverage includes
  sleeve attachment, cloth texture bounds and turn clearance.
  `VITE_API_URL='' npm run build` succeeded with the existing chunk size
  warning. `node tests/run-gameplay-browser.mjs` passed 7 audit and 10
  gameplay UI cases using local fixtures, including both themes.
  `node tests/auth-offline.mjs` passed 7/7 authentication race cases.
  The first PR run failed a layout assertion. Locally a 320 px viewport
  briefly showed a wrapped row after resizing from 414 px. The revised
  test polls for the settled dimensions and reports each constraint.
  The production assets were unchanged by the test correction.
- Reviewed a phone recording of the prior release. Compared close-up
  Three.js renders of the same poses. Sampled fingertips remained
  on screen for all four walkers at track widths of 240, 267, 303,
  320, 378 and 640 CSS pixels. A separate 432-frame simulation per
  walker at 414 px viewport width alternated tap requests every 1.2 s.
  All arm vertices stayed inside the track. The minimum margins for the
  two girls were 6.52 and 6.27 CSS pixels. All six leg transforms per
  walker matched a control without taps throughout the simulation.
- Chromium and WebKit ran the built frontend at 414 × 896, DPR 2.
  B4 and S2 pairs passed WebGL and software 3D checks. Taps, keyboard
  greetings, reduced motion and clipping checks passed. Chromium
  recovered from forced WebGL loss. At 320 px,
  `node tests/measure-locomotion.mjs http://127.0.0.1:4295` measured
  73 distinct WebGL and 153 software frames per walker without clipping.
- The [release](../06-deployment/RELEASE_2026-12-17_PHONE_WAVE.md)
  passed 41 public GET checks before and after deployment, including
  health, readiness, curriculum, five routes and public files. Chromium
  tapped both live walkers. Each mascot produced 122 distinct frames
  over three reversals without clipping. Forced WebGL loss switched to software 3D.
  WebKit opened the live page at 414 × 740 and checked the landing
  screen in both themes. Physical iPhone verification of the new
  build remains open.

## 2026-12-18 — Waving arm from shoulder to fingertips

[PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) merged at [`702d1220`](https://github.com/AmoakoBarnie/KwizBox/commit/702d1220afede88a4cda9d8c179fbcecb09331ea). All eleven checks on the pull request passed
after the offline test rerun. The production image preserved the Rust
server. The [release record](../06-deployment/RELEASE_2026-12-18_WAVING_ARM.md) lists both image digests.

- From `frontend`, `node --test tests/*.test.js` passed 80/80.
  The new checks cover elbow width and curvature during motion, plus
  shading changes along each finger. Updated the sleeve regression
  for the new rim. `node tests/verify-mascot-clips.mjs` passed 9/9.
  `VITE_API_URL='' npm run build` succeeded with the existing warning
  about chunk size. `node tests/run-gameplay-browser.mjs` passed 7/7
  audit scenarios and 10/10 gameplay UI cases with fixture APIs.
  `node tests/auth-offline.mjs` passed 7/7 authentication races.
- Compared the same 3D poses before and after the change at normal
  speed and in close-up. Temporary geometry probes sampled the younger
  girl's arm and hand separately in 272 poses each with no triangle
  crossings detected inside either region. A 432-frame simulation per
  walker alternated tap requests. All arm vertices stayed inside the
  track. The two girls' smallest margins were 6.36 and 6.13 CSS pixels.
  Leg transforms matched a control without taps throughout.
- Ran Chromium and WebKit against the production build at 414 × 896
  with device scale factor 2. The B4 and S2 pairs passed WebGL and
  software 3D checks for touch, keyboard, reduced motion and clipping.
  During video rendering the 320 px test covered 63 px of its required
  80 px WebGL span. Repeating `node tests/measure-locomotion.mjs http://127.0.0.1:4295`
  alone, with the same thresholds, covered 90.4 px and recorded
  46 distinct WebGL frames and 157 software frames per walker. None
  were clipped.
- [CI](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50360433280) initially saw
  `ERR_INTERNET_DISCONNECTED` in the no-saved-pack scenario at
  `tests/e2e-offline-start.mjs:492`. Locally, with
  `KWIZBOX_RUST_BINARY` set to the release image's server and disposable
  data, `node tests/e2e-offline-start.mjs` passed all nine scenarios
  three times and hit the same error on run four. The previous build
  passed seven complete runs. Four further paired runs passed all
  nine scenarios on each build. A focused probe of that scenario passed
  on 20 fresh profiles per build. An additional 20 profiles on the new
  build passed with an explicit worker status and cache check before
  disconnecting. The cause of the intermittent failure remains open.
  The worker source and offline browser tests were unchanged in this PR.
- The 41 public GET checks passed before and after deployment. They
  checked health, readiness, curriculum, five pages and public assets.
  On the live homepage Chromium tapped both B4 walkers and measured
  85 distinct frames per walker over 3 turns without clipping.
  Forced WebGL loss switched to software 3D. WebKit at 414 × 740
  exercised a tap, both themes and the landing controls. A physical
  iPhone 11 check remains open.

## 2026-12-18 | Homepage introduction

[PR #63](https://github.com/AmoakoBarnie/KwizBox/pull/63) merged at [`237307d0`](https://github.com/AmoakoBarnie/KwizBox/commit/237307d0c296240469177cdbc3b2e8d08293bdeb). All eleven [PR checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/50364536508)
passed. The [release](../06-deployment/RELEASE_2026-12-18_HOME_COPY.md) changed only the frontend.

- From `frontend`, `VITE_API_URL='' npm run build` succeeded with the
  existing chunk size warning. `node --test tests/*.test.js` passed
  80/80. `node tests/run-gameplay-browser.mjs` passed 7/7 audit and
  10/10 UI cases with local fixtures, including the new text checks.
- `node tests/e2e-offline-start.mjs` passed all nine scenarios with
  `KWIZBOX_RUST_BINARY` set to the image's server and disposable data.
- A read-only browser probe checked the local build and deployed page
  in Chromium and WebKit at 320, 360, 390, 414, 430, 768 and 1280 CSS
  pixels. Both themes showed three aligned labels without horizontal
  overflow. The subtitle and HTML description matched. Both 3D walkers
  rendered. No physical phone was connected.
- The 41 public GET checks passed before and after rollout. They covered
  health, readiness, the curriculum manifest, five routes and public files.

## 2026-12-23 | Live duel on the web

From `frontend/` with Node 24 and installed dependencies:

- `VITE_API_URL='' npm run build` passed with bundle size warnings.
- `node --test tests/*.test.js` passed 83/83.
- `node tests/run-gameplay-browser.mjs` passed 7/7 and 10/10.
- `node tests/auth-offline.mjs` passed 7/7.
- `node tests/e2e-rust-gameplay.mjs` with `KWIZBOX_RUST_BINARY` set to the
  server extracted from the Fly image passed 5/5 on temporary SQLite.
  The initial run stalled after 30 localhost answer checks. The repeat
  observed HTTP 429 on the guest's seventh answer and retried through
  the UI after the window reset. Both players completed the same 12
  question IDs and received official scores of 120 and 60. The host saw
  the guest in the lobby and saw progress and the finish after navigation.
  The guest entered through Home after an offline and online transition.
  The host entered through Play and the quiz picker.
- Two temporary WebSocket clients, including the Android test transport,
  exchanged progress and finish events on the live relay. No live score
  submission or account creation was needed.

## 2026-12-24 | Web duel results

- From frontend, `VITE_API_URL='' npm run build` succeeded with chunk size
  warnings. `node --test tests/*.test.js` passed 83/83.
- `node tests/run-gameplay-browser.mjs` passed 7/7 and 10/10. A transient
  comparison error followed by a retry showed two first places on a tie
  and only one quiz submission. The test fixture holds the error until
  retry so development-mode effect remounts cannot consume the failure.
- `node tests/e2e-rust-gameplay.mjs` against the running release's Rust
  binary on disposable SQLite passed 5/5. The test covered the empty
  lobby, guest waiting for the host, automatic refresh, 120 vs 60, the
  correct viewer on both screens, layout at 320 px, reload and lookup
  by code after completion. No live scores or accounts were created.
- The packaged Android assets rendered the board in a local Chromium
  fixture at viewport widths of 320, 360, 412 and 768 pixels. The mocked
  Capacitor bridge received two reads of the correct room on initial
  render and manual refresh. The updated layout puts standings immediately
  below the result and keeps the personal stats in three labelled columns.

## 2026-12-24 | School levels and registration

- `VITE_API_URL='' npm run build` succeeded with bundle-size warnings,
  and `node --test tests/*.test.js` passed 84/84 in frontend.
- Ran the registration scenario from `tests/e2e-rust-gameplay.mjs` on
  its own using the production Rust binary with disposable SQLite.
  Verified all nine labels, youth and senior canvases in the form and
  homepage, SHS 3 registration saved as S3, the profile label, logout,
  login, senior Play mascot and S3 as the default duel class. The test
  resolves the picker by its accessible combobox name.

## 24 December 2026 · Reviewed practice topics

The practice index validator passed. Local python3 -m unittest discover -s scripts/tests -q passed all 47 tests and node --test frontend/tests/quizRules.test.js passed four. A SQLite rehearsal verified the original question data remained unchanged for duels, active-row safeguards, rollback and per-path filters. Hosted CI and production verification are separate. See docs/05-testing/PRACTICE_TOPICS_20261224.md for scope and release checks.

### 2026-12-24 — pre-release correction
Local Python discovery: 48 passed; Node tests: 85 passed; frontend production build passed (chunk size warning). Ordered baseline Daily simulation: 22,583/22,583 unchanged on Dec 24 and Dec 25. Hosted Rust and full release CI pending.

## 2026-12-24 — Available Live Duel subjects

- `npm ci --cache /tmp/kwiz73-npm-cache --prefer-offline --no-audit --no-fund`: passed.
- `VITE_API_URL='' npm run build`: passed.
- `node --test tests/*.test.js`: 85 passed, 0 failed.
- Isolated browser runner could not start local Chromium (missing browser binary);
  hosted Chromium and Rust integration checks remain mandatory.

## 2026-12-24 | Private duel chat

- `node --test tests/*.test.js` passed 84 frontend tests. The built
  Rust browser suite passed 6/6 on disposable SQLite. New checks cover
  a greeting before join, guest and typed replies, third-player denial,
  mute, literal text, quiz unread status and a post-game reply with
  both final scores intact. Checked the layout at 320 and 412 pixels.
- Rust library, duel relay and challenge parity tests passed 48/48.
  `cargo test --test duel_chat` passed 2/2 including room isolation,
  rate limits, expiry, authentication and sender identity. The first
  invalid sender test exposed a plain-text rejection. The endpoint now
  returns a generic JSON error and the test passes. Clippy passed with
  warnings denied.

## 2026-12-25 | Four play modes

- All 85 frontend unit tests passed. The production offline browser suite
  passed 9/9 including restart, offline scoring, migration and empty packs.
- The gameplay audit passed 10/10 including the updated Free Play and
  Daily Challenge paths and SHS class and subject handoff through Play.
- Check the four buttons in order on both Home and Play. Only Offline
  Practice should remain enabled in airplane mode. The quiz picker must
  have neither a second challenge selector nor a duel shortcut.
