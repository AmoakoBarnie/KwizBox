# KwizBox technical memory

## 2026-12-13 — repair decisions and verified boundaries

- The latest implementation supersedes the open statuses in the original audit below. PR #4 remains a source/review artifact until a separate release; current outcomes are in BUG_TRACKER and TEST_RESULTS.
- A normal pack's opaque attempt ID identifies immutable question/config data and a specific owner/session. Never restore a fallback that credits a client-supplied pack or the latest active session. Atomic completion and stored-response replay protect lost-response retries.
- An initial attempt expires after 24 hours, but a completed exact retry remains available. Expiry is not retention. A future purge needs an explicit replay-window policy; do not casually delete completed attempts.
- Existing SQLite installations receive only migration 0002 after legacy verification. Do not replay the initial schema against a populated volume. Explicit account/guest deletion is required while legacy foreign-key enforcement may be off.
- Retry the exact submission body; keep the original answer timing and total duration. Optional progress refresh must not block navigation to an already-committed result. Older progress responses must not overwrite newer context.
- Full UI/Rust tests exposed the challenge object's wrong wire shape and the mobile share Close button being off-screen. Component mocks alone could miss either contract/layout issue.
- React rendering does not guarantee WebGL. Keep capability detection and a local renderer error boundary; the fallback must work before a user reaches settings.
- Rust fallback installation must precede global layers. The recovery script's exact bytes are hashed in tests, and it preserves quiz query/hash and offline media. It still disables/retires the worker; it does not enable offline cold-start.
- Player/school leaderboard endpoints are part of the public frontend contract, independently of admin leaderboards. Test mounted routes on both quiz prefixes. Preserve the documented historical field/filter behavior unless changing it deliberately.
- Access-token configuration is minutes, then converted once to seconds. Test the actual issued cookie, not merely a constant. A default change does not retroactively shorten signed tokens.
- The old admin oracle is dated December 11. Membership in “today”, “this week” and “this month” must be date-relative in live tests while captured values and expected rankings remain stable.
- Normal new quiz snapshots do not solve old client packs or current-key challenge grading. The current API requires coordinated frontend/backend release and a full reload for old open clients. BUG-035 remains open.


## 2026-12-13 — additional gameplay and Rust audit

This file was absent (GitHub 404) at reviewed main `ae0c9aa5959b3e55e4e3aefbff98a0330692cd9e`, despite AGENTS.md referring to it. This is a new dated record, not a reconstruction of missing historical content.

- Production is the Rust/Axum stack after the December 11 cutover. Several older docs and CI smoke paths still describe or exercise Python. Follow current code and dated evidence.
- Keep three distinct states: source fix in a review branch, executed acceptance tests, and production deployment. Draft PR #4 is not deployed; second-pass BUG-036–051 are open.
- WebGL is optional presentation capability: a failed mascot context currently triggers the global error boundary. The existing 2D mascot is the natural fallback, but a setting inside Profile cannot rescue a crashed first visit.
- Test SPA direct navigation through the production server. Vite client navigation hides the bare `/quiz` / `/admin` JSON404 regression.
- Frontend cookie logout requires a server action. Optional authentication must enforce the same active-account and token-revocation checks as mandatory authentication before crediting progress.
- Normal submission identity must come from a server-issued session, not “latest active session”; repeated requests must not repeat progress writes. Friend challenges need exact unique answer-set validation before scoring.
- Daily deterministic selection must not inherit per-browser free-play exclusions.
- Subject/lifetime badge rules must consume accumulated progress. Profile and Summary currently disagree on the evaluator's return property.
- Install Axum fallback before wrapping global middleware. Verify both the inline recovery-script syntax and its exact CSP hash when changing static serving.
- Static path containment requires validation; a synthetic filesystem fixture demonstrated an escape from dist, but no production traversal was attempted.
- Temporary source/SQL probes prove narrower properties than Rust HTTP/browser tests. Keep those evidence labels in reports.

Full findings, source pins, acceptance criteria and limits: [additional audit](docs/05-testing/GAMEPLAY_AUDIT_2026-12-13.md). State: [PROJECT_STATUS.md](PROJECT_STATUS.md). Evidence: [TEST_RESULTS.md](docs/05-testing/TEST_RESULTS.md).

## 2026-12-13 — release preparation discoveries

- The owner explicitly authorized the live release after repair commit `eb14a762` passed remote CI. Earlier review-only statements describe the chronology; they are not a requirement to request approval again.
- Always deploy this release with `fly-rust.toml`. The default `fly.toml` selects the historical Python image; the new frontend's attempt contract requires its matching Rust backend.
- A source test pass does not establish that the production Dockerfile builds. BUG-056 was an absent seed COPY unused by Rust startup. The image gate now builds the actual Dockerfile and tests it with populated legacy SQLite data.
- This repair does not introduce new-volume bootstrap or private database material into the image. Inspect the existing mounted production database before rollout and keep the one-Machine SQLite topology.
- Rust gameplay does not enforce the historical `maintenance_mode` setting. It cannot be used as proof that writes have stopped. A SQLite-consistent online backup is distinct from write quiescence and is appropriate for a pre-release recovery point.
- The current maintenance helper's backup/verify operations support legacy read-only inspection; restore requires the current schema, including `quiz_attempts`. Rehearse a pre-upgrade backup with SQLite's backup API into a new separate destination. Do not migrate the live database merely to satisfy a backup test.
- Capture the actual currently deployed image before deployment. Historical image names in the cutover record are not evidence of the current release. Roll back the matching frontend/backend image; do not restore a stale database over newer user writes without reconciliation.

## 2026-12-13 — correction: maintenance restore supports legacy databases

The release-preparation entry above, published in `0ce4cf24`, incorrectly says that restore requires the current schema including `quiz_attempts`. That historical entry is retained to make the correction explicit. **The current helper's backup, verify and restore operations all support a valid legacy 13-table database without adding `quiz_attempts`.**

- Source verification: [`verify_schema`](backend-rust/src/schema.rs) checks the legacy tables and validates the attempt table only if it already exists. [`restore_database`](backend-rust/src/maintenance.rs) uses this validation and an integrity check before copying through SQLite into a new destination. It does not call the startup migration.
- Server startup has a different responsibility: `ensure_schema` installs the additive attempt migration on a verified legacy database and then explicitly requires the attempt table before serving requests. Do not confuse startup requirements with maintenance validation.
- Preserve the original pre-upgrade backup. Rehearse restoration with the current helper into a new, nonexistent destination; both backup and restore refuse an existing destination. Keep rollback copies separate from the live database and reconcile later user writes before any database rollback.
- The earlier `maintenance_mode` warning remains valid: the setting does not stop Rust gameplay writes. A consistent online backup is a recovery point, not evidence of write quiescence. No live migration or production restore is implied by this source correction.

## 2026-12-13 — merged repair and deployment identity check

- PR #4 merged as `6e081792` after all five CI jobs passed on `0ce4cf24`, including actual production-container execution. Deployment remains a separate, unfinished action.
- A successful Fly login does not establish access to the requested app. Match the exact app name `kwizbox-gh`, current image, Machine and volume before uploading a helper or deploying. A similarly named app in the selected account is not an interchangeable target.
- The maintenance helper was rebuilt from current source and its exact upload candidate tested against synthetic legacy WAL data. Backup/restore preserved every row and schema item, and rejected an existing destination. Production backup and restore rehearsal still require real target access.

## 2026-12-13 — verified image delivery and execution-network block

This checkpoint follows the identity check above. Correct Fly authentication
and access to the exact app `kwizbox-gh` are now established; no new user
sign-in is required. The release remains authorized. Current evidence and
remaining gates are in the
[release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md).

- Release source `8fe1064302f3d73d38a2dc3660382afed07776da` passed all five jobs in [CI run 49106315581](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49106315581). CI exports only the successfully verified image and its source/identity/checksum metadata, with three-day artifact retention. The actual production database and credentials are not part of that artifact.
- Fly's native remote BuildKit connection returned HTTP 502. Image delivery instead used the existing GitHub repository's verified artifact, the workspace and the target Fly registry. No Depot or other external build/registry provider was used.
- Docker's tested image ID must be treated as an engine identifier until the archive establishes its meaning. In this artifact it is the original OCI index, `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28`, not the runtime config digest. All 15 archived content-addressed blobs and descriptor sizes were checked against their referenced digests and lengths. Exact runtime Config, Linux/amd64 platform and all nine uncompressed layer diffIDs match Docker inspection.
- The extracted OCI layout preserved the original index during upload to `registry.fly.io/kwizbox-gh`. Read-back confirmed exact matching index, runtime manifest and raw config bytes. The Linux/amd64 runtime manifest is `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`; its config is `sha256:106b160b0ee4e653a581bcc24ff3ed96900aa6e065cae00fc6291f11c71f03a6`. A Docker-tar conversion would have produced a different manifest digest, so do not conflate these identities.
- The subsequent execution request was rejected with **“Network access to https://api.machines.dev:443 was blocked by policy.”** This is a workspace execution-network restriction after authentication succeeded. Do not retry or bypass the denied access. Registry access succeeding does not establish that Machines API operations are permitted.
- Production preflight remains incomplete. **No production database backup was created, no production restore rehearsal or migration was performed, and no live rollout occurred.** The serving image was not changed by this release attempt; the last recorded live release remains v9. The CI backup/restore evidence concerns disposable data only.
- Resume from the recorded immutable Fly image only when the execution environment permits the required Machines API access. Recheck the live target and complete a consistent production backup plus restore rehearsal into a new destination before rollout. Preserve the original backup and newer user writes; `maintenance_mode` still does not stop Rust gameplay writes.

## 2026-12-13 — applying the CI package to newer source

- Rechecked main before applying the old package: `0cbcef2` already included PR #4, the date-relative Rust fixture fixes and the real image verifier/artifact export. Preserve these; the older replacement workflow would delete coverage and incorrectly require an unused seed.
- A useful differential test must require expected status and populated known content, not only equality. Extra output keys, empty manifests and matching server errors must fail. Respect ADR-007: keep issued order/capability, and compare deterministic scoring only where contracts remain shared.
- The direct HTTP smoke creates accounts and intentionally exhausts rate limits. It now refuses public targets. Browser cookie behavior remains a separate actual-browser gate.
- Node cookie parsing must take only the first name=value pair from each separate Set-Cookie header. Expires commas and attributes are not credentials. Never include cookie/JWT values in assertion diagnostics.
- The repaired Python JWT implementation is PyJWT; both user and admin tokens were accepted between Python and Rust in both directions using synthetic fixture accounts. Keep explicit algorithm allowlisting and the bcrypt 4.0.1 compatibility pair.
- Capacitor6's template loader uses a CommonJS default import incompatible with patched tar8. A scoped tar override alone breaks template extraction. A version-pinned one-line adapter, fail-on-error postinstall and actual bundled-template tests make that dependency change explicit.
- Docker must COPY frontend/patches before npm ci; copying them with the rest of the app afterwards is too late, and patch-package can otherwise see no patches. The scoped glob override keeps the CLI's rimraf API and has actual temporary-file deletion tests.
- Removing an unused PWA build dependency does not enable offline cold-start: the plugin was already disabled. Preserve the backend recovery-worker contract and BUG-035.
- Advisory outcomes are dated evidence. Current Rust/npm/Python scans are clean, but future feeds can change. Do not suppress findings or turn network/scanner failures into passes.
- Full Actions success and a verified image artifact still do not prove production deployment. The existing Fly Machines API policy block is independent; no workaround or production database operation belongs in this CI task.

## 2026-12-13 — hosted workflow validation

- Local Actionlint without ShellCheck only established workflow/expression
  validity. Hosted shell validation caught SC1007/SC2155; fix the syntax rather
  than suppressing warnings, and require ShellCheck explicitly so missing
  tooling cannot silently reduce coverage.
- The Node version installed for application builds does not change an
  Action's embedded runtime. The current SHA-pinned checkout/setup-node/
  setup-python/upload-artifact versions each declare Node 24 themselves.
- PR image artifacts identify GitHub's test-merge SHA, which differs from the
  branch head. Preserve both identities. An image job can export successfully
  while another required check fails; the aggregate must pass before treating
  that artifact as releasable. PR #5 contains the current implementation and
  hosted evidence; it does not establish a production deployment.

## 2026-12-13 — v10 deployed with verified data preservation

This dated entry supersedes the unfinished-release state in the preceding
checkpoint, which is retained as history. Normal existing Fly CLI and Machines
API access became available without an override, proxy or bypass. The real
backup/restore gates were then completed and the authorized release deployed.

- `kwizbox-gh` is now on **release v10**, source `8fe1064302f3d73d38a2dc3660382afed07776da`. The deploy CLI exited 0, Fly recorded the release as complete, and its health check was passing at **12:14:18 UTC**. The existing `jnb` Machine `<machine-id>` and volume `<volume-id>` were preserved.
- Fly resolved the tested/uploaded OCI index `sha256:5b4c19aeb3ab85bc48b7591e8b5dd263bd086e3ca66241247703c8f36a13bb28` to its verified Linux/amd64 runtime manifest `sha256:9ef37444c4c4f08cb95e1ad868e1283b92664253265bed44e4bead6baea28aca`. The serving manifest therefore differs from the index identifier by normal platform selection, not by rebuilding different application bytes. Both installed Rust executable hashes match their image files.
- A consistent real pre-deployment database backup was created and verified: **3,051,520 bytes**, SHA-256 `e6f7379423ffa8fab812a47d6f1e741eaf1f614242bf8d9b24c482c215cfa713`. Restoration into a separate local destination passed integrity/foreign-key checks and preserved all 13 legacy tables' schema and rows. The authoritative source backup remained unchanged; equality of restored content does not require equality of the SQLite file's binary layout.
- The post-deployment snapshot was **3,072,000 bytes**, SHA-256 `92e427f7c991214b34de701367796d51396d223ad95c0c47bc355517ee8615a4`. The independent comparison passed: all rows in all 13 legacy tables equal, all 49 existing schema objects unchanged, exactly five reviewed objects added for `quiz_attempts` and its indexes, no SQLx migration ledger, and no integrity or foreign-key issues. The comparison did not alter either snapshot. These snapshots precede browser acceptance and do not promise that later real user/test activity leaves the database static.
- All **15 public GET checks passed at 12:16:21 UTC**: health/readiness, five SPA routes, four emitted JS/CSS bundles matched to the image bytes, exact recovery-script/CSP compatibility, MIME/security/cache headers, and player/school leaderboards plus both `/api` aliases at `limit=3`. Two player rows and an empty school array were valid responses. The checker did not send cookies, follow redirects, make account/gameplay writes or print player names.
- **Live browser guest quiz/logout acceptance is still in progress at this checkpoint.** Do not turn the GET or database comparison evidence into a claim that this browser journey passed. BUG-035 (web offline cold-start), physical Android/iOS acceptance, whole-bank content review and a future attempt-retention policy remain separate work.
- Current release evidence and rollback context: [release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md) and [test results](docs/05-testing/TEST_RESULTS.md). Keep the pre/post snapshots and restored copies private and preserve newer user writes if rollback is ever needed. The captured previous Rust image is the paired rollback baseline for this release; older Python-era rollback notes are historical.

## 2026-12-13 — scoped live guest acceptance completed

The guest browser journey has now passed on the actual public v10 site. This
supersedes the “in progress” note in the preceding checkpoint, which remains
unchanged as a chronological record. The evidence is specific to the following
observed guest flow.

- One clearly named QA guest played B4 → Mathematics → Algebraic Expressions → General. The selected pool supplied all **nine available questions**; do not report this as a twelve-question test. Answer checks and progression succeeded, and answer selection froze the timer.
- Summary showed **297 points, 9/9 correct and best answer streak 9**. Its displayed breakdown was `20 + 22 + 25 + 30 + (5 × 40) = 297`. The share dialog showed 297 points and the nine-answer streak, and its Close control worked. Reloading Summary retained the same result.
- “Create account & continue” reached the registration form and displayed the separate-progress notice. Back returned to the same guest. This verifies the guest-to-registration navigation and return path; **no registered account was created and registered signup/login was not tested in production**.
- Profile showed 297 total points, nine questions and nine correct answers. It explicitly stated that 3D was unavailable and the app used 2D, while the page remained fully usable. This is browser fallback evidence, not a physical mobile hardware test.
- Homepage logout was confirmed. After a reload and the page settled, Play as Guest remained present and Log out was absent. Record this observed signed-out persistence without conflating it with the separate isolated tests of cookie headers.
- **One QA guest and its result remain.** Guest records are excluded from registered public leaderboards. The data-preservation snapshots were captured before this deliberate guest activity; later test/user writes must not be discarded to reproduce the earlier snapshot hashes.
- This live acceptance did not inject a lost response, create/login a registered account, or test physical Android/iOS devices. The lost-response and registered-account checks in local/CI suites remain separate evidence. BUG-035, whole-bank content review, physical-device acceptance and a future attempt-retention policy remain open or separate work as previously recorded.

The completed deployment and its scoped acceptance are recorded in the
[release checkpoint](docs/06-deployment/RELEASE_CHECKPOINT_2026-12-13.md) and
[test results](docs/05-testing/TEST_RESULTS.md).

Further observations in that acceptance are tracked as **P3 copy follow-ups**,
separate from the deployed repair batch: BUG-057 is the chooser footer's fixed
12-question promise when the sparse selected topic supplies nine; the quiz and
score correctly use nine. BUG-058 is Settings showing “JHS B4” for a B4
primary-class guest. Their source is the chooser footer and Settings class
prefix. They are not data/scoring failures, and no app change or additional
release for them was begun as part of this completed deployment.

## 2026-12-13 — reconcile the concurrent verified deployment record

- Main advanced concurrently to `a3b854267dd51b0c4f79944f0e3ad287829a8845`,
  recording the separately completed v10 release, production backup/restore,
  data preservation and live acceptance. Both that evidence and the CI repair
  entries above are preserved. The older CI entries used the previous checkout's
  blocked-release status; the completed release record supersedes that status.
- V10's deployed source remains `8fe1064302f3d73d38a2dc3660382afed07776da`.
  PR #5's new dependency/workflow changes are a later candidate, not part of that
  deployed image. Do not attribute the separate release's production operations
  to the CI tests, which use only disposable data.
- The concurrent release allocated BUG-057/058 to two open UI wording issues.
  Preserve those IDs; CI cookie, differential and dependency findings use
  BUG-059/060/061 respectively after reconciliation.

## 2026-12-13 — Python WebSocket cancellation discovered by CI

- A previous passing run does not establish that asynchronous teardown is
  race-free. The retained Python duel suite later stalled; a bounded scheduling
  probe reproduced cancellation interrupting departure notifications while a
  surviving socket waited. The captured stack was local, not a hosted trace.
- AnyIO cancellation is applied at each await. Remove room state synchronously,
  shield only final peer notifications with a finite one-second budget, and
  propagate cancellation afterwards. An unbounded shield could trade lost
  notifications for an unbounded shutdown, so both behaviors have regressions.
- Both new cases failed before the application fix and passed afterwards;
  all original tests remain and the complete Python suite is now 21/21 locally.
  CI prints test names, dumps stacks after 30 seconds and enforces a process
  deadline. A timeout remains a failed required job; do not turn it into a pass.

## 2026-12-13 — BUG-035 initial review history: shell caching is not account state

- At the initial review, main base was `291453e016211f51b23cf7406915592e87cc322a` and work was isolated and unpushed. The owner's instruction required approval before push/deploy; the later explicit approval and hosted checkpoint are recorded below. Historical release authorization did not override this task's boundary.
- Removing `unregister()` alone does not enable cold-start: Vite must emit a worker, Rust must serve it rather than a fake no-op, the index must stop injecting removal code, and the browser must actually download a coherent shell.
- Hash final files in Vite's `writeBundle`, not an intermediate `generateBundle` chunk. The new actual-output regression caught a real JavaScript digest mismatch before this was corrected. Include HTML in integrity checks to reject a mixed deployment.
- Use a public-file allowlist and version-specific lookup; never cache API/auth/admin responses or mutation requests. Downloaded practice media is a separate explicit cache, not a generic `caches.match` search. Preserve packs and unrelated workers/caches.
- Registration survives some cache evictions. A same-byte update does not rerun install; a bounded explicit missing-file repair must use the same integrity/anonymous fetch rules and preserve existing assets when it fails.
- Waiting updates avoid mixing old quiz code with new lazy chunks. Neither server rollback nor unregister alone retires an active cache-first worker; plan compatible paired recovery and close old clients before activation.
- `navigator.onLine` is a hint, not proof of server availability or identity. Saved practice cannot wait on `/auth/me`; confirmed session changes must invalidate stale reads. Connectivity events cannot invalidate the success of the latest pending logout.
- No new database/scoring/dependency contract is needed. Keep ADR0003 device-only results and ADR007 server-issued attempts intact; mixed offline/challenge parameters must not start a socket.
- Initial evidence boundaries: 42 Node + 67 targeted Rust + 9 verifier tests and build/real local HTTP passed. Auth/cold-start browser suites were authored but unrun locally because Chromium was missing and its standard download was denied; Docker was absent. Hosted CI and device acceptance were then outstanding gates, not inferred passes.

## 2026-12-13 — BUG-035 hosted acceptance and lifecycle lessons

- The owner approved publishing [draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6) and running CI. Head `2c4cc78883cc92b8d4113aceea3bd35f09288146` passed all 11 jobs in [run 49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870): Rust 173, Node 42, offline browser 9/9, auth-race browser 7/7, existing browser suites and actual-image acceptance. The tested merge tree was verified identical to the head tree. This does not turn the earlier unavailable local browser/Docker checks into local passes.
- Installed/waiting is not the app's ready status. Supported legacy migration follows the displayed connected reopening step, verifies the exact replacement version active with a complete shell, then survives another full browser shutdown and offline restart. Preserve the second shutdown and cache/scope/data-preservation assertions in regressions.
- The earlier waiting-to-immediate-offline navigation failure remains unexplained. Do not claim it proves the old worker stayed active or that the standard requires online reopening; the readiness-based test correction verifies the product contract without establishing that failure's browser-level cause.
- Keep account validation and official scoring independent of cached public files. The hosted checks cover cookie revalidation/revocation, auth races, saved practice, bypass boundaries and server-issued attempts; none permits cached identity or syncing offline results.
- At this BUG-035 review checkpoint, no merge or deployment of the candidate was authorized or performed; v10 was the recorded live release. The later separate v11 deployment is recorded below and excludes BUG-035. Physical Android/iOS acceptance remains pending. Keep earlier failures and release evidence as history.

## 2026-12-13 — v11 CI/security image deployed; acceptance checkpoint

This checkpoint supersedes earlier current-state claims that PR #5 is only a
candidate or that v10 is the latest release. Those dated entries remain intact
as execution history. The owner explicitly instructed **“Update live”**.

- PR #5 is merged as `291453e016211f51b23cf7406915592e87cc322a`. Its exact-main [run 49111491652](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49111491652) passed all 11 jobs, including the required aggregate and actual production-image verification/export. Earlier failed or stalled runs remain failures in the historical evidence.
- The verified image deployed as **Fly release v11**, CLI exit 0, with health passing at **13:53:58.857 UTC**. The same Machine `<machine-id>` and volume `<volume-id>` remain in use.
- The serving Linux/amd64 manifest `sha256:e1bea68f231eea7b619f410948b58b379d899a2ca7cd4777e72396489c2f7b92` is the verified child of OCI index `sha256:bea3e48f6ed32e1e33c47de09dfa3c0c3eb39792ac4e89b46800cefcbe048637`. The exact tested image, rather than a source rebuild, establishes the new runtime identity.
- V11 changes frontend dependency/router/build security. Its Rust binary bytes, schema and question content are unchanged from v10. The Python auth/dependency and duel fixes affect retained parity/CI code; they are not evidence that Python is newly serving production. Mascot application code is unchanged, and the separate draft PR #6 offline implementation is not included.
- The real pre-deployment backup `/data/kwizbox-predeploy-20261213T135107Z-291453e0-166f2faf.db` is 3,104,768 bytes, SHA-256 `48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`. Local restoration matched all 14 application tables and 54 schema objects, with clean integrity and foreign keys. The attempt table already exists from v10; this is not a new migration count.
- **At this checkpoint, post-deployment data comparison, public HTTP and browser acceptance are still in progress.** A healthy release and passed pre-deployment restore are not a substitute for those observed outcomes; append completion only after the checks execute. V10's earlier 15 GETs and 297-point guest journey must remain attributed to v10.
- Keep BUG-035, BUG-057/058, physical-device testing and question-bank content synchronization separate. Preserve the authoritative backup and newer production writes; a code rollback does not authorize overwriting later user data. Current release record: [RELEASE_2026-12-13_CI_SECURITY.md](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md).


## 2026-12-13 — v11 preservation, public HTTP and live guest acceptance completed

This completed evidence supersedes the in-progress acceptance statement in the
preceding v11 checkpoint, which remains unchanged as chronological history.

- The pre/post production snapshots were byte-identical: **3,104,768 bytes**, SHA-256 `48e09822fc24349c11414ddbfbdfc5d1382304e546a91fd353b640fc9a542b05`. Post-deployment path: `/data/kwizbox-postdeploy-20261213T135433Z-291453e0-d780f4af.db`. Independent immutable read-only comparison matched every row/storage type/multiplicity in all **14 application tables**, all **54 schema objects**, and metadata; zero added/changed/missing objects. Integrity/foreign-key checks passed and input bytes stayed unchanged. The preserved inventory includes 7,890 question rows and three existing attempts.
- All **15 public HTTPS GET checks passed at 13:54:34.819427 UTC**: exact health/readiness contracts, five SPA routes, four image-matched bundles, exact recovery-script/CSP and MIME/security/cache headers, and both public leaderboards plus `/api/quiz` aliases at `limit=3`. Each player board returned two valid rows; each school board was a valid empty array, not a nonempty-school-data test. No credentials/cookies were sent, no redirects followed, and no player identities or response bodies retained.
- **A fresh live v11 browser journey passed.** One new clearly named QA guest completed B4 → Mathematics → Algebraic Expressions → General: all nine available questions, 9/9 correct, 297 points and best answer streak 9. The breakdown `20 + 22 + 25 + 30 + (5 × 40)` equals 297. Answer feedback/progression worked; the observed first selection froze the timer at six seconds and the next question reset to zero.
- Share matched the same points/streak and Close worked. Summary reload retained the result. The guest's explicit signup navigation reached the form with the guest-score notice; Back preserved the guest and no registered account was created. “My Progress” reached a usable Profile with 297 total points/nine questions/nine correct and the explicit 2D fallback. Profile Back returned home; logout completed, and after reload/settling Play as Guest was present while Log out was absent.
- Both data snapshots preceded the intentional new guest/quiz writes. One QA guest and its result remain. Do not overwrite subsequent legitimate writes to reproduce snapshot equality or perform an unrequested global cleanup. This acceptance did not exercise registered signup/login, physical mobile hardware or deliberate production fault injection. Existing CI evidence for those automated cases remains separate.
- V11 leaves BUG-035 and BUG-057/058 open and does not synchronize the question bank or change mascot application code. Keep this release's exact-main source, index/platform identities, bounded checks and paired v10 rollback baseline in [RELEASE_2026-12-13_CI_SECURITY.md](docs/06-deployment/RELEASE_2026-12-13_CI_SECURITY.md). A browser locator mismatch resolved by reading the actual combobox was harness selection, not an application failure.

## 2026-12-13 — BUG-035 reconciliation with the latest main documentation

- Final pre-merge BUG-035 head `9528557f7ed751dffd096e3e2010f1d137399e01` passed all 11 jobs in [run 49119053528](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49119053528). Preserve the earlier code, browser and image acceptance and both failed-run histories.
- Main advanced to `b003e811f8cee49d753ba04bb1823c9a25a7b99b` with documentation of the separate v11 security release. Incorporating that main baseline into the draft branch resolves documentation conflicts without changing application, test, workflow or dependency behavior. The combined merge candidate still requires full CI; a prior head's green run does not certify a new merge tree.
- V11 is the current deployed release and excludes BUG-035. The offline implementation remains draft PR #6, unmerged to main and undeployed. Physical-device acceptance remains pending. Earlier isolated/unpushed and current-v10 statements describe their dated checkpoints, not this reconciled state.

## 2026-12-13 — The GLBs are the only mascot source

All four masters have 14 joints and five animations, including both female
models. The old README contradicted the assets. The app formerly wrote
`kwiz_mascot_style=2d` after a renderer error. Ignore that old key. A
successful WebGL probe cannot guarantee that the real context starts or
survives. Test both failure modes and measure pixel changes on both canvases.
See ADR-011 and the PR #7 test record.

## 2026-12-14 — Measure feet as well as canvas changes

An animated canvas can still slide. The GLB skeleton has no ankle joints.
Track the projected sole vertices while one foot bears weight. Use the
same clock for the rig and screen movement, and test the quiz speed changes.
Enable buffer retention only in the WebGL pixel test. The compositor can
discard frames before an independent readPixels callback.

## 2026-12-14 — Check contact and clearance separately

A planted foot test alone passed while two shoes intersected in a turn.
Project skinned shoe vertices onto the floor and look for a separating
axis. The camera can hide intersections in a side view. Also inspect
short edges at seams, where abrupt skin weight changes create spikes.

## 2026-12-14 — Roll over the actual outsole

A flat sole test at mid-stance missed a floating heel on landing. Test
the lowest vertex just before and after flat contact. Project it along
the planted shoe heading because the torso rotates during a turn. Use
the same four skin weights continuously through the hem transition.

## 2026-12-14 — Check both directions of a turn

A shoe can stay perfectly still while the knee bends away from the toes.
Use the flat support pose of each leg to recover its forward direction.
Compare the knee and toe in the plane perpendicular to the hip-to-ankle
line. Project the shoe and calf lateral axes around the shin separately
to distinguish axial twisting from heel lift.

## 2026-12-14 — Check the surface as well as the joint

A knee can track its shoe correctly while the visible calf kinks. The
youth model has less clearance between knee and skirt than the SHS
model. Moving the entire hem transition upward also stretches the
centre pleats. Vary the transition with distance from the fitted knee
in the horizontal plane and test the posed skin around each joint.

## 2026-12-16 — Fitting a greeting to the walking mesh

The models face +X. The youth girl's free arm lies on the negative Z
side. Its fingers and forearm share triangles with the uniform. The
walking copy now splits those two contact areas, caps both surfaces and
binds the free arm to shoulder and elbow joints. The other three walkers
have their hands on straps or in pockets and greet with a nod and smile.

If a GLB is re-exported, inspect the vertex ordering, material atlas and
facial landmarks before using the fitted data in greetingArm.js and
mascotExpression.js. Refit the arm ranges along the skin / uniform
boundary and check the cap sample UVs. The count guards disable the wave
on an incompatible mesh. Re-run the gesture, sole and clipping tests.

## 2026-12-16 — Fitting the waving hand

The original youth girl holds a fist against her uniform. A rotation
alone cannot uncurl the fingers. greetingArm.js keeps the sleeve and
closes the dress on the walking copy. waveHand.js fits a tapered arm
and five digits in model coordinates. The wrist and half-angle elbow
use bones 12 and 13 only on this fitted mesh. The fourth relative
morph target relaxes the fingers at rest. Compare a posed resting
arm against a posed quiz arm because the bind pose has a straight elbow.

After a model change, inspect the skin sample at vertex 31807 and the
uniform at 24863. Test both renderers at the inward sweep near the
braids, the outward sweep and the return. A delayed second download
also needs testing because the walkers share a clock.

## 2026-12-16 — Question-bank review

Seed IDs can differ from database IDs. For the public practice snapshot,
guard each ID with a content digest that excludes usage counts. Check the
surviving row before retiring a duplicate. A practice pack omits inactive
rows and class codes that the quiz route does not accept. A clean structural
audit cannot certify the facts or grade alignment in free-text questions.

Use a per-connection TEMP view to keep current availability separate
from the published question text and key. Never fall back to the editable
table for an empty production selection. Version saved offline packs with
each new review.

## 2026-12-16 — The fitted hand is one continuous mesh

waveHand.js shares the intermediate web vertices between adjacent digits
and grows the thumb from an opening in the palm. Apply smoothing to
both positions and curl offsets. Each edge should appear in exactly
two opposite directions. The walking geometry is cached by source.
The fitted hand uses the original 512 px colour atlas near row 333
for highlights and folds. This replaces the flat skin sample at 31807
for the fitted surface. Verify that gradient, the uniform colour and
the fit of the lining if the source GLB is replaced.

The fully raised hand now flexes slightly as the wrist moves. Check its
range across both sweeps and the wrist direction instead of expecting
a constant curl weight. Keep the 267 and 303 px cases in the return
test because these track widths leave little space for the fingertips.

## 2026-12-16 — Independent joints for the greeting

PR #19 replaces the fourth curl morph and the fixed atlas row mentioned
above. The free arm samples the UVs of the bag hand's vertices 2256 and
4230. Check those landmarks again if the source model or atlas changes.
Only the younger girl's fitted walking mesh adds bones 14–28. The thumb,
index, middle, ring and little finger each have three joints. Bind data
can be cached, while each walker owns its pose.

Large rotations at the base of the thumb folded its web through the
palm in the resting pose. Keep most of that bend in the outer two
joints. Check the skinned surface during opening and closing as well
as the fully raised pose. A sealed surface can still intersect itself.

## 2026-12-17 — Hit testing two moving 3D models

The 220 px WebGL viewports overlap. The WebGL wrapper sets pointer
events inline, so a transparent part of the girl's canvas intercepted
taps aimed at the boy. Disable pointer events on the hero canvas tree
and give each walker its own narrower native button. Check both centers
with `document.elementFromPoint` during motion. At the right turn, tuck
the elbow toward the viewer during the lift and return. A full-height
wave alone misses the largest horizontal reach.

`heroMotion.js` uses footsteps for the greeting and milliseconds for
pointer decay. Keep the two clocks distinct. The eye textures are painted
onto the heads, so small surface offsets and a head turn work together.
The gaze uses local pointer coordinates only.

## 2026-12-17 — Hand shape and joint clearance

A closed triangle surface can still fold through itself. While refining
the hand we found crossings at the thumb web and little finger during
flexion. Leave clearance around the thumb base and spread the middle
finger-joint rotation over several rings. The hand test checks edges
against nearby faces on the posed mesh. Recheck width, skin tones and
clearance after changes to the shared hand geometry or joint weights.
The walking rig owns its tinted material. Dispose that clone and keep
the original GLB material available for other views.

## 2026-12-17 — Original grip texture and hand highlights

The youth girl's bag hand has a usable quadrilateral in its texture
atlas bounded by vertices 2256, 4230, 2200 and 2248. Keep the wave
inside that patch to avoid sampling the strap. Recheck those landmarks
on re-export. The other walkers use their own skin samples.

The new arm stores a normalized byte per vertex for minimum roughness.
The rest of the mesh has zero there. The walking material applies this
limit after Three.js reads the roughness map. Recheck the shader hooks
when updating Three.js and compare both renderers. The software path
uses the same geometry and skin colors with diffuse lighting.

## 2026-12-17 — Clothing seams and right-edge waves

The younger girl's former elbow and fist are still visible in the atlas
around the two cutouts. Give the bordering faces private texture coordinates
inside a clean pleat. Preserve normals at the folds and keep the sleeve
rim attached to the shirt. Recheck the 25 sleeve edges and 46 skirt edges
if the source mesh changes. The upper arm moves relative to the rotating
torso, so guide the compact wave from the projected elbow. Measuring
distance from the track edge alone misses fingers crossing the cheek.

Use radial gradients that fade within their own bounds. A large moving
blur had visible rectangular edges on the recorded phone. Verify computed
styles with remote fonts blocked because missing CSS variables can
invalidate whole declarations.

## 2026-12-18 — Waving arm from shoulder to fingertips

The younger girl's original arm extended above the previous cut. The
current mesh has 29 sleeve edges and 46 skirt edges at the cut. Recheck
these counts and the lining if the GLB changes. Compare the raised and
lowered poses from both sides to find leftover skin inside the cuff.

Rotating complete cross sections along an arc tangent to the upper arm
and forearm keeps the inside of the elbow from folding over itself.
Measure width across the bend in posed geometry. Check color against the
original forearm and grip separately because the palm texture is lighter.

## 2026-12-18 | Homepage introduction

Count distinct subjects with available topics in `/curriculum/topics`.
On 18 December there were 16 across B4 through S3. Availability varies
by class. The static subject picker includes additional options. Check
the landing page and its HTML description together when coverage changes.

## 2026-12-23 | Testing duels locally

All browser contexts in the isolated Rust test share loopback's 30 checks
per minute. After two 12-question quizzes the next six checks can exhaust
the window. Exercise the retry button if a 429 occurs. The rival's socket
closes on navigation to Summary, so a departure must preserve a received
finish until the room changes.

## 2026-12-24 | Duel comparison

The compare endpoint's my_rank is the room creator's rank. Match the
signed-in user ID to row.user_id when identifying the viewer. Questions
can return 410 after completion while comparison still works. Scores in
the WebSocket feed are for progress only. Fetch the official rows.

## 2026-12-24 | Class names

Learners see BS4–BS9 and SHS 1–SHS 3. API and curriculum keys remain
B4–B9 and S1–S3. Use classLabel for display and pass the original code
to authentication, filtering, offline packs and grading.

## 24 December 2026 · Reviewed practice topics

The reviewed question payload is used for open duel validation. Even a label edit can invalidate it. Practice uses a separate temporary SQL view over the normal withdrawal filter. The original manifest contract also has independent parity tests.

## 2026-12-24 | Daily taxonomy compatibility
The practice map must never implicitly reselect a Daily scope. Client and server explicitly opt into practice-only taxonomy; default and Daily read learner_questions. Verify frozen snapshots and next-day gates separately.

## 2026-12-24 — class-aware Live Duel availability

The old subject menu omitted 26 ready class/subject combinations and defaulted to empty Science for SHS. Count exact active learner rows, not raw questions or practice taxonomy, and use the existing 12-question minimum. Treat availability failures differently from empty classes; do not create rooms simply to discover readiness. Stored codes, score and question-bank paths stay unchanged.

## 2026-12-25 | Preview and creation

Load the public duel catalogue when the Create tab opens for either user
type. Keep the guest restriction on the host action. Recheck any class and
subject passed through navigation against current availability. A valid
practice subject can still have fewer than twelve eligible questions.

## 2026-12-26 | Clean checkout checks

Build the frontend before running the Node suite. The production worker check reads `dist/sw.js`. For a local reviewed pack, follow the [temporary demo](docs/06-deployment/ENVIRONMENT_SETUP.md#local-demo). Reviewed mode checks for the presence of `KWIZBOX_REVIEWED_ONLY`, so even `0` enables it. Use a clean shell for parity tests.

## 2026-12-26 | Revision after reload

React Router history state can survive a full reload. The presence of a result in navigation state alone does not prove this document submitted it. Check the recorded `performance.timeOrigin` before offering revision, and exercise a real page reload in browser tests.

## 2026-12-26 | My Learning

A Daily label can differ from a Free Play label for the same reviewed ID. The learning view moves only marks with matching question content into the current practice topic. Existing Profile totals keep their original labels. Use session completion time with microseconds to order two tabs finishing in one second. Use the actual session total to weight weekly accuracy.

## 2026-12-26 | Typed responses

An empty options array on an issued typed question is intentional. Use the post-check review options for recall. A wrong answer can have index −1, so the notebook must handle a miss with no corresponding option. Gate new formats before selection to preserve competitive pools.

## 2026-12-27 | Interactive Free Play

Keep learner responses as option arrays on the wire. Decoding the stored answer as one option breaks review and notebook display. The combined learning browser fixture uses the real per-minute check limit, so test all 90 via graded packs and keep a focused four-question topic for browser interaction.

## 2026-12-27 | Matching and diagrams

Keep prompt indices independent of visible order and choice indices. The diagram marker positions are shared across all 18 assets. See ADR 016 and the per-item visual hashes before changing any of them.

## 2026-12-27 | Interactive JHS diagrams

The client places interactive buttons at four fixed positions on a 480 by 320 drawing. An SVG that loads successfully can still be unusable under those buttons. The JHS fixture checks the actual overlay centres at 320 CSS pixels, marker text alternatives and correct submissions for every diagram.

## 2026-12-27 | Reading comprehension

A reading question needs its passage and excerpt throughout an attempt. Freeze them with the question, then reveal the excerpt after the answer. Select whole groups so a disabled member never leaves a broken set. The Daily simulator also has to account for eligible JHS pools growing after the rotation epoch.

## 2026-12-28 | Mathematical calculations

Numeric equivalence and required notation are separate checks. A reduced ratio alone loses the difference between 8 and 8.0, so keep decimal scale during grading. The tutor fixture must attach the two authored hints just as the server does.

## 2026-12-28 | Listening practice

JHS diagram PR #108 claimed an overlapping draft ID range during development. Recheck the remote catalogue before assigning IDs. Listening uses −1134201 through −1134320. Exclude both linked formats in all ordinary pool filters, including the daily simulation.

## 2026-12-28 | Phase 1.1 | Guest progress

The cookie provides access to the online guest record. Losing it does not request deletion. Guest results cannot be recovered by nickname or carried into a new account. See the guest flow in the player guide.

## 2026-12-28 | Phase 1.2 | Snapshot verification

The 28 December public menu check returned 18 subjects and 76 class and subject pairs. Free Play exposed 668 paths out of 670 predicted at d72c954. SHS 1 Computing and Elective Mathematics each lacked one. The earlier v61 snapshot is historical evidence only.

## 2026-12-29 | Stored scope and teaching scope

A reviewed question can be stored under a different class or subject from its teaching path. Perform source and withdrawal checks before applying an explicit transfer. Isolate browser batches by both scopes. Old duel digests include the original labels, so keep the matching version during each open challenge.

## 2026-12-29 | Phase 1.3 | Duel chat controls

A guest record can be removed and its numeric ID reused. Check the join and creation times within the write, even for a room that has never held messages. Deletion of either account clears its blocks.

## 2026-12-29 | Phase 1.4 | Available quiz subjects

An empty subject map can represent a dedicated activity. Count topic-bearing subjects when deciding whether a mixed round is available. A saved link must never select a different subject by itself.

## 2026-12-29 | Phase 1.5 | Offline choices and diagrams

Use the effective image field for both topic discovery and downloads. Verify diagram decoding and cache readback before saving. An activated service worker can still leave the current page uncontrolled, so require a controlled navigation before the offline restart.

## 2026-12-29 | Phase 1.6 | Daily and Perfect Run eligibility

A question count alone cannot measure a reading or listening round. Count complete passage triples and distinct recordings after applying the transcript filter. Evaluate Mixed separately on days with an early named release.

## 2026-12-29 | Phase 1.7 | Catalogue regression audit

After #125, 4,781 reviewed records mapped to 4,774 playable entries in a full fixture. Menu checks need to distinguish subject and activity eligibility, especially while 47 new class and subject combinations await their Daily launch on 1 January 2027.

## 2026-12-29 | Phase 1 production checks

The public curriculum manifest describes the teaching map. The two offline menus list paths, while class-specific previews also show pool sizes. Compare Daily countdowns against each response’s UTC time. Identical public results do not establish the installed row IDs or the running image digest.

## 2026-12-29 | Learner interface preview

Journey uses the first open topic from learningPath. A marker changes the selected topic only. Preserve revisionTimeOrigin when testing retries. Local revision is restricted to an eligible Free Play result in the document that submitted it. A fresh page can still show the score without offering local revision.

## 2026-12-29 | Calculation workspace gestures

A second contact on the calculation pad can receive its own implicit pointer capture. Only the active pointer may finish the stroke on release, cancellation or loss of capture. Scope touch cancellation to the drawing SVG so outside swipes still scroll.

## 2026-12-29 | Phase 2.1 | Two-round coverage

The historical topic map can understate how many subtopics now have just one question. Use current placements and distinguish classic pool sizes from totals including specialised activities.

## 2026-12-29 | Audio pitfalls

Keep a single Web Audio context across React routes. A late decode must consult the current request, including mute, narration and visibility. A stopped recording can fire an old pause event after another starts. Check the active element before releasing suppression. The quiz clock counts up and some questions are untimed. Do not add countdown alarms or infer a result from elapsed time. Compare actual samples at the final gain node when testing mute in headless Chromium.

## 2026-12-30 | Share image and public preview

The share action must already have a ready PNG at tap time to keep the native call inside the gesture. Reuse the preview blob, discard stale renders after a nickname change, and revoke the old object URL. The static public link artwork belongs outside the offline shell. The smaller school illustration for the result is an inline WebP in its own Vite chunk, so the worker pins it with the other public scripts. Never put individual result images in that cache.

## 2026-12-30 | Second-round regression checks

The January 1 coverage regression reconstructs the pool before the 84 later additions. The separate January 2 test exercises named and Mixed eligibility and the disjoint second draw. A map rollback also needs to omit each PDF reference appended only by the newer items to reproduce historical digests.

## 2026-12-30 | Phase 2.3 | More variety in SHS 1 Mathematics

A global limit across unseen and older questions can bring back answered items too early. Apply the preference within each priority group and use reserved fresh drills before moving to ordinary older items. Verify both the reviewed wording and ID range on every catalogue update.

## 2026-12-31 | Proposed General Science practice for SHS 1–3

When testing a dated Daily release, remove subsequent batches from the historical pool before calculating the forward-looking selection. Keep the frozen assertions for the earlier catalogue. Test the new eligibility boundary in both named and mixed pools. For an SVG that embeds photographs, a valid outer image size alone cannot establish whether its JPEGs loaded. The browser test also samples each photographic panel.

## 2026-12-31 | Tutor hint selection

Keep numeric substitutions confined to recognised stems. A bound in a trigonometry question can look like an inequality, and a scale factor can look like a divisibility prompt. Test the method as well as the length of both hints. Short words such as Boolean operators can be complete answers.

## 2026-12-31 | Tutor practice steps

Keep the optional check on a separate intermediate value. In 4 ÷ 2 the amount left after the first group is already the requested quotient. Even ratio part counts can coincide with a share. Compare values before offering a step and verify every reviewed step against the bank in tests.

## 2026-12-31 | Public project overview and repository hygiene

A successful text scan does not establish that a repository is free of sensitive material. Check tracked files, archives and retained references separately. Keep incident details and supporting evidence private. Account changes and branch edits require separate verification.
## 2027-01-01 | Live Duel restart protection

A reload can keep browser history but loses React state. Always ask Rust for the current player’s saved answers. A shared browser cookie can change in another tab, so check the expected player before reserving a seat as well as when playing and submitting. Reconnecting a socket alone cannot restore a quiz.

## 2027-01-01 | Legacy tool safety and repository hygiene

A regular file check alone accepts symlink targets. Resolve the working path, refuse active database indicators and open existing files with explicit SQLite modes. For draft generation, finish the private export before committing inserts. The verifier needs no service or network access.

## 2027-01-01 | Theme previews and avatar editing

The original fixed-appearance note in ADR 011 predates the wardrobe in #145. The four GLBs are still the source. Runtime surface colours and attached meshes now reflect six avatar fields in both renderers. Keep trial edits in the account-keyed editor and use the shared theme dialog in place. Navigating to the Shop section would unmount the editor and discard the trial.

## 2027-01-02 | Avatar wardrobe and pose previews

Scene changes belong in local undo history. Otherwise pressing Undo after changing only the background could write an earlier uniform to the account. Keep the scene beside the six avatar fields in history and submit only the avatar. Manual pause should stop the frame loop without restarting the mixer.
