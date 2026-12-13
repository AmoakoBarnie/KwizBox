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
