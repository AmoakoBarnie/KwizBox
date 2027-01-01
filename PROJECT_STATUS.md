# PROJECT_STATUS.md

## 2027-01-01 | Live Duel restart protection

The web client and Rust service now save each duel answer before revealing feedback. [ADR 024](docs/07-project-history/decisions/ADR-024-duel-resume.md) covers player identity, migration 0011 and release limits. Production rollout is pending.

## 2026-12-31 | Phase 1 follow-up

All seven fixes have merged. The [temporary handoff](SESSION_HANDOFF.md#phase-1-release-checks) tracks production inventory, recovery, duel moderation and device checks. Public responses and local rehearsals alone cannot confirm production recovery.

## 2026-12-31 | Guided practice in My Learning

Reviewed maths lessons now offer an optional intermediate check. The tutor also has more specific methods across ten subjects. Existing grading, lesson length and calculation activities are unchanged. See [test results](docs/05-testing/TEST_RESULTS.md). Live verification is pending.

## 2026-12-31 | AI Tutor hints

Reviewed study now pairs a clue with a method. Recognised maths prompts use the values in the question. Other tasks use prepared strategies and subject fallbacks. See [local checks](docs/05-testing/TEST_RESULTS.md). No change to scoring, the bank or the database. Release verification is pending.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

The [48-question proposal](docs/05-testing/SHS_GENERAL_SCIENCE_48.md) gives every SHS year 24 classic General Science questions and five visual activities in the reviewed fixture. It preserves the 128 Chemistry questions and 48 earlier SHS diagrams. Publication, production reconciliation, installation and release are pending.

## 2026-12-31 | SHS diagram practice

The [two SHS sets](docs/05-testing/SHS_SCIENCE_24.md) add 16 diagrams per year and 192 matches overall. The reviewed fixture has 5,609 source rows, 5,602 mapped records and 4,744 mapped classic questions. One independent AI reviewer solved both sets. Teacher review, production duplicate checking and installation remain open.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

SHS 1 Mathematics practice uses the [variety rule](docs/04-development/ADAPTIVE_PRACTICE.md#variety-in-shs-1-mathematics). The [audit](docs/05-testing/PHASE_2_AUDIT.md) records the independent review and known exceptions. Catalogue expansion and question reporting remain open.

## 2026-12-30 | Practice coverage

The [84-question expansion](docs/05-testing/SECOND_ROUNDS_84.md) brings the reviewed fixture to 5,001 source records, 4,994 mapped items and 4,184 classic questions. Two independent AI reviews matched all final answers. Teacher review, deployment and production installation remain separate.

## 2026-12-30 | Quiz book and sharing for review

The [audio change](https://github.com/AmoakoBarnie/KwizBox/pull/131) merged at `b9587d0`. The next review covers the gold quiz book, public link preview and private result exports. Local checks cover the mobile layout, quiz data, downloads and the offline shell. The new artwork is on a feature branch. Physical device checks and a live link preview remain open. No Fly release was made.

## 2026-12-29 | Game audio for review

Game music, interaction sounds and audio controls are on the feature branch. Local tests cover the production web build, playback, cached music, narration priority and mute. The Rust MP3 test passed on GitHub. The scoped Android build dependency update cleared the local npm audit. Release checks include final branch CI, physical mobile devices and live two-player audio. No production change in this session.

## 2026-12-29 | Phase 2.2 | Nine-class draft review

The [nine-class comparison](docs/05-testing/PHASE_2_AUDIT.md) confirms 88 unchanged items, 18 edited items and two holds. #67 already contains the accepted work from #66.

## 2026-12-29 | Phase 2.1 | Two-round coverage

The 210 items in #110 passed blind AI review. The fixture has 64 of 123 classic pools ready for two full rounds. [Phase 2 evidence](docs/05-testing/PHASE_2_AUDIT.md) separates those results from teacher approval and active production inventory.

## 2026-12-29 | Calculation workspace gestures

The Mathematics drawing pad now keeps the page steady while a learner writes or erases. Local browser checks cover all six themes. Physical phone verification and release are still pending.

## 2026-12-29 | Learner interface preview

The web changes are ready for review on the 7234f67 catalogue. Current learning, grading, rewards and theme ownership rules still apply. Local checks use sample accounts. Publication and deployment are pending review.

## 2026-12-29 | Phase 1 production checks

The [public checks](docs/05-testing/PHASE_1_AUDIT.md#public-production-checks) matched the Phase 1 web build and all 21 curriculum responses. No deployment or database change was made during this check. Confirm the running Fly image, production inventory, migration 0008 and a current private restore before any further rollout. Confirm who reviews duel reports.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

The normal Rust suite now checks every reviewed Free Play, Offline and low-data menu choice against the teaching map and pack handlers, plus 1,188 Daily cases around release dates. See the [Phase 1 audit](docs/05-testing/PHASE_1_AUDIT.md). Before production rollout, verify the Fly release, active inventory and a current private restore, assign staff to review duel reports and coordinate web and Rust deployment at a UTC boundary. This change contains tests and documentation only.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

The chooser shows the available round length, refreshes Daily choices at the server’s UTC boundary and offers Perfect Run only with 12 questions. It counts complete passages, separate recordings and eligible calculations. Short rounds stay playable. Grading is unchanged. Use the web app and Rust API together. Older API responses can still supply ordinary topics but cannot confirm a Perfect Run. Continue with the automated catalogue audit.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

The offline picker and download now apply the same classic and low-data filters. Downloads verify required diagrams before replacing a pack. Restore diagrams repairs missing images without changing questions or history. Run the menu and pack checks on the deployed catalogue when a release is authorized. Continue with Daily and Perfect Run eligibility.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

The quiz menu explains unavailable saved classes and subjects, keeps valid links and requires an explicit replacement. All subjects appears only for two or more regular subject pools. Dedicated activities stay selectable. Continue with low-data pack availability and offline image recovery. Preserve the active curriculum filtering introduced in #118.

## 2026-12-29 | Phase 1.3 | Duel chat controls

All players now use nine server-validated quick replies. Families can turn chat off in this browser. Both seats can mute, block across duels or report and block. Staff with user management permission see aggregate reports without transcripts. Migration 0008 stores account pairs and an optional report time. Ship the web and Rust changes together after private backup verification. Assign staff to review reports before release. The reversible browser switch does not verify an adult or follow a family across devices.

## 2026-12-29 | Curriculum alignment approved for merge

Reviewed e714eb3 including the 72 new primary and 138 SHS 1 items. Of 3,962 reviewed records, 3,955 have a teaching path across nine classes, 18 subject keys and 692 class-specific sub-topics. Seven are withheld. See [ADR 020](docs/07-project-history/decisions/ADR-020-nacca-alignment.md) for the compatibility and release plan. Production deployment requires separate approval.

## 2026-12-28 | Phase 1.2 | Snapshot verification

Added a private, read-only snapshot rehearsal that compares schema, data and SHA-256 and reports aggregate catalogue counts. Verify the live image, installed batches, active rows, snapshot schedule and current private restore on Fly before changing production data. No production database files were accessed.

## 2026-12-28 | Phase 1.1 | Guest progress

Home, Profile and Settings explain where online guest progress is saved, what happens at signup and which results stay on the device. The notice is integrated into the campus layout on `d3ef600`. Verify the deployed inventory and recovery separately before changing live data.

## 2026-12-28 | Upgrade 6 listening practice

[Upgrade 6](https://github.com/AmoakoBarnie/KwizBox/pull/112) is live in v61 at [KwizBox](https://kwizbox-gh.fly.dev/). The production snapshot contained 9,310 active rows, including 3,752 reviewed questions available for practice. All 60 recordings and 120 English questions passed live verification. See the [review records](docs/05-testing/UPGRADE_6_REVIEW.json) and [release checks](docs/05-testing/TEST_RESULTS.md).

## 2026-12-28 | JHS diagram practice

The proposed batch adds 18 diagrams to b6540111. Each of the nine JHS class and subject combinations would have three interactive diagrams. The candidate catalogue contains 3,632 questions. Local checks passed. The owner approved publication and deployment. Verify production installation separately.

## 2026-12-28 | Upgrade 5

The branch adds 120 reviewed calculations on top of `225cacc`. The combined catalogue has 3,614 questions across 76 class and subject pairs. See the [review evidence](docs/05-testing/UPGRADE_5_REVIEW.json) and [local verification](docs/05-testing/TEST_RESULTS.md). Production installation and deployment are separate steps.

## 2026-12-27 | Reading Discovery for BS4–BS6

The second English reading extension brings the branch to 60 passages and 180 questions. Each class now has 20 passages with three questions each. The complete branch catalogue holds 3,331 questions. Both 45-question additions have been rehearsed locally and await release.

## 2026-12-27 | Reading extension for BS4–BS6

Prepared 15 English passages and 45 reading questions on top of 0a0110c. Each class gets five passages. The proposed catalogue holds 3,286 questions, including 135 reading items. The previous 3,231 total predates ten French additions. This batch has only been installed in a disposable database.

## 2026-12-27 | Upgrade 4 reading comprehension

Based on `dd98ac5`, the branch catalogue has 3,231 questions, including 90 reading items linked to 30 new passages. See the [review](docs/05-testing/UPGRADE_4_REVIEW.json) and [local test results](docs/05-testing/TEST_RESULTS.md). The branch covers online BS4–BS6 English Free Play. Merge, production installation and live verification remain separate steps.

## 2026-12-27 | JHS practice proposal

Upgrade 3 merged in #97. All 90 of its questions and all 18 diagrams were served by the live app. The separate [JHS proposal](docs/05-testing/JHS_INTERACTIVE_45.json) brings the local catalogue to 3,111. Its 45 new rows passed the local install, scoring and browser checks. GitHub publication, installation and deployment of the JHS batch are pending.

## 2026-12-27 | Matching and diagrams

Upgrade 2 shipped in v56 with 2,976 active reviewed rows. Upgrade 3 brings the branch catalogue to 3,066 with 60 matching items, 30 diagram tasks and 18 original illustrations. See [test results](docs/05-testing/TEST_RESULTS.md). Merge, deployment and production installation are pending.

## 2026-12-27 | Interface icons (v57)

PR #96 shipped as v57. The SVG controls and existing question inventory passed live checks on the same machine and volume.

## 2026-12-27 | Interactive Free Play

Upgrade 1 went live in v53 with 2,886 active reviewed rows. Upgrade 2 adds 90 reviewed items on a feature branch, for 2,976 in the Git catalogue. The [review record](docs/05-testing/UPGRADE_2_REVIEW.json) covers all nine class and subject combinations. A merge, paired deployment and approved production installation remain separate steps.

## 2026-12-27 | Offline library and rewards

PR #94 preserved the 2,886-item catalogue before Upgrade 2. It adds the device library and server rewards behind the existing rollout switches. Production activation and live counts must be verified separately. See [checks](docs/05-testing/TEST_RESULTS.md).

## 2026-12-26 | Free Play pilot

The Upgrade 1 branch includes three new response formats and 60 reviewed items. The catalogue totals 2,886. Live availability requires a paired Rust and frontend release and a separate approved batch installation. See [review evidence](docs/05-testing/UPGRADE_1_REVIEW.json).

## 2026-12-26 | My Learning

The [learning area](docs/APP_DOCUMENTATION.md#my-learning) adds seven features to the Rust and web client on top of Perfect Run. Local checks cover the [private API](docs/02-architecture/API_DOCUMENTATION.md#personal-learning) and a reviewed-mode browser session. GitHub checks, production rollout and Android release are separate steps.

## 2026-12-26 | Perfect Run and revision on the feature branch

Free Play now offers a 12/12 goal, a fresh attempt with the same filters and a separate revision score. The results screen works again and hides revision after reload. See the [player guide](docs/APP_DOCUMENTATION.md#perfect-run-and-revision) and [local results](docs/05-testing/TEST_RESULTS.md). Production rollout remains separate.

## 2026-12-26 | Source and release status

At `a4f6d86`, main includes adaptive Free Play and scheduled Daily rotation. The [reviewed catalogue](docs/02-architecture/DATABASE_SCHEMA.md#reviewed-content) contains 2,826 questions, including the B6 English batch. The [setup guide](docs/06-deployment/ENVIRONMENT_SETUP.md#local-demo) now exercises that batch on a temporary database.

Production installation, the running image, rotation start date and Android build require separate verification. The documentation update made no runtime or data changes.

## 2026-12-25 | Adaptive practice

Free Play uses recent graded answers to choose related examples and spaced reviews. Offline and online practice now offer explanations and optional recall. See [selection rules](docs/04-development/ADAPTIVE_PRACTICE.md).

## 2026-12-25 | Basic 6 English candidate

12 independently reviewed objective-practice questions, four curriculum topics and ten subtopics. The compiled candidate contains 2,826 rows and 73 full named class–subject pools, pending protected CI, add-only installation, and live verification. Existing rows are unchanged. Daily activation for this batch is no earlier than 2026-12-27 UTC; recheck against actual deployment date.

## 2026-12-25 | Four play modes

Home and Play share one four-mode menu. Free Play and Daily Challenge open the appropriate quiz settings. Offline Practice owns pack downloads and device-local play. Live Duel opens the existing room flow.

## 2026-12-25 | Duel subject picker

The guest preview now loads the same public list as the host. The dropdown
and expandable list share one selection. Room creation in the UI still
requires sign-in. Verify the web release separately after CI.

## 2026-12-24 | Live duel chat

The Rust service and web UI support [two-player chat](docs/07-project-history/decisions/ADR-012-duel-chat.md)
as soon as a challenge is created. The Android client also needs its
transport policy updated for the chat endpoint.

> Snapshot of where the project is. Updated at the end of every working session.
> Last updated 2026-12-24.

## 2026-12-24 | Live Duel subject availability

Candidate change: the host menu reads eligible named subjects from the
same active learner question view used by room creation. No question
or scoring policy change. Release remains gated on protected CI.

## 2026-12-24 | Class selection

Signup and guest play offer BS4–BS9 and SHS 1–SHS 3. The 3D preview
follows the selected school level. The server already accepts the nine
stored codes. See the [release notes](docs/06-deployment/RELEASE_2026-12-24_CLASSES.md).

## 2026-12-24 | Duel results

The same leaderboard appears on the results screen and in the room.
A saved code opens the board after play closes. The live server still
grades submissions and supplies all rows. See the
[release notes](docs/06-deployment/RELEASE_2026-12-24_DUEL_RESULTS.md).

## 2026-12-23 | Web live duels

The homepage, Play and quiz picker now open the existing challenge room.
Hosts sign in and share a six-character code. Guests can join directly.
See the [release notes](docs/06-deployment/RELEASE_2026-12-23_LIVE_DUEL.md)
for the Fly rollout and rollback procedure.

## 2026-12-18 | Homepage introduction

[PR #63](https://github.com/AmoakoBarnie/KwizBox/pull/63) merged at [`237307d0`](https://github.com/AmoakoBarnie/KwizBox/commit/237307d0c296240469177cdbc3b2e8d08293bdeb) and is [live on Fly](docs/06-deployment/RELEASE_2026-12-18_HOME_COPY.md).
The homepage describes the quiz range from Primary 4 to SHS 3 and
highlights 16 subjects, daily challenges and offline practice.

## 2026-12-18 — Waving arm from shoulder to fingertips

[PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) merged at [`702d1220`](https://github.com/AmoakoBarnie/KwizBox/commit/702d1220afede88a4cda9d8c179fbcecb09331ea) and is [live on Fly](docs/06-deployment/RELEASE_2026-12-18_WAVING_ARM.md).
All four walkers use a rounded elbow during the wave. The younger
girl's sleeve now opens onto a single arm. Her waving hand follows the
color and proportions of her original grip. A physical iPhone check is open.

## 2026-12-17 — Mobile wave and landing screen

[PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) merged at [`fceb8741`](https://github.com/AmoakoBarnie/KwizBox/commit/fceb87417de1ae290f4e6b677a556809c963ee4f). The [live update](docs/06-deployment/RELEASE_2026-12-17_PHONE_WAVE.md) addresses the
original phone recording. Chromium and WebKit passed the mobile checks.
A physical iPhone check of the revised build is still open.

## 2026-12-17 — Matching the waving hand to the original grip

[PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) merged at `fbd189f6`. The [live frontend](docs/06-deployment/RELEASE_2026-12-17_WAVE_FINISH.md) preserves
the backend and questions running on Fly at deployment. Mobile browser
emulation passed. Physical iPhone review is still open.

## 2026-12-17 — Waving hand proportions

[PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30) merged at `31767008` and is [live on Fly](docs/06-deployment/RELEASE_2026-12-17_HAND_SHAPE.md).
The four homepage walkers use the revised hand and keep each model's skin
texture. Both mobile browser engines passed. Physical iPhone review is open.

## 2026-12-17 — Interactive 3D mascots on Fly

[PR #29](https://github.com/AmoakoBarnie/KwizBox/pull/29) merged at `cd43c72a` and is [live on Fly](docs/06-deployment/RELEASE_2026-12-17_INTERACTIVE.md).
Both school pairs respond to taps, follow the pointer, breathe and exchange
nods at turns. The preceding live frontend matched main at `d83e1c7e`,
including offline startup. The Rust backend and question data were preserved.
All 11 pull request jobs passed. Physical iPhone 11 verification remains open.

## 2026-12-16 — Matching hands on Fly

[PR #19](https://github.com/AmoakoBarnie/KwizBox/pull/19) merged at
`7b22d129`. The younger girl's greeting uses her bag hand's skin
texture and rounded proportions. Each digit now has three moving joints.
The [live build](docs/06-deployment/RELEASE_2026-12-16_FINGERS.md) uses `067e32b6` on the previous production
baseline. The question-bank and offline startup releases remain separate.
A physical iPhone 11 check is still open.

## 2026-12-16 — Question-bank review

The [review](docs/05-testing/QUESTION_BANK_REVIEW.md) covers all 5,439
questions returned by the nine public practice classes. A disposable SQLite
rehearsal revised 1,423 and made 663 inactive. Production remains unchanged.
The review of individual facts, grade placement and separate SHS class codes
is still open.

The Rust Fly build selects only the 2,006 entries in the reviewed catalogue.
Deployment and live pack verification are pending.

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
All 11 CI jobs passed. Physical iPhone review remains open.

## 2026-12-16 — 3D knee and turn corrections on Fly

[PR #11](https://github.com/AmoakoBarnie/KwizBox/pull/11) merged at
`5f29e44e`. The preceding build used `238e06b4`.
The [deployment record](docs/06-deployment/RELEASE_2026-12-16_KNEE_FIT.md) lists
the running image and rollback digest. The Machine still reports release
label 14 after an image-only update. Check the digest before deploying.
The separate offline startup work on main remains outside this build.
The public site passed 21 checks and the 414 × 896 touch simulation.
A fresh physical phone recording is still needed for BUG-067 and BUG-068.

## 2026-12-14 — Knee shape under the uniform (BUG-068)

The v14 phone recording showed a second issue during straight steps.
[PR #11](https://github.com/AmoakoBarnie/KwizBox/pull/11) now also adjusts
the two female meshes around the knee. The revised walk passed the
414 × 896 browser check. A physical phone check of this revision is open.

## 2026-12-14 — Turn alignment (BUG-067)

The proposed rig steers the knee and rotates the thigh and shin with
each shoe. Automated tests cover both turns on all four models. Browser
emulation passed at 320, 390 and 412 px. Phone review is open. Fly v14
served the previous rig until December 16.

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

## Current BUG-035 candidate — 2026-12-13

The owner requested secure offline cold-start against current main, in an
isolated working copy, with explicit approval before push or deployment. The
candidate is on `fix/bug-035-secure-offline-start`, originally based on main
`291453e016211f51b23cf7406915592e87cc322a` (PR #5 is merged). After reviewing the
local package, the owner approved commit, push and draft PR creation. The exact
reviewed tree was published as commit
`544ac4c994108abefca31a3a0a9b9d9e0a6349c8` in
[draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6).
Tested implementation/test head `2c4cc78883cc92b8d4113aceea3bd35f09288146`
passed **all 11 jobs**, including the required aggregate, in
[run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870).
The documentation follow-up head `9528557f7ed751dffd096e3e2010f1d137399e01`
also passed **all 11 jobs** in
[run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528),
including offline browser **9/9** and auth races **7/7**. That is the latest
verified pre-reconciliation head. Main subsequently advanced to
`b003e811f8cee49d753ba04bb1823c9a25a7b99b`, recording the separately completed
v11 release below. This branch is integrating that documentation-only history;
**the reconciled candidate requires a fresh complete CI run**. BUG-035 remains
unmerged and undeployed; production v11 does not include its offline shell.
The earlier no-pack failure and migration failure remain in TEST_RESULTS.
The corrected migration protocol verifies connected activation/readiness before
a full second shutdown/offline restart. The earlier immediate waiting-to-offline
failure's precise cause remains unproven and is outside the ready-state guarantee.
**Merging or deploying BUG-035 is not authorized.** The passes above apply to
their exact heads, not the current reconciliation candidate.

- Implemented a versioned public shell with final-byte SHA-256 integrity,
  secure registration, non-disruptive waiting updates, scoped migration/eviction
  repair, exact Rust static responses and preserved CSP.
- Kept cookies/server identity, official attempts/scoring and downloaded
  practice separate. Offline identity never comes from cached account data;
  reconnect revalidates. Saved practice remains device-only with no score sync.
- Local evidence: production build, **42 Node tests**, **67 targeted Rust tests**,
  **9 image-verifier tests**, generated-build HTTP verification, syntax/format
  and diff checks passed. The generated-build HTTP check used disposable data;
  it was not a Docker test.
- Verified pre-reconciliation runs: **173 Rust tests**, Rust format/Clippy, existing real Rust
  browser **4/4**, frontend **42 Node**, both existing mocked browser suites
  **7/7 each**, auth-race **7/7**, verifier **9/9**, and the actual image's
  **7 verification groups** passed on the tested head.
- The new offline browser suite passed **9/9**, including true process restart,
  eviction repair, auth/API/scoring boundaries, no-pack recovery and legacy
  migration after ready-state verification. The latest tested image is
  `sha256:3e2f18053403d5e3e6eb04873ee61b7e11313fb103ed6299245b0c511ce14aee`,
  artifact `16677349540` from run `49119053528`. CI success is not release
  authorization, and the reconciliation still needs CI.
- Chromium/Docker remain unavailable locally; hosted evidence is separate from
  those earlier limits. Physical Android/iOS acceptance remains outstanding.

Use the [implementation/handoff guide](docs/05-testing/BUG_035_OFFLINE_IMPLEMENTATION.md),
[ADR-010](docs/07-project-history/decisions/ADR-010-secure-offline-cold-start.md)
and [executed evidence](docs/05-testing/TEST_RESULTS.md). Publication approval
has been used for the draft PR; **wait for separate explicit owner approval
before merging or deploying BUG-035.**

## Current production release — 2026-12-13: v11

The owner's **“Update live”** instruction authorized deploying current merged
main. [PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) is merged as
`291453e016211f51b23cf7406915592e87cc322a`; all **11 jobs** passed for this exact
main commit in [run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652).
The verified CI image is now **Fly release v11**. The deploy CLI exited 0 and
health was passing at **13:53:58.857 UTC**. The existing Machine
`867653ce026d28` and volume `vol_vp20l98md2w9mqw4` remain in use.

The serving Linux/amd64 manifest is
`sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92`,
the independently verified child of tested OCI index
`sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637`.
The new production-facing changes are frontend dependency, router and build
security maintenance. Both Rust executable bytes, the schema and question
content are unchanged from v10. Python auth/dependency and duel-cleanup fixes
remain retained parity/CI code, rather than a newly deployed Python backend.

A fresh production backup was taken before rollout:
`/data/kwizbox-predeploy-20261213T135107Z-291453e0-166f2faf.db`,
**3,104,768 bytes**, SHA-256
`48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`.
Local restoration preserved all **14 application tables and 54 schema objects**;
integrity and foreign-key checks passed. These counts include the attempt table
already installed by v10; no new migration is expected for v11.

**Post-deployment data preservation passed before the new browser QA.** The
new snapshot `/data/kwizbox-postdeploy-20261213T135433Z-291453e0-d780f4af.db`
is byte-identical to the pre-deployment backup: 3,104,768 bytes and the same
SHA-256 above. Every row, storage type and multiplicity in all 14 tables matched;
all 54 schema objects were unchanged, with zero additions, changes or omissions.
This includes all 7,890 question rows and three pre-existing quiz attempts.
Integrity and foreign-key checks passed, and inspection left both inputs
unchanged. This comparison precedes deliberate browser QA and does not imply
that later legitimate user/test writes are frozen.

**15/15 public HTTP checks passed at 13:54:34.819427 UTC:** health/readiness,
five SPA routes, four emitted bundles matched against image bytes, exact
recovery-script/CSP compatibility, security/cache/MIME headers, and both public
leaderboards under `/quiz` and `/api/quiz` at `limit=3`. Each player endpoint
returned two schema-valid rows; school endpoints returned valid empty arrays,
so nonempty school rows were not exercised. The checker sent no credentials or cookies, followed no redirects, and
retained no player identities or response bodies.

**Scoped live browser acceptance also passed on v11.** One new clearly named
QA guest completed B4 → Mathematics → Algebraic Expressions → General: all
nine available questions, **9/9 correct, 297 points and best answer streak 9**.
The breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297. Answer feedback and
progression succeeded; the observed first selected answer's timer remained
at six seconds, and the next question reset to zero.

The share dialog showed the same score/streak and Close worked. Summary reload
retained the result. “Create account & continue” reached signup with the
guest-score notice; Back preserved the same guest and no registered account
was created. “My Progress” navigated to Profile, which showed 297 total points,
nine questions and nine correct answers with a usable explicit 2D fallback.
Profile's Back returned home; logout succeeded, and a settled reload retained
Play as Guest with no signed-in logout control.

The data snapshots above were captured before this intentional guest and quiz
activity. One new QA guest and its result remain; do not delete newer writes
to reproduce the earlier snapshot hashes. This check did not test registered
signup/login, physical Android/iOS hardware or deliberate production fault
injection. V10's earlier journey remains separately attributed to v10. Complete
v11 evidence: [release record](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).

BUG-035 remains separate: the draft offline-startup PR #6 is not part of this
image. Mascot application code is unchanged. BUG-057/058 wording follow-ups,
physical Android/iOS acceptance and question-bank content synchronization remain
open or separate work. Keep the existing frontend/backend pairing and preserve
newer production writes if any rollback is needed.

## CI and security implementation history — 2026-12-13

The owner asked to apply the earlier CI package to the repository.
[PR #5](https://github.com/AmoakoBarnie/KwizBox/pull/5) implemented it from
`0cbcef288d784fcad2044809e3719dbeeeee8c22` on
`fix/rust-ci-hardening-2026-12-13`, preserving the already-merged PR #4 repairs.
The workflow adds strict shared-contract checks, full Python regressions,
Rust/npm/Python advisory scans, workflow validation and `kwizbox-ci-required`
while retaining the existing browser, Rust and actual-image gates/artifacts.
Node smoke cookie handling and process cleanup are repaired, and all mutating
smoke requests are restricted to disposable loopback services.

Dependency repairs replace Python jose with PyJWT, update the patched
FastAPI/Starlette/multipart and router/build packages, move builds to Node 24,
and retain the Capacitor 6 native project using explicitly tested CLI dependency
adapters. The unused PWA build dependency is removed; BUG-035 remains open.
No production bank or new seed is added. Current implementation and limitations:
[CI guide](docs/05-testing/RUST_CI_IMPLEMENTATION.md),
[ADR-009](docs/07-project-history/decisions/ADR-009-rust-ci-security-gates.md),
[executed results](docs/05-testing/TEST_RESULTS.md).

The full local Rust run passed 169 tests with no failures or ignored tests;
Python, frontend helpers, differential and both auth smoke targets also passed.
The first hosted run validated the browser journeys and actual Docker image,
and all three dependency scans reported zero findings. It also caught shell
warnings that local Actionlint alone did not detect because ShellCheck was
absent. Those statements are corrected, ShellCheck is now explicitly required,
and SHA-pinned Actions use their native Node 24 runtime. The final exact-main
run now passed all 11 jobs, as linked above; the failed initial lint run is
preserved in the evidence log rather than counted as a successful pipeline.

The next hosted run exposed an intermittent Python duel disconnect race:
AnyIO cancellation could interrupt awaited departure notifications and leave a
surviving test socket waiting indefinitely. BUG-062 adds deadline-bounded,
shielded final notifications and propagates cancellation after cleanup. The
Python CI step now prints individual test names and a 30-second thread dump,
with a 120-second process deadline and a 10-second forced-exit grace period.
Deterministic cancellation and stalled-peer regressions join the original suite.

The earlier CI implementation session performed no production database
operation or rollout. The subsequent authorized release above deployed its
merged exact-main artifact as v11. The separately completed v10 release from
`8fe10643` and its backup/acceptance evidence are preserved below as history.

## Earlier gameplay release — 2026-12-13: v10 baseline

The owner requested the next repair batch. [PR #4](https://github.com/AmoakoBarnie/KwizBox/pull/4),
branch `fix/gameplay-audit-2026-12-13`, now contains application repairs for
BUG-036–051 and the Rust BUG-026 regression, building on BUG-028–034. The branch
also addresses four defects found during implementation (BUG-052–055): mobile
share-dialog overflow, the challenge request body, missing public leaderboard
routes, and the access-token default's minute/second conversion. **Merged into
main as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`; now deployed in v10.**

The owner subsequently instructed **“Apply to the live site. No mistakes”**,
authorizing the coordinated release. GitHub CI for repair commit
`eb14a762caceacff85edfa7efd11da12b5673007` passed all four jobs in
[run 49103506047](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49103506047).
Release review found BUG-056: the Rust Dockerfile copied an absent, unused seed
file, preventing a clean checkout from building. The image now omits that copy,
pins Rust 1.100.1, builds with the lockfile and includes the database maintenance
helper. All five jobs passed on `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` in
[run 49104432143](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49104432143),
including the real container's migration, frontend/CSP, replay, backup/restore
and restart checks. Account selection was subsequently resolved: the correct
Fly account can access `kwizbox-gh`, and its existing v9 image, single Machine
and mounted volume were recorded. Fly's remote BuildKit connection returned
HTTP 502, so CI now exports the successfully verified image with its source,
identity metadata and checksums for delivery through GitHub → workspace → Fly.

That image delivery is now complete. All five jobs passed for release source
`8fe1064302f3d73d38a2dc3660382afed07776da` in
[run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581).
The exported archive's checksums and referenced content digests were verified;
its runtime configuration and all nine uncompressed layer digests match CI's
Docker inspection. The original OCI index was uploaded to
`registry.fly.io/kwizbox-gh`; its remote index, runtime
manifest and config bytes match the verified source image. The exact immutable
references, completed evidence and acceptance scope are in the
[release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

**Production release v10 is complete.** Normal existing Fly CLI and Machines
API access became available after the earlier workspace network-policy block;
no override, proxy or bypass was used. The production backup and local restore
rehearsal passed before deployment. The deploy command exited 0, Fly recorded
v10 as complete, and the health check was passing at **12:14:18 UTC on
December 13**. The same Machine `867653ce026d28` and volume
`vol_vp20l98md2w9mqw4` remain in use.

Fly resolved the verified OCI index to its Linux/amd64 runtime manifest,
`sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`.
That is the verified child of the tested and uploaded index, not a different
build. Both installed Rust executable hashes match the image. The real
pre-deployment backup was 3,051,520 bytes; restoration preserved all 13 legacy
tables' rows and schema. A 3,072,000-byte post-deployment snapshot then confirmed
all legacy rows and all 49 existing schema objects unchanged, with exactly five
reviewed schema objects added for `quiz_attempts` and its indexes. Integrity and
foreign-key checks passed; no SQLx migration ledger appeared and the comparison
left both input snapshots unchanged. This comparison precedes the live browser
acceptance activity and does not imply that later user writes are frozen.

All **15 public GET checks passed at 12:16:21 UTC**: health/readiness, five SPA
routes, the four emitted app JS/CSS bundles against the image bytes, exact
recovery-script/CSP compatibility, security/MIME/cache headers, and player/school
leaderboards including both `/api` aliases with `limit=3`. The sampled player
boards returned two rows and school boards returned an empty array; both are
valid. The live browser journey below is separate from this passed GET count.

**Scoped live guest acceptance passed on the public site.** One clearly named
QA guest completed B4 → Mathematics → Algebraic Expressions → General, using
all nine available questions. Answer checks and progression succeeded, and
selecting an answer froze the timer. Summary showed **297 points, 9/9 correct
and a best answer streak of 9**; the displayed breakdown was
`20 + 22 + 25 + 30 + (5 × 40) = 297`.

The share dialog displayed 297 points and the nine-answer streak, and Close
worked. Reloading Summary retained the same result. “Create account & continue”
opened the registration form with its separate-progress notice; Back returned
to the same guest without creating a registered account. Profile showed 297
total points, nine questions and nine correct answers, and remained usable with
an explicit 3D-unavailable/2D-fallback notice. Logout through the homepage was
confirmed; after reload and the page settled, Play as Guest was present and
Log out was absent.

One QA guest and its result remain; guests are excluded from registered public
leaderboards. This live check did **not** create a registered account, test
registered signup/login, inject a lost response in production, or exercise
physical mobile hardware. The production data-preservation comparison above
preceded this deliberate guest activity.

The repair makes WebGL optional, restores direct page URLs, implements real
cookie logout, repairs Profile/signup/badges/progress/share flows, and applies
active/revoked auth checks consistently. Normal quiz packs issue immutable,
owner-bound attempts; a transaction saves each result once and exact retries
return the stored response. Challenge answer sets must be complete and unique.
Daily selection ignores browser history. Static files stay within the document
root, and fallback responses receive security headers and a valid recovery
script/CSP hash.

Validation includes Node helper tests, isolated browser journeys, real Rust HTTP
integration tests, and a built-frontend/Rust/SQLite browser journey. The latter
commits a quiz, deliberately loses its response, retries the same request, and
checks one credit, refreshed UI progress, an official challenge result and real
cookie logout. CI now includes the Rust runtime and browser gates in addition
to the existing Python smoke and secret scan. Final executed counts and CI
state are in [TEST_RESULTS.md](docs/05-testing/TEST_RESULTS.md).

**Release considerations:** keep the deployed frontend/backend paired on future
updates and rollback; an already open older app must fully reload and start a
new quiz. The additive SQLite migration preserved the rows in the verified
pre/post snapshots. New ordinary attempts expire for first use
after 24 hours; completed exact retries remain available. No automatic attempt
retention purge is introduced. Friend challenges still grade current question
keys, and historical pre-cutover packs do not gain immutable snapshots.
[ADR-007](docs/07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
documents the boundaries and paired rollback.

**New P3 wording follow-ups, separate from the deployed repair batch:**

- **BUG-057:** the [quiz chooser](frontend/src/pages/ChooseQuiz.jsx) footer promises
  12 questions even when a sparse selected topic supplies nine. The live quiz,
  result denominator and 297-point score correctly used the nine supplied questions.
- **BUG-058:** [Settings](frontend/src/pages/Settings.jsx) prefixes a B4 primary-class
  guest with “JHS B4”. This is display copy; the stored class and selected quiz
  remain B4.

These are copy issues observed during live acceptance, not data or scoring
failures. No application change or additional release for them is included in
this completed v10 deployment.

**Release pending:** BUG-035 is now source/CI verified in draft PR #6, while
the deployed v11 web app retains the cold-start limitation. The documentation
reconciliation with latest main requires fresh branch CI. Physical
Android/iOS acceptance and a whole-bank content review remain separate,
uncompleted work. The original audit
remains as historical evidence; use the [bug tracker](docs/05-testing/BUG_TRACKER.md)
for current per-item state. Older Python-era status below is historical where
it conflicts with the December 11 Rust cutover.

## Historical development status (2026-11-14, with the December 11 cutover note)

**KwizBox is live at <https://kwizbox-gh.fly.dev>.** The owner explicitly
requested a Fly.io deployment on 2026-11-14, superseding the earlier M2
hosting deferral. The app runs as a single Fly Machine in Johannesburg (`jnb`)
with a 1 GB persistent volume at `/data` (SQLite). The image is a multi-stage
Docker build: Vite builds the frontend same-origin, Python 3.12 runs FastAPI on
port 8080, and an entrypoint installs the sanitized questions-only seed only
when the volume database is absent. All secrets are Fly secrets, not
`fly.toml`.

**Rust backend production cutover (2026-12-11):** production is on the Rust
(Axum/SQLx) image (`fly-rust.toml`, `/data` SQLite volume), latest release v9
(Rust v5 image). The image ships `nacca_manifest.json` + `CURRICULUM_MANIFEST_PATH`
(fixing `/curriculum/manifest` returning `{"subjects":[]}`), serves the SPA/media
statics, and passes live smoke: `/health` 200, manifest 140,138/13, user
register/login/pack/submit (graded) and admin token/settings/dashboard/export/audit
200. The v3 image incident (manifest empty) was rolled back to Python v4 and
fixed in v5. `backend/` (FastAPI) is retained for parity/differential tests and
rollback; the Python v4 image is the rollback target.

All owner-approved engagement upgrades are implemented, tested and pushed to
`main`:

| Group | What shipped | Commit |
|---|---|---|
| A | Friend-challenge flow repaired end to end (join = deterministic pack, full challenge Quiz, server-authoritative submit, refresh recovery) | `dfb915b` |
| B | XP levels, weekly leagues, streak calendar, lifetime best streak, Schools leaderboard | `175bbb0`, `92c9fa0` |
| — | Full E2E pass + same-origin dev cookie auth + Playwright fix | `289d31b` |
| — | BUG-013 Profile hook-order crash | `1cc6599` |
| C | 3D mascot clip playback fixed, 3D/2D + gender pickers, 1080×1350 PNG share card | `3a3e087` |
| D | Live duel WebSocket room (display-only), lobby + in-quiz rival strip, BUG-016 challenge-creation fix | `e80a951` |
| — | Restore `models/` + `scripts/`; BUG-017 hardcoded admin password removed | `db1da79`, `98b69b9` |
| E | Offline practice: `POST /quiz/offline-pack`, saved device pack, local grading, practice-only Summary | (offline-practice commit) |

Verification at `e80a951`: backend pytest **7/7**, duel browser e2e **13/13**,
engagement **18/18**, mascot/share **18/18**, routes **13/13**, register
**15/15**, production build OK (`npm run build`). Evidence is append-only in
`docs/05-testing/TEST_RESULTS.md`; bugs BUG-009/012/013/014/015/016 are resolved.

Post-offline full regression (2026-11-13): **11/11 suites green** — backend
**8/8**, offline unit **4/4**, build OK, routes **13/13**, offline e2e
**19/19**, register **15/15**, guest **5/5**, engagement **18/18**, mascot/share
**18/18**, duel **13/13**, full API **37/37**.

**Next:** M3 (Android APK) when the owner approves. The public backend URL is
now `https://kwizbox-gh.fly.dev`; `frontend/.env.production` is intentionally
empty (same-origin web build), so the Capacitor build needs an explicit
`VITE_API_URL=https://kwizbox-gh.fly.dev`. M1 (Postgres) stays rejected — the
app runs on SQLite. M2 is now **done** (Fly.io).

## Current phase

**Initialization COMPLETE. PR #2 merged & pushed. CI green. Sensitive history
PURGED. Credentials RESET. Production DEPLOYED (Fly.io; latest v11, 2026-12-13).** The
owner approved the initialization, PR #2 merge + push, BUG-007 history purge,
credential resets, and host-platform teardown. M1 (Postgres) remains rejected
(2026-11-10/11) — the app stays on SQLite. M2 (hosting) was previously
deferred/rejected and was **reopened by the owner's explicit Fly.io request on
2026-11-14**; the deployment is live. Release scope APPROVED: public web +
Android (Capacitor) + Play Store; M3–M5 continue. **No new work should start
without the owner's go-ahead.**
The owner approved the initialization (2026-11-10), the PR #2 merge + push,
the BUG-007 history purge ("remove password from public" — executed),
the credential resets (JWT rotated, admin passwords reset after confirming
"unchanged"), and the host-platform teardown ("delete the host platforms
not working" — stale Fly app destroyed, 76 platform files removed, Pages /
flyio branches deleted). M1 remains deferred. **No new work should start
without the owner's go-ahead.**

## Content QA — 2026-12-11

Working bank `backend/trivia.db` corrected and re-verified:

- **111 rows changed** across 112 patch entries (row 34 was restored to its
  original `2/8` distractor after a false duplicate flag).
- **85 rows / 92 slots**: removed `(alt N)` generator artifacts, replacing each
  duplicate of the keyed answer with a plausible wrong distractor.
- **6 math content rows**: 449/242 answer keys corrected; 305/36945173
  explanations rebuilt; 234/281 duplicate-option distractors replaced.
- **9 math relevels**: 419→B9, 429→B7, 431→B9, 440→S2, 463→S1, 464→S3,
  468→S3, 469→S2, 422→S1.
- **5 science content rows**: 413 ramp→inclined plane, 201 placeholder replaced,
  447/451/671 converted to true_false with two options.
- **6 science relevels**: 292→B9, 417→B9, 433→B8, 470/471/472→S3.
- Final counts: **7,922 rows / 7,858 active** (MCQ 7,761 / image 80 /
  true-false 17); B9 633, S1 810, S2 362, S3 418.
- Dedupe: 43 same-class content groups → 64 retired rows deactivated
  (earliest id kept; 32 probe fixtures untouched). Production seed rebuilt to
  **7,826** active questions (7,858 − 32 probes), with inactive/probe filtering
  added to `scripts/build_production_seed.py`.
- Verification: all 112 patch entries applied (111 effective changes), 0
  duplicate options, 0 semantic alt duplicates, backend pytest **19/19**, API
  smoke confirms the three True/False rows pack as two-option questions, and
  active-only recomputation finds **0 same-class content duplicates**.
- Duplicate report (pre-dedupe read-only): 157 groups / 929 rows / 772 excess,
  mostly cross-class; 48 same-class groups; no genuine key conflicts.
  Same-class content duplicates are now retired; cross-class duplicates remain
  by design.
- Note: `backend/trivia.db` is gitignored; these fixes are in the working bank,
  not committed. Local seed rebuilt to 7,826; production deploy still pending.

## Repository state (verified 2026-11-10)

- **Location:** `/media/stephen/FILES/My Projects/KwizBox` (authoritative working copy)
- **Remote:** `github.com/AmoakoBarnie/KwizBox` — local `main` **in sync** with
  `origin/main` (fast-forward pushes only since the purge). **History rewritten
  2026-11-10** (BUG-007 purge,
  owner-approved force-push): every pre-purge commit has a new SHA (map kept
  locally at `.git/filter-repo/commit-map`); safety bundle off-repo
  (`KwizBox-pre-purge-20261110.bundle`, md5-verified). Working tree: no pending
  tracked changes (untracked scratch: `frontend/debug-*.mjs`,
  `INITIALIZATION_REPORT.md`, root `.env.example`).
- **CI: green.** The gitleaks full-history scan now scans the clean,
  post-purge history (the sensitive blobs are unreachable).
- **Fly Deploy workflow (GitHub Actions): still absent** — deployment is manual
  (`flyctl deploy`) and no `FLY_API_TOKEN` is stored in GitHub. The old stale
  app `kwizbox-still-bush-3080` remains destroyed and must not be reused.
- **New production deployment (2026-11-14):** app `kwizbox-gh`, URL
  <https://kwizbox-gh.fly.dev>, region `jnb`, Machine `867653ce026d28`,
  volume `kwizbox_data` (1 GB). Config: `Dockerfile`, `fly.toml`,
  `.dockerignore`, `deploy/entrypoint.sh`; sanitized seed generated by
  `scripts/build_production_seed.py`. Runtime secrets live in Fly only.
- `frontend/.env.production` is now `VITE_API_URL=` (same-origin). The old Fly
  URL is gone from the production bundle.
- PR #2: **closed as Merged on GitHub** (merge commit recognized).
- `backend/trivia.db`: **7,922 rows / 7,858 active** (64 retired duplicates;
  7,710 + 180 from PR #2, plus 32 later added), gitignored, untouched by the
  purge. Pre-import backup md5-verified.
- **JWT_SECRET rotated** in the live `backend/.env` (old value was public in
  a committed tarball since ~2026-10-08).
- **Admin passwords RESET** (all 4 accounts; live hashes had been identical
  to the leak). New password in
  `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`; pre-reset
  backup md5-recorded.

## Milestones

| ID | Milestone | Status |
|---|---|---|
| M0 | Project initialization & governance | ✅ Done & **approved** 2026-11-10 |
| M0.5 | PR #2 merge + question import | ✅ Done 2026-11-10 (merged, imported, pushed; CI green) |
| M0.7 | BUG-007 purge (sensitive history removal) | ✅ **Executed 2026-11-10** — 5 paths purged from all branches; JWT rotated; GitHub residue cleanup pending (owner) |
| M1 | SQLite → Postgres (Supabase) migration | ❌ **Rejected by owner** (confirmed 2026-11-11) — removed from scope; no migration planned |
| M2 | Backend deployment (hosting) | ✅ **Done 2026-11-14** — live at <https://kwizbox-gh.fly.dev> (Fly Machines, `jnb`, SQLite volume). The 2026-11-11 deferral was superseded by the owner's explicit request. |
| M3 | Android APK rebuild against public backend | Not started — target `https://kwizbox-gh.fly.dev`; owner approval required |
| M4 | Play Store submission | Not started; needs $25 developer account + identity verification |
| M5 | Post-launch stabilization & feature work | Not started |

## Completed this session (2026-11-10)

1. ✅ Discovery audit; identified `~/Desktop/KwizBoz Andriod` as the
   authoritative superset; migrated repo (history + branches) to
   `/media/stephen/FILES/My Projects/KwizBox`; gitignored essentials copied
   and md5-verified; NTFS mitigations applied.
2. ✅ Governance/documentation system established (commit `70bbd75`):
   AGENTS/STATUS/HANDOFF/CHANGELOG/CONTRIBUTING + `docs/01`–`07` tree +
   ADR-001…005 + traceability matrix.
3. ✅ **Initialization report approved by owner** (five decisions recorded).
4. ✅ **PR #2 QA**: 180/180 structurally valid (answer letters ↔ indices, 4
   distinct options, explanations, B4–B9 × Math/Science/Computing × 60);
   0 intra-batch duplicates; **0 of 180 already in the live DB**; 12-question
   sample content review passed.
5. ✅ **PR #2 merged** locally as `40e155d` (clean 'ort' merge, no conflicts).
6. ✅ **180 questions imported into the live DB**: 7,710 → **7,890** via new
   `scripts/import_pr2_180.py` (idempotent, normalized-text duplicate guard);
   pre-import backup taken + md5 recorded; post-import spot-check passed.
7. ✅ **BUG-007 privacy cleanup planned** (plan only, per owner): Option C —
   full history purge via `git-filter-repo` + credential rotation, documented
   in `docs/02-architecture/SECURITY_ARCHITECTURE.md`; execution deferred until
   push authorization + explicit approval. Prevention in place: `.gitignore`
   excludes `backend/trivia.db.bak_*`.
8. ✅ All documentation synchronized to the new reality (7,890 questions,
   PR #2 merge, BUG-007 plan, evidence log, changelog, project log).
9. ✅ **Pushed to GitHub** (owner-authorized): 9 commits fast-forward
   `9077758..e0366a9`; no secrets/DB files in the pushed set (verified
   pre-push); PR #2 auto-marked Merged on GitHub.
10. ✅ **Diagnosed and fixed the first-ever CI failures** (both latent
    workflow bugs, not PR #2 regressions): gitleaks download URL used a
    nonexistent `linux_amd64` asset (→ `linux_x64`); smoke job lacked
    `ADMIN_PASSWORD` so `seed_super_admin()` exited the backend at startup
    (→ throwaway value added). Also upgraded the secret-scan checkout to
    `fetch-depth: 0` — the default shallow clone would have scanned only the
    latest commit. Local full-history gitleaks scan first confirmed the
    pushed history is clean (52 commits, 0 leaks).
11. ✅ **Gated Fly Deploy to manual-only** (`workflow_dispatch`) per the
    owner's hosting deferral; verified pushes no longer trigger it.
12. ✅ **BUG-007 purge EXECUTED** (owner: "remove password from public"):
    pre-flight scan found 5 sensitive paths (not just the 1 documented —
    including a 50 MB tarball holding the **live JWT secret**, invisible to
    gitleaks as a compressed binary); safety bundle taken; all 6 branches
    rewritten with `git-filter-repo`; force-pushed; verified 0 commits touch
    any purged path (locally and via the GitHub API); **live `JWT_SECRET`
    rotated** (old value public since ~2026-10-08).
13. ✅ **Fly Deploy workflow deleted** (owner: "delete the deployment not
    working") — it never worked and hosting is deferred (deployment configs
    were kept at this point; removed later in item 15).
14. ✅ **Admin passwords RESET** (owner confirmed "unchanged" → all 4 were
    compromised): verified all 4 live admin hashes were identical to the
    leaked initial-commit DB (and `mod1`/`qm1` also matched the Aug backup),
    backed up the DB first (md5 recorded), reset all 4 accounts with bcrypt
    4.0.1 (the pinned version, rounds 12), verified with `bcrypt.checkpw`;
    credentials stored off-repo at
    `/media/stephen/FILES/KwizBox-admin-credentials-20261110.txt`.
15. ✅ **Host platforms torn down** (owner: "delete the host platforms not
    working"): discovered the Fly app `kwizbox-still-bush-3080` was **still
    live** (deployed 2026-11-04, running pre-relocation code with the leaked
    JWT secret — actively exploitable until now) and **destroyed it** via
    flyctl (URL verified dead); removed 76 host-platform files from the repo
    (fly.toml, both Dockerfiles, .dockerignore, railway.toml, .htaccess,
    dead InfinityFree `_backup/php-backend/`, Vercel configs, stale env
    backups); deleted the remote `gh-pages` (stale Pages site) and
    `flyio-new-files` branches (local copies retained); synced all docs.
16. ✅ **Owner decisions recorded (2026-11-10, confirmed 2026-11-11)**:
    **M1 (Postgres migration) REJECTED**, **M2 (hosting) REJECTED** — both
    removed from scope. **Release scope APPROVED**: public web app + Android
    (Capacitor) + Play Store; M3–M5 continue.
17. ✅ **Dev environment rebuilt** (second working session, 2026-11-10):
    `backend/venv` + `frontend/node_modules` regenerated; CORS opened for the
    Vite dev ports (5173/5174); `e2e-guest.mjs` stale-locator bug fixed.
    Guest-form submit bug investigated; flow verified working via debug scripts
    (`[POST /auth/guest] -> 200` + nav to `/play`). No app code defect found.

## Completed this session (2026-11-11) — docs sync + E2E verification

1. ✅ **E2E test suite run**: route-smoke 13/13 ✅, auth-smoke 28/28 ✅
   full-e2e 37/37 ✅ (auth, quiz, admin, challenge, security).
2. ✅ **Core E2E tests pass**: offlinePractice.test.js, all route tests,
   auth tests, quiz tests all passing.
3. ✅ **Playwright UI tests**: guest/register tests time out on Playwright
   version (browser `chromium_headless_shell-1254` not installed — only
   `chromium_headless_shell-1243` and `-1248` exist). This is a test-harness
   limitation, not an app defect. Verified via debug scripts that the guest
   flow works.
4. ✅ **Docs updated**: AGENTS.md (removed deleted-file references),
   README.md (question count 7,890; corrected stale facts), PROJECT_STATUS.md
   (2026-11-11 update), SYSTEM_ARCHITECTURE.md (M1/M2 removed),
   TECHNOLOGY_STACK.md (M1/M2 removed), TEST_STRATEGY.md (removed M1 test
   env), docs/README.md (updated to point to current docs).
5. ✅ **GitHub sync**: remote `origin` confirmed (git@github.com:AmoakoBarnie/
   KwizBox.git); working tree changes committed and pushed (see COMMITS).
6. ✅ **Cleanup verified**: backend/venv, frontend/node_modules, models/,
   scripts/, _backup/, promo_10s/, promo_6s/, debug scripts all removed.
   App code (backend/src/, frontend/src/, docs/) intact and verified.
7. ✅ **Five memory layers confirmed**: project identity (README/AGENTS/
   PROJECT_STATUS), technical (docs/02-architecture), decision history
   (docs/07-project-history + decisions/), development history
   (CHANGELOG.md), session continuity (SESSION_HANDOFF.md).

## Outstanding tasks (all gated on owner decisions)

- [ ] **M3 start** — Android APK rebuild against the public backend
      `https://kwizbox-gh.fly.dev` (Capacitor). Owner approval required for
      Capacitor rebuild + local APK build.
- [ ] **M4 start** — Play Store submission ($25 developer account + identity
       verification).
- [ ] **M5 start** — Post-launch stabilization & feature work.
- [ ] **Decide stale-copy handling** (~6 legacy copies; archival recommended).
- [ ] **Optional cleanups** (owner-approved): debug scripts + INITIALIZATION_
       REPORT.md + root .env.example (untracked scratch).

- [ ] **Send the GitHub Support request** (owner approved this; only the owner
      can submit) — paste-ready draft at
      `/media/stephen/FILES/GitHub-support-request-20261110.md`; submit at
      https://support.github.com/request. It asks GitHub to drop
      `refs/pull/1/head` (which still pins the old lineage, keeping the DB
      backup + tarball downloadable at old SHAs) and garbage-collect the
      unreachable commits. The rotated JWT + reset admin passwords already
      defang the leaks; remaining residue is bcrypt hashes without contact
      PII. After sending, verify residue is gone (checks in TEST_RESULTS).
- [ ] **M3 start** — Android APK rebuild against the public backend (Capacitor). Owner approval required for Capacitor rebuild + local APK build.
- [ ] **M4 start** — Play Store submission ($25 developer account + identity verification).
- [ ] **M5 start** — Post-launch stabilization & feature work.
- [ ] Decide stale-copy handling (~6 legacy copies; nothing touched). Note: the frozen `~/Desktop/KwizBoz Andriod` copy contains the PRE-PURGE history — keep private, never republish.
- [ ] App-level tests of the 180 imported questions — none run yet (a dev
      environment now exists — built 2026-11-10 — so this is runnable; only
      DB-level verification done so far). Includes resolving the guest-form
      submit bug under investigation since 2026-11-10.
- [ ] (Optional, cosmetic) GitHub repo description is stale — owner can update.

## Known bugs / issues (see `docs/05-testing/BUG_TRACKER.md`)

- **BUG-007: RESOLVED 2026-11-10** — sensitive history purged (5 paths, all
  branches force-pushed), JWT secret rotated, **all 4 admin passwords reset**
  (live hashes had been identical to the leak). Remaining follow-up: GitHub
  residue cleanup (owner sends the drafted support request).
- **BUG-024/025/026: RESOLVED 2026-11-14** during the Fly deployment — per-user
  rate limits behind the Fly proxy (`FlyClientIPMiddleware`), curriculum
  manifest path made container-relative, and production CSP/cache-busting
  tightened. See `docs/05-testing/BUG_TRACKER.md`.
- Password reset flow retired as a documented dead-end (P0-3, commit `de496c2`);
  `security_question` columns remain in the schema.
- `bcrypt` must stay pinned at 4.0.1 (passlib incompatibility).
- No KVM: emulator TCG only; Android 14 WebView crashes (use Android 11 AVD).
- Legacy stale copies of the project exist on this machine (see PROJECT_DISCOVERY).

## Technical blockers

- **Current — 2026-12-13:** the v11 deployment and scoped acceptance are
  complete: health, real backup/restore, complete data/schema preservation,
  15/15 public HTTP checks and the live nine-question guest navigation/
  sharing/Profile/logout journey passed. See the
  [v11 release record](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).
  The earlier verified v10 outcome is preserved in its separate record.
- **Earlier December 13 checkpoint, now resolved:** the workspace had blocked
  `https://api.machines.dev:443` after authentication was established. At that
  checkpoint only image delivery was complete; production backup and rollout
  had not happened. The subsequent normal access and completed release above
  supersede that state.

**Historical 2026-11-14 entry (superseded for this release):**

- **None.** M2 hosting is deployed on Fly.io with SQLite; M1 (Postgres)
  remains rejected, so there is no Supabase connection-string blocker. The app
  runs on a single Machine with a persistent volume.

## Pending decisions (owner)

1. GitHub residue cleanup: send the drafted support request (recommended)
   vs delete-and-recreate the repo vs accept the residue (JWT rotated; only
   bcrypt hashes without contact PII remain downloadable at old SHAs).
2. Stale-copy handling (~6 legacy copies; archival recommended).
3. M3 — Android APK rebuild (Capacitor): target the new public backend
   `https://kwizbox-gh.fly.dev` (`VITE_API_URL` must be set explicitly for the
   native build) before building.
4. M4 — Play Store submission: approve and confirm $25 developer account
   + identity verification.
5. Production test accounts: the deployment verification created a small
   number of test users/guests. Approve deleting them (with an md5-verified
   backup) if a pristine public launch is wanted.

## Next recommended actions

1. Owner sends the GitHub Support request — paste-ready message at
   `/media/stephen/FILES/GitHub-support-request-20261110.md` (submit at
   https://support.github.com/request); old SHAs in
   `/media/stephen/FILES/KwizBox-prepurge-info-20261110.txt`.
2. Owner picks today's work (e.g. the unresolved guest-form submit bug from
   2026-11-10, or M3 planning).
3. Owner approves M3: Android APK rebuild via Capacitor (update
   `frontend/android`, set `VITE_API_URL=https://kwizbox-gh.fly.dev`), build
   APK, test on device.
4. Owner approves M4: Play Store submission — $25 developer account, identity
   verification, app listing + APK upload.
5. Owner approves M5: post-launch stabilization & feature work.

## 24 December 2026 · Reviewed practice topics

The combined catalogue has 2,814 items across 72 populated class and subject pairs. All 72 have at least 12 items before filtering. Production inventory and installation must be verified separately. See docs/05-testing/PRACTICE_TOPICS_20261224.md for scope and release checks.

## 24 December 2026 · Daily compatibility correction
Prepared correction to merged PR73 before deployment: original Daily selectors retained, opt-in practice taxonomy, corrected PE and Core Maths placement, 37 additions gated until Dec 26 UTC. Existing 2,777 live; corrected build, protected CI and live verification remain pending.
