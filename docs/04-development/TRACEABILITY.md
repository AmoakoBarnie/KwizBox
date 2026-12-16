# TRACEABILITY.md

Part of `docs/04-development/`. Requirements, features, implementation, tests, and verification, in one chain. Update it whenever requirements, endpoints, or tests change. Requirement definitions live in `docs/01-project-planning/REQUIREMENTS.md`.

Legend: ✅ verified, ⚠️ implemented but the check is not automated, and ⬜ pending a milestone.

## Auth

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-AUTH-001 register | `POST /auth/register` in `routes/auth.py` | `e2e-register.mjs` and the CI smoke test | ✅ |
| REQ-AUTH-002 login and JWT | `POST /auth/login`, `src/auth.py` | `smoke-auth.mjs` in CI | ✅ |
| REQ-AUTH-003 guest mode | `POST /auth/guest` | `e2e-guest.mjs` and `full-e2e.mjs` | ✅ |
| REQ-AUTH-004 account deletion | `DELETE /auth/me` | ⚠️ manual verification pending | ⚠️ |
| REQ-AUTH-005 password change | `PUT /auth/me/password` | ⚠️ | ⚠️ |
| REQ-AUTH-006 avatar | `PATCH /auth/me/avatar` | ⚠️ | ⚠️ |
| REQ-AUTH-007 reset, retired | The columns remain; the flow was removed in `de496c2` | Not applicable, a documented dead end | ✅ |

## Quiz

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-QUIZ-001 pack by filters | `POST /quiz/pack` | `smoke-auth.mjs` and the e2e scripts | ✅ |
| REQ-QUIZ-002 no answer leak | The `QuestionOut` schema omits the key fields | The CI smoke test asserts the response shape | ✅ |
| REQ-QUIZ-003 per-answer check | `POST /quiz/check` | The e2e scripts | ✅ |
| REQ-QUIZ-004 submit and persist | `POST /quiz/submit` | `full-e2e.mjs` | ✅ |
| REQ-QUIZ-005 no repeats | The `user_question_seen` logic in `routes/quiz.py` | ⚠️ The pool-exhaustion edge case test is pending | ⚠️ |
| REQ-QUIZ-006 daily challenge | Daily seeding in the pack logic | ⚠️ | ⚠️ |
| REQ-QUIZ-007 leaderboards across five scopes | `GET /quiz/leaderboard` | The e2e scripts | ✅ |
| REQ-QUIZ-008 progress and mastery | `GET /quiz/progress`, `progress.py`, `mastery.py` | ⚠️ Unit tests for the mastery math are pending | ⚠️ |
| REQ-QUIZ-009 scoring rules | `scoring.py` | ⚠️ Unit tests are pending | ⚠️ |
| REQ-QUIZ-010 badges | `frontend/src/badges.js` | ⚠️ Frontend only, in localStorage | ⚠️ |

## Challenges

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-CHAL-001 create and code | `POST /quiz/challenge/create` | `full-e2e.mjs`, challenge leg | ✅ |
| REQ-CHAL-002 identical sets | `GET /quiz/challenge/{code}/questions` | `full-e2e` | ✅ |
| REQ-CHAL-003 compare board | `GET /quiz/challenge/{code}/compare` | `full-e2e` | ✅ |
| REQ-CHAL-004 24-hour expiry | `challenges.expires_at` | ⚠️ The expiry edge test is pending | ⚠️ |

## Curriculum and content

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-CURR-001 manifest | `GET /curriculum/manifest` | `route-smoke.mjs` | ✅ |
| REQ-CURR-002 topics | `GET /curriculum/topics` | `route-smoke` | ✅ |
| REQ-CURR-003 bank coverage | The database holds 7,922 questions across 16 subjects and 12 class levels | Database counts recorded on 2026-12-11, including PR #2 | ✅ |
| REQ-CONT-001 question types | `question_types.py` plus `backend/tests/test_question_types.py` | pytest | ✅ |
| REQ-CONT-002 explanations | `questions.explanation`, not null | The schema | ✅ |
| REQ-CONT-003 image questions | `/media/questions/*.svg` | e2e image question rendering, ⚠️ | ⚠️ |

## Admin

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-ADM-001 roles | `ROLE_PERMISSIONS` and admin tokens | ⚠️ The role-permission matrix test is pending | ⚠️ |
| REQ-ADM-002 through 010 dashboard, users, questions, schools, audit, monitor, settings, exports, and cleanup | `routes/admin.py`, with every endpoint verified present | `smoke-auth.mjs` covers the admin token endpoints | ⚠️ A full admin e2e is pending |

## Security and non-functional requirements

| REQ | Implementation | Test or verification | Status |
|---|---|---|---|
| REQ-SEC-001 no secrets in the repo | gitleaks in CI | CI green | ✅ |
| REQ-SEC-002 `JWT_SECRET` required | `config.py` | Startup fails without it; the CI smoke test covers it | ✅ |
| REQ-SEC-003 rate limits | `rate_limit.py` | The CI smoke test asserts the limits | ✅ |
| REQ-SEC-004 security headers | Middleware | The CI smoke test asserts the headers | ✅ |
| REQ-SEC-005 cookie auth | `d17a252` | The CI smoke test covers the cookie leg | ✅ |
| REQ-SEC-006 CORS from the environment | `ALLOWED_ORIGINS` | ⚠️ M2 is complete, so confirm the deployed origin | ⚠️ |
| REQ-SEC-007 child policies | Policy pages plus `policy-check.mjs` and `policy-facts.mjs` | The scripts exist and run locally | ✅ |
| REQ-NFR-001 low-data mobile | A design constraint, plus the PWA | Manual and emulator checks | ⚠️ |
| REQ-NFR-002 PWA offline shell | Service worker | `offlinePractice.test.js` | ⚠️ Partial: the service worker is disabled for now, while saved-pack practice works through IndexedDB |
| REQ-NFR-003 Android app | Capacitor in `android/` | The emulator flow was verified, with historical evidence | ✅ |
| REQ-NFR-004 accessibility | Focus rings, skip-nav, and reduced motion | `verify-reduced-motion.mjs` | ✅ |
| REQ-NFR-005 Postgres | M1 | The migration script was proven, but the run did not happen | ❌ Rejected |
| REQ-NFR-006 public deploy | M2 | Live at `https://kwizbox-gh.fly.dev` since 2026-11-14 | ✅ |
| REQ-NFR-007 Play Store | M4 | Not started | ⬜ |

## Gaps that need attention, from this matrix

1. Unit tests for the math in `scoring.py`, `mastery.py`, and `periods.py` on the backend.
2. Edge cases for pool exhaustion, challenge expiry, and daily determinism.
3. A full admin dashboard e2e and a role matrix test.
4. Checks for account deletion, password change, and avatar updates.