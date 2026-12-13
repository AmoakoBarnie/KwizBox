# KwizBox technical memory

## 2026-12-13 — M3 Android discoveries

- Original M3 checkpoint main `0cbcef2` already contained real logout, corrected TTL and issued
  quiz attempts. Android paths were unchanged, but old guide assumptions were
  stale. Preserve the new attempt/retry contract.
- Capacitor JSON does not expand `${VITE_API_URL}`. `server.url` selects a
  document server, not the API. Use `androidScheme`, distinct Vite modes and
  source/copied/APK configuration checks.
- CORS does not make Strict cookies cross-site. The native private jar avoids
  weakening the website cookie. Disabling Capacitor automatic patches does not
  remove the built-in plugin methods. Never enable sensitive bridge logging.
- OkHttp retryOnConnectionFailure(false) does not alone prevent the HTTP 503 /
  Retry-After:0 follow-up. One-shot bodies plus a real local TLS test cover writes.
- React state guards do not fence cookie writes. Serialize identity mutations
  and use native generations. Definitive me401/storage-safety errors clear UI;
  an ordinary network failure does not establish logout.
- Catch storage exceptions inside CookieJar. Unsafe cleanup is an explicit
  error, not a successful session switch or an uncaught OkHttp worker exception.
  Desktop persistence-policy tests do not establish Android Keystore behavior.
- Stage exact API media before replacing a pack; explicitly read cache blobs
  without a service worker. Missing images must never silently use the network.
- Live health granted no CORS access to https://localhost during the read-only
  December 13 check. It exposed attempt headers but no source commit; neither
  that response nor older deployment prose establishes the current image.
- Browser WebSocket upgrades have no CORS preflight. Check actual handshake
  Origin and current credential validity. Guest display labels are not proof
  of authenticated identity; other clients' existing sockets are not revoked
  continuously by this implementation.
- Real Android-mode browser tests reproduced Meshopt WASM blocked by CSP.
  Narrow wasm-unsafe-eval plus a guarded pre-import capability probe permits
  supported 3D and safely uses 2D when blocked/unsupported.
- The debug .debug package can coexist with release. It cannot prove an upgrade
  or replace the existing release signing key/certificate/version evidence.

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

- `kwizbox-gh` is now on **release v10**, source `8fe1064302f3d73d38a2dc3660382afed07776da`. The deploy CLI exited 0, Fly recorded the release as complete, and its health check was passing at **12:14:18 UTC**. The existing `jnb` Machine `867653ce026d28` and volume `vol_vp20l98md2w9mqw4` were preserved.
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


## 2026-12-13 — M3 continuation after the CI/security merge

- Current main is `291453e016211f51b23cf7406915592e87cc322a`. Recover M3 in a separate
  checkout and reconcile the original patch; do not restore its old manifest,
  lockfile or workflow over Node 24/Vite 6.4.6/Router 7.18.7/security adapters.
- Keep `patch-package --error-on-fail`, the reviewed Capacitor CLI import patch,
  scoped tar/glob overrides and their extraction/cleanup tests. The native
  Capacitor 6/AGP/SDK baseline is a different concern from these tooling fixes.
- Existing release/CI BUG-057–062 and ADR-009 were already allocated. M3 now uses
  BUG-063–068 and ADR-010; change only M3 references when resolving the collision.
- Preserve original M3 test/APK evidence with its original `0cbcef2` source base.
  A three-way application and clean documentation do not prove that the combined
  tree builds or passes. Record fresh execution and a fresh artifact receipt.
- Current repository history records the separately completed v10 release from
  `8fe10643`. M3 has not deployed anything; v10 completion does not imply that
  its new native-media CORS/WS source changes are running.

## 2026-12-13 — M3 public images and first production identity clarified

- A read-only request for the actual `/media/questions/lever.svg` at 13:24 UTC
  returned 200 and valid SVG without `Access-Control-Allow-Origin` for
  `https://localhost`; the web origin was allowed. The earlier browser-media
  design would need that grant. Android now has a separate anonymous native
  image operation, so no production CORS change is required for that path.
- `getPublicMedia({id,url})` is not a generic HTTP proxy: exact compiled HTTPS
  origin and restricted question-image paths only, no caller headers/body/method,
  no cookie jar/authenticators/redirects, 5 MiB after decompression, 20 seconds,
  two concurrent media calls within 16 requests. JS validates bounded base64 and
  type/length, then the existing decoder/staging/20 MiB pack limit applies.
  Browser fetch still requires cross-origin CORS. Source inspection is not
  proof that new native-media tests or a device build passed.
- The owner confirmed **no production APK has ever been distributed**. Earlier
  M3 references to recovering a previous production key/APK were an unconfirmed
  assumption, now superseded. Create the initial protected release identity,
  use versionCode 1 / previous 0 / versionName 1.0.0, and preserve its encrypted
  off-repository backup with a separate protected password record. Existing
  certificate/version Gradle guards remain enabled. The first-release upgrade
  gate is N/A; later updates must retain this key and increase versionCode.
- Keep private key/password recovery separate from source/APK review artifacts.
  No signing success, emulator pass, physical-device acceptance, deployment or
  publication follows from the documentation change; record actual execution.

## 2026-12-13 — initial signing key retained; 3D lifecycle regression repaired

- The authorized initial release identity is now generated and persisted:
  `KwizBox_Android_Release_2026.p12`, alias `kwizbox-release-2026`, public cert
  SHA-256 `2d121be3ea8c106c740a86f0f63395a0a112f5f36948a4759ced0e708c386464`.
  It is password-encrypted PKCS12, RSA 4096 / SHA256withRSA, 10,000-day validity.
  The password is separately protected. Reuse this key; creation commands are
  reference-only for a different new project, not the next KwizBox action.
- Fresh checks passed 45 Node, 22 fixtures, six bundled-2D cases and workflow
  lint. The actual 3D bundle exposed a new dependency/lifecycle regression,
  distinct from historical BUG-068's WASM/CSP failure: R3F's default pointer
  manager could connect to a cleared DOM ref during unmount.
- BUG-069 disables pointer events only for the decorative aria-hidden mascot,
  retaining WebGL/GLB rendering and animation. The corrected bundle passed eight
  WebGL checks including rapid style remount and no uncaught errors/unmocked
  requests. Native sync/rebuild and signed/device acceptance remain separate.

## 2026-12-13 — final M3 candidate and blocked device execution

- Current main recheck still matches `291453e`. Fresh passes: Node 45, browser
  fixtures 22, Android bundle 21 (6 fallback / 8 real 3D / 7 WASM denied), native
  JVM 35, Rust 38, actual Rust/browser 4 and APK-inspector regressions 5. Final
  debug/release/androidTest builds and both inspections pass; debug/release lint
  each has 0 errors / 14 warnings. Four release rejection guards and workflow
  lint pass. These are fresh continuation results, not the old APK receipt.
- BUG-070: shrinking may rename `res/xml/data_extraction_rules.xml`; resolve
  the actual manifest resource ID through the compiled table and inspect every
  configuration. A matching source filename can be a decoy. Reject unresolved,
  unsafe/non-XML alternatives; do not disable shrinking or backup validation.
- Signed candidate is `KwizBox_M3_Release_Candidate_1.0.0.apk`, 5,960,182 bytes,
  SHA-256 `6b8278e8dbda13d2f2ec4b8b0716115b5cd190cc3c16cef6a402dcfd83db9734`.
  The initial release identity is created and backed up; reuse it, never
  regenerate it. Source/APK archives must contain no private signing material.
- `sys.boot_completed=1` alone was insufficient on the software API 30 emulator.
  Package Manager first broke its pipe, the non-streaming retry timed out at
  180 seconds, and final package/WebView update services/system_server were
  absent. No positive install, instrumentation or UI execution occurred; the
  emulator was stopped. Eight compiled cases are not eight passed cases. This
  failed environment does not diagnose an application runtime bug.
