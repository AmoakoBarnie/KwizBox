# KwizBox project log

> Append-only record of what was asked, decided and shipped. Newest entries at
> the bottom. Git history and `CHANGELOG.md` hold the detailed diff.

## 2026-11-14 — Fly.io production launch

- The owner requested deployment on Fly.io.
- Decision: use **Fly Machines** (not Sprites), a single Machine with a 1 GB
  persistent volume, SQLite (no Postgres migration), and a sanitized
  questions-only seed. All secrets via `fly secrets`; none in `fly.toml`/Git.
- Created app `kwizbox-gh` in the project account, region `jnb`, volume `kwizbox_data`.
- Added Dockerfile, fly.toml, .dockerignore, deploy/entrypoint.sh and
  scripts/build_production_seed.py; fixed BUG-024 (Fly client IP), BUG-025
  (manifest path) and BUG-026 (cache-busting + CSP hash).
- Deployed and verified publicly: health/admin/policies/manifest, routes
  13/13, guest 5/5, security smoke 30/30, full API 37/37, register UI 15/15,
  duel 13/13. Machine restart preserved the volume.
- Live URL: <https://kwizbox-gh.fly.dev>.
- Open: 26 test users created by verification need owner-approved cleanup
  (md5-verified backup first); M3 Capacitor APK can now target the public URL.

## 2026-12-13 — gameplay repairs and additional audit

- Owner requested live gameplay/bug discovery, then online fixes and documentation, then “Ok check for other bugs”.
- Earlier repair commit `a44a89aa1eccc784c5dd7aa0594ab7523e7a68c7` is on `fix/gameplay-audit-2026-12-13` in draft PR #4. BUG-028–034 have source changes; BUG-035 remains open. Main was not merged or deployed.
- Second-pass live browser observed a homepage React error when WebGL creation failed, reproduced once on reload, and direct `/quiz` / `/admin` JSON 404s.
- Recorded BUG-036–051 as open and reopened BUG-026 for the Rust recovery-script regression. Source-only and isolated evidence is labeled separately from live observations; production path exploitation and response-header verification remain untested.
- Ran prior repair Node helper/offline tests: 7 passed, 0 failed. Confirmed existing GitHub CI run 49100148040: frontend build, Python smoke and gitleaks passed. Gameplay browser and Rust integration acceptance remain open.
- Updated audit report, bug tracker, append-only test evidence, changelog, project status, session handoff and architecture notices. Created dated brain.md because the referenced file was absent at the reviewed commit; no old memory was reconstructed.
- This follow-up changes documentation only. No application repair, merge, deployment, production account creation, score submission, database write or security exploitation occurred.

## 2026-12-13 — next repair batch

- Owner instruction: “Next”, continuing the online bug repairs and shared-document updates.
- Worked from the exact audit branch snapshot in an isolated source tree; installed the repository-pinned Rust toolchain and exact npm dependencies. No production database or account was used.
- Implemented the second audit's BUG-036–051 and reopened Rust BUG-026. Added BUG-052–055 for further defects reproduced/found during implementation: mobile share layout, challenge request body, public leaderboard routes, and token-duration units.
- Chose server-issued immutable normal quiz attempts and atomic stored-response replay. Added migration/cleanup/maintenance support and ADR-007 rather than relying on the previous latest-active-session lookup.
- Executed frontend helper/browser and Rust route tests. Added a built-app/Rust/temporary-SQLite browser test that deliberately discards an already-committed response, then checks one credit and successful replay, progress, challenge submission and actual cookie logout. Final commands/counts and CI links are in TEST_RESULTS.
- Fixed verification defects exposed by the expanded gates: two fixed-date admin fixtures and an unrealistically short auth fixture timeout. Historical oracle files were kept; no regression test was skipped to obtain a pass.
- Updated README, bug tracker, audit resolution notice, API/schema/security/environment references, changelog, status, handoff and technical memory. Added Rust/browser CI while preserving Python smoke and gitleaks.
- Work remains on draft PR #4. No merge, deployment, production score submission, content-bank edit, secret rotation or live security probe. BUG-035, device acceptance and release validation remain separate follow-up work.

## 2026-12-13 — authorized live release preparation

- Owner instruction: **“Apply to the live site. No mistakes”**, authorizing merge and live deployment of the repair batch. This supersedes the earlier review-only release state.
- Verified repair head `eb14a762caceacff85edfa7efd11da12b5673007` and all four successful jobs in GitHub Actions run 49103506047. No regression gate was bypassed.
- Found BUG-056 during release review: the production Rust Dockerfile referenced an absent seed file, although Rust never reads that seed. Removed the COPY; the deployment must retain and verify the existing production volume.
- Pinned Rust 1.100.1, added locked release builds for both runtime and maintenance helper, excluded local Rust target output from the Docker context and added a separate isolated production-image CI job.
- Fly.io had no authenticated CLI or connected integration in this environment. The owner selected Google sign-in; completion is pending. No permanent credential is requested in chat or recorded in the repository.
- At this entry, PR #4 is still unmerged and production is unchanged. Final image CI, actual production backup/restore rehearsal, merge, deployment and live verification remain to be recorded as they occur.

## 2026-12-13 — verified repair merge; hosting access unresolved

- All five jobs passed on `0ce4cf24ef45331ad5b3a90362a9cc3c1fd30786` in CI run 49104432143. The production container was built from a clean checkout and its migration, actual assets/CSP, quiz retry, backup/restore and restart behavior executed successfully.
- Verified the PR still had the tested head and unchanged `ae0c9aa` base; marked it ready and merged PR #4 as `6e0817920f2b367bcde05e7a15cf7a4f5a589564`. User deployment authorization was already explicit.
- Freshly built the maintenance helper and rehearsed legacy backup and restoration on synthetic data. Corrected an earlier documentation assumption: all three maintenance operations support the valid legacy schema without adding attempts. The startup migration is separate.
- Fly sign-in completed, but the authenticated account could not access `kwizbox-gh` and its dashboard listed a different app. Requested the correct account selection; did not change a similarly named app or alter billing.
- Updated the source/CI/production distinction in project status, README, handoff, bug tracker and release runbook. Production backup, deploy and live acceptance remain unfinished because target-app access is unresolved. No production change is represented as complete.

## 2026-12-13 — deployment access resolved; CI artifact delivery

- Correct account authentication resolved target-app access. Captured the actual v9 image, single Machine and existing volume; verified machine ABI and nonempty database over Fly's HTTPS management API. The app's service/resource/environment configuration matches `fly-rust.toml`.
- Native Fly build-only transport failed at an HTTP/2 upgrade with HTTP 502. Added a verified-image artifact export to the existing GitHub image job. All five gates remain required; no production credential is uploaded to GitHub.
- The export includes only the built image, source SHA, Docker inspect, tested engine ID and checksums, retained for three days. The deployment workspace will validate runtime content and push only to the existing app's Fly registry repository.
- At this record, production backup, rollout and public-site acceptance are still pending. The currently serving app has not been replaced.

## 2026-12-13 — verified image in Fly registry; execution access blocked

- All five jobs passed for artifact source `8fe1064302f3d73d38a2dc3660382afed07776da` in run 49106315581. Downloaded the tested image artifact and verified its ZIP checksum, source, internal checksums, complete blob inventory, raw runtime config and decompressed layer identities.
- Uploaded the exact tested OCI index to `registry.fly.io/kwizbox-gh`. Immutable read-back of the index, Linux/amd64 manifest and raw config matched the archive. Candidate index digest: `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`.
- The temporary maintenance-helper transfer reached 85 confirmed chunks out of 104 before workspace policy blocked `https://api.machines.dev:443`. The helper was not assembled or executed. No new production database backup, migration, repair rollout or live acceptance occurred.
- Correct Fly authentication and target-app access had already been verified; another sign-in or deployment approval is not required. The blocking issue is the authorized execution path. A plugin search did not return a relevant Fly.io integration. No network-policy bypass was attempted.
- Recorded the precise release identity, captured v9 baseline, backup/restore prerequisites, prepared deployment command and paired rollback image in `docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md`. Updated current status and append-only test evidence so maintainers can distinguish merged fixes, tested artifacts and unfinished production work.

## 2026-12-13 — apply the CI implementation and repair dependency findings

- Owner clarified: “I mean use what you write to fix everything.” Retrieved the delivered package, cloned current GitHub source and reconciled it against main `0cbcef288d784fcad2044809e3719dbeeeee8c22` on `fix/rust-ci-hardening-2026-12-13`.
- Preserved the already-merged gameplay/attempt repairs, current Rust/browser gates and actual-image export. Added differential, full Python regressions, three ecosystem audits, Actionlint and an always-run aggregate; pinned actions/scanner artifacts and moved build tooling to Node24.
- Implemented cookie parsing/diagnostic/loopback fixes, strict populated differential contracts and robust disposable process cleanup. Expanded image verification with admin/auth/media/security/fresh-schema tests without introducing production seed or data access.
- Repaired published dependency findings with compatible patched Python/frontend packages, PyJWT, scoped tested Capacitor CLI adapters and removal of the unused PWA dependency. No Android native-source migration, production content change or service-worker feature was introduced.
- Independent review checked the workflow and shared-contract harness. Actual Python/Rust HTTP/token/scoring, native image-verifier assertions, failure-path tests and advisory scans were executed; detailed commands and final broader validation are recorded in TEST_RESULTS.
- Updated the CI guide, ADR-009, dependency register, bug tracker, project status/handoff and release-verification instructions. Historical test evidence and prior release checkpoint remain intact.
- Production deployment remains separate and blocked by the recorded Fly Machines API execution policy. No production backup, rollout, question synchronization or policy workaround was attempted.

## 2026-12-13 — published CI repair and hosted validation

- Published the locally tested Git tree as PR #5, head `6ba7885fe91f86f0622f9462565ba357133d7e1e`; verified uploaded and local tree identities match. GitHub performs the full browser/container checks unavailable in this workspace.
- First run 49109102549 passed frontend browser journeys, Python regressions/smoke, the repaired differential, all ecosystem audits, secret scanning and actual production-image verification/export. It failed hosted ShellCheck, so it is not a passing pipeline.
- Corrected empty-variable and export/command-substitution warnings without suppressions. Made ShellCheck presence mandatory and upgraded the four full-SHA-pinned actions to verified native Node 24 versions; the application build runtime was already Node 24.
- Appended actual evidence and updated status/handoff. Final acceptance requires all checks on the follow-up candidate. The prior production release checkpoint remains unchanged; no Fly access or production data operation was attempted.


## 2026-12-13 — live v10 deployment and documentation completion

- Owner continued: “Since everything is on @GitHub just update the deployed app on flyn.io”, referring to the existing Fly.io app `kwizbox-gh`. Deployment and documentation authorization remained valid; no further sign-in or approval was requested.
- Normal existing CLI and Machines HTTPS API access resumed after the earlier blocked checkpoint. No network override, proxy, tunnel or bypass was used. Completed and hash-verified a fresh bounded helper transfer; the earlier incomplete transfer was not executed.
- Verified the actual production database read-only, made a consistent SQLite backup and rehearsed restoration into a separate local file. Original backup bytes were retained privately and unchanged.
- Deployed the already-tested immutable OCI index from source `8fe10643` using `fly-rust.toml` to the existing Machine and volume. CLI exited 0; Fly release v10 completed with passing health. The serving Linux/amd64 child manifest is `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`, linked to the verified index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`. No rebuild or optional Depot service was used.
- Compared a fresh post-deployment snapshot before browser QA: all rows in the 13 legacy tables and all 49 existing schema objects were unchanged; only the five reviewed attempt-table/index objects were added. Integrity/foreign-key checks passed. Both installed Rust binary hashes matched the verified image.
- All 15 public HTTP acceptance checks passed. A live QA guest completed nine questions for 297 points and 9/9 correct; Summary reload, share/Close, guest-signup navigation, Profile/2D fallback and logout through reload passed. One QA guest and its result remain; no registered account was created.
- Updated the current release record, runbook, bug tracker, test evidence, changelog, README, status, handoff and process memory. Earlier blocked/pending log entries remain historical. BUG-035 remains open; minor wording follow-ups BUG-057/058 were documented separately. Physical-device acceptance and question-bank content synchronization were not performed.
- Complete recovery and bounded acceptance evidence: `docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md`. Preserve newer production writes if any future rollback is needed; the retained snapshot is not permission to overwrite later user data.

## 2026-12-13 — preserve the concurrent v10 release record

- Main advanced to `a3b854267dd51b0c4f79944f0e3ad287829a8845` while PR #5 ran. That documentation-only commit records the separately completed v10 deployment from `8fe10643`, real backup/data preservation and public acceptance. It supersedes the blocked-release status visible when this CI session started.
- Merged the new main history into the CI branch, preserving the complete release checkpoint and both append-only evidence streams. Corrected current status text and kept the new CI/dependency candidate distinct from v10. No production operation was performed during this CI reconciliation.
- Preserved the release's BUG-057/058 UI wording entries and assigned the CI findings BUG-059/060/061 to remove duplicate IDs. The full pipeline must validate the reconciled head before merge; production source and application code on the incoming main commit were unchanged.

## 2026-12-13 — fix the Python cancellation race exposed by the new gate

- Run 49109939735 passed nine independent jobs, including the corrected hosted lint, all dependency audits, full Rust/browser checks and actual image verification. Python pytest stalled; its earlier run had completed in 2.05 seconds. No full-pipeline pass or merge was claimed.
- A bounded local probe reproduced a cancelled duel departure broadcast and a surviving socket blocked waiting for it. Added two deterministic regression cases; both failed against old code and both passed after the fix. The complete suite passed 21/21 in 2.83 seconds using the exact new CI timeout/diagnostic invocation.
- BUG-062 shields only final left/presence notifications with a one-second deadline after synchronous room removal, and preserves cancellation propagation. Declared already-resolved AnyIO 4.16.0 directly. Independent review found no blocker.
- Added verbose pytest names, a 30-second faulthandler dump and a 120-second process deadline with 10-second kill grace. No test was skipped, retried or weakened to obtain success. The updated candidate still requires every GitHub job before merge; production remains the separately recorded v10 release.

## 2026-12-13 — implement BUG-035 in an isolated current-main checkout

- Owner requested secure offline cold-start, inspection of the bug tracker/Vite/React/Rust static paths, regression coverage, and explicit approval before push/deploy; provide a downloadable coding-agent guide/patch where execution is unavailable.
- Verified main `291453e016211f51b23cf7406915592e87cc322a`, created independent local branch `fix/bug-035-secure-offline-start`, and preserved the existing checkout. Rechecked remote main without changing it.
- Implemented exact public-shell generation/integrity, scoped worker registration/migration/eviction recovery, unmodified Rust static serving, preserved CSP, anonymous saved-practice entry, reconnect/stale-response guards and mixed offline/challenge isolation. No dependency, database, seed or official scoring source change.
- Added semantic worker/client, Rust HTTP/security, real auth-race and true browser-process cold-start regression coverage plus CI/image-gate checks. Local build, 42 Node, 67 targeted Rust and 9 verifier tests pass; generated bytes verified over actual local Rust HTTP with fixture data unchanged.
- Chromium executable is absent and ordinary Playwright installation returned HTTP 403; no browser assertion ran. Docker/container/hosted CI gates are unrun. Do not mark BUG-035 accepted or deployed from local unit/HTTP evidence.
- Updated ADR-010, relevant technical/user policy documentation, bug status, test evidence and handoff. Prepared a downloadable guide and full patch for review. No commit, push, PR, merge, external message, production action or deployment occurred. Await explicit owner approval for further remote work.

## 2026-12-13 — publish the reviewed BUG-035 candidate with approval

- The owner subsequently approved commit, push and draft PR creation. Published
  the exact reviewed tree `21c1d92c1d37c51436c1e799db3c2f1164d8eb8c` as commit
  `544ac4c994108abefca31a3a0a9b9d9e0a6349c8` on
  `fix/bug-035-secure-offline-start` in
  [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6).
- [CI run 49116756969](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49116756969)
  was initially queued. Hosted/browser/container outcomes remain pending at
  this publication checkpoint; the earlier local test and environment-block
  evidence is preserved and is not a hosted pass.
- Updated current status and handoff to distinguish approved publication from
  release authority. No merge, deployment or production data operation was
  performed; merge and deployment still require explicit owner approval.

## 2026-12-13 — first BUG-035 CI failure and focused follow-up

- Run `49116756969` tested merge `15fb1c3b5bd411912722c1645d0f404575c5d160`,
  with the same reviewed tree as head `544ac4c`. Nine independent jobs passed;
  the Rust job and aggregate failed on the new offline suite's no-pack Back to
  selection route (`/play` instead of `/choose-quiz`). Legacy migration was not reached.
- Recorded the actual hosted Rust 173, frontend/auth/browser, core offline
  restart and actual-image successes separately from that failure in TEST_RESULTS.
  Exported image artifact `16676419620` is not release approval.
- The focused follow-up sends offline recovery directly to the chooser while
  preserving online `/play` and the existing regression assertion. Local build,
  generated-precache integrity and diff checks passed; a complete hosted rerun
  is required. No merge, deployment or production data operation was performed.

## 2026-12-13 — second BUG-035 CI failure and migration acceptance correction

- [Run 49117484183](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49117484183)
  tested head `3a61b2b6378cc9b10744d0142d9a4b7649173add` through merge
  `081867d21569530c559496f8d340947a249c281a`. Nine other jobs passed; the Rust
  offline-browser step and required aggregate failed. Rust 173, frontend helpers
  42, auth-race 7/7 and existing real Rust browser 4/4 passed.
- The no-pack route fix passed unchanged coverage. Legacy migration then failed
  on its first offline navigation with `net::ERR_FAILED`; no full offline-suite
  pass is claimed. The test had only checked the new worker was installed and
  waiting, without active-version/readiness checks or failure-state inventory.
  The exact runtime cause remains unproven.
- Correct the migration acceptance protocol to follow existing connected-reopen
  guidance, verify the new active version, complete precache/readiness and scoped
  cleanup, then fully close the browser again before strict offline navigation.
  Add diagnostics; runtime code is unchanged for this follow-up. Another full
  CI run is required. Merge/deployment remain unauthorized and production v10
  remains unchanged; previous failure and local-limitation records are preserved.

## 2026-12-13 — BUG-035 complete CI acceptance; release remains pending

- [Run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870)
  passed all 11 jobs, including the required aggregate, on implementation/test
  head `2c4cc78883cc92b8d4113aceea3bd35f09288146`, tree
  `1b5226dc10b4346e2c35298eff90740052d03bd8`, test merge
  `438eb94ed788fb615b7a8b8090b9fb3f661b26d5`.
- Rust 173/0 ignored, existing real browser 4/4, new offline browser 9/9,
  Node 42, auth-race 7/7, both existing mocked browser suites 7/7, verifier
  9/9 and the actual image's seven groups passed, alongside all security,
  dependency, differential, smoke and workflow gates.
- Legacy migration now verifies connected activation and complete readiness,
  then passes a second full browser shutdown/offline restart while preserving
  saved practice and unrelated storage/registrations. The earlier immediate
  waiting-to-offline failure's cause remains unproven, outside the ready-state
  guarantee; both failed-run histories remain intact.
- Tested image `sha256:e89804854ef156ce497ae828fa23e196454efd9efc10ad0a253feffd3bb5cdfb`
  is [artifact 16677543484](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870/artifacts/16677543484).
  Current documentation records this tested head rather than claiming the
  following documentation commit was tested. BUG-035 is source/CI verified
  in draft PR #6, with merge/release pending. Physical Android/iOS acceptance
  is unrun; no merge/deploy authorization or production operation, v10 unchanged.

## 2026-12-13 — authorized main update deployed as v11

- Owner instruction: “Update live”. Selected merged main `291453e0`, preserving the independently completed v10 release and leaving draft offline PR #6 separate.
- Restored temporary deployment tooling from checksum-verified official releases and reused the already-authorized Fly account session. No new sign-in question, billing change or network-policy bypass was required.
- All 11 exact-main CI jobs passed in run 49111491652. Downloaded and independently verified the exported tested image, pushed its unchanged OCI index to the app's existing Fly registry and verified immutable index/platform/config read-back.
- Captured the actual v10 baseline, created a fresh consistent production backup and verified local restoration before rollout. Deployed the exact index through `fly-rust.toml` to the existing Machine and volume; CLI exited 0 and Fly v11 completed with passing health.
- Before browser QA, fresh pre/post snapshots were byte-identical and all rows in 14 tables plus all 54 schema objects were unchanged. Integrity and foreign-key checks passed. No question content or schema synchronization occurred.
- All 15 public HTTP checks passed. A new QA guest completed a nine-question quiz for 297 points, 9/9 correct and best answer streak 9; sharing, result reload, signup-form navigation, Profile/2D fallback and logout through reload passed. One guest/result remains; no registered account was created.
- Updated current status, handoff, changelog, bug/CI/dependency documentation and append-only evidence. The v10 record remains historical; the current record is `docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md`. Offline, new 3D behavior, Android publication and question-bank synchronization remain separate work.

## 2026-12-13 — reconcile BUG-035 draft with the separately deployed v11 record

- Final draft head `9528557f7ed751dffd096e3e2010f1d137399e01` passed all 11
  jobs in [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528),
  test merge `d508aa7a22f3f546512e6bff316c7d2b3bdc9b0f`. Offline browser
  9/9, auth races 7/7 and Rust 173 passed. The verified image is
  `sha256:3e2f18053403d5e3e6eb04873ee61b7e11313fb103ed6299245b0c511ce14aee`,
  [artifact 16677349540](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528/artifacts/16677349540).
- Main advanced to documentation-only commit
  `b003e811f8cee49d753ba04bb1823c9a25a7b99b`, recording the independently
  authorized v11 deployment from `291453e0`. Preserve its full production
  backup, restoration, data-preservation and acceptance history alongside all
  BUG-035 local, failed-CI and successful-CI entries. V11 supersedes older
  current-v10 statements; the historical entries are not rewritten.
- Integrating this main update into the draft branch changes documentation
  only; application source, tests and workflow remain unchanged. The new
  combined candidate still needs its own hosted CI result and source identity.
  The preceding pass and image must not be relabeled as that new candidate.
- No BUG-035 merge into main, deployment or production operation was performed
  by this reconciliation. Publication approval remains distinct from merge and
  release authority; explicit owner approval is still required for those steps.

## 2026-12-13 — 3D mascots

The owner requested only 3D mascots and authorized a tested Fly release.
PR #7 uses the original four GLBs, preserves avatar fields and removes the
style preference. Local mobile, animation and failure checks passed. The
branch includes the already merged offline work from PR #6. Production
deployment requires a separate verified release record.

## 2026-12-14 — Foot placement

PR #7 merged as `74171f96` with all eleven PR checks green. The owner
requested a natural walk. The homepage and quiz now share the step clock,
and a dedicated runtime rig handles contact and swing using all four GLBs.
The stationary score card uses the original reaction pose. See ADR-011.

## 2026-12-14 — Deployed the 3D walk

[Fly v12](docs/06-deployment/RELEASE_2026-12-14_3D_WALK.md) completed at
00:17 UTC. It serves the mascot changes on the v11 Rust and frontend baseline
from `ae9b8b4b`. PR #8 merged at `a49410e8` with all eleven checks passing.
The separate PR #6 offline feature is on main and remains outside the live
image. Production health, 21 public checks and the two walking characters
were verified. See the release record for the snapshot and rollback limits.

## 2026-12-14 — Review of all four walking meshes

The maintainer requested a closer look at the legs. Compared front and side
renders, calibrated both legs on each model and added geometric checks
for joint direction, floor contact, shoe overlap and short fabric edges.
The GLBs, reactions, scoring and backend are unchanged.

## 2026-12-14 — Second leg refinement

The maintainer asked for more realistic leg movement. Reviewed fixed-camera
renders, fitted rolling contact to the texture-mapped 3D meshes and
adjusted weight transfer. Scoring, server and exported assets are unchanged.

## 2026-12-14 — Rolling contact deployed

Fly v14 updated the existing Machine at 10:12:10 UTC. Only the frontend
distribution layer changed. PR #10 and the production branch have the
same rig, motion and regression test files. Public checks passed.

## 2026-12-14 — Investigate leg twist and foot drift on phones

The requested physical phone test remains pending. The v14 rig kept
planted feet fixed in simulation but allowed the knees to point away
from the shoes. Adjusted the bend direction and segment rotations on a
review branch. No model exports, server, database or deployment changed.

## 2026-12-14 — Phone review of the female walk

Reviewed an owner-provided v14 recording. Adjusted the skirt and knee
weights for both female meshes on PR #11. The male weights and poses
match the preceding draft. The recording stays private. The update
has been tested locally and has not been deployed.

## 2026-12-16 — Deployed the knee and turn fixes

Verified the registry digest and a fresh Fly volume snapshot. Updated
only the existing Machine image. Health, 21 public checks and the
homepage walk passed. Confirm both fixes on a physical iPhone 11.
See docs/06-deployment/RELEASE_2026-12-16_KNEE_FIT.md.

## 2026-12-16 — 3D greetings and expressions

Merged PR #12 and deployed the mascot changes on the prior knee build.
The first wave crossed the edge on narrow screens and the forearm
rotation changed abruptly on return. Fixed both before deployment.
The release record covers image validation, the snapshot and rollback.
Physical iPhone 11 review is still open.

## 2026-12-16 — Open-palm wave

The maintainer requested a correction to the greeting. PR #13 replaced the
curled hand on the walking copy and added a wrist joint. The release
retained the prior backend and all four original model files. See
[release checks](docs/06-deployment/RELEASE_2026-12-16_WAVE.md).

## 2026-12-16 — Question-bank review

Screened 5,439 active practice questions from B4–B9 and S1–S3. Revised
repository seeds, question generators and the legacy answer fixer. Rehearsed
2,086 proposed edits on temporary SQLite data. The [review record](docs/05-testing/QUESTION_BANK_REVIEW.md)
documents source material, limitations and the remaining editorial work.
The Fly database was unchanged.
Added a reviewed catalogue of 2,006 questions and routed new Fly learner
packs through it. Verified the SQL on the full practice sample.

## 2026-12-16 — Sculpted 3D hand

The maintainer asked for a more realistic hand and confirmation that the work
is on GitHub. PR #17 joins the palm and fingers on the walking copy,
uses individual resting bends and covers the former hand seam. Confirmed
the same four files in the PR and the production source. See the
[release record](docs/06-deployment/RELEASE_2026-12-16_HAND.md).

## 2026-12-16 — Matching hands and joint movement

The owner asked for the original hand style and more freedom in the
wave. PR #19 keeps the original bag grip and gives the waving hand
15 joints with individual timing. The [release](docs/06-deployment/RELEASE_2026-12-16_FINGERS.md) at `067e32b6`
changes only frontend files on the previous live build. Browser checks
passed. A physical iPhone 11 check is outstanding.

## 2026-12-17 — Four homepage mascot upgrades

The owner requested all four interactions. [PR #29](https://github.com/AmoakoBarnie/KwizBox/pull/29) added tap greetings,
local gaze, breathing and paired nods to both 3D school pairs. Tests
verified keyboard and touchscreen interaction in mobile browser emulation
with the quiz walk kept separate. The [Fly release](docs/06-deployment/RELEASE_2026-12-17_INTERACTIVE.md) at `cd43c72a`
preserved the running backend and data. A physical iPhone check remains open.

## 2026-12-17 — Waving hand detail

The owner asked for a closer match to the original hand. [PR #30](https://github.com/AmoakoBarnie/KwizBox/pull/30)
shaped the waving hand against the girl's bag grip and kept all
15 finger joints. See the [release](docs/06-deployment/RELEASE_2026-12-17_HAND_SHAPE.md) and the
[browser and mesh checks](docs/05-testing/TEST_RESULTS.md).

## 2026-12-17 — Matching the waving hand to the original grip

The owner asked for the waving hand to look like the original bag hand
after a side-by-side review. [PR #34](https://github.com/AmoakoBarnie/KwizBox/pull/34) adjusted the skin mapping, shading,
palm, thumb and finger curl. See the [release record](docs/06-deployment/RELEASE_2026-12-17_WAVE_FINISH.md) and
[test log](docs/05-testing/TEST_RESULTS.md). A physical iPhone check is open.

## 2026-12-17 — Mobile wave and landing screen

The owner provided a phone recording and asked for visible mistakes to
be fixed. [PR #60](https://github.com/AmoakoBarnie/KwizBox/pull/60) corrected the compact wave, sleeve and skirt, restored
missing style values and improved mobile readability. See the
[release record](docs/06-deployment/RELEASE_2026-12-17_PHONE_WAVE.md) and [test log](docs/05-testing/TEST_RESULTS.md).
The original recording stayed private. A repeat physical test is open.

## 2026-12-18 — Waving arm from shoulder to fingertips

The owner reported visible joints and asked for the full waving arm to
match the other side. [PR #62](https://github.com/AmoakoBarnie/KwizBox/pull/62) repaired the sleeve, elbow, wrist and fingers
and retained the original grip. See the [release record](docs/06-deployment/RELEASE_2026-12-18_WAVING_ARM.md) and
[test log](docs/05-testing/TEST_RESULTS.md). Physical iPhone review remains open.

## 2026-12-18 | Homepage introduction

The owner approved new wording and three feature labels. [PR #63](https://github.com/AmoakoBarnie/KwizBox/pull/63) shipped
the text, matching metadata and a three-column mobile layout. See the
[release](docs/06-deployment/RELEASE_2026-12-18_HOME_COPY.md) and [tests](docs/05-testing/TEST_RESULTS.md).

## 2026-12-23 | Make live duels accessible on the web

Added a Live duel button to the three main quiz entry points, restored
the challenge after sign-in, and preserved the opponent's finish on
departure. Reused the existing Rust relay and grading endpoints. Verified
a signed-in host and guest in two browsers with isolated scores. The owner
approved publishing the web update after successful tests. See the release
notes in `docs/06-deployment/RELEASE_2026-12-23_LIVE_DUEL.md`.

## 2026-12-24 | Post-duel leaderboard

Fixed the missing room rankings after play. Confirmed both players see
the same winner, including when the guest finishes first. Added recovery
by code and checks for ties, transient errors and reloads.

## 2026-12-24 | SHS signup

Added the requested BS4–BS9 and SHS 1–SHS 3 labels, live model preview
and senior class choices for quiz, duel and leaderboard users. Confirmed
persistence using a local account. No database migration was necessary.

## 24 December 2026 · Reviewed practice topics

Reviewed the Basic 5 language branch and a separate set of 12 questions for five thin pools. Corrected 35 placements on a second pass and retained the eight held drafts. Replayed the archive in memory. These local results do not establish production counts. See docs/05-testing/PRACTICE_TOPICS_20261224.md for scope and release checks.

2026-12-24: Owner chose fix and vet first for the merged 37-question proposal. Local independent correction completed; deployment remains gated on CI and release checks.

## 2026-12-24 — all available subjects in Live Duel

The maintainer asked to add all subjects. Implemented a class-aware read-only menu of available named subjects, keeping the existing exact-subject minimum and grading. Added isolated UI and backend acceptance tests. CI and live verification pending.

## 24 December 2026 · Duel chat

Added a two-player conversation to the room, quiz and results, including
free typing, quick replies, unread indications and a mute control. The
owner selected the typed option. Tested access with separate host,
guest and third-player sessions against a temporary database.

## 2026-12-25 | SHS subjects in Live Duel

Reproduced the missing guest list and added a selectable preview, a full
list alongside the native menu and continuity from quiz setup through
guest sign-in. Added disposable account coverage for both senior sciences
across all three years. No question, scoring, chat or database changes.

## 25 December 2026 · Four play modes

Replaced the repeated duel shortcuts and separate saved practice card with
four buttons on Home and Play. The quiz picker now shows one activity at
a time. Both Daily and Free Play retain their own curriculum and scoring
rules. The existing duel room, chat and leaderboard remain available.

## 2026-12-25 | Basic 6 English candidate

Prepared 12 independently reviewed questions to fill the empty B6 English practice pool. Local 50 tests passed; protected CI, immutable-image rehearsal, backup, and live verification pending. No deployment.


## 2026-12-25 | Learning through questions

The maintainer requested questions that help learners learn as they play. Added immediate explanations, spaced unscored recall and Free Play question selection using existing completed attempts. Kept the signed attempt, scoring and competitive flows intact. The earlier four-mode web menu was checked on Fly and both assets for the Android version 3 test release were verified by public download.

## 2026-12-26 | Documentation refresh

Updated onboarding, player instructions, architecture and release guidance against main at `a4f6d86`. Verified a local B6 English pack with temporary data. See [test results](docs/05-testing/TEST_RESULTS.md). No deployment, production database access or application changes.

## 2026-12-26 | Results and Perfect Run

The maintainer requested both review fixes and four follow-ups. Repaired summary rendering and removed revision on reload. Added retries with the same filters, independent revision accuracy, a 12/12 celebration and separate short-round feedback. Added browser and unit coverage on `arena/f283ad79-kwizbox`.

## 2026-12-26 | My Learning

Added personalised learning to the Rust and React clients on a feature branch based on `400995f`. The new notebook works across sessions alongside the immediate Free Play retry. The tutor selects local hints and displays reviewed explanations. See the [player guide](docs/APP_DOCUMENTATION.md#my-learning) and [test results](docs/05-testing/TEST_RESULTS.md). No production changes.

## 2026-12-26 | Upgrade 1

The maintainer requested a Free Play question engine and 60 new reviewed items. Added typed blanks, choice completions and picture identification with ten original diagrams. Two blind AI reviews checked the keys and curriculum pages. A mixed-fraction problem, two grammar prompts and two diagrams were revised and rechecked. Tested with disposable databases. Publishing the branch leaves production unchanged.

## 2026-12-27 | Interactive Free Play

Following the v53 rollout of #93, the owner requested Upgrade 2 on GitHub. Added exact sets and ordered sequences, 90 curriculum-mapped items, two independent blind AI checks, a local installation rehearsal, learner and admin tests, and ADR 015. Production release remains separate.

## 2026-12-27 | Matching and diagrams

Implemented 90 BS4–BS6 tasks and 18 SVGs for the requested GitHub branch. Two blind AI reviews checked answers, curriculum pages and marker positions. Corrected wording, indicators and artwork and verified the disposable install. Production remains on v56.

## 2026-12-27 | JHS practice proposal

Prepared 45 interactive items and nine diagrams for JHS 1–3. The batch uses the existing Free Play formats. Local tests verified formative feedback and scored attempts, and the 30-day Daily simulation passed. No JHS release was made.

## 2026-12-27 | Reading comprehension

The owner requested Upgrade 4 through GitHub publication. Added online English reading in BS4–BS6 with 30 original texts, 90 questions and review evidence. Two independent AI reviewers solved every question blind and rechecked four revised groups. Verified the installation in disposable SQLite and exercised every item through the Rust API. Production rollout is outside this branch task.

## 2026-12-27 | Reading extension for BS4–BS6

Prepared 45 new questions across 15 English texts for the new reading mode. Verified the answer excerpts, mobile practice and a local installation. The batch awaits review and release.

## 2026-12-27 | Reading Discovery for BS4–BS6

Pushed the first reading extension as 6f80017, then prepared a further 45 questions with 15 new texts. Verified both batches together in disposable databases. The two additions await review and release.

## 2026-12-28 | Mathematical calculations

Requested Upgrade 5 through GitHub publication. Added 40 calculation questions per BS4–BS6 class. Two independent AI reviewers solved all 120 without keys and rechecked seven revisions. Combined with the newer English, French and SHS batches before testing. No production writes.

## 2026-12-28 | Upgrade 6

Implemented and reviewed the requested 60 recordings and 120 English listening items on a feature branch based on #108. Tested locally on disposable data. Release and production installation are separate decisions.

## 2026-12-28 | Upgrade 6 live verification

Merged #112 and deployed v61 on the existing production volume. Installed only the 120 listening questions. Verified all 60 recordings in BS4–BS6 English Free Play.

## 2026-12-28 | Phase 1.1 | Guest progress

Home, Profile and Settings explain where online guest progress is saved, what happens at signup and which results stay on the device. In `frontend`, `VITE_API_URL='' npm run build` passed, `node --test tests/*.test.js` passed 152 tests and `node tests/run-gameplay-browser.mjs` passed 12 gameplay and 18 UI cases using local Chromium 158 via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. In `backend-rust`, `cargo test --locked --test auth --test gameplay_integrity` passed 17 + 16 tests. No live data used.

## 2026-12-28 | Phase 1.2 | Snapshot verification

Added a private, read-only snapshot rehearsal that compares schema, data and SHA-256 and reports aggregate catalogue counts. `python3 -m unittest discover -s scripts/tests` passed 103 tests including eight new recovery tests. In `backend-rust`, `cargo test --locked --test maintenance` passed seven. With a disposable database containing 3,962 reviewed questions and synthetic progress, both the Rust restore and `python3 scripts/verify_restore.py` matched all 25 tables including migration metadata. Integrity passed with zero foreign key violations and unchanged backup SHA-256.

## 2026-12-29 | NaCCA curriculum alignment

Audited all 3,962 reviewed assignments in e714eb3 with the latest layout. Proposed 1,079 changes within the same class and subject, 35 transfers and seven exclusions. Checked release batches separately from the current catalogue and tested the new selection paths in disposable databases. The owner approved merging the reviewed changes. Deployment remains a separate decision.

## 2026-12-29 | Phase 1.3 | Duel chat controls

All players now use nine server-validated quick replies. Families can turn chat off in this browser. Both seats can mute, block across duels or report and block. Staff with user management permission see aggregate reports without transcripts. Migration 0008 stores account pairs and an optional report time. On `74dc41d` plus this patch, `cargo test --locked --test admin_parity --test admin_smoke --test duel_chat --test schema --test auth` passed 43 tests. `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo build --locked` passed. `python3 -m unittest discover -s scripts/tests` passed 111 tests.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

The quiz menu explains unavailable saved classes and subjects, keeps valid links and requires an explicit replacement. All subjects appears only for two or more regular subject pools. Dedicated activities stay selectable. On `acc1fd3` plus this patch, `npm run build` passed. `node --test tests/*.test.js` passed 157 tests. `node tests/run-gameplay-browser.mjs` passed 14 gameplay and 24 UI checks with local fixtures, including 320px stale-link recovery, class changes, empty menus and retry. `cargo test --locked --test curriculum_parity_live` passed four tests against the disposable database.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

The offline picker and download now apply the same classic and low-data filters. Downloads verify required diagrams before replacing a pack. Restore diagrams repairs missing images without changing questions or history. On `f783982` plus this patch, `cargo test --locked --test curriculum_parity_live --test gameplay_integrity` passed 21 tests after adding the required strand to the synthetic B8 fixture. Rust formatting, locked build and Clippy with warnings denied passed. `npm run build`, `node --test tests/*.test.js` (158) and `node tests/run-gameplay-browser.mjs` (38) passed. `node tests/e2e-offline-start.mjs` passed all nine scenarios twice, including invalid image data, eviction, repair and a cold restart using Chromium, Rust and isolated SQLite.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

The chooser shows the available round length, refreshes Daily choices at the server’s UTC boundary and offers Perfect Run only with 12 questions. It counts complete passages, separate recordings and eligible calculations. Short rounds stay playable. Grading is unchanged. On `e59d686` plus this patch, `cargo test --locked --test round_availability --test curriculum_parity_live --test reading --test listening --test calculations --lib` passed 104 tests. The separate `cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture` passed 2,720 draws. Rust formatting, build and Clippy with warnings denied passed.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

The normal Rust suite now checks every reviewed Free Play, Offline and low-data menu choice against the teaching map and pack handlers, plus 1,188 Daily cases around release dates. See the [Phase 1 audit](docs/05-testing/PHASE_1_AUDIT.md). On `49ba74f` plus this patch, `cargo test --locked --lib every_ -- --nocapture` passed five tests including 1,666 standard offline, 1,666 low-data and 1,684 Free Play selections. `cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture` passed 4,224 group/date cases. Rust formatting, all-target Clippy with warnings denied and a locked binary build passed. The Rust and Python restore rehearsal on synthetic progress and 4,781 entries matched all 26 tables. Integrity and checksum passed, with zero foreign-key violations.

## 2026-12-29 | Phase 1 production checks

Compared the public app with the reviewed build after #126 and repeated the restore on a disposable database. [Results and limits](docs/05-testing/PHASE_1_AUDIT.md#public-production-checks) are recorded separately from the local pack tests. No redeploy, content insert, live quiz or database restore was performed on Fly.

## 2026-12-29 | Learner interface preview

Implemented the six-theme learning trail, practice explanations, round review, mission links, quiz setup and related phone improvements for group review. Verified against the updated subject catalogue. No remote branch, pull request or deployment was created for this preview.

## 2026-12-29 | Calculation workspace gestures

Prepared a local fix for the request to keep page scrolling outside the Mathematics drawing pad. Tested the shared component across all six themes and recorded a phone-sized preview for review.

## 2026-12-29 | Phase 2.1 | Two-round coverage

Reviewed the already merged #110 against the current curriculum. Added an API regression for two distinct rounds with exclusions and recorded the baseline. No catalogue or live data changed.

## 2026-12-29 | KwizBox game audio

The maintainer requested sound throughout the game. Added a local title theme, adaptive mode mixes, event cues, accessible controls and regression tests on a feature branch. The shared engine preserves earlier mute preferences and gives listening lessons priority. The only Rust change outside tests is an MP3 media type. See ADR 022 and TEST_RESULTS.md for checks and release limits.

Integrated upstream work through `d4e4e9e`, including the learner Settings redesign and K cube. The header, device preferences and Audio panel subscribe to the same mute choice. The account switch now reads Game audio because it controls both music and effects. Clear local data resets these preferences without touching family restrictions.

The npm audit on #131 flagged the Android build tool’s existing tar dependency. Updated only its scoped override to 8.2.3 and retained Capacitor CLI 6.2.2. The clean install, separate audit, real template extraction, 182 frontend tests and production web build passed locally.

## 2026-12-30 | Quiz book and sharing

After the audio merge in #131, the owner chose the lower-left textbook and asked for the game colours and correct sharing information. Prepared the gold version and two alternative colours for review. The feature branch uses gold across web and Android and separates the public school illustration from the player's result image. No score, reward or account rules changed. No deployment.

## 2026-12-30 | Second-round practice questions

Expanded French in Basic 6 and JHS 2–3, Career Technology in JHS 1–2 and Ghanaian Language in JHS 2–3. The two independent reviews identified the same naming key error. Rechecked the corrected items and tested both batch orders. No existing Arabic assignments or live records were changed.

## 2026-12-29 | Phase 2.2 | Nine-class draft review

Reconciled #66 against #67 by source ordinal, reviewed differing answers and kept the existing curriculum labels and learner IDs. The old draft remains separate from the reconciliation.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

Changed broad SHS 1 practice and checked feedback. Preserved the focused drill pool, slot count, grading and Daily rules. Two independent reviews informed the final rule. Added handler, selector and browser tests.

## 2026-12-31 | SHS diagram practice

Created 24 diagrams across eight subjects, then 24 more across four focus subjects. The same independent reviewer checked all 192 final matches and the curriculum pages without the keys. Replaced an overlapping indicator-selection task with an endpoint error graph and clarified how to solve a capacitor circuit from its text alternative. Preserved the #140 Chemistry additions and Daily gates, #134 review checks and #143 practice fixes. See the [teaching map](docs/05-testing/SHS_SCIENCE_24.md). No production writes.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

Prepared 36 classic and 12 four-marker questions against 811074e. Checked the original SHS diagrams and Chemistry ancestry, placements, independent answers, photographic sources, browser grading and additive installation on disposable data. See [verification](docs/05-testing/SHS_GENERAL_SCIENCE_48.md). No publication, merge or installation was made for this proposal.

## 2026-12-31 | AI Tutor hints

Improved on-device help for reviewed study. Independent review identified a short-answer spoiler and incorrect method matches. Added regression cases for those findings and kept the existing calculation hints, answer review and unscored retry flow.

## 2026-12-31 | Guided tutor practice

Added optional step checks and feedback for reviewed maths lessons, extended equation review and added more specific subject methods. Practice stays local and unscored. See the tutor test notes for verification and limits.

## 2026-12-31 | Public project overview and repository hygiene

Reviewed the public page against the catalogue, current teaching paths and a live guest round. Replaced outdated totals in the project brief. Generalised private installation details in historical entries, including this log, and added publication checks. Historical incident summaries remain available without sensitive identifiers. No production deployment or database changes.
## 2026-12-31 | Phase 1 handoff

Recorded the remaining [release checks](SESSION_HANDOFF.md#phase-1-release-checks) for follow-up after the seven merges. No deployment or production data changes were made.

## 2027-01-01 | Live Duel restart protection

Fixed the restart that let a player reconsider revealed answers. The server locks choices per player and room. Two independent reviews identified shared-browser identity and replacement-guest risks. Added checks at lobby entry, play and scoring. [Verification](docs/05-testing/TEST_RESULTS.md) uses disposable data.

## 2027-01-01 | Legacy tool safety and repository hygiene

Integrated the #153 release checklist, #154 Live Duel notes and #148 safeguards with the redacted records in #152. Isolated legacy readers and writers, replaced automated restarts with read-only checks and tested failure handling with disposable fixtures. No production work or history rewrite.

## 2027-01-01 | Theme previews and avatar editing

Improved the six KwizBox scenes and the mascot editor. Added direct uniform previews, a local light and dark switch, drag turns, optional combined edits and separate saved and trial histories. Kept the server catalogue, prices and 3D models unchanged. See the [test record](docs/05-testing/TEST_RESULTS.md). No deployment.

## 2027-01-02 | Avatar wardrobe and pose previews

Extended My Progress → Avatar using the existing four models, shop and account flow. Added Heritage, a six-slot device wardrobe, pose and scene controls and a reversible reset. Recorded focused [checks](docs/05-testing/TEST_RESULTS.md) and a [device checklist](docs/05-testing/THEME_SHOP.md). No deployment.
