# CHANGELOG.md

## 2027-01-02 | Gameplay scoring and recovery

If a Duo result takes too long to arrive, KwizBox checks for a saved score before offering a retry. On shared devices, a change of account pauses the start of an online quiz. Your first Daily finish for each selection counts toward your score. You can replay it for practice and review.

## 2027-01-01 | Theme previews and avatar editing

You can now compare light and dark versions of each theme and tap a shirt to see it on your mascot. Drag to turn, zoom in and try several changes together. Save the whole look or cancel. Individual edits still save automatically, with undo and redo available during the visit.

## 2027-01-01 | Legacy tool safety and repository hygiene

The legacy verifier now checks questions offline without restarting services. Database writers require an explicit opt-in and a disposable copy. See [legacy tools](docs/06-deployment/ENVIRONMENT_SETUP.md#private-data-for-legacy-tools).

## 2027-01-01 | Live Duel restart protection

Reopening a live duel with the same player and code resumes at the first unanswered question. Saved choices, streaks and elapsed time survive a refresh. Once you answer the last question, reopening the duel takes you back to **See results**.
## 2026-12-31 | Public project overview and repository hygiene

Added a guest maths walkthrough, curriculum evidence and a proposed school pilot. Corrected the reading inventory and separated catalogue counts from deployed data. Removed machine-specific paths from legacy tools and records. The public support address remains the default. Added checks for private files and database configuration.

## 2026-12-31 | Guided practice in AI Tutor

Learners can check a step, retry it or skip to the next hint on supported maths questions. On selected equations, a missed answer now shows what happens when the chosen value is put back into the equation. More questions in maths, science, computing and French have specific methods.

## 2026-12-31 | AI Tutor hints

The first hint points out a clue. The second shows a step to try, such as splitting a multiplication into easier groups. Reading and listening hints now guide learners to evidence for the kind of question asked. Learners can revisit the method after a missed attempt.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

The [General Science set](docs/05-testing/SHS_GENERAL_SCIENCE_48.md) adds 36 multiple-choice questions and 12 online Free Play activities with four matches each. Three activities use photographs. Credits appear with answer feedback to avoid identifying objects before a learner responds.

## 2026-12-31 | SHS diagram practice

Added 48 SHS diagrams in online Free Play. The [first set](docs/05-testing/SHS_DIAGRAMS_24.md) covers eight subjects in each of SHS 1–3. The [second set](docs/05-testing/SHS_SCIENCE_24.md) adds two more diagrams per year in each of Biology, Physics, Chemistry and Geography. Each question has four interactive markers, zoom, a text alternative and a worked explanation.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

General SHS 1 Mathematics and Mixed practice now prefer a wider range of questions. Topic drills stay available. When you miss a supported equation, the explanation also shows how your choice compares with the target.

## 2026-12-30 | Second rounds for seven groups

The reviewed bank gains 36 French, 24 Career Technology and 24 Ghanaian Language questions. Each of the [seven groups](docs/05-testing/SECOND_ROUNDS_84.md) can now supply two separate rounds of twelve in the full fixture. Existing Arabic content is unchanged.

## 2026-12-30 | Quiz book and result cards

The KwizBox K now appears on a gold textbook with a mint spine and a blue question bubble. Sharing a link shows the game and supported classes. **Share Result** previews the PNG before sharing, lets players include their nickname by choice and keeps private duel codes out of the image. Saved rounds retain their original play date when available.

## 2026-12-29 | Music and game feedback

Added an original highlife-inspired theme with quieter quiz music and a faster duel mix. New sounds cover controls, mascot greetings, practice, study hints, live duels, results, rewards and downloads. The sliders beside the speaker open volume controls and Quiet mode. English recordings keep priority, and existing mute choices carry over.

Updated the Android build tool’s tar package to 8.2.3. Capacitor CLI stays on 6.2.2.

## 2026-12-29 | Phase 2.2 | Nine-class draft review

Recorded all 108 draft decisions and added a check against importing superseded IDs from #66. The 106 existing questions and their dates stay intact.

## 2026-12-29 | Phase 2.1 | Two-round coverage

Added an automated check for two non-overlapping classic rounds in Free Play and Offline Practice. See the [Phase 2 audit](docs/05-testing/PHASE_2_AUDIT.md).

## 2026-12-29 | Calculation workspace gestures

Writing or erasing on the Mathematics pad keeps the page in place even if the stroke crosses the edge. Learners can scroll by swiping above or below the workspace. Lifting a second finger no longer interrupts the stroke.

## 2026-12-29 | Learner interface preview

Added a five-stop topic trail and a free shop preview across all six themes. Updated missions, the sign-up header, subject selection, offline pack progress, duels, the leaderboard and results. Checked practice answers can include a local illustration. Fixed the saved-class warning on reload and clarified Daily feedback.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

The normal Rust suite now checks every reviewed Free Play, Offline and low-data menu choice against the teaching map and pack handlers, plus 1,188 Daily cases around release dates. See the [Phase 1 audit](docs/05-testing/PHASE_1_AUDIT.md).

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

The chooser shows the available round length, refreshes Daily choices at the server’s UTC boundary and offers Perfect Run only with 12 questions. It counts complete passages, separate recordings and eligible calculations. Short rounds stay playable. Grading is unchanged.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

The offline picker and download now apply the same classic and low-data filters. Downloads verify required diagrams before replacing a pack. Restore diagrams repairs missing images without changing questions or history.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

The quiz menu explains unavailable saved classes and subjects, keeps valid links and requires an explicit replacement. All subjects appears only for two or more regular subject pools. Dedicated activities stay selectable.

## 2026-12-29 | Phase 1.3 | Duel chat controls

All players now use nine server-validated quick replies. Families can turn chat off in this browser. Both seats can mute, block across duels or report and block. Staff with user management permission see aggregate reports without transcripts. Migration 0008 stores account pairs and an optional report time.

## 2026-12-29 | Class-specific curriculum alignment

- Match the class, subject, topic and sub-topic across new quizzes, downloads and the question editor.
- Update 1,114 assignments or labels. Withhold seven questions from new play while keeping the original records.
- Preserve signed duel versions, stored attempts, answer keys and existing offline copies.

## 2026-12-28 | Phase 1.2 | Snapshot verification

Added a private, read-only snapshot rehearsal that compares schema, data and SHA-256 and reports aggregate catalogue counts.

## 2026-12-28 | Phase 1.1 | Guest progress

Home, Profile and Settings explain where online guest progress is saved, what happens at signup and which results stay on the device.

## 2026-12-28 — English listening practice (v61)

- Added 60 audio clips, 96 multiple-choice questions and 24 typed dictations for online BS4–BS6 Free Play.
- Added headphone testing, adjustable playback, optional read-along transcripts, answer explanations and untimed practice with Perfect Run, recall, revision and notebook support.

## 2026-12-28 | JHS diagram practice

Proposed 18 more four-marker diagrams for online Free Play in JHS 1–3 Mathematics, Science and Computing. Each diagram includes marker descriptions and feedback. The competitive question pool and scoring rules stay unchanged.

## Unreleased — Mathematical calculations

- Added 120 BS4–BS6 problems in online Mathematics Free Play with keyboard and keypad input, drawing, notes and progressive hints.
- Added exact answer comparison, optional notation requirements, fixed units and worked solutions. Speed does not affect these scores. Perfect Run, recall, revision and notebook practice support calculations.
- Protected linked calculations and reading questions from direct admin deletion. Use the activation switch for withdrawals.

## Unreleased — Reading Discovery for BS4–BS6

Added 15 more English passages and 45 questions in online Free Play. Basic 4 readers follow a note and a dialogue, Basic 5 readers work with a fable and an interview, and Basic 6 readers compare viewpoints and test a headline against the evidence.

## Unreleased — Reading extension for BS4–BS6

Prepared five additional English texts each for BS4, BS5 and BS6 in online Free Play. Learners practise finding details, inferring meaning and comparing accounts. Each of the 45 questions has an explanation and an exact passage excerpt for feedback.

## Unreleased — Reading comprehension

- Choose reading practice in online BS4–BS6 English Free Play. Each class gets ten original passages and 30 questions.
- Adjust the text size and revisit a passage without using up answer time. See the supporting words after answering and during mistake review.
- Added curriculum, independent answer and readability review records, whole-passage rotation and browser coverage for all 90 questions.

## Unreleased · JHS practice

- Added 45 proposed practice questions across JHS 1–3 Mathematics, Science and Computing. Each class and subject gets one diagram, one matching exercise, one multiple-answer question, one ordering task and one blank.
- The question editor recognises the nine new diagrams. Daily Challenge and classic eligibility are unchanged.

## Unreleased · Matching and diagrams

- Added 60 matching questions and 30 diagram tasks with 18 original illustrations in BS4–BS6 online Free Play.
- Added touch and keyboard connections, zoom, text descriptions, individual corrections and admin previews. The new tasks support Perfect Run, revision and the notebook.

## 2026-12-27 · Interface icons (v57)

- Replaced emoji with built-in SVG icons in gameplay, badges, rewards, results, leaderboards and account controls. Shared text and exported result cards use plain labels.
- Kept the profile settings button clear of the sound and theme controls.

## 2026-12-27 · Interactive Free Play (v56)

- Added 45 multiple-answer and 45 ordering questions for BS4–BS6. Learners can use touch, drag controls or a keyboard.
- Added exact server grading, missed-option and position feedback, revision and notebook support, plus admin answer previews. Daily, duel and offline question formats are unchanged.

## 2026-12-27 | Offline library and rewards

- Save multiple practice packs, update them in low-data mode and keep local revision history. Offline play remains unscored on the server.
- Added KwizCoins, missions, trophies, subject ranks, personal records and cosmetic themes for eligible accounts. Returning learners get a smaller revision goal after 21 days away.
- Protected results and trophy announcements on shared devices. Daily, duels, My Learning and mixed-format Free Play keep their existing grading rules.

## 2026-12-26 | Free Play question formats

- Added typed and choice-based blanks and picture identification, with unscored retries and Mistake Notebook support.
- Added a reviewed pilot of 60 questions and ten diagrams for BS4–BS6 Mathematics, English and Science.

## 2026-12-26 | My Learning

- Open **My Learning** from Home, Play or Profile. Try a short daily plan, revisit a difficult topic or follow your subject journey.
- Return to saved mistakes after a reload. Use optional AI Tutor hints on reviewed material without changing your mark.
- See class-specific strengths, activity and changes in accuracy over two seven-day periods.

## 2026-12-26 | Free Play

- Restored the results screen and limited **Revise mistakes** to the current Free Play session. Revision shows its own accuracy and leaves the quiz score unchanged.
- Added a Perfect Run goal, a same-selection retry and a separate result for short practice rounds.

## 2026-12-26 | Documentation

Updated the player guide, Rust setup, API, database and release notes for the four play modes. Added a disposable English demo and a reproducible question count.

## 2026-12-25 | Adaptive practice

- Free Play selects related examples and scheduled reviews from completed rounds.
- Free Play and Offline Practice show explanations and let players retry a missed question for practice.
- The mascot has its own space above Next so it cannot block taps.

## 2026-12-25 (candidate, not deployed)

- Add 12 reviewed Basic 6 English objective-practice questions with source-specific curriculum mappings; protect existing Daily selection until the new batch’s future UTC eligibility.

All notable changes to KwizBox are documented here, newest first.
Format based on [Keep a Changelog](https://keepachangelog.com/); the project
does not use semantic versioning yet (pre-1.0, unreleased).

> History before 2026-11-10 lives in the Git history (`git log`) and the
> append-only `project-log.md`. This changelog starts at project
> professionalization (relocation to the FILES drive + governance system).

## [Unreleased]

### 2026-12-25 | Four ways to play

- Choose Live Duel, Offline Practice, Daily Challenge or Free Play on Home and Play.
- Open Offline Practice to use, replace or remove a saved pack.
- Use Play modes to switch between activities without a second mode selector.

### 2026-12-25 | SHS subjects in Live Duel

- Guests can preview available subjects in Create challenge before signing in.
- Use the Subject menu or expand the complete list for your class. Eligible
  choices follow you from quiz setup and through guest sign-in.

### 2026-12-24 | All available Live Duel subjects

- Show all named subjects with at least 12 active learner questions for the
  selected class, separately including senior sciences, ICT and Computing,
  humanities and Elective Mathematics where ready.
- Disable room creation while availability is loading, unavailable or empty.
  Joining existing rooms, grading and Daily selections are unchanged.

### 2026-12-24 | Live duel chat

- Send messages and quick replies from the moment a duel is created.
  Only the host and first joiner can use chat. Mute it for the current
  duel or reopen it while playing. Results allow five minutes for replies.

### 2026-12-24 | School levels

- Choose BS4 through BS9 or SHS 1 through SHS 3 during signup and guest
  play. The model preview and both homepage mascots change immediately.
- Select the same classes when choosing quizzes, hosting a duel or
  viewing a class leaderboard. Duel hosts start with their saved class.

### 2026-12-24 | Duel results

- See the room's leaderboard on the results screen. It updates while
  the other player finishes. Both players can see their own rank and ties.
- Enter a finished duel's code under Join challenge and choose Check
  leaderboard to reopen it without replaying the questions.

### 2026-12-23 | Live duel

- Create or join a live duel from Home, Play or the quiz picker. Guests
  can join with a friend's code. The button explains when a connection is needed.
- Return to the duel after account sign-in. Show the rival's progress
  when the connection opens and keep their finish visible when they leave for results.

### 2026-12-18 | Homepage introduction (deployed)

- The homepage and page description now cover Primary 4 to SHS 3.
  The three tiles show 16 Subjects, Daily Challenges and Offline Practice.

### 2026-12-18 — Waving arm from shoulder to fingertips (deployed)

- Removed the piece of the original arm that showed below the younger
  girl's sleeve. Matched her waving arm's skin tone and finish to her
  other arm.
- Rounded the elbow through the bend and softened the wrist, thumb
  and finger creases on all four waving mascots.

### 2026-12-17 — Mobile wave and landing screen (deployed)

- The girl keeps her waving fingers farther from her face on a tight
  turn. The younger girl's sleeve follows her arm and her skirt no
  longer shows the old hand's skin texture.
- The background glow fades at its edges. Saved practice has clearer
  text. The admin shortcut sits above the landing page actions.

### 2026-12-17 — Waving hand texture and curl (deployed)

- The younger girl's raised palm uses a patch of skin from her original
  bag hand. The four walkers have gentler highlights, softer palm folds
  and more relaxed outer fingers. Their original bag grips are unchanged.

### 2026-12-17 — Waving hand detail (deployed)

- The waving hand has a fuller wrist, a cupped palm, knuckle contours
  and tapered fingertips. The thumb draws in as the fingers curl.
  The original bag grip is unchanged.

### 2026-12-17 — Interactive homepage mascots (deployed)

- Tap either walker, click, or use Enter or Space to get a nod, smile and wave.
- Both age groups breathe gently and follow a pointer or touch near the title.
  The two walkers exchange looks and take turns nodding as they change direction.
- Reduced motion keeps the characters still. Quiz controls are unchanged.

### 2026-12-16 — Matching hands (deployed)

- The younger girl waves with a rounder hand that matches the colour and
  proportions of her original bag hand. Her fingers spread and bend
  individually as her wrist turns, then relax as she walks.

### 2026-12-16 — Sculpted 3D hand (deployed)

- The younger girl's waving hand has a shaped palm, a joined thumb
  and individually curved fingers that relax as her arm comes down.
- The arm stays closer to her side during the return. A small opening
  behind the original hand is covered during turns.

### 2026-12-16 — Question-bank review

- Correct 62 seed records, including mass-number prompts missing neutron counts.
- Add a previewable SQLite patch for 2,086 questions sampled from all nine
  practice classes. Production data changes require a separate rollout.
- Fix maths generation, avoid duplicate senior choices, and replace the old
  bulk answer rewriter with guarded review tools.
- Limit new Fly practice, daily quizzes and challenges to 2,006 reviewed
  questions and retire older saved packs when the new frontend loads.

### 2026-12-16 — Open-palm wave (deployed)

- The younger girl waves with five open fingers and a separate wrist
  bend. She lowers her hand before the first turn.
- The hero waits up to 1.2 seconds for both walkers to appear so a
  slower model download is less likely to hide the greeting.

### 2026-12-16 — 3D greetings and expressions (deployed)

- The walkers greet the learner, blink, smile and glance at one another.
  The younger girl waves once when there is room on the landing page.
- Schoolbags, skirts and the ponytail follow the steps. Soft contact
  shadows track the shoes as they lift, land and pivot.
- WebGL adjusts resolution to the observed frame rate. Both renderers
  pause when the document is hidden and respect reduced motion.

### 2026-12-16 — Knee shape during a stride (deployed)

- Keep the girls’ knees bending above the calves as they walk. Let the
  skirt move across the legs without pulling the visible knees back.

### 2026-12-16 — Turning steps (deployed)

- Keep the knees and shins aligned with the shoes when the four 3D walkers
  change direction on the landing and quiz screens.

### 2026-12-14 — More natural steps (Fly v14)

- Let heels land and toes push off while the other leg carries weight.
- Keep the knees rounded when bending. Adjust the turn width to suit the
  different shoes and let the hips move opposite the shoulders.

### 2026-12-14 — 3D leg movement (Fly v13)

- Align each mascot’s knees and shoe soles. Roll the feet into each step and widen the stance through turns.
- Smooth the movement of shorts, skirts and trousers where fabric spans both legs.

### 2026-12-14 — Grounded walking (Fly v12)

- Match screen travel to the steps of the 3D characters on the landing and quiz screens.
- Bend knees and turn on planted feet. Keep the original model proportions while moving.
- Play the celebration animation on the stationary score card.

### 2026-12-13 — 3D mascots

- Use the same animated 3D characters across the app, even without WebGL 2.
- Keep both walkers in view on small screens. Preserve reduced motion and saved avatar details.
- Ignore retired device preferences and isolate missing model files from sign-in and quiz controls.

### 2026-12-13 — reconcile BUG-035 with the latest main release record

- Final pre-merge BUG-035 head `9528557f7ed751dffd096e3e2010f1d137399e01`
  passed all 11 jobs in [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528).
- Incorporate main `b003e811f8cee49d753ba04bb1823c9a25a7b99b`, which adds
  documentation of the separate v11 security release. Retain both release and
  BUG-035 histories; this reconciliation changes no application, test or workflow
  behavior. The combined merge candidate awaits full CI.
- BUG-035 remains draft PR #6, unmerged to main and undeployed. V11 does not
  include its offline worker. Physical-device acceptance remains pending.

### 2026-12-13 — BUG-035 secure offline cold-start: CI-verified draft PR #6

- Build a real, versioned public app-shell worker and manifest with no new
  dependency. Pin final emitted HTML/JS/CSS bytes with SHA-256 integrity, install
  atomically, and bypass auth/admin/API/WS/mutation responses.
- Replace blanket React/Rust worker removal and timestamp URL rewriting with
  stable registration and exact static-file serving. Remove only the obsolete
  inline-script CSP hash; retain security headers and containment checks.
- Preserve open quizzes through waiting updates, retain downloaded practice
  and unrelated caches, and repair missing public cache entries after eviction
  without clearing surviving files. Expose actual offline-readiness status.
- Add Saved practice entry, independent offline loading and mixed-parameter
  duel protection. Revalidate identity on reconnect, prevent stale auth-response
  races and preserve server-confirmed logout. Official scoring remains unchanged.
- Add worker/readiness/Rust HTTP regressions, seven auth-race browser scenarios,
  nine production-worker browser scenario groups and stronger image verification.
  Update policy text, handoff, evidence and ADR-010.
- Initial local build, 42 Node, 67 targeted Rust and 9 verifier tests passed;
  local browser/container acceptance was blocked by unavailable Chromium/Docker.
- After explicit owner approval, published [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6).
  Head `2c4cc78883cc92b8d4113aceea3bd35f09288146` passed all 11 jobs in
  [hosted run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870),
  including 173 Rust tests, 42 Node tests, offline browser 9/9, auth-race browser
  7/7 and actual-image acceptance. Earlier failed runs remain in the evidence.
  **At this checkpoint, BUG-035 had not merged to main or deployed.** Its
  physical-device acceptance remains pending; the separate v11 release below
  does not include this candidate.

### 2026-12-13 — CI/security release v11 deployed and verified

- Deployed exact tested main `291453e0` to `kwizbox-gh`, following all 11 successful jobs in [run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652). The release ships frontend dependency/build-security updates while retaining the identical Rust binaries, database schema and question content.
- Fly v11 completed with passing health at 13:53:58.857 UTC, preserving the existing single Machine and volume. The serving Linux/amd64 manifest `sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92` is the verified child of the tested OCI index `sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637`.
- A fresh production backup restored successfully before rollout. The pre/post snapshots were byte-identical; every row in all 14 application tables and all 54 schema objects was unchanged. Integrity and foreign-key checks passed.
- All 15 public HTTP checks and a fresh nine-question guest journey passed: 297 points, 9/9 correct, matching Summary/Profile, sharing, result reload, signup-form navigation and logout through reload. One new QA guest/result remains; no registered account was created.
- [Full v11 release evidence](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md) records exact identities, backups, rollback and scope. Offline draft PR #6, new 3D behavior, Android publication and question-bank synchronization are separate work.

### 2026-12-13 — apply Rust CI and dependency security repairs

- Preserve the current Rust/browser/image gates and add full Python regression, live Python/Rust differential, three dependency audits, workflow lint and an aggregate required check. Pin action commits/scanner artifacts, remove persisted checkout credentials, bound jobs and refresh advisories weekly.
- Resolve hosted ShellCheck warnings without disabling checks; require ShellCheck explicitly and pin native Node 24 versions of checkout, setup-node, setup-python and upload-artifact.
- Fix BUG-062, a Python duel-disconnect cancellation race exposed by the next hosted run: keep synchronous room removal, bound the awaited departure/presence notifications with a one-second shield, and propagate the original cancellation. Pin the already-resolved AnyIO 4.16.0 dependency directly. Both new deterministic cancellation/stalled-peer regressions fail before the fix and pass afterwards; all 21 Python tests pass locally in 2.83 seconds. CI now captures blocked-test stacks and applies a bounded pytest deadline; hosted acceptance is tracked in PR #5 alongside the detailed TEST_RESULTS evidence.
- Repair cookie parsing, credential diagnostics and duplicated rate-limit probes in auth smoke; restrict mutating tests to disposable loopback services. Differential checks require successful populated results, use actual Rust attempts and verify known grading/account totals plus cross-runtime user/admin token compatibility.
- Expand the actual-image verifier with admin success/denial, exact player-cookie and packaged media/PWA/error contracts, a separate empty-schema startup test and reliable failure cleanup. Preserve existing migration, once-only replay, backup/restore and restart checks.
- Update vulnerable Python and frontend dependencies; replace python-jose with PyJWT while retaining HS256/bcrypt compatibility. Use Node 24 for CI and Docker frontend builds. Retain Capacitor 6 with scoped, tested CLI compatibility adapters; remove the unused PWA build dependency without enabling offline cold-start.
- Record current commands and boundaries in the CI guide, ADR-009, dependency register and test evidence. At this CI implementation checkpoint, PR #5 had not been deployed. Its later v11 deployment is recorded above; the CI jobs themselves use disposable data and perform no production rollout or Android native-stack migration.

### 2026-12-13 — repair release v10 deployed and verified

- Deployed the coordinated frontend/Rust repair image to `kwizbox-gh` with `fly-rust.toml`, retaining the existing single Machine and SQLite volume. Fly release v10 completed; the serving Linux/amd64 manifest `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca` is the verified child of the tested OCI index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` from source `8fe10643`.
- Created a consistent production backup and rehearsed restoration before rollout. Comparison with a post-deployment snapshot preserved every row in the 13 legacy tables and all 49 existing schema objects; only the five reviewed attempt-table/index objects were added. Integrity and foreign-key checks passed.
- Verified the deployed executable hashes and all 15 public HTTP checks. A real guest completed a nine-question quiz, saw the matching 297-point Summary/Profile totals, reloaded the result, opened/closed sharing, reached the guest signup form, and logged out successfully through a reload. The 2D fallback remained usable without 3D support.
- Updated the bug tracker, release evidence and current handoff. BUG-035 remains open; two minor existing wording issues observed during acceptance are recorded as BUG-057/058. Physical-device acceptance and question-bank content synchronization were not performed.
- Full source/image identities, recovery snapshots and acceptance scope: [release record](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md). Earlier blocked/pending entries below describe history, not the current deployment state.

### 2026-12-13 — tested image uploaded; live rollout blocked

- All five jobs passed on `8fe1064302f3d73d38a2dc3660382afed07776da` in [CI run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581). The actual tested image was exported, independently checked and uploaded to the existing Fly registry repository.
- Verified the uploaded OCI index, Linux/amd64 runtime manifest and raw config against the archive. The deployment candidate is `registry.fly.io/kwizbox-gh@sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`.
- Correct Fly account access is established. Workspace network policy subsequently blocked the Machines API during the temporary backup-helper transfer (85 of 104 chunks confirmed). No production backup, migration or repair rollout was performed; the helper was not executed.
- Added a [release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md) with verified identities, the captured production baseline, remaining backup/deployment gates and rollback reference. Live acceptance remains pending; BUG-035 stays open.

### 2026-12-13 — verified deployment image artifact

- Export the immutable Docker image ID only after its container verification succeeds, with source commit, inspect metadata and SHA-256 checksums. Retain the GitHub Actions artifact for three days.
- Keep all five CI jobs and require all to pass before deployment. The artifact supports delivery through GitHub, the deployment workspace and Fly's registry when the native Fly builder's HTTP connection fails; no Fly credential is sent to GitHub.

### 2026-12-13 — repair merge and final image acceptance

- All five jobs passed in [CI run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143) on `0ce4cf24`: frontend, Rust, production image, Python smoke and secret scan. The image test executed every migration/frontend/replay/backup/restart assertion.
- Merged [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4) into main as `6e0817920f2b367bcde05e7a15cf7a4f5a589564` after verifying the exact tested head and unchanged base.
- Corrected the release-preparation documentation: maintenance backup, verify and restore support valid legacy 13-table databases. A fresh helper build and exact-row restoration rehearsal passed; startup migration remains separate.
- Deployment remains pending access to the correct existing Fly app, a verified production backup and live acceptance. No production or billing changes occurred.

### 2026-12-13 — production build and release preparation

- Fix BUG-056: remove the Rust image's COPY of an absent seed database that the Rust runtime never used. The existing production volume remains the release data source.
- Pin the Rust build stage to 1.100.1, enforce the Cargo lockfile and include `kwizbox-db-maintenance` in the runtime image. Exclude local Rust build output from the Docker context.
- Add an isolated production-image CI gate covering a populated legacy database upgrade, real built SPA/assets/CSP, immutable quiz attempts with one-credit retry, backup/restore and restart persistence.
- The owner authorized live deployment. Repair commit `eb14a762` passed all four existing GitHub CI jobs; the final image gate, Fly sign-in, production backup and live rollout remain pending at this record.

### 2026-12-13 — gameplay and Rust repair batch (release pending)

- Repair the WebGL homepage failure with 2D capability/error fallback, restore direct quiz/admin pages, and make cookie logout survive reload with visible retry on failure.
- Repair Profile badge handling, guest signup intent, cumulative subject/lifetime achievements, progress refresh and consistent share streak/URL. Keep committed results visible even if the optional progress refresh stalls. Wrap mobile share actions so Close remains reachable.
- Add owner-bound immutable normal quiz attempts, a 24-hour first-use limit, and atomic idempotent completion. Preserve exact retry requests in the client; validate complete unique challenge answers and send the array Rust expects. Daily questions ignore history exclusions.
- Apply active/revoked auth checks to optional routes, select registered nicknames during login, contain static file paths, wrap the fallback with common security headers, and repair the recovery script plus its exact CSP hash.
- Restore the missing public player/school leaderboard routes and correct the user-token default from 1,800 days to the intended 30 days for newly issued credentials.
- Add an additive SQLite migration, explicit attempt cleanup for deleted accounts/guests, maintenance inventory support, and ADR-007 covering compatibility, snapshots, retention and rollback.
- Add production-Rust and browser CI gates, including a built-app test that loses the response after a real quiz commit and proves the retry credits once. Update dated project memory and test evidence.
- BUG-026 (Rust), BUG-028–034 and BUG-036–055 have repair coverage; BUG-035 offline cold-start remains open. This implementation checkpoint preceded the merge recorded above; production deployment remains pending.


### 2026-12-13 — additional audit (findings open)

- Added a pinned-source audit report and BUG-036–051; reopened BUG-026 for the Rust worker-recovery script. Two live failure categories were reproduced: WebGL-dependent homepage crash and direct quiz/admin page 404s. Other evidence is explicitly source/isolated; production exploitation was not tested.
- Confirmed the earlier repair commit's GitHub build/Python smoke/gitleaks pass and executed helper/offline Node tests, 7/7 passing. Full gameplay browser and Rust integration acceptance remain pending.
- Updated project status, handoff, append-only evidence/project log and architecture notices; created dated technical memory for the previously missing brain.md.
- Documentation only in this second pass: no new application fixes, merge or deployment. See [additional audit](docs/05-testing/GAMEPLAY_AUDIT_2026-12-13.md).


### 2026-12-13 — Gameplay audit repair (review pending)

**Fixed in source**
- Correct KwizBox browser title; retain selected answer and original time on a failed check, expose a retry, and prevent duplicate/automatic progression.
- Align online point previews and offline practice with Rust scoring (including half-even rounding); challenge previews use the official base-only rule. Freeze the question timer when an answer is selected.
- Preserve valid curriculum deep links and handle stale/failed topic loads before enabling play.
- Clarify that browser offline practice requires the app to stay open. Offline cold-start support remains open (BUG-035); no service-worker change.

**Verification**
- Shared scoring/curriculum helper assertions passed in the initial editing runtime. Follow-up 2026-12-13: GitHub frontend build passed and Node helper/offline tests passed 7/7. Gameplay browser acceptance remains pending; no production deployment.
- See BUG-028–035 in docs/05-testing/BUG_TRACKER.md and the append-only TEST_RESULTS.md.

### 2026-12-11 — Rust backend production cutover

**Added**
- `backend-rust/` (Axum + SQLx): auth, quiz packs/submits with grading, curriculum
  manifest/topics, admin, challenges, duels, security hardening; differential
  harness against the Python oracle (13/13 matched).
- Dockerfile/fly-rust.toml: build the Rust image with the frontend, copy
  `backend/curriculum/output/nacca_manifest.json` + `CURRICULUM_MANIFEST_PATH`,
  and serve SPA/media statics — fixing `/curriculum/manifest` returning
  `{"subjects":[]}` on the Rust image.
- Production cutover to Rust on Fly (`jnb`, `/data` SQLite volume), latest
  release v9 (Rust v5 image).

**Verified**
- Live: `/health` 200, manifest 140,138/13, `/curriculum/topics` 200, user
  register/login/pack/submit (graded), admin token/settings/dashboard/export/audit
  200; DB counts matched the backup (no restore).
- v3 incident: manifest empty in the Rust image → rolled back to Python v4, then
  fixed in v5 (documented in `docs/06-deployment/RUST_CUTOVER_RUNBOOK.md`).

**Note**
- `backend/` (FastAPI) remains for parity/differential tests and rollback; the
  Python v4 image is the rollback target. No admin password is recorded.

### 2026-12-11 — Question-bank content QA

**Fixed**
- Removed 92 `(alt N)` duplicate-option artifacts across 85 questions, replacing
  each with a plausible wrong distractor.
- Corrected answer keys for 449 (100−37), 242 (80−15) and 305 (5x−3=22);
  rebuilt the garbled explanations for 305 and 36945173.
- Replaced duplicate distractors in 234 (4/4.0) and 281 (1/2 vs 6/12).
- Replaced the `Alternative C` placeholder in 201.
- Converted 447, 451 and 671 from broken 4-option True/False rows to proper
  two-option true_false questions (671 keeps its diagram).
- Retired 64 same-class duplicates across 43 groups, keeping the earliest id
  per group; the 32 probe fixtures were left intact.
- Releveled 15 out-of-scope items: 419/431/292/417→B9, 429→B7, 440/469→S2,
  463→S1, 464/468/470/471/472→S3, 433→B8, 422→S1.
- Restored row 34's original `2/8` distractor after a false duplicate flag.

**Verified**
- 111 rows changed; 0 duplicate options; 0 semantic alt duplicates;
  backend pytest 19/19; API smoke confirms the three true_false rows pack with
  two options.
- Active bank: 7,922 rows / 7,858 active (MCQ 7,761 / image 80 / true-false 17).
- Production seed rebuilt to **7,826** active questions after adding
  inactive-row filtering to `scripts/build_production_seed.py`.

**Note**
- `backend/trivia.db` is gitignored; these edits are in the working bank, not
  committed. Local seed rebuilt to 7,826; production deploy still pending.

### 2026-11-14 — Fly.io production deployment

**Added**
- Live deployment at <https://kwizbox-gh.fly.dev> (Fly Machines, personal org,
  region `jnb`): one `shared-cpu-1x`/512 MB Machine with a 1 GB volume
  `kwizbox_data` at `/data` and SQLite at `/data/trivia.db`.
- `Dockerfile` (multi-stage: Node 20 Vite build → Python 3.12 runtime,
  uvicorn on `0.0.0.0:8080`), `fly.toml`, `.dockerignore`, and
  `deploy/entrypoint.sh` (seed-once then start).
- `scripts/build_production_seed.py`: sanitized questions-only seed from
  `backend/trivia.db` — **7,890 questions**, no users/admins/sessions/audit
  logs/school codes/progress, and no BUG-018 probe rows. `deploy/trivia-seed.db`
  is generated, gitignored, and baked into the image.
- `backend/src/middleware.py` (`FlyClientIPMiddleware`) + 3 regression tests:
  trusts Fly's validated `Fly-Client-IP`/`X-Forwarded-Proto` so rate limits and
  `last_ip` are per client.
- `backend/tests/test_middleware.py`.

**Changed**
- `frontend/.env.production` is now `VITE_API_URL=` (same-origin); the retired
  Fly URL is gone from production bundles.
- Curriculum manifest resolves relative to `backend/curriculum/output/` and is
  copied into the image.
- `serve_frontend()` cache-busts every built JS/CSS asset (regex, not two
  hard-coded filenames); CSP includes the inline SW-kill script hash.
- Deployment guide rewritten for Fly (secrets, volume, seed, redeploy,
  backups, rollback, one-Machine/SQLite constraint).

**Fixed**
- BUG-024 (shared rate-limit bucket behind Fly proxy), BUG-025 (empty manifest
  in container), BUG-026 (dead cache-busting + CSP-blocked inline script).
- BUG-027 (admin UI token dropped by the API client: login returned 200 but
  every admin request was unauthenticated). `request()` now sends the Bearer
  header when a token is supplied, and CSV export uses an authenticated Blob
  download.

**Verified (public)**
- Health 200; admin login 200 (`super_admin`); dashboard 7,890 questions,
  0 registered users at first boot; policies + admin 200; manifest 13 subjects.
- Routes 13/13, guest 5/5, smoke-auth 30/30, full API e2e 37/37,
  register UI 15/15, duel WebSocket 13/13.
- Playwright: both mascots animate in full colour; no CSP/font errors.
- Machine restart: volume persisted (26 test users / 7,890 questions), no
  re-seed, health 200.

**Notes**
- Deployment tests created 26 test users / 5 games. Cleanup is pending owner
  approval + an md5-verified backup; nothing is deleted automatically.
- Manual deploys only — no GitHub deploy workflow / `FLY_API_TOKEN`.

### 2026-11-13 — Offline practice (device-local packs + local grading)

**Added**
- `POST /quiz/offline-pack` (`backend/src/routes/quiz.py`): returns a practice
  pack **including** `answer_index` and `explanation` so the device can grade
  with no network. Same filters as `/quiz/pack` (shared `_pool_ids`), optional
  cookie/Bearer auth, 20/min rate limit. It creates no `QuizSession`, writes no
  progress and marks no questions seen. `daily: true` is refused with HTTP 400
  so live daily-challenge answers cannot be downloaded ahead of time.
- `OfflineQuestionOut` schema (`backend/src/schemas.py`) — the documented
  exception to REQ-QUIZ-002; `/quiz/pack` still omits both fields.
- Offline practice card on `/choose-quiz`: save up to 12 questions for the
  selected class/subject/topic, see the saved pack summary, start it, or remove
  it. The online/offline state is tracked live and the normal Start button is
  disabled offline.
- `/quiz?offline=true`: loads the saved pack from IndexedDB
  (`kwizbox-offline-practice` / `packs` / `active`, with a
  `kwizbox_offline_practice_pack` localStorage fallback), grades locally with
  the server's base/speed/streak rules, and makes no quiz/auth/duel/challenge
  requests. Question diagrams are cached in Cache Storage
  (`kwizbox-offline-media`) and read back as object URLs.
- Offline Summary: device-only banner, no badge/XP/leaderboard writes,
  leaderboard action hidden, “Practise again” route.
- `docs/adr/0003-offline-practice-answer-keys.md` records the answer-key
  exception, no-side-effect rules and the web reload caveat.

**Verified**
- Backend `tests/test_question_types.py` 8/8 (new offline test asserts the key
  is returned, `/quiz/pack` still hides it, no session/seen rows, daily → 400).
- `frontend/tests/offlinePractice.test.js` 4/4; production build OK.
- `frontend/tests/e2e-offline.mjs` 19/19: download → `context.setOffline(true)`
  → play the whole pack → Summary, with zero quiz/auth API calls offline.
- Full regression: **11/11 suites green** (backend 8/8, offline unit 4/4, build
  OK, routes 13/13, offline e2e 19/19, register 15/15, guest 5/5, engagement
  18/18, mascot/share 18/18, duel 13/13, full API 37/37). Evidence in
  `docs/05-testing/TEST_RESULTS.md`.

### 2026-11-13 — Restore `models/` + `scripts/`, documentation sync

**Restored** (owner decision; keeps the unrelated `.agents/skills` removals)
- `models/` — 3D mascot source library: 4 masters, 10 clip GLBs, 12 preview
  renders, `manifest.json`, README, and the Blender helper scripts (26 MB).
- `scripts/` — question parsers, generators, importers and vetting data (2.4 MB).
- `models/manifest.json` now verifies 26/26 assets against the committed files;
  the four masters keep `source_md5`/`source_bytes` for their original exports,
  and all four match `frontend/public/assets/mascots-v2/animated/` byte-for-byte.

**Security (BUG-017)**
- Removed the legacy hardcoded `admin` password from eight
  `backend/curriculum/` scripts: they now use `admin_auth.admin_token()` with
  `KWIZBOX_ADMIN_USERNAME` / `KWIZBOX_ADMIN_PASSWORD` (or `ADMIN_PASSWORD` for
  `push_questions.py`) and fail clearly when unset.
- Removed the plaintext test-credential tables from `docs/APP_DOCUMENTATION.md`
  and `docs/UPGRADE_PLAN_AVATAR_CHALLENGE.md`.

**Docs synced to the current architecture**
- README, `docs/README.md`, `docs/00-getting-started.md`: cookie auth, the
  same-origin Vite proxy + `/ws`, `ADMIN_PASSWORD`, `npm run dev -- --port 5174`,
  live duel files/endpoints, restored `models/`/`scripts/` paths.
- API/APP docs: cookie-first auth conventions; production base URL marked
  undecided (M2 rejected) instead of the retired Fly URL.
- Deployment guides: required `ADMIN_PASSWORD`, cookie-safe dev proxy, and a
  warning that `.env.production` still needs a real backend URL before M3/M4.

### 2026-11-11 → 2026-11-12 — Engagement upgrades (Groups A & B) + full end-to-end pass

**Added**
- Friend-challenge flow repaired end to end (BUG-010/011): join fetches the
  deterministic question pack, Quiz plays it and submits server-authoritative
  scores, refresh recovery via `?challenge=CODE`, duplicate-submit guard, and
  challenges now flip to `completed` (explicit `db.flush()`).
- Progress payload now includes XP level (`backend/src/xp.py`, 10 levels),
  weekly league (Bronze→Diamond), 56-day activity calendar, weekly/monthly
  points, and lifetime best streak; quiz submit returns `best_streak`,
  `daily_streak`, `lifetime_score`.
- Profile: XP level bar, league chip, streak heat-map; avatar save fixed
  (explicit next-value PATCH) and new engagement badges (streak/day-streak,
  daily player, level 5/10).
- Leaderboard: fifth **Schools** tab — monthly points aggregated per
  `school_code` with top player and player count (`GET /quiz/leaderboard/schools`).
- Summary: server-computed Best-streak card + day-streak chip.
- Browser e2e suites: `e2e-engagement.mjs` (new), refreshed `e2e-register.mjs`
  / `e2e-guest.mjs` (cookie auth), env-driven admin credentials in
  `full-e2e.mjs`, and the matching Playwright headless-shell build.

**Fixed**
- BUG-009: anonymous `/quiz/pack`, `/quiz/check`, `/quiz/submit`, and challenge
  compare no longer 401 — `optional_user` returns `None` when no session exists.
- BUG-012: Playwright/browser version mismatch unblocked.
- BUG-013: Profile crashed with “Rendered more hooks than during the previous
  render” — avatar state hooks now sit above the `!user` early return.
- Dev API calls use the same-origin Vite proxy (`VITE_API_URL=` empty) so the
  HttpOnly `Secure` session cookie is first-party and actually stored.

**Verified** — see `docs/05-testing/TEST_RESULTS.md` (2026-11-12): backend
pytest 4/4, production build OK, route smoke 13/13, UI register 15/15, guest
5/5, engagement 18/18, API e2e 37/37.

### 2026-11-12 — Engagement Group D: live duels (display-only WebSocket relay)

**Added**
- `GET /ws/duel/{code}` relay (`backend/src/routes/duel.py`): in-memory room per
  challenge code carrying presence, per-question progress, score-so-far and
  finish events. Scores never travel through the socket — challenge submit
  stays server-authoritative. Account nickname is taken from the HttpOnly
  session cookie; guest names are sanitised. Clamped numbers, 4 KB message cap,
  32-player rooms, cleanup on disconnect.
- `frontend/src/duel.js`: `useDuelRoom()` hook with same-origin WS URL,
  reconnect/backoff and display state; Vite `/ws` proxy for cookie auth.
- Challenge lobby shows the live room, connected players and avatars; Quiz shows
  a rival strip (`1/12 · N ✓`, mini progress bar, `Finished`).
- ADR `docs/adr/0002-live-duel-relay.md` documenting the display-only boundary,
  auth, single-worker limitation and verification.
- Tests: `backend/tests/test_duel_ws.py` (3) and `frontend/tests/e2e-duel.mjs`
  (two isolated browser contexts, 13 checks).

**Fixed**
- BUG-016: creating a challenge always failed with “Not signed in” because
  `Challenge.jsx` still required the removed client token; the cookie session is
  sufficient. Creator flow now works (`39EJQE` in the e2e).

**Verified** — duel e2e 13/13, backend 7/7, plus regression: engagement 18/18,
mascot/share 18/18, routes 13/13, register 15/15, build OK.

### 2026-11-12 — Engagement Group C: mascot animation, 3D/2D style, PNG share card

**Added**
- Mascot style picker on Profile (**3D** GLB / **2D** SVG), persisted per device
  in `kwiz_mascot_style`; gender picker (Boy/Girl) saved to the account avatar
  and reflected in both renderers.
- PNG result card on Summary: 1080×1350 canvas render with score, grade,
  accuracy bar, correct/streak/mode tiles and Ghana kente trim. **Save PNG**
  downloads it; **Share Image** uses the Web Share API with a download fallback.
- `tests/e2e-mascot-share.mjs` (browser) and `tests/verify-mascot-clips.mjs`
  (clip resolver unit checks).

**Fixed**
- BUG-015: 3D mascots T-posed outside walking — GLB clips are
  `idle_<Rig>`/`celebrate_<Rig>`/`encourage_<Rig>` while only `walk` is bare;
  added tolerant `resolveClipName()` matching and exposed `data-anim`.
- BUG-014: Summary now restores `kwizbox_last_result` on refresh/direct
  navigation (the old render-phase `setState` fallback always showed
  “No results”), with all hooks above the early return.

**Verified** — clip unit 9/9, mascot/share e2e 18/18 (PNG 1080×1350), plus
regression: engagement 18/18, routes 13/13, register 15/15, pytest 4/4, build OK.

### 2026-11-10 — Project professionalization & relocation

**Added**
- Professional project home at `<repository-root>`
  (full Git history migrated from the private working copy).
- Governance & documentation system: `AGENTS.md`, `PROJECT_STATUS.md`,
  `SESSION_HANDOFF.md`, `CONTRIBUTING.md`, `frontend/.env.example`, and the
  `docs/01`–`docs/07` documentation tree including Architecture Decision
  Records (ADR-001 … ADR-005) and a traceability matrix.
- Pre-relocation loose work captured in commit `cf1d9be`: Fly.io deploy
  workflow (`.github/workflows/fly-deploy.yml`), Dockerfile tweak,
  `frontend/.env.production` pointing at the Fly backend, promo/mascot test
  scripts (`promo-shots.mjs`, `record-mascots.mjs`).
- **PR #2 merged locally** (`40e155d`): 180 reviewed questions for B4–B9
  added to `scripts/questions.json` (Math/Science/Computing × 60; Easy 54 /
  Medium 90 / Hard 36).
- **Live question bank grew 7,710 → 7,890**: the 180 questions imported into
  `backend/trivia.db` via new `scripts/import_pr2_180.py` (idempotent,
  normalized-text duplicate guard; pre-import backup taken, md5 recorded).
- Privacy remediation plan of record for BUG-007 (tracked legacy DB backup
  on public GitHub): full history purge + credential rotation — documented
  in `docs/02-architecture/SECURITY_ARCHITECTURE.md`, execution deferred
  until push authorization.

**Changed**
- `README.md`: added the project organization map; corrected stale facts
  (question bank is 7,890 after PR #2, not 3,230; run paths now point at the
  new repo home).
- `docs/README.md` marked as a historical artifact (describes the 200-question
  MVP era).
- `.gitignore`: excludes `backend/trivia.db.bak_*` (prevents accidental
  commits of live-data snapshots — see BUG-007).
- Question counts synchronized across `brain.md`, `CLAUDE.md`,
  `docs/` (database schema, requirements, traceability) to the verified
  post-import values.

**Fixed (repository)**
- Local `main` was mis-tracking `origin/mascot-3d-and-models`; now correctly
  tracks `origin/main`.

**Fixed (CI) — 2026-11-10, after the first-ever CI run failed**
- `ci.yml` secret-scan: gitleaks 8.18.0 download URL requested a nonexistent
  `linux_amd64` release asset (404). Corrected to `linux_x64`.
- `ci.yml` secret-scan: checkout upgraded to `fetch-depth: 0` — the default
  shallow clone would have limited gitleaks to the latest commit instead of
  the full history (verified: depth-1 scans 1 of 52 commits).
- `ci.yml` smoke: the backend exited at startup because the job set no
  `ADMIN_PASSWORD` and `seed_super_admin()` refuses to run without it. The
  job now sets a throwaway value (the smoke test only asserts `/admin/token`
  rejects bad credentials; no real credential is used).
- Result: CI run #2 fully green (frontend build + backend smoke + gitleaks).

**Security — 2026-11-10: sensitive history purge (BUG-007, owner-approved)**
- Removed private database copies and a deployment archive from branch history. Rotated the signing secret and reset administrator passwords. Separate provider cleanup remains open.
- **Stale live deployment destroyed**: the Fly app `kwizbox-still-bush-3080`
  (deployed 2026-11-04, running pre-relocation code with the leaked JWT
  secret) was found still live and destroyed via flyctl — no volumes, no
  data lost.

**Decisions — 2026-11-10 (owner-confirmed 2026-11-11): owner advanced the project**
- **M1 (Postgres migration) — REJECTED**: no Postgres migration planned;
  the app stays on SQLite.
- **M2 (hosting/deployment) — REJECTED**: no hosting deployment planned
  (workflow + configs removed; recoverable from git history).
- **Release scope — APPROVED**: public web app + Android (Capacitor) +
  Play Store remain in scope; M3, M4, M5 continue.

**Removed — 2026-11-10: host platforms (owner: "delete the host platforms not working")**
- `.github/workflows/fly-deploy.yml` — its only ever run failed at 14s
  (`FLY_API_TOKEN` never configured; nothing was ever deployed).
- **76 host-platform files** (all recoverable from git history): `fly.toml`,
  root `Dockerfile`, `backend/Dockerfile`, `.dockerignore`, `railway.toml`,
  root `.htaccess`, `_backup/php-backend/` (the dead InfinityFree platform —
  its domain no longer resolves), `_backup/vercel.json`,
  `frontend/.env.production.bak_kwizbox`, `frontend/.env.production.lan_bak`.
- Remote branches `gh-pages` (served a stale pre-rename build via GitHub
  Pages) and `flyio-new-files` deleted; local copies retained.

**Changed (deploy gating)**
- ~~`fly-deploy.yml`: deploy-on-push disabled; workflow is manual-only~~
  (superseded the same day by full removal — see Removed above).

**Fixed (dev) — 2026-11-10, second working session**
- `backend/src/main.py`: CORS now allows the Vite dev origins
  (`http://localhost:5173`, `http://localhost:5174`) so the locally served
  frontend can call the API during development.
- `frontend/tests/e2e-guest.mjs`: re-query the guest-form selects after the
  form renders (the old script held a stale locator, breaking option
  selection).
- Dev environment rebuilt in the new repo home (`backend/venv`,
  `frontend/node_modules`).

**Notes**
- `backend/trivia.db`, `backend/.env`, `frontend/.env` were copied outside Git
  (gitignored by design — live data / secrets) and verified by checksum.
- The old project location remains as a frozen snapshot (nothing was deleted
  from it; it contains PRE-PURGE history — keep private). The 2026-11-10
  teardown removed only non-working host platforms: repo files are
  recoverable from git history, and the stale Fly app was destroyed with no
  data loss (no volumes).
- Push history: 9 commits fast-forward `9077758..e0366a9` (authorized), then
  `b2dd269` + `a3a32b2` (CI repair + deploy gate), then the 2026-11-10
  owner-approved history rewrite (force-push of all branches — the only
  force-push ever used) and subsequent normal pushes.
- **Commit SHAs:** every SHA quoted in pre-2026-11-10-purge documents refers
  to the pre-rewrite history; the old→new map is kept locally
  (`.git/filter-repo/commit-map`) and in the off-repo safety bundle.

## 24 December 2026 · Reviewed practice topics

Practice now offers all topics and subtopics by default. Reviewed items are grouped by curriculum strand. Two editorial batches add 24 questions to the catalogue. Availability requires the reviewed source rows.

### 2026-12-24 · Pending correction
- Preserve original Daily competition filters and legacy clients; opt-in canonical topics for free and offline practice.
- Replace off-skill Basic 6 PE, correct SHS1 Core Maths topic, clarify two Basic 8 English prompts.
