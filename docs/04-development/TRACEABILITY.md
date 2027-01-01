# Traceability

Part of `docs/04-development/`. This file follows requirements to features to
implementation to tests to verification. It is updated whenever requirements,
endpoints or tests change. Requirement definitions live in
`docs/01-project-planning/REQUIREMENTS.md`.

Legend: Yes verified · Partial implemented, check not automated · Todo pending milestone

## Auth

Registration, login, guest mode, account deletion, password change and avatar
updates, plus the retired reset flow.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-AUTH-001 register | `POST /auth/register` (`routes/auth.py`) | `e2e-register.mjs`, CI smoke | Yes |
| REQ-AUTH-002 login/JWT | `POST /auth/login`, `src/auth.py` | `smoke-auth.mjs` (CI) | Yes |
| REQ-AUTH-003 guest mode | `POST /auth/guest` | `e2e-guest.mjs`, `full-e2e.mjs` | Yes |
| REQ-AUTH-004 account deletion | `DELETE /auth/me` | Partial manual verify pending | Partial |
| REQ-AUTH-005 password change | `PUT /auth/me/password` | Partial | Partial |
| REQ-AUTH-006 avatar | `PATCH /auth/me/avatar` | Partial | Partial |
| REQ-AUTH-007 reset (retired) | columns remain; flow removed (`de496c2`) | n/a (documented dead-end) | Yes |

## Quiz

Packs, the no-answer-leak rule, per-answer checks, session submission, repeat
prevention, daily challenges, the five leaderboard scopes, progress and mastery,
scoring rules, and badges.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-QUIZ-001 pack by filters | `POST /quiz/pack` | `smoke-auth.mjs`, e2e scripts | Yes |
| REQ-QUIZ-002 no answer leak | `QuestionOut` schema omits key fields | CI smoke asserts response shape | Yes |
| REQ-QUIZ-003 per-answer check | `POST /quiz/check` | e2e scripts | Yes |
| REQ-QUIZ-004 submit + persist | `POST /quiz/submit` | `full-e2e.mjs` | Yes |
| REQ-QUIZ-005 no repeats | `user_question_seen` logic in `routes/quiz.py` | Partial pool-exhaustion edge case test pending | Partial |
| REQ-QUIZ-006 daily challenge | daily seeding in pack logic | Partial | Partial |
| REQ-QUIZ-007 leaderboards ×5 scopes | `GET /quiz/leaderboard` | e2e scripts | Yes |
| REQ-QUIZ-008 progress + mastery | `GET /quiz/progress`, `progress.py`, `mastery.py` | Partial unit tests for mastery math pending | Partial |
| REQ-QUIZ-009 scoring rules | `scoring.py` | Partial unit tests pending | Partial |
| REQ-QUIZ-010 badges | `frontend/src/badges.js` | Partial frontend-only, localStorage | Partial |
| REQ-QUIZ-013 game audio | `frontend/src/soundEngine.js`, `soundtrack.js`, `soundCues.js` and `components/SoundController.jsx` | `sound.test.js`, `e2e-sound.mjs`, `static_gameplay_audit.rs` | Physical devices pending |
| REQ-QUIZ-015 Daily credit | `routes/quiz.rs`, quiz and summary screens | `gameplay_integrity.rs`, `learning.rs`, `score-recovery.mjs` | Local |
| REQ-QUIZ-016 displayed player | `/quiz/pack`, `auth.jsx`, `Quiz.jsx` | `gameplay_integrity.rs`, `security_parity.rs`, `score-recovery.mjs` | Local |

## Challenges

Creating a challenge and its code, the identical question set for joiners, the
compare board, and the 24-hour expiry.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-CHAL-001 create + code | `POST /quiz/challenge/create` | `full-e2e.mjs` (challenge leg) | Yes |
| REQ-CHAL-002 identical sets | `GET /quiz/challenge/{code}/questions` | full-e2e | Yes |
| REQ-CHAL-003 compare board | `GET /quiz/challenge/{code}/compare` | full-e2e | Yes |
| REQ-CHAL-004 24 h expiry | `challenges.expires_at` | Partial expiry edge test pending | Partial |
| REQ-CHAL-006 confirmed results | `routes/challenge.rs`, `duel.js`, `duelResult.js`, `Quiz.jsx` | `gameplay_integrity.rs`, `duelResult.test.js`, `score-recovery.mjs` | Local |

## Curriculum and content

The manifest, the topic list, question bank coverage, question types, explanations
and image questions.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-CURR-001 manifest | `GET /curriculum/manifest` | `route-smoke.mjs` | Yes |
| REQ-CURR-002 topics | `GET /curriculum/topics` | route-smoke | Yes |
| REQ-CURR-003 bank coverage | DB verified 7,922 Q / 16 subjects / 12 levels | DB counts (recorded 2026-12-11, incl. the 32 later additions) | Yes |
| REQ-CONT-001 question types | `question_types.py` + `backend/tests/test_question_types.py` | pytest | Yes |
| REQ-CONT-002 explanations | `questions.explanation` (NOT NULL) | schema | Yes |
| REQ-CONT-003 image questions | `/media/questions/*.svg` | e2e image question rendering Partial | Partial |

## Admin

Roles and the single row covering the dashboard, users, questions, school codes,
audit, monitor, settings, exports and cleanup. All admin endpoints are verified
present in `routes/admin.py`, and `smoke-auth.mjs` covers the admin token endpoints.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-ADM-001 roles | `ROLE_PERMISSIONS`, admin tokens | Partial role-permission matrix test pending | Partial |
| REQ-ADM-002..010 dashboard/users/questions/schools/audit/monitor/settings/exports/cleanup | `routes/admin.py` (all endpoints verified present) | `smoke-auth.mjs` covers admin token endpoints | Partial full admin e2e pending |

## Security and non-functional

Secret handling, JWT requirements, rate limits, security headers, cookie auth,
CORS, child policies, and the non-functional requirements for mobile data, offline
shell, Android, accessibility, Postgres, public deploy and the Play Store.

| REQ | Implementation | Test/verification | Status |
|---|---|---|---|
| REQ-SEC-001 no secrets in repo | gitleaks in CI | CI green | Yes |
| REQ-SEC-002 JWT_SECRET required | `config.py` | startup fails without it; smoke CI | Yes |
| REQ-SEC-003 rate limits | `rate_limit.py` | CI smoke asserts limits | Yes |
| REQ-SEC-004 security headers | middleware | CI smoke asserts headers | Yes |
| REQ-SEC-005 cookie auth | `d17a252` | CI smoke (cookie leg) | Yes |
| REQ-SEC-006 CORS env-driven | `ALLOWED_ORIGINS` | Partial prod-origin finalization in M2 | Partial |
| REQ-SEC-007 child policies | policy pages + `policy-check.mjs`, `policy-facts.mjs` | scripts exist, run locally | Yes |
| REQ-NFR-001 low-data mobile | design constraint; PWA | manual + emulator | Partial |
| REQ-NFR-002 PWA offline shell | service worker | `offlinePractice.test.js` | Yes |
| REQ-NFR-003 Android app | Capacitor `android/` | emulator flow verified (historical evidence) | Yes |
| REQ-NFR-004 accessibility | focus rings, skip-nav, reduced motion | `verify-reduced-motion.mjs` | Yes |
| REQ-NFR-005 Postgres | M1 rejected by owner; SQLite stays in production | migration script proven, run not required | Todo |
| REQ-NFR-006 public deploy | M2, live at <https://kwizbox-gh.fly.dev> | public URL verified, M2 complete | Yes |
| REQ-NFR-007 Play Store | M4 | None | Todo |

## Gaps requiring attention

Four areas still need work. The backend math for `scoring.py`, `mastery.py` and
`periods.py` has no unit tests yet. Edge cases around pool exhaustion, challenge
expiry and daily determinism are untested. A full admin dashboard e2e plus a role
matrix test is missing. And account deletion, password change and avatar checks
are still manual.