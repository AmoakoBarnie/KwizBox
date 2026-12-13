# KwizBox project log

> Append-only record of what was asked, decided and shipped. Newest entries at
> the bottom. Git history and `CHANGELOG.md` hold the detailed diff.

## 2026-11-14 — Fly.io production launch

- Owner request: “Set me up on Fly.io and launch this project as an app in the
  stephen-amoako organization: https://fly.io/agent-ready.md”.
- Decision: use **Fly Machines** (not Sprites), a single Machine with a 1 GB
  persistent volume, SQLite (no Postgres migration), and a sanitized
  questions-only seed. All secrets via `fly secrets`; none in `fly.toml`/Git.
- Created app `kwizbox-gh` in the owner's Fly personal org (display name
  “Stephen Amoako”), region `jnb`, volume `kwizbox_data`.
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

## 2026-12-13 — M3 Android implementation, local review only

Owner asked for a current-repository M3 rebuild guide after the Rust cutover,
then instructed implementation. Deployment and publication remain excluded.
Checked current main/branches/PRs/releases and Android history; based work on
0cbcef288d784fcad2044809e3719dbeeeee8c22 in feat/m3-android-rebuild, preserving
newer gameplay/auth fixes. Implemented bundled configuration, private native
HTTP/WSS sessions, validated offline media activation, session sequencing,
actual WS origin/identity checks, signing/version gates, a separate debug app,
APK checks and a debug-only CI definition. No remote write or production change.

Commands, source map, architecture comparison, secure signing and device matrix
are in docs/06-deployment/M3_ANDROID_REBUILD.md. Actual executed outcomes and
final APK status are in docs/05-testing/TEST_RESULTS.md. Existing signing key,
prior APK/version evidence, physical-device tests, release R8 testing and deployed
backend/media-CORS acceptance remain required. The CI definition is local and
has not been run on GitHub in this task.


## 2026-12-13 — continue M3 on the newer main without replacing CI/security work

- Recovered the prior local M3 bundle and applied its patch with a three-way
  merge in a separate `feat/m3-android-rebuild-continued` checkout based on
  `291453e016211f51b23cf7406915592e87cc322a`, the merged PR #5 CI/security changes.
- Reconciled current-main and original-M3 documentation streams, preserving the
  complete v10 release record and original test counts/APK checksum as history.
  Current Node 24, Vite 6.4.6, React Router 7.18.7 and Capacitor CLI security
  adapter requirements are part of the continuation instructions.
- Retained release/CI BUG-057–062 and ADR-009; allocated M3 BUG-063–068 and
  ADR-010 to remove collisions. Updated only the M3 references.
- The reconciliation entry does not assert a new build, test pass, signed APK
  or device result. Those need fresh recorded execution on the combined tree.
  No push, deployment, publication or production operation was performed by
  this M3 continuation.

## 2026-12-13 — native public-media path and initial APK identity

- The continuation's read-only real-image check at 13:24 UTC returned valid SVG
  without native-origin CORS. Added a separate anonymous native GET for exact
  approved question-image URLs, with no cookies/auth/caller headers/redirects
  and strict MIME, decoded-size, timeout and concurrency bounds. Browser
  cross-origin fetch retains its CORS requirement; Android image downloads do
  not require a production CORS deployment. Current-base test execution is
  tracked separately from this source/design record.
- The owner confirmed no production APK had ever been distributed. This
  supersedes the earlier unverified existing-release-key assumption: establish
  the first release identity, versionCode 1 / previous 0 / versionName 1.0.0,
  with an encrypted keystore outside Git, durable private backup and separately
  protected password record. Keep certificate/version validation unchanged.
- Updated the guide with initial key creation/backup/signing commands and a
  separate future-update procedure; prior-install upgrade is N/A for this first
  release. Initial signing, emulator and device results remain pending until
  recorded. Private recovery material must not enter the source/APK bundle.
- No publication, deployment or production data operation is authorized by
  this clarification or performed by this documentation update.

## 2026-12-13 — retain the initial signing identity and fresh rendering evidence

- Generated and retained the authorized initial production identity outside Git
  and the normal source/APK bundle: `KwizBox_Android_Release_2026.p12`, alias
  `kwizbox-release-2026`. Its public certificate pin is recorded in the guide;
  password recovery is stored separately. Updated next actions to reuse this
  identity, never regenerate it. Signed-candidate execution remains pending at
  this checkpoint and versionCode 1 / previous 0 / versionName 1.0.0 is retained.
- Fresh Node 45, browser fixtures 22, bundled-2D six and workflow lint checks
  passed. The bundled-3D run initially reproduced an R3F pointer-manager access
  to a cleared DOM ref during unmount under the newer dependencies.
- Repaired that new BUG-069 by disabling pointer events for the decorative
  mascot; retained rendering/decoding/animation. The corrected Android bundle
  passed eight WebGL browser checks with a new rapid style-remount regression.
  This result requires final native sync/rebuild and does not establish device
  acceptance. No deployment, publication or production data write occurred.

## 2026-12-13 — final M3 build/signature handoff; emulator acceptance blocked

- Completed fresh continuation checks: Node 45, browser fixtures 22, Android
  bundle 21 (6/8/7), native JVM 35, Rust 38, real Rust/browser 4, APK-inspector
  regressions 5 and workflow lint. Final debug, signed release and androidTest
  APKs build; debug/release lint each has 0 errors / 14 warnings; both package
  inspections and all four expected signing rejection cases pass.
- Fixed BUG-070 discovered in actual release inspection: follow the manifest's
  compiled backup-rule resource ID after shrinking and verify all configurations,
  retaining fail-closed path/value checks. The final APKs include this verifier
  correction and BUG-069's tested decorative-mascot lifecycle fix.
- Primary signed candidate: `KwizBox_M3_Release_Candidate_1.0.0.apk`, package
  `com.kwizbox.app`, versionCode 1 / versionName 1.0.0, 5,960,182 bytes, SHA-256
  `6b8278e8dbda13d2f2ec4b8b0716115b5cd190cc3c16cef6a402dcfd83db9734`.
  Current debug and instrumentation APKs are separate review artifacts. The
  initial signing identity is privately backed up and must be reused.
- The bounded emulator attempt failed before positive installation evidence:
  first a Package Manager broken pipe, then a 180-second non-streaming install
  timeout; final framework services/system_server were absent. The emulator was
  stopped. No instrumentation or UI test ran; eight instrumentation cases only
  compiled. The prepared UI harness was not enqueued. Physical-device and
  Android runtime acceptance remain open; no app runtime defect was established.
- Updated the guide, current status/handoff, bug tracker and dated evidence.
  Current main remains `291453e`; this task made no push, deployment, publication
  or production data write. Preserve the separate v10 release history.
