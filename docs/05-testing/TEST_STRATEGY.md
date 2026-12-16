# TEST_STRATEGY

Part of `docs/05-testing/`. What is tested, how, where, and what is not yet covered. Inventory verified 2026-11-10.

## Test levels

| Level | Scope | Where |
|---|---|---|
| Unit | Question-type helpers | `backend/tests/test_question_types.py` (pytest) |
| API and smoke | Auth, including cookie auth, security headers, rate limits, and admin token endpoints | `frontend/tests/smoke-auth.mjs`, which runs in CI |
| Integration and E2E | Full user journeys in a real browser | `frontend/tests/*.mjs`, Playwright scripts that Node can run |
| Specialized | Mascot 3D rendering and locomotion geometry, reduced motion, policy truthfulness, offline shell, back buttons, and route reachability | the dedicated scripts listed below |
| CI gates | Frontend production build, backend smoke, and secret scanning with gitleaks | `.github/workflows/ci.yml` |
| Manual and emulator | The Android app on the Android 11 AVD in TCG mode, since the host has no KVM | historical evidence recorded; repeat per release |

## Script inventory (`frontend/tests/`, 19 files)

| Script | What it verifies |
|---|---|
| `smoke-auth.mjs` | Auth endpoints, including cookie auth, headers, rate limits, and admin tokens (CI) |
| `route-smoke.mjs` | All routes are reachable |
| `e2e-guest.mjs` | Guest through quiz, submit, and leaderboard |
| `e2e-register.mjs` | The registration flow |
| `full-e2e.mjs` | Full app smoke: auth, rate limits, quiz, and challenge |
| `back-button.mjs` | Browser back behavior on pages |
| `offlinePractice.test.js` | PWA offline shell behavior |
| `policy-check.mjs` and `policy-facts.mjs` | Policy pages exist and match app reality, including child-safety and GDPR checks |
| `mascot-render-check.mjs` | Mascot canvases render |
| `measure-app-mascot.mjs` and `measure-locomotion.mjs` | Measured mascot motion: traverse span, facing flips, and bob amplitude |
| `stride-geometry.mjs` and `stride-shape.mjs` | Walk cycle stride metrics |
| `verify-walk-plays.mjs` | The walk clip actually plays |
| `verify-reduced-motion.mjs` | Mascots hold still under reduced motion |
| `promo-shots.mjs`, `record-mascots.mjs`, and `shoot-live.mjs` | Screenshot and video capture tooling |

## Test environments

- Local development: backend `:8001` with SQLite, frontend `:5173` or `:5174`.
- CI: GitHub Actions, with a fresh SQLite database at `/tmp/kwizbox-smoke.db`, Node 20, Python 3.11, and gitleaks.
- Emulator: the Android 11 AVD `kwizbox_a11` with the `kwizbox_ready` snapshot, running in TCG software mode. Boot takes about six minutes because the host has no KVM.

## Coverage and gaps

Covered: the auth surface, the core loop, policy truthfulness, mascot motion (measured rather than eyeballed), the offline shell, and build integrity.

Gaps, tracked in `TRACEABILITY.md`:

1. No unit tests for the math in `scoring.py`, `mastery.py`, or `periods.py`.
2. Edge cases: question-pool exhaustion, challenge expiry, and daily determinism.
3. A full admin-dashboard E2E and a role permission matrix.
4. Performance and load testing: none. That is acceptable before scale, but revisit it at M5.
5. Accessibility beyond reduced motion, such as screen reader passes.

## Regression policy

- CI must be green on `main` before any deploy.
- Before release milestones M2 through M4, run the full local script battery and the emulator flow, and record the results in `TEST_RESULTS.md`.

## Security testing

- gitleaks runs on every push, including history scanning.
- Smoke asserts security headers and rate limits in CI.
- Auth and data changes get a manual review stage, per `AGENTS.md` sections 7 and 8.
- An OWASP Top 10 checklist pass happens before Play Store submission at M4.