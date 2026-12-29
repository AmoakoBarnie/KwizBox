# TEST_STRATEGY.md

> Part of `docs/05-testing/`. What is tested, how, and where, plus what is not
> yet covered. Inventory verified 2026-11-10.

## Phase 1 checks

See the [29 December 2026 audit](PHASE_1_AUDIT.md) for findings, pull requests and remaining release checks. The existing Rust job runs the catalogue and year-end Daily regressions automatically through `cargo test --locked --all-targets --no-fail-fast`. The catalogue test creates a temporary installation from repository data. It checks the menu against an independent reading of the teaching map and calls the pack handlers in process.

To repeat the focused checks from `backend-rust`, run the following commands.

```sh
cargo test --locked --lib every_reviewed_menu_choice -- --nocapture
cargo test --locked --lib every_daily_group
cargo test --locked --lib simulate_daily_rotation -- --ignored --nocapture
cargo test --locked --test round_availability --test gameplay_integrity --test duel_chat
```

The third command exports a longer review of 32 dates. At the repository root, run `python3 -m unittest discover -s scripts/tests` for recovery and catalogue checks. For the browser runs, build the Rust binaries and same-origin frontend first. From `frontend` run `node --test tests/*.test.js`, `node tests/run-gameplay-browser.mjs`, `node tests/e2e-rust-gameplay.mjs` and `node tests/e2e-offline-start.mjs`. The browser suites use local fixtures or disposable databases.

## Test levels

| Level | Scope | Where |
|---|---|---|
| Unit | Question-type helpers | `backend/tests/test_question_types.py` (pytest) |
| API / smoke | Auth (incl. cookie auth), security headers, rate limits, admin token endpoints | `frontend/tests/smoke-auth.mjs`, which runs in CI |
| Integration / E2E | Full user journeys in a real browser | `frontend/tests/*.mjs` (Playwright scripts, Node-runnable) |
| Specialized | Mascot 3D rendering and locomotion geometry, reduced motion, policy truthfulness, offline shell, back buttons, route reachability | dedicated scripts below |
| CI gates | Frontend production build, backend smoke, secret scanning (gitleaks) | `.github/workflows/ci.yml` |
| Manual / emulator | Android app on the Android 11 AVD (TCG mode, no KVM on host) | historical evidence recorded; repeat per release |

## Script inventory (`frontend/tests/`, 19 files)

| Script | What it verifies |
|---|---|
| `smoke-auth.mjs` | Auth endpoints incl. cookie auth, headers, rate limits, admin tokens (CI) |
| `route-smoke.mjs` | All routes reachable |
| `e2e-guest.mjs` | Guest through quiz, submit, and leaderboard |
| `e2e-register.mjs` | Registration flow |
| `full-e2e.mjs` | Full app smoke (auth + rate limits + quiz + challenge) |
| `back-button.mjs` | Browser back behavior on pages |
| `offlinePractice.test.js` | PWA offline shell behavior |
| `policy-check.mjs` and `policy-facts.mjs` | Policy pages exist and match app reality (child-safety and GDPR) |
| `mascot-render-check.mjs` | Mascot canvases render |
| `measure-app-mascot.mjs`, `measure-locomotion.mjs` | Measured mascot motion (traverse span, facing flips, bob amplitude) |
| `stride-geometry.mjs`, `stride-shape.mjs` | Walk cycle stride metrics |
| `verify-walk-plays.mjs` | Walk clip actually plays |
| `verify-reduced-motion.mjs` | Mascots hold still under reduced motion |
| `promo-shots.mjs`, `record-mascots.mjs`, `shoot-live.mjs` | Screenshot and video capture tooling |

## Test environments

- Local dev: backend `:8001` (SQLite), frontend `:5173` and `:5174`.
- CI: GitHub Actions with a fresh SQLite database at `/tmp/kwizbox-smoke.db`, Node 20, Python 3.11, and gitleaks.
- Emulator: Android 11 AVD `kwizbox_a11` with snapshot `kwizbox_ready`, in TCG software mode (about 6 min boot, no KVM on the host).

## Coverage strategy and current gaps

Covered: the auth surface, the core loop, policy truthfulness, mascot motion, offline shell, and build integrity. Mascot motion is unusually well covered because it is measured rather than eyeballed.

Gaps are tracked in TRACEABILITY:

1. No unit tests for the `scoring.py`, `mastery.py`, or `periods.py` math.
2. Edge cases: question-pool exhaustion, challenge expiry, and daily determinism.
3. Full admin-dashboard E2E plus the role permission matrix.
4. Performance and load testing. There is none, which is acceptable pre-scale. Revisit at M5.
5. Accessibility beyond reduced motion. Screen reader passes, but that is the current bar.

## Regression policy

- CI must be green on `main` before any deploy.
- Before release milestones M2 through M4, run the full local script battery and the emulator flow. Record the results in `TEST_RESULTS.md`.

## Security testing

- gitleaks runs on every push, including history scanning.
- Smoke asserts security headers and rate limits in CI.
- There is a manual review stage for auth and data changes, per AGENTS.md §7 and §8.
- An OWASP Top 10 checklist pass is required before Play Store submission (M4).