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
