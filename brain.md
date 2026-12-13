# KwizBox technical memory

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
