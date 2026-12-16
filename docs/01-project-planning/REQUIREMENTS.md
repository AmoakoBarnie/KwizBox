# REQUIREMENTS.md

Part of `docs/01-project-planning/`. Requirements with unique identifiers.

This document describes the system as built, checked against the code and the live database on 2026-12-11, plus the non-functional requirements. New requirements get new IDs. Traceability lives in `docs/04-development/TRACEABILITY.md`.

## Identifier scheme

`REQ-<DOMAIN>-<NNN>`. The domains are AUTH, QUIZ, CHAL, CURR, ADM, CONT, SEC, and NFR.

## Functional requirements: AUTH

| ID | Requirement | Status |
|---|---|---|
| REQ-AUTH-001 | Users can register with a nickname, password, class level, optional school code, age, and sex | Implemented (age and sex added in `7cb030a`) |
| REQ-AUTH-002 | Users can log in with a nickname and password and receive a JWT | Implemented |
| REQ-AUTH-003 | Anyone can play as a guest with a nickname and class level, using a device-local session. Guests are graded but not persisted to leaderboards | Implemented |
| REQ-AUTH-004 | Users can delete their own account with `DELETE /auth/me` | Implemented |
| REQ-AUTH-005 | Users can change their password with `PUT /auth/me/password` | Implemented |
| REQ-AUTH-006 | Users can customize an avatar (skin, hat, accessory, and gender) with `PATCH /auth/me/avatar` | Implemented |
| REQ-AUTH-007 | Password reset through a security question | Retired (P0-3, commit `de496c2`). The `security_question` columns remain in the schema. |

## Functional requirements: QUIZ

| ID | Requirement | Status |
|---|---|---|
| REQ-QUIZ-001 | Users can fetch a quiz pack filtered by class level, subject, topic or sub-topic, difficulty, and count | Implemented (`POST /quiz/pack`) |
| REQ-QUIZ-002 | Pack responses must not leak the correct answer (`answer_index` or `explanation`) | Implemented, and verified by convention |
| REQ-QUIZ-003 | Answers are checked server-side with immediate feedback | Implemented (`POST /quiz/check`) |
| REQ-QUIZ-004 | Quiz submission is graded server-side and persisted for registered users | Implemented (`POST /quiz/submit`) |
| REQ-QUIZ-005 | Logged-in users do not get questions they have already seen until the pool is exhausted | Implemented (`user_question_seen`) |
| REQ-QUIZ-006 | A daily challenge serves the same questions to everyone for a given UTC date | Implemented |
| REQ-QUIZ-007 | Leaderboards in five scopes: global, class, school, weekly, and monthly | Implemented |
| REQ-QUIZ-008 | Per-subject and per-topic progress with mastery scores are tracked and exposed | Implemented (`GET /quiz/progress`) |
| REQ-QUIZ-009 | Scoring: Easy 10, Medium 15, Hard 25 points, multiplied by the combo multiplier, with streak tracking | Implemented |
| REQ-QUIZ-010 | A badge system with 24 badges, evaluated when a quiz completes | Implemented (frontend, localStorage) |

## Functional requirements: CHAL (friend challenges)

| ID | Requirement | Status |
|---|---|---|
| REQ-CHAL-001 | Create a challenge by picking class and subject, then receive a 6-letter code | Implemented |
| REQ-CHAL-002 | Joining by code yields the identical question set through deterministic selection | Implemented |
| REQ-CHAL-003 | A challenge comparison leaderboard with player ranks | Implemented |
| REQ-CHAL-004 | Challenge codes expire after 24 hours | Implemented |

## Functional requirements: CURR (curriculum)

| ID | Requirement | Status |
|---|---|---|
| REQ-CURR-001 | Curriculum manifest endpoint: subjects, class levels, topics, then sub-topics | Implemented |
| REQ-CURR-002 | Topics endpoint for the quiz selection UI | Implemented |
| REQ-CURR-003 | Content covers B4–B9, S1–S3, and SHS 1–3 across 16 subjects, tagged by strand, topic, and difficulty | Implemented (7,922 questions verified 2026-12-11) |

## Functional requirements: ADM (admin)

| ID | Requirement | Status |
|---|---|---|
| REQ-ADM-001 | Separate admin authentication with roles (super_admin, question_manager, school_manager, moderator) and permission sets | Implemented |
| REQ-ADM-002 | Dashboard stats: users, questions, sessions, and activity | Implemented |
| REQ-ADM-003 | User management: view, activate or deactivate, set class and school | Implemented |
| REQ-ADM-004 | Question CRUD, activate or deactivate, search and filter | Implemented |
| REQ-ADM-005 | School code management with expiry and use limits | Implemented |
| REQ-ADM-006 | Audit log of admin actions | Implemented |
| REQ-ADM-007 | Live monitor of active play | Implemented |
| REQ-ADM-008 | CSV exports: questions, users, sessions, and leaderboards | Implemented |
| REQ-ADM-009 | System settings management | Implemented |
| REQ-ADM-010 | Guest cleanup (delete guest users) | Implemented |

## Functional requirements: CONT (content)

| ID | Requirement | Status |
|---|---|---|
| REQ-CONT-001 | Multiple question types: mcq (4 options), true_false (2 options), and image_mcq with a diagram | Implemented. The database holds 7,761 MCQ, 80 image MCQ, and 17 true/false questions |
| REQ-CONT-002 | Every question carries a 1–4 sentence explanation | Implemented |
| REQ-CONT-003 | Image questions are served from `/media/questions/*.svg` (10 diagrams) | Implemented |

## Non-functional requirements

| ID | Requirement | Status |
|---|---|---|
| REQ-SEC-001 | No secrets in code or git history; CI secret scanning with gitleaks | Implemented |
| REQ-SEC-002 | The JWT secret must come from the environment, with no default | Implemented |
| REQ-SEC-003 | Rate limiting on sensitive endpoints | Implemented (slowapi) |
| REQ-SEC-004 | Security headers on responses | Implemented (hardening commits) |
| REQ-SEC-005 | Cookie-based auth, the hardened alternative to a localStorage JWT | Implemented (`d17a252`) |
| REQ-SEC-006 | CORS restricted through the `ALLOWED_ORIGINS` environment variable | Implemented |
| REQ-SEC-007 | Child-appropriate data handling with public Privacy, Terms, and Cookie policies | Implemented (policy pages plus `policy-check` tests) |
| REQ-NFR-001 | Mobile-first, low-data operation on low-end Android over 3G | Implemented as a design constraint |
| REQ-NFR-002 | PWA: installable, with an offline app shell through a service worker | Partial. The app is installable and supports offline practice through IndexedDB, but the service worker is disabled for now |
| REQ-NFR-003 | Android app through Capacitor (`com.kwizbox.app`), with a buildable APK | Implemented |
| REQ-NFR-004 | Accessibility: focus rings, skip-nav, and `prefers-reduced-motion` support | Implemented, including guards for JavaScript motion |
| REQ-NFR-005 | Postgres (Supabase) as the production database | Rejected under M1. The owner kept SQLite |
| REQ-NFR-006 | Public backend deployment on Fly.io | Implemented 2026-11-14 at <https://kwizbox-gh.fly.dev> |
| REQ-NFR-007 | Play Store publication | Pending under M4 |

## Acceptance criteria convention

A requirement counts as done only when it is implemented in code, covered by at least one automated or scripted check (see TRACEABILITY), and recorded in TEST_RESULTS with the actual command and outcome.