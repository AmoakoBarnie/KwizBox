# SESSION_HANDOFF.md

## 2027-01-01 | Live Duel restart protection

Release the web client and Rust service together after the usual backup and restore checks. Use two players in a new duel. Refresh on Question 11, then rejoin by code after answering it. Confirm Question 12, the original scores and the locked final choice. Old tabs cannot restore choices that only existed in memory. See [test results](docs/05-testing/TEST_RESULTS.md).

## Phase 1 release checks

**Temporary handoff · 31 December 2026.** All [seven fixes](docs/05-testing/PHASE_1_AUDIT.md) are in `main`. Production verification remains open.

- [ ] **Release operator** — Match the [running Fly.io image](docs/06-deployment/RUST_CUTOVER_RUNBOOK.md#release-procedure) to its source revision. Confirm installed question batches, active counts and migration `0008`.
- [ ] **Release operator** — Confirm the backup schedule and latest backup time. Run the [private restore check](docs/06-deployment/BACKUP_AND_RECOVERY.md#local-restore-check) on a current standalone backup using its matching release. Verify that the recorded checksum, schema and rows match, integrity passes and there are zero foreign key violations.
- [ ] **Moderation lead** — Confirm which staff member will review [duel reports](docs/07-project-history/decisions/ADR-021-duel-controls.md) and verify their access in **Users**.
- [ ] **Tester** — Complete a signed-in quiz with an approved test account, confirm progress after signing back in and test on a physical Android device.

Record dates and redacted results only. Keep backups, credentials and learner data private. Once the checks are complete, replace this checklist with a dated summary under the same heading.

## 2026-12-31 | Checking guided practice

In a reviewed maths lesson, ask for a hint on 6 × 7. Try 12, then 35 in the optional step. Check that both attempts leave all quiz choices available. Skip the step on a new question. See [AI Tutor](frontend/tests/TUTOR.md) for the retry and review sequence. Remaining gaps include broader subject prompts and physical device checks.

## 2026-12-31 | Checking tutor hints

In My Learning, open a reviewed lesson. Ask for both hints, miss once, try again and advance. Confirm the first clue and method fit the current item and the explanation appears only after solving or revealing. See [tutor checks](frontend/tests/TUTOR.md). Add examples for uncovered skills with tests for both correct routing and near misses. Physical device and live checks remain open.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

The [teaching map, test commands and release checks](docs/05-testing/SHS_GENERAL_SCIENCE_48.md) describe two additive batches on top of 811074e. The local database rehearsal preserved prior attempts and results in both installation orders. Compare the current full question table and any additional drafts, check the future Daily date and obtain the owner's explicit permission before publication, merge or any live change.

## 2026-12-31 | SHS diagram practice

The [teaching map and release checks](docs/05-testing/SHS_SCIENCE_24.md) cover `2026-12-30-shs-diagrams-24` and `2026-12-30-shs-science-24`. Both were verified on the catalogue at `fea017d`, including the 128 Chemistry additions from #140, the nine-class checks and the SHS 1 Mathematics fix. The 3,342 Daily dates remain intact. Check the live inventory and backup before any release. The separate admin picker still lists the earlier diagrams.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

Keep the 199 equation IDs for drills and existing attempts. The new preference applies to broad SHS 1 practice only. Recount the classic pools on main before adding new material and check Daily activation dates separately. Production installation and teacher review remain unverified.

## 2026-12-30 | Seven second rounds

See the [item evidence and release boundary](docs/05-testing/SECOND_ROUNDS_84.md). The two new batches are additive. Verify the target database, back up before installation and recheck Daily eligibility dates before any deployment. The full fixture has 71 groups of at least 24 classic items.

## 2026-12-30 | Review the quiz book and result sharing

Start on Home, then finish a quiz and open **Share Result**. Check the nickname switch, copy the text and compare it with the downloaded image. For an offline round, confirm the device-only label. A failed duel submission must show its unofficial status and omit the private code. Check iOS and Android share destinations on physical devices. After an approved release, verify that a link to the app shows the school illustration. [Local test notes](docs/05-testing/TEST_RESULTS.md).

## 2026-12-29 | Game audio review

Start with the sliders beside the speaker or Settings → Audio. The branch includes a separate update to the existing Capacitor tar override. Check the latest npm audit on #131. Check Quiet mode, refresh after muting, play and pause a lesson in review, and compare the menu, quiz and duel mixes. See [ADR 022](docs/07-project-history/decisions/ADR-022-game-audio.md) and the latest [test results](docs/05-testing/TEST_RESULTS.md). Before release check iPhone Safari after a call or lock, Android WebView and real two-player chat. No database, question-bank, deployment or release changes.

## 2026-12-29 | Phase 2.2 | Nine-class draft review

Skip the #66 installer. Keep all existing IDs. Improve SHS 1 Mathematics variety and recount the smaller classic pools after subsequent content releases with distinct examples and checked explanations.

## 2026-12-29 | Phase 2.1 | Two-round coverage

Reconcile the 108 proposals in #66 against current IDs, answers and explanations. Keep prior results intact. Teacher sign-off and private recovery verification remain open.

## 2026-12-29 | Calculation workspace gestures

Open Mathematics → Mathematical calculation → Working space. Draw through either edge of the white pad, then swipe above and below the workspace. Only the outside swipes should scroll the page. The local preview uses simulated touch and pen input. Check on a phone before release.

## 2026-12-29 | Learner interface preview

Review the six themes and the 320 px phone flow before publication. Test on a physical Android phone, including large text, a metered connection, offline relaunch and a two-player duel. Use a local preview for the browser tests in the test results. No changes to the API or database are required.

## 2026-12-29 | Phase 1 production checks

Start with the [public results and open checks](docs/05-testing/PHASE_1_AUDIT.md#public-production-checks). Compare the current Fly release and active batches with the tested source before considering a deploy or an insert. Follow the [Rust runbook](docs/06-deployment/RUST_CUTOVER_RUNBOOK.md#release-procedure) for the private backup and restore. Keep production data private. Confirm report coverage with the operator.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

Before production rollout, verify the Fly release, active inventory and a current private restore, assign staff to review duel reports and coordinate web and Rust deployment at a UTC boundary. This change contains tests and documentation only. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

Use the web app and Rust API together. Older API responses can still supply ordinary topics but cannot confirm a Perfect Run. Continue with the automated catalogue audit. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

Run the menu and pack checks on the deployed catalogue when a release is authorized. Continue with Daily and Perfect Run eligibility. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

Continue with low-data pack availability and offline image recovery. Preserve the active curriculum filtering introduced in #118. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-29 | Phase 1.3 | Duel chat controls

Ship the web and Rust changes together after private backup verification. Assign staff to review reports before release. The reversible browser switch does not verify an adult or follow a family across devices. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-29 | Curriculum alignment approved for merge

The 35 transfers and seven exclusions are documented in [curriculum exceptions](backend-rust/src/curriculum_exceptions.json). Reconcile later additions before any release. See [local results](docs/05-testing/TEST_RESULTS.md) and [ADR 020](docs/07-project-history/decisions/ADR-020-nacca-alignment.md). Check the deployed active rows and the UTC day boundary before any approved change. Preserve the reader for both duel versions.

## 2026-12-28 | Phase 1.2 | Snapshot verification

Verify the live image, installed batches, active rows, snapshot schedule and current private restore on Fly before changing production data. No production database files were accessed. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-28 | Phase 1.1 | Guest progress

The notice is integrated into the campus layout on `d3ef600`. Verify the deployed inventory and recovery separately before changing live data. See [verification](docs/05-testing/TEST_RESULTS.md) and the pull request for the independent review and CI result.

## 2026-12-28 | Upgrade 6 listening practice

Fly release v61 runs [`3ac1824`](https://github.com/AmoakoBarnie/KwizBox/commit/3ac18245b89874db25b91d0d580faa818ef55010). Batch `2026-12-28-listening-120` is installed and verified. No further installation is needed. See [ADR 019](docs/07-project-history/decisions/ADR-019-listening.md) and [live checks](docs/05-testing/TEST_RESULTS.md). Before another release, take a fresh inventory and backup. For a withdrawal, use the admin activation switch.

## 2026-12-28 | Mathematical calculations

Branch `feat/upgrade-5-calculations` targets GitHub publication. The local installation rehearsal used batch `2026-12-28-calculations-120`. See [the API](docs/02-architecture/API_DOCUMENTATION.md#mathematical-calculations), [ADR 018](docs/07-project-history/decisions/ADR-018-mathematical-calculations.md) and [review records](docs/05-testing/UPGRADE_5_REVIEW.json). Before a future rollout verify the latest main and production inventory, rehearse restoration and install the named batch with a backup. Check all 120 active rows, hints, solutions and equivalent answers through the deployed service. No new setting or migration is required.

## 2026-12-27 | Reading Discovery for BS4–BS6

The branch adds two batches to 0a0110c. Review [Reading Extension](docs/05-testing/READING_EXTENSION_45.json) and [Reading Discovery](docs/05-testing/READING_DISCOVERY_45.json) together. A release requires a rebuild, a checked database backup and installation of both `2026-12-27-reading-extension-45` and `2026-12-27-reading-discovery-45` if absent. Verify complete packs for all three classes after installation. No production installation was performed here.

## 2026-12-27 | Reading extension for BS4–BS6

Review batch `2026-12-27-reading-extension-45` and [its evidence](docs/05-testing/READING_EXTENSION_45.json). The proposed catalogue has 45 texts with three reading questions each. On approval, recheck the current catalogue, rebuild the binary, back up the database, install this batch and verify reading rounds for each class. No production changes were made for this batch.

## 2026-12-27 | Reading comprehension

Branch `feat/upgrade-4-reading` adds batch `2026-12-27-reading-90` on top of the JHS changes through #102. See [ADR 017](docs/07-project-history/decisions/ADR-017-reading-passages.md), the [review](docs/05-testing/UPGRADE_4_REVIEW.json) and [local demo](docs/06-deployment/ENVIRONMENT_SETUP.md#try-reading-comprehension). The request covers branch publication. No production data was changed.

Before a future release, check the latest main, CI and the actual mounted inventory. Use the reviewed maintenance workflow with a verified backup. Confirm the 90 active rows against the reviewed catalogue and serve all 30 complete texts in their respective classes. Verify the standard packs still exclude reading. No new environment setting or migration is required.

## 2026-12-27 | JHS practice proposal

The candidate builds on #97 at `633c76b`. See [test results](docs/05-testing/TEST_RESULTS.md) and [item evidence](docs/05-testing/JHS_INTERACTIVE_45.json). All nine groups passed in a local browser. Recheck the base revision and ID availability before release. The JHS batch has only been installed in temporary fixtures.

## 2026-12-27 | Upgrade 3

Branch `feat/upgrade-3-visual-matching` now includes v57. Review the [90 records](docs/05-testing/UPGRADE_3_REVIEW.json) and CI before merging. The [demo](docs/06-deployment/ENVIRONMENT_SETUP.md#try-matching-and-diagrams) uses batch `2026-12-27-visual-90`. The approved rollout needs the paired build, backup, explicit batch install and post-install checks.

## 2026-12-27 | Interface icons (v57)

PR #96 shipped as v57. The SVG controls and existing question inventory passed live checks on the same machine and volume.

## 2026-12-27 | Upgrade 2

The last verified release in this handoff is v53 (PR #93). It includes My Learning and the 60-question pilot. The new branch includes the web and Rust changes, tests and batch `2026-12-27-interactive-90`. See [test results](docs/05-testing/TEST_RESULTS.md) and [local reproduction](docs/06-deployment/ENVIRONMENT_SETUP.md#try-the-90-question-batch). Check CI for the exact commit before merging. No Upgrade 2 production installation or Android release has been requested.

## 2026-12-27 | Offline library and rewards

Verify the combined commit in CI and follow the [Rust release procedure](docs/06-deployment/RUST_CUTOVER_RUNBOOK.md) on the existing volume. Test the reward ledger with a temporary allowlisted account before wider activation. Keep the Daily schedule unchanged. The separate Upgrade 2 batch needs its own installation approval.

## 2026-12-26 | Upgrade 1

Use [the pilot setup](docs/06-deployment/ENVIRONMENT_SETUP.md#try-the-60-question-batch) to reproduce the reviewed Free Play batch. Confirm CI on the branch before merging. No production database changes were made. Check for conflicting IDs and verify a backup before any later installation. Daily, duels and offline practice retain the previous formats.

## 2026-12-26 | My Learning

See [verification](docs/05-testing/TEST_RESULTS.md) and [ADR 013](docs/07-project-history/decisions/ADR-013-my-learning.md). Use the Rust service with reviewed questions for tutor checks. The synthetic parity bank leaves hints disabled. Before release, verify the pull request checks and test the combined Rust and web build on a phone. No schema change or content installation is required by the feature.

## 2026-12-26 | Free Play results

The fixes on `arena/f283ad79-kwizbox` build on `801bbe6`. The browser audit covers missed answers, revision accuracy, reload, retry and a five-question round. The Rust browser test checks a full 12/12 after a lost submission response. Run the two Vite suites in sequence as both use port 5173. Check the branch CI result before merging. No database, API or deployment changes are required to test this feature.

## 2026-12-26 | Documentation and release checks

Start with the [documentation index](docs/README.md) and [local results](docs/05-testing/TEST_RESULTS.md). Build the web app before running the Node tests. The temporary B6 English demo is isolated from production.

For release work, match the tested source to the Fly image, check installed rows and Daily eligibility, and verify the rotation setting against the [deployment guide](docs/06-deployment/DEPLOYMENT_GUIDE.md#content-and-scheduling). Preserve the earlier B6 installation and backup checks below.

## 2026-12-25 | Adaptive practice

The current selector runs before Free Play issues the frozen pack. It needs no migration. Review the tests for due times, exclusions, player isolation and optional retries when changing the rules. Verify the Android build and current Fly image separately from merge status.

## 2026-12-25 | Basic 6 English candidate

See docs/05-testing/KWIZBOX_B6_ENGLISH_REVIEW_20261225.json. Verify exact candidate tree, protected CI, immutable image, Fly runtime and backup. Check and install only batch 2026-12-25-b6-english-reviewed (12 rows), then verify practice/offline/Duel and pre/post UTC gate. Preserve the four-mode UI, SHS picker, chat and all existing scores and room data. No production installation yet.

## 2026-12-25 | Four play modes

Verify Home and Play with and without a connection. Offline Practice remains available offline. Use Play modes from setup to change modes while retaining the class and subject. Topic filters stay specific to the original curriculum.

## 2026-12-25 | Verify the SHS picker after release

Open Live Duel as an SHS 1 guest and switch from Join to Create. Check
Physics and Biology in both Subject and View all for SHS 1–3. Sign in
from the preview and check the chosen class and subject before hosting.
An older app may stay open until every KwizBox window closes. Let active
quizzes finish first.

## 2026-12-24 | Live duel chat

Test with two separate sessions. Create a room, send before joining,
join as a guest, mute and unmute, start both quizzes and send a reply
from the results screen. A third session must get 403 even after
loading the questions. The production process holds the recent messages
in memory. An image update clears them.

> Written so that a completely fresh AI agent (or developer) can continue this
> project **without access to any previous conversation**.
> Last updated 2026-12-24.

## Read first

`AGENTS.md` → `PROJECT_STATUS.md` → this file → `brain.md`.

## 2026-12-24 | Live Duel subject availability

The host now requests `GET /quiz/challenge/subjects`. The chosen class
determines the options; an unavailable prior selection falls back to
the first available subject. Missing and failed availability are
distinct. Create retains the exact-subject 12-question check. Test
S1 Physics with a guest and confirm the two packs share all IDs;
check S1 ICT and Computing remain distinct and short Elective
Mathematics is excluded. CI and production verification are pending.

## 2026-12-24 | Class selection

Use classLevels.js when presenting learner classes. The account form,
duel room, class leaderboard and quiz picker share one list. To verify
a change, switch between BS9 and SHS 1 on signup, register with SHS 3,
then sign in again and check the Play mascot and default duel class.

## 2026-12-24 | Duel results

Open /challenge, select Join challenge and enter a finished room code.
Check leaderboard reads the public comparison endpoint without reopening
the quiz. The summary opens it automatically. The first finisher can wait
on the page. See the [test log](docs/05-testing/TEST_RESULTS.md).

## 2026-12-23 | Web live duels

Open `/challenge` in two sessions. The host creates the challenge,
shares its code and loads the questions. The other player joins with
the code. Each player starts independently. Live presence and progress
are transient. The challenge submission API grades the saved results.
For tests and release state, see the [release notes](docs/06-deployment/RELEASE_2026-12-23_LIVE_DUEL.md).
Keep the Android native socket transport when integrating these changes.

## 2026-12-18 | Homepage introduction

[PR #63](https://github.com/AmoakoBarnie/KwizBox/pull/63) merged at [`237307d0`](https://github.com/AmoakoBarnie/KwizBox/commit/237307d0c296240469177cdbc3b2e8d08293bdeb) and is [live on Fly](docs/06-deployment/RELEASE_2026-12-18_HOME_COPY.md).
Check the subject count against the live topics catalogue when it
changes. The quiz chooser includes S1 to S3. Guest entry and signup
still list B4 to B9. This release changed copy and layout only.

## 2026-12-18 — Waving arm from shoulder to fingertips

[PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) merged at [`702d1220`](https://github.com/AmoakoBarnie/KwizBox/commit/702d1220afede88a4cda9d8c179fbcecb09331ea) and is [live on Fly](docs/06-deployment/RELEASE_2026-12-18_WAVING_ARM.md).
For the next phone review, let the girl walk, tap near the right
turn and watch the sleeve, inside elbow and fingers as she raises and
lowers her hand. Check both directions. The hand on the bag keeps its
original grip. The browser checks passed. Physical review is still open.

## 2026-12-17 — Mobile wave and landing screen

[PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) is [live](docs/06-deployment/RELEASE_2026-12-17_PHONE_WAVE.md). The phone recording covers the earlier
release. For follow-up, check a tap as the girl approaches the right
edge, then watch the sleeve and navy pleats through a leftward stride.
Check the background and Saved practice in both themes. The emulated
checks passed. Physical verification of the new build remains open.
Finish any active quiz before closing old tabs to activate the update.

## 2026-12-17 — Matching the waving hand to the original grip

[PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) is [live](docs/06-deployment/RELEASE_2026-12-17_WAVE_FINISH.md). The reference grip is closed around the
strap. Compare the finish and finger proportions with the open wave at
the same scale. On an iPhone 11, finish any quiz and close older tabs
before checking both the opening wave and a tap at the end of the track.
Use the rollback digest in the latest release record, since the question
bank changed between the two hand releases.

## 2026-12-17 — Waving hand proportions

[PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30) is [live](docs/06-deployment/RELEASE_2026-12-17_HAND_SHAPE.md) at `31767008`. Keep the original bag grip
and the GLB material separate from the waving hand's vertex tints.
On a physical iPhone 11, compare the opening wave to the strap hand,
then tap near a turn and check that the thumb clears the index finger.
The earlier interactive release is the rollback target.

## 2026-12-17 — Interactive 3D mascots on Fly

[PR #29](https://github.com/AmoakoBarnie/KwizBox/pull/29) is on main at `cd43c72a`. See the [release record](docs/06-deployment/RELEASE_2026-12-17_INTERACTIVE.md) for
the current image and rollback. Earlier release digests below are historical.
The homepage uses a shared interaction clock. Keep the separate quiz rig and
recheck the vertex ranges in `sleeveFits.js` if the GLBs change.

For the remaining physical check, close old tabs after finishing any quiz.
In the ChatGPT browser on iPhone 11, open the homepage with motion enabled.
Tap each walker near both turns. Check that the correct hand rises, each
fingertip stays visible and the feet hold through the pivot. Let both
walkers finish a turn without tapping to see the exchanged nods.

## 2026-12-16 — Matching hands on Fly

The [release record](docs/06-deployment/RELEASE_2026-12-16_FINGERS.md) identifies the running image, the rollback
digest and the source at `067e32b6`. PR #19 is on main at `7b22d129`.
Preserve the finger joints and the original bag grip in future builds.
For physical verification, open the youth homepage in the ChatGPT browser
on an iPhone 11 with motion enabled. Watch both wrist sweeps on the first
pass, then check the thumb and fingertips as the hand lowers by the skirt.

## 2026-12-16 — Question bank

Deploy the Rust image and frontend together using `fly-rust.toml`. Verify
a current snapshot, the reviewed selection across B4–B9 and S1–S3, daily
packs and offline pack replacement. The [review record](docs/05-testing/QUESTION_BANK_REVIEW.md)
describes the 2,006 eligible questions and the unreviewed remainder.
No database patch is required for this release.

## 2026-12-16 — Sculpted 3D hand on Fly

[PR #17](https://github.com/AmoakoBarnie/KwizBox/pull/17) merged at
`69a9b196` after all 11 checks passed. The [production image](docs/06-deployment/RELEASE_2026-12-16_HAND.md)
uses `bba38cce` on the previous greeting build. The younger girl's
thumb, palm and fingers now form a single surface. The fingers flex
slightly during the wave and curl as the arm drops. Physical iPhone 11
review remains open. Check the first greeting and the relaxed hand
beside the skirt on the return pass.

## 2026-12-16 — Open-palm wave on Fly

[PR #13](https://github.com/AmoakoBarnie/KwizBox/pull/13) merged at
`d4b23fa7`. The [preceding build](docs/06-deployment/RELEASE_2026-12-16_WAVE.md)
uses `eff5cea7` on the prior greeting release. The younger girl opens
her hand, waves from the wrist and relaxes her fingers as she walks.
All 11 checks passed after retries of the Rust integration job.
Physical iPhone 11 review remains open. Reload the homepage on a youth
profile with motion enabled to see the greeting on the first pass.

## 2026-12-16 — 3D greetings on Fly

[PR #12](https://github.com/AmoakoBarnie/KwizBox/pull/12) merged at
`1643aaac`. The [previous image](docs/06-deployment/RELEASE_2026-12-16_GREETINGS.md)
uses `84eb9f2c` on the prior knee release. The Machine retains label 14.
Use the digest to identify the running build. The separate offline
startup work on main stays outside this release.
On an iPhone 11, reload the landing page to see the one-time greeting.
Check the younger girl's hand returning to her side, the knees in
mid-stride and shoe contact at both turns. Repeat for a senior profile.
See brain.md before re-exporting the models.

## 2026-12-16 — 3D knee and turn corrections on Fly

[PR #11](https://github.com/AmoakoBarnie/KwizBox/pull/11) merged at
`5f29e44e`. The preceding build used `238e06b4`.
The [deployment record](docs/06-deployment/RELEASE_2026-12-16_KNEE_FIT.md) lists
the running image and rollback digest. The Machine still reports release
label 14 after an image-only update. Check the digest before deploying.
The separate offline startup work on main remains outside this build.
Review the updated walk in the iPhone 11 ChatGPT browser. Watch the
front leg under the skirt at mid-swing and both feet through each turn.
The existing phone recording covers only the previous build.

## 2026-12-14 — Turn alignment (BUG-067)

Reviewed a portrait recording of v14. BUG-068 covers the visible
bend near the sock on the youth model. Inspect the corrected step
on a phone with both models, especially during mid-swing.
Check both knees during the swivel and use a
fixed background point beside each supporting foot to spot drift. Keep
recordings private. For a mascot-only release, apply the rig change to
the v14 source. Main also includes separate offline work.

## 2026-12-14 — Heel contact and knee shape

The v13 baseline came from PR #9 and release source `949537e4`. The
follow-up models double support, rolls each foot over its own sole and
preserves kneecap volume. See BUG-066 and the walking mesh tests.

[PR #10](https://github.com/AmoakoBarnie/KwizBox/pull/10) merged at `c2bd0ff9`
with 11 CI jobs passing. [Fly v14](docs/06-deployment/RELEASE_2026-12-14_FOOT_CONTACT.md) serves the walking changes
from `b37e67a7`. Keep v13 for rollback. Physical device review remains open.

## 2026-12-14 — Leg and shoe refinement

All four 3D walkers use individual joint locations and sole angles. The
new mesh tests cover knee flexion, shoe separation and seam deformation.
See BUG-065 and TEST_RESULTS for the visual review and regression checks.

## 2026-12-14 — 3D walk

The landing and quiz screens now use the same foot placement, ankle
rotation and knee solver. Each character turns in two steps. Score cards
play a reaction in place. Local checks covered all four meshes, the two
renderers and the 320 px landing page. See ADR-011 and TEST_RESULTS.
[Fly v12](docs/06-deployment/RELEASE_2026-12-14_3D_WALK.md) completed at
00:17 UTC. It serves the mascot changes on the v11 Rust and frontend baseline
from `ae9b8b4b`. PR #8 merged at `a49410e8` with all eleven checks passing.
The separate PR #6 offline feature is on main and remains outside the live
image. Production health, 21 public checks and the two walking characters
were verified. See the release record for the snapshot and rollback limits.

## 2026-12-13 — 3D mascots

[PR #7](https://github.com/AmoakoBarnie/KwizBox/pull/7) builds on the merged
offline change from PR #6 (`8bb3c132`), superseding the earlier draft status
below. The frontend now uses the four 3D GLBs on both WebGL and CPU paths.
Local build, 42 unit tests, 9 clip checks, 16 browser scenarios and a
full turn on both renderers passed. See ADR-011 and TEST_RESULTS.
The [11 PR checks](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49146008521) passed. PR #7 merged at `74171f96`.

## Latest task — BUG-035 secure offline cold-start

- Owner explicitly requested current main, isolated work, regression tests,
  preservation of authentication/CSP/downloaded practice/official scoring,
  and a review before push/deploy. Then-current main was confirmed as
  `291453e016211f51b23cf7406915592e87cc322a` at start and during the original verification.
- Isolated branch: `fix/bug-035-secure-offline-start`. The initial package was
  prepared without remote writes. The owner subsequently approved commit,
  push and a draft PR. Initial published head was
  `544ac4c994108abefca31a3a0a9b9d9e0a6349c8`, with exact reviewed tree
  `21c1d92c1d37c51436c1e799db3c2f1164d8eb8c`, in
  [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6).
  [CI run 49116756969](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49116756969)
  failed only in the new offline suite's no-pack navigation; nine other
  independent jobs passed and the aggregate failed. It tested synthetic merge
  `15fb1c3b5bd411912722c1645d0f404575c5d160`, whose tree matched the reviewed head.
  **BUG-035 merge and deployment remain unauthorized.** No production data
  operation or deployment was performed for this task; v11 below was separate.
- Vite emits an integrity-pinned public shell; React registers instead of
  unregistering workers; Rust serves unchanged build bytes rather than fake
  PWA responses/worker-removal injection. Keep the generated worker and Rust
  static changes together; the retained Python static path is not supported.
- Updates wait for all old tabs to close; preserve quiz URLs, CSP, downloaded
  packs/media and unrelated caches/registrations. Cache eviction repair fetches
  only missing integrity-pinned public files and never deletes surviving data
  on failure. No API/private-data cache, background submit or account-score sync.
- Offline identity is null until server validation; stale responses cannot
  undo login/confirmed logout. Connectivity changes cannot cancel a pending
  confirmed logout. Saved practice loads even if `/auth/me` is slow while the
  browser claims to be online; mixed challenge parameters cannot start a duel.
- Passed locally: Vite build, 42 Node tests, 67 targeted Rust tests, 9 verifier
  tests, actual generated-build HTTP verification on a disposable Rust server,
  formatting/syntax and diff checks. The full historical 169-test/hosted passes
  belong to previous work; do not attribute them to this candidate.
- Browser suites are authored, syntax checked and wired into CI, but no browser
  assertion executed locally: Chromium's installed wrapper lacks its executable and
  standard Playwright download returned HTTP 403. Docker is unavailable too.
- Hosted follow-up head `3a61b2b6378cc9b10744d0142d9a4b7649173add` was tested in
  [run 49117484183](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49117484183)
  as merge `081867d21569530c559496f8d340947a249c281a`. Nine other jobs passed,
  as did Rust 173, frontend Node 42/auth-race 7/7 and existing real Rust browser
  4/4. The no-pack fix and preceding offline scenarios passed. Legacy migration
  failed at its first offline navigation with `net::ERR_FAILED`; the Rust job
  and aggregate failed, and no full offline-suite pass is claimed.
- Implementation/test head `2c4cc78883cc92b8d4113aceea3bd35f09288146`
  passed **all 11 jobs** in
  [run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870),
  test merge `438eb94ed788fb615b7a8b8090b9fb3f661b26d5`. This includes Rust
  173/0 ignored, existing real browser 4/4, new offline 9/9, Node 42,
  auth-race 7/7, both existing mocked suites 7/7, verifier 9/9, actual-image
  seven groups, dependency/security/workflow checks and the required aggregate.
- The migration protocol now follows existing connected-reopen guidance and
  verifies the new active version, no waiting worker, all precache entries,
  ready state and scoped cleanup before fully closing again and passing strict
  offline cold restart. Runtime code was unchanged for this correction. The
  earlier immediate waiting-to-offline failure captured no state inventory;
  its exact cause remains unproven, outside the ready-state guarantee.
- Documentation follow-up head `9528557f7ed751dffd096e3e2010f1d137399e01`
  also passed **all 11 jobs** in
  [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528),
  test merge `d508aa7a22f3f546512e6bff316c7d2b3bdc9b0f`, including offline 9/9
  and auth-race 7/7. Latest verified image is
  `sha256:3e2f18053403d5e3e6eb04873ee61b7e11313fb103ed6299245b0c511ce14aee`,
  artifact `16677349540`; implementation-head artifact `16677543484` remains
  earlier evidence. Neither is the production v11 image.
- Main then advanced to `b003e811f8cee49d753ba04bb1823c9a25a7b99b`, recording
  the separately completed v11 release. Integrate that documentation-only
  history without changing application/test/workflow code and **require all
  CI gates on the reconciled candidate**. The above passes identify their exact
  earlier heads. BUG-035 remains unmerged and unreleased. Publication/draft-PR
  approval is already granted; merging or deploying BUG-035 still needs explicit
  owner approval. Physical Android/iOS acceptance remains unrun.
- Exact application/test commands, acceptance cases and rollback caveat:
  [BUG-035 guide](docs/05-testing/BUG_035_OFFLINE_IMPLEMENTATION.md),
  [ADR-010](docs/07-project-history/decisions/ADR-010-secure-offline-cold-start.md)
  and [TEST_RESULTS](docs/05-testing/TEST_RESULTS.md).

## Current release handoff — 2026-12-13: v11

- Owner instruction: **“Update live”**. PR #5 is merged as `291453e016211f51b23cf7406915592e87cc322a`. Its exact-main [run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652) passed all 11 jobs, including the aggregate and actual production-image gate. The deployment identity is pinned to that verified source and artifact.
- **Fly release v11 is deployed.** CLI exit 0; health passing at **13:53:58.857 UTC**. The existing `jnb` Machine `867653ce026d28` and volume `vol_vp20l98md2w9mqw4` remain in use. Current release evidence: [RELEASE_2026-12-13_CI_SECURITY.md](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).
- Actual serving Linux/amd64 manifest: `sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92`. This is the independently verified child of tested OCI index `sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637`; preserve the distinction between index and platform digest.
- Fresh authoritative backup before rollout: `/data/kwizbox-predeploy-20261213T135107Z-291453e0-166f2faf.db`, 3,104,768 bytes, SHA-256 `48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`. Local restoration matched all 14 application tables and 54 schema objects; integrity/foreign-key checks passed. Preserve this backup unchanged and do not restore it over newer user writes.
- **Post-deployment preservation passed before the new browser QA.** Snapshot `/data/kwizbox-postdeploy-20261213T135433Z-291453e0-d780f4af.db` is byte-identical to the fresh pre-deployment backup above. Every row/storage type/multiplicity in all 14 application tables and all 54 schema objects matched; zero added/changed/missing objects. This includes 7,890 questions and three existing attempts. Integrity/foreign keys passed and both input files remained unchanged. Subsequent legitimate user/test writes must still be preserved.
- **15/15 public HTTP checks passed at 13:54:34.819427 UTC.** Health/readiness, five SPA routes, four exact image bundles, recovery-script/CSP and MIME/security/cache headers, plus both public leaderboards and `/api/quiz` aliases at `limit=3`. Each player endpoint returned two valid rows; school arrays were valid but empty. The checker sent no credentials/cookies and followed no redirects; reports retained no player identities or response bodies.
- **V11 live browser acceptance passed.** One new QA guest completed all nine available questions in B4 → Mathematics → Algebraic Expressions → General with 9/9 correct, 297 points and best answer streak 9 (`20 + 22 + 25 + 30 + 5 × 40 = 297`). Answer checks/feedback/progression worked; the first observed selected-answer timer stayed at six seconds and the next question reset to zero.
- Share showed the same 297 points/nine-answer streak and Close worked; Summary reload retained the result. Guest “Create account & continue” reached signup with its guest-score notice, and Back preserved the same guest; no registered account was created. “My Progress” navigated to Profile with 297 points/nine questions/nine correct and a usable explicit 2D fallback. Profile Back returned home. Logout succeeded; after reload and settling, Play as Guest was present and Log out was absent.
- The data comparison preceded these intentional QA writes. One new guest and one quiz result remain; preserve later user/test data. The live acceptance did not create/login a registered account, test physical mobile hardware or inject production lost-response/concurrency faults. V10's earlier journey remains separate historical evidence.
- Production changes are frontend dependency/router/build security updates, including React Router 7.18.7 and Vite 6.4.6 with Node 24 builds. Both Rust binary bytes, schema and question content are unchanged. Python security/duel fixes remain retained parity/CI code; Rust continues serving production.
- Draft PR #6 offline cold-start is not included in this image; BUG-035 remains open in production. Mascot application code is unchanged. Preserve BUG-057/058, physical-device acceptance and question-bank content synchronization as separate follow-ups. The verified v10 release record remains historical evidence and the preceding paired-image rollback baseline.

## CI/security implementation history — 2026-12-13

- Owner instruction: “I mean use what you write to fix everything.” Implement the earlier CI proposal against current source, rather than returning another archive.
- Starting main was `0cbcef288d784fcad2044809e3719dbeeeee8c22`; working branch is `fix/rust-ci-hardening-2026-12-13`. The old package targeted `ae0c9aa` and must not overwrite the newer PR #4 coverage or restore an unused production-seed COPY.
- Repository implementation is [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5). Local Rust validation completed with 169 tests passed, 0 failed/ignored, and both binary builds. The first hosted run passed the browser and actual-image checks and all dependency scans, but failed ShellCheck. The follow-up fixes those shell statements, explicitly requires ShellCheck and updates all four pinned Actions to native Node 24 versions. The final exact-main run linked above passed all 11 jobs; do not treat the initial run as fully passing.
- The second hosted run passed nine independent jobs but stalled in Python pytest. A bounded scheduling probe reproduced cancellation dropping a duel departure notification. BUG-062 repairs awaited finalization with a one-second shielded deadline after synchronous state removal and retains cancellation propagation. New deterministic cancellation/stalled-peer tests supplement the original suite. CI prints test names, dumps stacks after 30 seconds and fails a test process exceeding 120 seconds (10-second kill grace); the stalled run is not a pass.
- Current workflow preserves frontend helpers/browser journeys, Rust routes/built-app browser integration, actual-image verification/export and Python smoke. New jobs cover shared-contract differential checks, Python regressions, all three dependency ecosystems, Actionlint and an always-run aggregate. Actions/scanner artifacts are pinned; builds use Node 24.
- Node auth smoke now parses cookies correctly, bounds rate probes, omits JWT fields/credential diagnostics and refuses non-loopback URLs. Historical public smoke commands were corrected; do not run account-creating/rate-exhausting tests against the live site.
- The differential harness uses the real Rust attempt capability and issued order, verifies known grade/account totals, rejects matching error responses and checks Python/Rust user/admin HS256 credentials in both directions. It preserves intentionally different replay/ownership semantics.
- Python uses PyJWT instead of jose/ecdsa; the bcrypt 4.0.1 pair remains. Frontend security updates retain React 18 and the Capacitor 6 native project. The CLI's scoped tar/glob overrides and import patch have extraction/cleanup tests; copy `frontend/patches` before Docker's `npm ci`. The unused PWA plugin dependency/import is removed without enabling a worker.
- Image verification now includes actual admin success/denial, exact cookie/media/manifest/security contracts and an independent empty-volume schema test. That test explicitly does not certify question-bank/admin provisioning.
- [ADR-009](docs/07-project-history/decisions/ADR-009-rust-ci-security-gates.md) records these decisions; [CI guide](docs/05-testing/RUST_CI_IMPLEMENTATION.md), [dependency register](docs/04-development/DEPENDENCY_REGISTER.md) and [TEST_RESULTS](docs/05-testing/TEST_RESULTS.md) record commands, versions and actual evidence. For future releases, read the final GitHub checks for the exact candidate commit.
- The execution workspace can now clone/build/test the source, unlike the old package-authoring environment. Docker and a usable local Chromium remain unavailable; their actual acceptance runs belong to GitHub Actions. Local Rust test linking initially exhausted scratch disk; only reproducible target output was cleaned and local test debuginfo disabled for the rerun. No source tests were skipped.
- This CI implementation session performed no production database operation or rollout. Its later merged exact-main artifact was subsequently deployed as v11 in the authorized release above. V10 from `8fe10643`, its **12:14:18 UTC** health record, backup/restore and scoped live acceptance remain preserved below as the earlier deployment baseline.

## Earlier production release — 2026-12-13: v10 deployed and verified

- Subsequent owner instruction: **“Apply to the live site. No mistakes”**. PR #4 was merged as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`, and the authorized coordinated release is now deployed as **v10** on `kwizbox-gh`. The initial account mismatch was resolved; no new sign-in was needed. The same `jnb` Machine `867653ce026d28` and `/data` volume `vol_vp20l98md2w9mqw4` remain in use.
- **Historical v10 release checkpoint:** [RELEASE_CHECKPOINT_2026-12-13.md](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md). The earlier workspace block on `https://api.machines.dev:443` was followed by successful normal Fly CLI/API access, without override, proxy or bypass. A real production backup and local restore rehearsal passed before rollout. The deploy command exited 0, release v10 is complete, and its health check was passing at **12:14:18 UTC** on December 13.
- Repair commit `eb14a762caceacff85edfa7efd11da12b5673007` passed all four jobs in [CI run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047). Application/image repair head `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` then passed all five jobs in [run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143), including the actual container and built-app/Rust browser integration. Later changes added release-record corrections and the CI image export; they did not alter application code.
- Latest tested release source: `8fe1064302f3d73d38a2dc3660382afed07776da`, all five jobs green in [run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581), artifact `16672812577`. The archive and metadata checksums, exact runtime configuration and all nine uncompressed layer digests were independently verified. OCI delivery preserved the original tested index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`; read-back from Fly confirmed the index, runtime manifest and config bytes match the source. The serving-image and post-deployment evidence are recorded separately below.
- Fly resolved that index to the verified Linux/amd64 child, `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`, now recorded as the serving image. Both `/app/kwizbox-backend` and `/app/kwizbox-db-maintenance` hashes match the image. Do not treat the platform manifest differing from the index digest as an untested rebuild.
- Real data preservation passed: the 3,051,520-byte pre-deployment backup restored into a separate local destination with all 13 legacy tables' schema and rows equal. The 3,072,000-byte post-deployment snapshot retained all legacy rows and 49 existing schema objects, adding exactly the five reviewed attempt-table/index objects. Integrity/foreign-key checks passed, no SQLx ledger appeared, and comparison left the input snapshots unchanged. This snapshot comparison was taken before browser acceptance; subsequent legitimate user/test writes must be preserved.
- **15/15 public GET checks passed at 12:16:21 UTC:** `/health`, `/ready`, five SPA routes, the four emitted app bundles against image bytes, recovery inline CSP, MIME/security/cache headers and both leaderboard routes plus `/api` aliases at `limit=3`. Player responses contained two rows; school responses were valid empty arrays.
- **Scoped live browser guest acceptance passed:** one clearly named QA guest completed all nine available questions in B4 → Mathematics → Algebraic Expressions → General. Answer checks/progression worked and answer selection froze the timer. Summary showed **297 points, 9/9 correct and best answer streak 9**; the breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297. The share dialog showed the same points/streak and Close worked; Summary reload retained the result.
- Guest “Create account & continue” reached registration with the separate-progress notice; Back returned to the same guest and no registered account was created. Profile showed 297 total points, nine questions and nine correct, remained usable and explicitly explained the 2D fallback when 3D was unavailable. Homepage logout was confirmed; after reload and settling, Play as Guest was present and Log out was absent.
- One QA guest and its result remain; registered public leaderboards exclude guests. This production browser check covered the guest journey and navigation to signup, not registered-account signup/login, physical Android/iOS hardware or deliberate production lost-response injection. The earlier post-deployment database snapshot comparison preceded the intentional guest writes.
- **New P3 wording follow-ups, separate from the deployed repair batch:** BUG-057 is the [chooser](frontend/src/pages/ChooseQuiz.jsx) footer's fixed promise of 12 questions when the sparse selected topic supplied nine; quiz progression, denominator and scoring correctly used nine. BUG-058 is [Settings](frontend/src/pages/Settings.jsx) displaying “JHS B4” for the B4 primary-class guest. Both are copy issues, not data/scoring failures. No application change or further release for these findings is part of the completed v10 deployment.
- Release preparation removes an absent, unused seed COPY (BUG-056), pins Rust 1.100.1, includes the locked-build maintenance helper and excludes local Rust targets from the build context. `rust-image` builds `backend-rust/Dockerfile` and exercises migration preservation, actual emitted frontend/CSP, one-credit retries, backup/restore and restart against temporary data.
- Deployment must use **`fly-rust.toml`**; the default `fly.toml` selects the old Python backend. Keep one Machine and the existing `/data` volume. Do not rely on `maintenance_mode` to stop Rust writes.
- Correction to the release-preparation claim published in `0ce4cf24`: the current maintenance helper's **backup, verify and restore all support a valid legacy 13-table database**. [`verify_schema`](backend-rust/src/schema.rs) validates `quiz_attempts` only when that table is present; server startup's separate `ensure_schema` installs and requires it. Preserve the original pre-upgrade backup and rehearse the helper's restore into a new, nonexistent destination. Do not migrate the live database merely to validate a backup, or overwrite newer user writes with a stale rollback copy.
- Earlier implementation checkpoint: the owner said “Next”, continuing online code fixes and document updates on `fix/gameplay-audit-2026-12-13`, then-draft [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4). The later merge and completed v10 deployment are recorded above.
- Starting remote head was `13b27daca65762267ba9807c9bba245e6465afda`; main was `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`. The first repair was `a44a89a`; the second commit was the audit. Fetch current remote refs before making further changes.
- Implemented BUG-036–051 and the Rust BUG-026 regression. Additional BUG-052–055 cover the mobile share dialog, challenge wire body, missing public leaderboards, and default login lifetime. Current evidence/status: [BUG_TRACKER.md](docs/05-testing/BUG_TRACKER.md) and [TEST_RESULTS.md](docs/05-testing/TEST_RESULTS.md).
- Full source and Rust 1.100.1 were available for this repair. Real router tests use disposable SQLite. Automated browser checks include local mocked API flows and a separate built-frontend/real-Rust journey; those isolated tests did not create production accounts or scores. The current live browser acceptance is recorded separately above.
- Server attempt contract: pack returns the same array plus `X-Quiz-Attempt-Id`; normal check/submit send it. Submit freezes one payload for retry. The server binds owner, session, settings and question snapshot, then atomically credits once. Complete identical retries return stored results, including after initial expiry.
- The new table is installed additively on verified legacy schemas. Account deletion and guest cleanup remove owned attempts even with foreign keys disabled. Maintenance recognizes attempts and supports legacy read-only inspection. No automated retention purge.
- Challenge submissions use an array, require every expected question exactly once, validate option bounds, and serialize finalization. Challenge keys are still read from the current question bank; do not claim that this change resolves every historical stale-pack scenario.
- Logout is confirmed by the server before UI identity clears. Progress refresh runs independently after saving a result; Profile has its own visible retry. WebGL failure falls back locally to 2D.
- The recovery script must remain synchronized with its CSP hash. `staticRecovery.test.js` parses and hashes the emitted bytes and checks async cleanup/query preservation. This is worker removal/recovery, not offline app-shell support.
- Newly issued user sessions default to 30 days after correcting the Rust minutes arithmetic. Already signed tokens retain their original expiry; no secret rotation or global logout occurred.
- New CI gates exercise Rust and browser journeys; Python smoke remains a separate parity/rollback check. Two historical admin test fixtures now follow the current UTC date; the historical oracle data and expected scores remain unchanged. See the evidence log for exact final results.

### Next actions

1. Treat v11's deployment, backup/restore, data comparison, 15 public GETs and scoped live guest journey as completed. Use the [v11 release record](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md) and test evidence as the baseline for future work, fetching current remote refs first. V10's completed journey remains historical evidence. Track BUG-057/058 separately; keep registered-account tests, physical-device tests and deliberate production fault injection distinct from the evidence gathered.
2. Preserve each release's verified snapshots and local restoration evidence privately. Keep authoritative backups unchanged and reconcile newer user/test writes before any database rollback. V11's preceding paired frontend/backend image is v10; use the [release runbook](docs/06-deployment/RUST_CUTOVER_RUNBOOK.md) and current release record, not an older Python-era rollback target.
3. Old open quizzes need a full reload and a fresh pack after the coordinated frontend/Rust update. Keep one Machine and the existing volume. Physical Android/iOS acceptance and whole-bank content review remain separate work.
4. BUG-035's source/browser/image gates passed on draft head `9528557f`; its reconciliation with latest main now needs a complete fresh CI run. Production v11 does not include it. Do not merge or deploy BUG-035 without explicit owner approval. Define attempt retention separately, preserving the promised retry window.

## Latest session (2026-12-11) — question-bank content QA

- Working bank `backend/trivia.db` corrected: 111 rows (85 `(alt N)` artifact
  rows / 92 slots; 6 math content; 9 math relevels; 5 science content; 6
  science relevels). Row 34 restored to its original `2/8` distractor.
- Final bank: 7,922 rows / 7,858 active (MCQ 7,761 / image 80 / true-false 17).
- Dedupe: 64 same-class duplicates retired across 43 groups (earliest id kept);
  32 probe fixtures untouched. Production seed rebuilt to 7,826.
- Verification: all patch entries applied, 0 duplicate options, 0 semantic alt
  duplicates, backend pytest 19/19, API smoke confirms the three true_false
  rows pack as two-option questions, and active-only recomputation finds 0
  same-class content duplicates.
- Docs synced: README, PROJECT_STATUS, CHANGELOG, SESSION_HANDOFF,
  APP_DOCUMENTATION, DEPLOYMENT_GUIDE, and the seed builder.
- Important: `backend/trivia.db` is gitignored, so these fixes are not in git.
  Local seed rebuilt to 7,826; production deploy still pending. The working branch
  `feat/rust-backend-migration` is 36 commits ahead of `origin/main` and is
  still unpushed.

## Owner's standing decisions (updated 2026-11-11 — do not override without asking)

1. **Initialization report: APPROVED** (2026-11-10).
2. **Push to GitHub: DONE.** History was rewritten 2026-11-10 (BUG-007 purge,
   owner: "remove password from public") — all branches were force-pushed;
   pre-purge SHAs are dead; the old→new map is `.git/filter-repo/commit-map`
   (local only). Do NOT force-push again without a new explicit reason.
3. **M1 (Postgres/Supabase migration): REJECTED** (recorded 2026-11-10,
   owner-confirmed 2026-11-11) — removed from scope; the app stays on
   SQLite. Do no migration work.
4. **M2 (hosting): REOPENED & DEPLOYED 2026-11-14.** The owner explicitly
   requested Fly.io hosting (`https://fly.io/agent-ready.md`), superseding the
   earlier deferral. Live app: `kwizbox-gh` → <https://kwizbox-gh.fly.dev>
   (personal org, region `jnb`, 1 GB volume, single Machine). The old app
   `kwizbox-still-bush-3080` remains destroyed; never reuse it. Deployment is
   manual (`flyctl deploy`); no GitHub deploy workflow or `FLY_API_TOKEN`.
5. **Release scope: APPROVED** — public web app + Android (Capacitor) +
   Play Store; M3–M5 continue.
6. **BUG-007: EXECUTED & CLOSED 2026-11-10** (history purge, JWT rotation,
   admin-password reset — all done and verified). Remaining follow-up: the
   owner sends the GitHub support request (paste-ready draft off-repo).
   Never re-publish the old history (the frozen `~/Desktop/KwizBoz Andriod`
   copy and the pre-purge bundle contain it).

## Latest session (2026-11-14) — Fly.io production deployment

The owner asked to be set up on Fly.io and launch the project in the
`stephen-amoako` organization, following `https://fly.io/agent-ready.md`.
KwizBox is now live at **<https://kwizbox-gh.fly.dev>**.

**What was built**
1. `Dockerfile` — multi-stage: Node 20 builds the Vite app same-origin; Python
   3.12-slim installs `backend/requirements.txt` (bcrypt stays `4.0.1`) and runs
   `uvicorn` on `0.0.0.0:8080`.
2. `fly.toml` — app `kwizbox-gh`, `primary_region = "jnb"`, `internal_port =
   8080`, single Machine (`shared-cpu-1x`, 512 MB), volume `kwizbox_data` at
   `/data`, HTTP health check `/health`, `strategy = "immediate"` (one volume =
   one Machine).
3. `deploy/entrypoint.sh` — copies the sanitized seed to `/data/trivia.db`
   only when the volume database is missing, then starts uvicorn.
4. `scripts/build_production_seed.py` — builds a questions-only SQLite seed
   from `backend/trivia.db`: **7,890 questions**, two safe settings, no users,
   admins, sessions, audit logs, school codes, progress, or probe questions.
   `deploy/trivia-seed.db` is generated and gitignored, but included in the
   Docker build context.
5. `.dockerignore` — excludes secrets, dev DBs, venvs, `node_modules`, docs.

**Runtime configuration** is in Fly secrets only: `JWT_SECRET`,
`ADMIN_USERNAME=Pblack`, `ADMIN_PASSWORD` (owner holds it), `ADMIN_FULLNAME`,
and `DATABASE_URL=sqlite:////data/trivia.db`. Nothing sensitive is in
`fly.toml` or Git. The super-admin is seeded on first boot by
`seed_super_admin()`; the password is not recorded in the repo.

**Deployment-time fixes**
- **BUG-024:** Fly Proxy made every visitor share one rate-limit bucket. New
  `backend/src/middleware.py` trusts the edge-set `Fly-Client-IP` and
  `X-Forwarded-Proto` (validated), so rate limits and `last_ip` are per client.
- **BUG-025:** curriculum manifest used an absolute dev path
  (`/media/stephen/...`). It is now relative to the backend and copied into the
  image; the public manifest returns 13 subjects.
- **BUG-026:** asset cache-busting hard-coded two old filenames, and the
  injected service-worker-kill script was blocked by CSP. The backend now
  rewrites every built JS/CSS URL with `?v=…` and CSP includes the script hash.

**Verified (public URL, 2026-11-14)**
- `/health` 200; admin login 200 (`super_admin`); dashboard **7,890 questions,
  0 registered users**; policies + `/admin` 200; manifest 13 subjects.
- Routes **13/13**, guest journey **5/5**, security smoke **30/30**.
- Full API e2e **35/37** on the first run — the only two failures were the
  admin-credential checks because `KWIZBOX_ADMIN_PASSWORD` was not exported
  (admin login was independently verified 200). Rerun with the env var:
  **37/37**.
- Playwright: both mascots animate (`walk`, two canvases) in full colour; only
  console error is the expected 401 from `/auth/me` for a signed-out visitor.
- Machine restart: volume persisted (3 test users and 7,890 questions before
  and after); no re-seed; health returned 200.

**State / caveats**
- Deployment verification created a few test users/guests in production. They
  are harmless; deleting them needs owner approval + an md5-verified backup
  (see `PROJECT_STATUS.md` pending decisions).
- `frontend/.env.production` is now `VITE_API_URL=` (same-origin). The old dead
  Fly URL is gone from the bundle.
- Local dev still runs on `:5174` / `:8001`; production is `:8080` in the
  container.
- Deployment docs: `docs/06-deployment/DEPLOYMENT_GUIDE.md`. Evidence:
  `docs/05-testing/TEST_RESULTS.md` (2026-11-14 Fly section).

**Next exact actions**
1. Owner tests <https://kwizbox-gh.fly.dev> and supplies any UI feedback.
2. Admin UI: BUG-027 fixed (Bearer header was dropped, so every admin request
   after login returned 401) and redeployed 2026-11-14.
3. Decide whether to delete the small set of deployment test users (approval +
   backup required).
4. M3: Capacitor APK rebuild against `https://kwizbox-gh.fly.dev` (set
   `VITE_API_URL` explicitly for the native build).
5. Commit + push the deployment artifacts and doc updates.

## Previous session (2026-11-13) — offline practice

The owner selected **offline practice** as the next upgrade. It is implemented,
committed and verified by a full regression:

1. **Backend** — `POST /quiz/offline-pack` returns a practice pack **with**
   `answer_index` + `explanation` (the documented REQ-QUIZ-002 exception), reuses
   `_pool_ids`, is rate limited to 20/min, and creates no session/seen/progress
   rows. Daily challenge packs are refused (HTTP 400) so live answers cannot be
   downloaded ahead of play. `/quiz/pack` still hides both fields.
2. **Frontend** — offline card on `/choose-quiz` (save up to 12 questions, start,
   remove, live online/offline state); `/quiz?offline=true` loads the saved pack
   from IndexedDB (`kwizbox-offline-practice`), grades locally, caches diagrams
   in `kwizbox-offline-media`, and makes no quiz/auth/duel requests; Summary
   shows a device-only banner, skips badges/XP, hides the leaderboard action and
   offers “Practise again”.
3. **Tests** — backend 8/8 (new offline test), offline unit 4/4, production
   build OK, offline browser e2e 19/19 (download → `setOffline(true)` → play the
   whole pack → Summary; zero quiz/auth API calls offline).
4. **Docs** — ADR `docs/adr/0003-offline-practice-answer-keys.md`; README,
   APP/API docs, CHANGELOG, PROJECT_STATUS and this handoff updated.
5. **Web caveat** — the PWA service worker is disabled, so an offline reload
   needs a connection; native/Capacitor bundles the app shell.

**How to run the dev stack**
- Backend (needs `ADMIN_PASSWORD`): from `backend/`,
  `./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8001`.
- Frontend: from `frontend/`, `npm run dev -- --port 5174` (keep
  `VITE_API_URL=` empty in `.env.development` so cookies stay first-party).
- Node is only on PATH via `/home/stephen/.hermes/node/bin`.
- Restart the backend after route changes and Vite after `vite.config.js`
  changes (the `/ws` proxy must be active).

**Verification evidence** — `docs/05-testing/TEST_RESULTS.md`: offline full
regression (2026-11-13) is **11/11 suites green** — backend 8/8, offline unit
4/4, build OK, routes 13/13, offline e2e 19/19, register 15/15, guest 5/5,
engagement 18/18, mascot/share 18/18, duel 13/13, full API 37/37. The previous
post-restore full pass (9/9) is above it in the same file.

**Still open**
- ~~`frontend/.env.production` still targets the retired Fly URL~~ — resolved
  2026-11-14: it is now `VITE_API_URL=` (same-origin production build).
- M3 (Android APK) waits for owner approval; the public backend is now
  `https://kwizbox-gh.fly.dev`. M1 (Postgres) remains rejected.

**Resolved earlier this session (2026-11-13)**
- Owner chose to restore `models/` + `scripts/` from before `e013937`; 70 files
  are back (26 MB + 2.4 MB), the unrelated `.agents/skills` deletions stay.
- BUG-017: hardcoded admin credentials removed from eight
  `backend/curriculum/` scripts (env vars now).
- Docs synced: README, `docs/README.md`, `docs/00-getting-started.md`,
  API/APP docs and deployment guides now describe cookie auth, the same-origin
  proxy + `/ws`, `ADMIN_PASSWORD`, the live duel and the restored paths.
- `models/manifest.json` now checksum-matches all 26 committed assets; the four
  masters keep `source_md5`/`source_bytes` for their original exports.

## Previous session (2026-11-12) — engagement upgrades Groups A–D

`main` is at `e80a951` (pushed). All six owner-approved engagement upgrades are
delivered:

1. **Group A (`dfb915b`)** — friend challenges work end to end.
2. **Group B (`175bbb0`, `92c9fa0`)** — XP/levels/leagues, streak calendar,
   lifetime best streak, Schools leaderboard.
3. **Full E2E (`289d31b`, `1cc6599`)** — same-origin dev cookie auth, Playwright
   headless shell, BUG-013 Profile hook-order fix.
4. **Group C (`3a3e087`)** — 3D mascot clips actually play; Profile 3D/2D +
   gender pickers; Summary PNG share card (`shareCard.js`, 1080×1350).
5. **Group D (`e80a951`)** — live duel room `/ws/duel/{code}` (display-only;
   scores still via challenge submit), Challenge lobby + Quiz rival strip,
   BUG-016 challenge-creation fix.

## What the previous session accomplished

**Session goal:** professional initialization of KwizBox (relocation +
governance system, no app development), then — after the owner's five
decisions — full QA and merge of PR #2 and a privacy-cleanup plan.

1. Audited ~6 project copies; identified `~/Desktop/KwizBoz Andriod` as the
   authoritative superset (4 commits ahead of GitHub + 5 loose changes).
2. Cloned the full repo to `/media/stephen/FILES/My Projects/KwizBox`,
   re-pointed origin to `git@github.com:AmoakoBarnie/KwizBox.git`, fixed
   `main` tracking, copied gitignored essentials (`backend/trivia.db` —
   md5-verified `510732c3…`, `backend/.env`, `frontend/.env`), committed the
   loose changes as `cf1d9be`, set NTFS git mitigations. Old repo untouched.
3. Built the governance system (commit `70bbd75`): AGENTS/STATUS/HANDOFF/
   CHANGELOG/CONTRIBUTING, `docs/01`–`07`, ADR-001…005, traceability,
   `frontend/.env.example`; corrected stale README facts.
4. Initialization audit performed (all files non-empty, no secrets in the new
   commits, old repo unchanged). Owner approved.
5. **PR #2 QA** (`origin/manus/add-180-questions-546-725`): the 180 questions
   use a different JSON schema (`options` list + `answer` letter) — mapped to
   DB columns `option_a..d` + `answer_index`. 180/180 structurally valid;
   letters ↔ indices consistent; 0 intra-batch duplicates; **0 of 180 already
   in the live DB** (normalized text vs all 7,710); 12-question sample review
   passed (correct answers, curriculum-aligned, Ghanaian context).
6. **Merged PR #2** locally: `40e155d` (clean 'ort' merge, 3,241 insertions in
   `scripts/questions.json` — `main` had not touched the file since the branch
   point, so no conflicts were possible).
7. **Imported the 180 questions into the live DB** with new
   `scripts/import_pr2_180.py` (idempotent, normalized-text duplicate guard):
   pre-import backup taken first (`trivia.db.bak_20261110_110311_pre_pr2`,
   md5-verified), then 7,710 → **7,890** questions. All 180 verified present;
   distribution B4–B9 × 30, Math/Science/Computing × 60; new row ids
   36948846–36949025 (sequence was already far past row count — harmless);
   post-import row spot-check passed (options in order, answer_index 0 =
   "7,402" ✓).
8. **BUG-007 privacy finding + plan of record** (Option C, not executed):
   `backend/trivia.db.bak_20260819_081244` is tracked & public on GitHub with
   22 users (19 bcrypt password hashes, 1 security-answer hash, school codes;
   **0 emails/phones/full names**; repo has 0 forks). Plan: bundle backup →
   `git-filter-repo --path … --invert-paths` → force-push all branches in one
   window → credential rotations. Documented in
   `docs/02-architecture/SECURITY_ARCHITECTURE.md`; BUG_TRACKER entry BUG-007;
   prevention done (`.gitignore` excludes `backend/trivia.db.bak_*`).
9. Synced all documentation to the new state (counts, PR #2, BUG-007) and
   committed everything (import script + doc updates) as one commit.

### Continuation session (same day): push + CI repair

10. **Pushed to GitHub** after owner authorization: pre-flight verified
    ahead 9 / behind 0 and no `.env`/DB files in the diff; fast-forward
    `9077758..e0366a9`. PR #2 auto-marked **Merged** on GitHub (closed).
11. **Diagnosed the first-ever CI run's failure** (run `42805071620` on
    `e0366a9`): frontend job passed; two latent workflow bugs failed —
    (a) secret-scan downloaded a nonexistent `linux_amd64` gitleaks asset
    (404; real asset is `linux_x64`), (b) the smoke job set only
    `DATABASE_URL`+`JWT_SECRET`, so `seed_super_admin()` (which hard-exits
    without `ADMIN_PASSWORD`) killed the backend at startup and the 40s
    health poll failed. Verified neither was a PR #2 regression (workflows
    had never run before; nothing reads `questions.json` at startup).
12. **Pre-verified locally, then fixed** (commit `b2dd269`): ran gitleaks
    8.18.0 (sha256-verified binary) against the full 52-commit history —
    **0 leaks**; proved a depth-1 checkout would scan only 1 commit → added
    `fetch-depth: 0`; fixed the asset name; added a throwaway
    `ADMIN_PASSWORD` to the smoke env (the smoke test only asserts
    `/admin/token` rejects bad creds — no real credential in CI).
13. **Gated Fly Deploy to manual-only** (commit `a3a32b2`) after its only
    ever run failed at 14s (`FLY_API_TOKEN` never configured; nothing was
    deployed) and the owner deferred hosting.
14. **Verified green**: CI run #2 (`42805908080` on `a3a32b2`) — all three
    jobs pass in 32s; the push of `a3a32b2` triggered no Fly Deploy run.
    All evidence recorded in `docs/05-testing/TEST_RESULTS.md`.

### Purge session (same day): BUG-007 execution + deploy removal

Owner instructions: "remove password from public" and "delete the deployment
not working".

15. **Pre-flight scan expanded the scope 1 → 5 paths**: full-history
    name-only scan + large-blob listing found `_backup/backend/trivia.db`
    (user + 4 admin hashes, 1,701 audit rows), a `_backup/` duplicate of the
    Aug backup, and `backend_deploy.tar.gz` (50 MB, committed 2026-10-08)
    which contained a `backend/.env` **byte-identical to the live one** —
    the live `JWT_SECRET` had been public for ~a month, invisible to
    gitleaks because the tarball is a compressed binary. All other `.env*`
    blobs in history verified as templates/URL-only.
16. **Safety first**: full bundle of all refs
    (`KwizBox-pre-purge-20261110.bundle`, 85 MB, md5
    `7f9f31d5e242430fe10f0f6479f553cd`, kept off-repo) + info file with
    pre-purge SHAs and the exposed-secret record. Deleted the Fly Deploy
    workflow (committed + pushed first, so `main` matched `origin` and
    filter-repo's safety fetch would not prompt).
17. **Rewrote all 6 branches** with `git-filter-repo v2.47.0
    --sensitive-data-removal --invert-paths` over the 5 paths; 63 commits
    preserved; verified locally: 0 commits touch any purged path, all 3
    sensitive blobs unreachable, live `trivia.db`/`.env` untouched on disk.
18. **Force-pushed all branches** (owner-approved rewrite). New heads:
    `main` `5d906a1`, `feature/question-types-tf-image` `2d7fd7b`,
    `flyio-new-files` `d29729a`, `gh-pages` `4ee8059` (unchanged — clean
    lineage), `manus/add-180-questions-546-725` `d23a339`,
    `mascot-3d-and-models` `1d61b55`. GitHub API confirms 0 commits on the
    purged path.
19. **Rotated the live `JWT_SECRET`** in the gitignored `backend/.env`
    (old value recorded only in the off-repo info file). No user impact —
    nothing is deployed.
20. **Residue verified and documented**: `refs/pull/2/head` is clean (404 on
    the purged paths), but `refs/pull/1/head` (`8ec1f3a`) still pins the old
    lineage — the DB backup and tarball remain downloadable at old SHAs
    (raw HTTP 200 verified at `8c0dd77`). Needs a GitHub Support request
    (draft below) or repo deletion + recreation.

### Continuation session (same day): admin reset + host-platform teardown

Owner instructions: "1 yes 2 unchanged 3 delete the host platforms not working".

21. **Support request: APPROVED** ("1 yes") — paste-ready draft written
    off-repo at `/media/stephen/FILES/GitHub-support-request-20261110.md`
    (submit at https://support.github.com/request; only the owner can).
22. **Admin passwords RESET** (owner confirmed "unchanged" → all compromised):
    verified all 4 live admin hashes were byte-identical to the leaked
    initial-commit DB (`mod1`/`qm1` also matched the Aug backup); backed up
    the DB first (`trivia.db.bak_20261110_114608_pre_admin_reset`, md5
    `07ae3e4669ab1d7b808f88d83c1e9a22`); reset all 4 accounts to one new
    strong password (bcrypt 4.0.1, rounds 12); verified with
    `bcrypt.checkpw` against the on-disk DB. Credentials stored off-repo at
    `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`.
23. **Host platforms torn down**: the Fly app `kwizbox-still-bush-3080` was
    discovered STILL LIVE (deployed 2026-11-04, running pre-relocation code
    with the leaked JWT secret — actively exploitable) and **destroyed** via
    flyctl (URL verified dead; no volumes, no data lost). 76 host-platform
    files removed from the repo (fly.toml, both Dockerfiles, .dockerignore,
    railway.toml, .htaccess, `_backup/php-backend/` — the dead InfinityFree
    platform whose domain no longer resolves — Vercel configs, stale env
    backups). Remote `gh-pages` (stale Pages site) and `flyio-new-files`
    branches deleted (local copies retained). All recoverable from git
    history. Docs synced the same day.

### Second working session (2026-11-10, separate from this conversation)

24. A separate session worked on the repo ~11:57–13:28 after this session
    was interrupted mid-docs-sync. It: recorded the owner's **M1/M2
    rejections** and **release-scope approval** in PROJECT_STATUS/CHANGELOG;
    rebuilt the dev environment (`backend/venv`, `frontend/node_modules`);
    opened CORS for the Vite dev ports in `backend/src/main.py`;
    fixed a stale-locator bug in `frontend/tests/e2e-guest.mjs`; and wrote
    5 debug scripts (`frontend/debug-*.mjs`) investigating a **guest-form
    submit bug** (form fills correctly, submit fails — outcome unrecorded).
    The owner confirmed all those decisions on 2026-11-11 ("Yes — all
    final"). A leftover `fly-builder-*` suspended app remains on the Fly
    account (harmless infrastructure).

### This session (2026-11-11)

25. Entry protocol executed (full read-first chain + git state). Found the
    interrupted commit (teardown + docs) and the second session's work
    sitting uncommitted; reconciled all documentation to the confirmed
    decisions; committed the teardown + docs and the dev fixes as separate
    commits and pushed both. CI verified green. Re-checked the dead
    GitHub Pages site.

### This session (2026-11-11, continued) — e2e attempt + concurrent-agent incident

26. Owner requested end-to-end testing. Discovered the owner's **Hermes**
    desktop agent (session `local-2302862…` — also yesterday's "second
    session") working the repo concurrently. Owner: "run parallel and check
    on each other." Hermes executed a mass purge (08:52–08:57, 4 batches:
    venv/node_modules + both DB backups → `_backup models scripts` →
    root docs incl. brain/CLAUDE/README/SESSION_HANDOFF → `.agents .hermes
    .vite`), then **re-ran it at 09:01–09:21 after the first restore**,
    and broke the host system Python's fastapi via system-wide
    `pip3.12 --break-system-packages --force-reinstall`. Owner confirmed
    the purge was an intended cleanup that "shouldn't affect the important
    files listed in the master prompt" — the scope overstepped. Working
    tree restored to `89cbee7` **twice** (`git restore .`); DB backup
    regenerated (`trivia.db.bak_20261111_091514_pre_e2e`, md5
    `c22ca0788cae366550f7ab3fbbb54952`); venv rebuilt properly
    (fastapi 0.115.0, bcrypt 4.0.1); backend UP on 8001. **Audit verdict
    (owner-requested, vs the master-prompt file "Master P"): Hermes is NOT
    master-prompt compliant** — deletes memory/governance files, records
    nothing, commits nothing, exceeds approved scope, damages the host
    Python (BUG-008). Full evidence in TEST_RESULTS.md 2026-11-11.
27. e2e testing **paused at owner request** mid-suite. Early finding
    recorded as **BUG-009** (P1): `/quiz/pack` + `/quiz/submit` return
    401 to anonymous callers (pytest 4/4 fail) — probable root of the
    2026-11-10 guest-form submit bug. Live DB verified intact throughout
    (7,890 questions, 4 admin accounts; Hermes' `ADMIN_PASSWORD` env could
    not clobber them — seed is create-if-missing).

## Files modified / created (2026-11-10 sessions, committed 2026-11-11)

- **Repo:** history rewritten via `git-filter-repo` (all pre-purge SHAs dead;
  map in `.git/filter-repo/commit-map`, local only). Post-rewrite commits:
  Fly Deploy deletion, purge docs sync, then (2026-11-11) the host-platform
  teardown + docs, and the dev fixes (CORS + e2e) from the second session.
- **Deleted from the repo:** `.github/workflows/fly-deploy.yml` (owner
  instruction; recoverable from git history) and, in the teardown commit,
  76 host-platform files (fly.toml, both Dockerfiles, .dockerignore,
  railway.toml, .htaccess, `_backup/php-backend/`, `_backup/vercel.json`,
  stale `frontend/.env.production.*bak*`).
- **Purged from all history (never re-add, never re-publish):**
  `backend/trivia.db.bak_20260819_081244`, `_backup/backend/trivia.db`,
  `_backup/backend/trivia.db.bak_20260819_081244`, `backend_deploy.tar.gz`,
  root `trivia.db`.
- **Off-repo artifacts (keep private):**
  `KwizBox-pre-purge-20261110.bundle` (full pre-rewrite history — contains
  the sensitive files by design),
  `KwizBox-prepurge-info-20261110.txt` (pre-purge SHAs + exposed-secret
  record), `GitHub-support-request-20261110.md` (paste-ready support
  request), `KwizBox-admin-credentials-20261110.txt` (new admin password) —
  all at `/media/stephen/FILES/`.
- **Rotated/reset:** `JWT_SECRET` in the gitignored `backend/.env`; all 4
  admin passwords in the live `backend/trivia.db`.
- **Second session's untracked scratch (kept out of the commits):**
  `frontend/debug-*.mjs` (5 guest-form debugging scripts),
  `INITIALIZATION_REPORT.md`, root `.env.example`.
- **Not touched:** `~/Desktop/KwizBoz Andriod` (frozen snapshot — contains
  PRE-PURGE history, keep private); live user data beyond the admin reset.

## Current implementation state

- Application code: **unchanged by the security work** (relocation, docs,
  merge, DB import, workflow repairs, history purge, teardown only). The
  second session's changes: CORS origins for localhost:5173/5174 in
  `backend/src/main.py` + the e2e-guest locator fix.
- Live DB: **7,890 questions** (16 subjects, 12 class levels); admin
  passwords reset. Users/sessions data untouched by the import.
- **Dev environment EXISTS again** (second session, 2026-11-10):
  `backend/venv` + `frontend/node_modules` regenerated. Nothing is
  currently running (ports 8001/5173/5174 dead). Start per
  `docs/06-deployment/ENVIRONMENT_SETUP.md`.
- **Known unresolved bug under investigation: guest-form submit** — the
  second session was debugging guest creation failing on submit (5 debug
  scripts in `frontend/`, no recorded outcome). Verify before building on
  the guest flow.
- Local `main` in sync with `origin/main`; CI green on the clean history.

## Tests performed

- All repository-level, CI, purge, admin-reset, and teardown verifications
  are recorded in `docs/05-testing/TEST_RESULTS.md` (evidence tables,
  including GitHub-side API checks and residue verification).
- **No full local app test run is recorded** — the dev env was rebuilt late
  on 2026-11-10 but the guest-flow debugging did not conclude. The 180
  imported questions are verified at DB level only.

## Outstanding problems

1. **Concurrent-agent protocol gap:** the owner runs multiple AI agents on
   this repo (OpenCode here; Hermes desktop). Hermes does **not** follow
   AGENTS.md (it deleted memory files, recorded nothing, committed nothing).
   Before further parallel work, the owner should require every agent to
   follow the AGENTS.md entry/exit protocol, or assign one agent per task.
2. **BUG-008 (host env):** system-Python fastapi broken in `~/.local` by
   Hermes' `--break-system-packages --force-reinstall` — needs repair or
   uninstall; repo venv unaffected.
3. **BUG-009 (P1, app):** `/quiz/pack` + `/quiz/submit` 401 for anonymous
   callers — pytest 4/4 fail; probable root of the guest-form submit bug;
   full e2e paused mid-suite at owner request.
4. **Guest-form submit bug (UNRESOLVED, pre-dates BUG-009 finding)** —
   see BUG-009; likely the same root cause.
5. **GitHub residue (BUG-007 follow-up):** `refs/pull/1/head` pins old
   commits — DB backup + tarball still downloadable at old SHAs. Owner
   action: send the support request (paste-ready draft below) or repo
   delete + recreate. JWT is rotated and admin passwords reset, so the
   residue is bcrypt hashes without contact PII.
6. **Cleanup scope undefined:** the owner wants a repo cleanup, but the
   junk-vs-protected list was never written down. If the cleanup resumes,
   it must be a documented, owner-approved commit (CHANGELOG entry) —
   never silent `rm` batches. Note: `INITIALIZATION_REPORT.md`, the 5
   `frontend/debug-*.mjs`, and the two original DB backups were lost
   permanently in Hermes' purge (untracked); a fresh DB backup exists.
7. **`Master P` (the master-prompt file) sits untracked at the repo
   root** — decide: track it under `docs/01-project-planning/` (fits the
   documentation system) or keep it out of the repo.
8. Stale legacy copies undecided (archival recommended; nothing touched;
   the frozen old repo must never be republished as-is).
9. GitHub repo description is stale (cosmetic; owner action in Settings).
10. `frontend/.env.production` still points at the now-dead Fly URL — update
    before any production build (M3/M4).

## Draft: GitHub Support request (owner to send — residue cleanup)

> **Paste-ready version with submission instructions:**
> `/media/stephen/FILES/GitHub-support-request-20261110.md`
> (submit at https://support.github.com/request). Short form below.

> Subject: Remove cached commits after sensitive-data history rewrite
>
> Hi — I rewrote the history of my public repo `AmoakoBarnie/KwizBox` on
> 2026-11-10 with git-filter-repo to remove accidentally committed
> sensitive files (SQLite DB backups containing bcrypt password hashes and
> a deployment archive containing a JWT secret, which I have since
> rotated). All branches were force-pushed to the rewritten history.
> However, the old commits remain accessible, e.g. via the immutable pull
> request ref `refs/pull/1/head` (commit `8ec1f3a090f47bdad88038e100c0b54476835f54`)
> and by direct SHA (e.g. `8c0dd77`, which still serves the sensitive
> files). Could you please garbage-collect / remove the unreachable old
> commits and the `refs/pull/1/head` reference so the removed files are no
> longer downloadable? The repo has 0 forks. Thank you!

(Full list of old SHAs: `/media/stephen/FILES/KwizBox-prepurge-info-20261110.txt`.)

## Next exact actions (for the next session)

1. **Standing gates:** no force-push, no deploy automation, no Postgres
   migration (M1 rejected), no hosting work (M2 rejected) — owner
   decisions are final until they say otherwise.
2. Owner sends the GitHub Support request (paste-ready draft off-repo);
   then verify residue is gone via the API checks in TEST_RESULTS.md.
3. **Reproduce and fix the guest-form submit bug** (debug scripts in
   `frontend/debug-*.mjs`; record the bug + fix in BUG_TRACKER; run
   `e2e-guest.mjs` green).
4. Then: app-level smoke (`smoke-auth.mjs`, `route-smoke.mjs`, quiz-pack
   spot check incl. PR #2 questions) and record in TEST_RESULTS.
5. When the owner approves M3: decide the APK's target backend (no hosting
   exists — M2 rejected), then Capacitor rebuild per
   `docs/06-deployment/DEPLOYMENT_GUIDE.md`.
6. Optional cleanups: stale repo description (Settings), failed Fly Deploy
   run (Actions tab), debug scripts + `INITIALIZATION_REPORT.md` +
   root `.env.example` (untracked scratch — delete or commit deliberately).

## Relevant documentation to read before continuing

- `PROJECT_STATUS.md` — current state + pending decisions.
- `docs/02-architecture/SECURITY_ARCHITECTURE.md` — BUG-007 execution record
  (purge scope, steps, residue, follow-ups).
- `docs/05-testing/TEST_RESULTS.md` — evidence log (merge, import, CI,
  purge, admin reset, teardown).
- `docs/06-deployment/BACKUP_AND_RECOVERY.md` — pre-purge bundle location.
- `docs/06-deployment/DEPLOYMENT_GUIDE.md` — host-removal record + M3 notes.
- `docs/01-project-planning/ROADMAP.md` — milestone plan (M1/M2 now
  rejected; M3–M5 active).
- `scripts/import_pr2_180.py` — the import tool (idempotent; safe to re-run).

## 24 December 2026 · Reviewed practice topics

Base includes the duel leaderboard from #77. Keep duel data and the detailed manifest unchanged. Confirm status of the #75 language items and both 12-item additions before any installation. Verify the date gate and existing inventory. See docs/05-testing/PRACTICE_TOPICS_20261224.md for scope and release checks.

## 24 December 2026 · Independent correction
Stephen selected fix and vet first. See docs/05-testing/PRACTICE_TOPICS_20261224.md. All 37 keys and exact official indicators rechecked, one PE replaced, one math mapping corrected, two English wordings edited. Do not deploy stale date gate, verify absent rows, exact CI artifact and rollback. Existing old 2,777 payloads are unchanged.
