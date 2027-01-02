# REQUIREMENTS.md

> Part of `docs/01-project-planning/`. Requirements with unique identifiers.
> This documents the **as-built** system (verified from code and live DB,
> 2026-11-10) plus non-functional requirements. New requirements get new IDs.
> Traceability: `docs/04-development/TRACEABILITY.md`.

## Identifier scheme

`REQ-<DOMAIN>-<NNN>` — domains: AUTH, QUIZ, CHAL, CURR, ADM, CONT, SEC, NFR.

## Functional requirements — AUTH

| ID | Requirement | Status |
|---|---|---|
| REQ-AUTH-001 | Users can register with nickname, password, class level, optional school code, age and sex | Implemented (age/sex added in `7cb030a`) |
| REQ-AUTH-002 | Users can log in with nickname + password and receive a JWT | Implemented |
| REQ-AUTH-003 | Allow guest play without registration. Keep guest scores off public leaderboards. Explain before play that online progress is saved on the server, does not transfer at signup and is separate from device-local Offline Practice. | Implemented |
| REQ-AUTH-004 | Users can delete their own account (`DELETE /auth/me`) | Implemented |
| REQ-AUTH-005 | Users can change their password (`PUT /auth/me/password`) | Implemented |
| REQ-AUTH-006 | Users can customize an avatar (skin, hat, accessory, gender — `PATCH /auth/me/avatar`) | Implemented |
| REQ-AUTH-007 | Password reset via security question | **Retired** (P0-3, commit `de496c2`); `security_question` columns remain in schema |

## Mascots

Use the youth and SHS 3D models for every mascot. Keep quiz and sign-in
controls usable if graphics or a model download fails. The model selector
preserves the existing account fields in REQ-AUTH-006. The GLBs have fixed
skin tones, clothing and accessories. Keep the supporting foot planted
through every step, including a turn. Respect reduced motion.

## Functional requirements — QUIZ

| ID | Requirement | Status |
|---|---|---|
| REQ-QUIZ-001 | Users can fetch a quiz pack filtered by class level, subject, topic/sub-topic, difficulty, count | Implemented (`POST /quiz/pack`) |
| REQ-QUIZ-002 | Pack responses must **not** leak the correct answer (`answer_index`, `explanation`) | Implemented (verified convention) |
| REQ-QUIZ-003 | Answers are checked server-side with immediate feedback | Implemented (`POST /quiz/check`) |
| REQ-QUIZ-004 | Quiz submission is graded server-side and persisted for registered users | Implemented (`POST /quiz/submit`) |
| REQ-QUIZ-005 | Prefer unseen questions until the pool is exhausted, except for scheduled Free Play reviews under REQ-QUIZ-011 | Implemented (`user_question_seen`) |
| REQ-QUIZ-006 | A daily challenge serves the same questions to everyone for a given UTC date | Implemented |
| REQ-QUIZ-007 | Leaderboards in 5 scopes: global, class, school, weekly, monthly | Implemented |
| REQ-QUIZ-008 | Per-subject and per-topic progress with mastery scores are tracked and exposed | Implemented (`GET /quiz/progress`) |
| REQ-QUIZ-009 | Scoring: Easy 10 / Medium 15 / Hard 25 points, × combo multiplier; streak tracking | Implemented |
| REQ-QUIZ-010 | Badge system (24 badges) evaluated on quiz completion | Implemented (frontend, localStorage) |
| REQ-QUIZ-011 | Free Play can schedule due reviews and related new examples. Both practice modes offer explanations and optional unscored recall after two more answers | [Selection rules](../04-development/ADAPTIVE_PRACTICE.md) |
| REQ-QUIZ-012 | Learners can follow a class-specific journey, daily plan and revision list, retry saved mistakes with optional reviewed guidance, and view strengths and weekly change | [My Learning](../APP_DOCUMENTATION.md#my-learning) |
| REQ-QUIZ-013 | Provide music and event feedback across game modes, persistent mute, independent music and effects levels, and quiet practice. Defer to lesson audio, preserve visual feedback and allow play without sound support. | Implemented on feature branch, device checks pending |
| REQ-QUIZ-014 | Players and online guests may flag an issued question from their own completed online quiz using a preset reason. Retain no learner identity or answer in the report. | [Reporting](../APP_DOCUMENTATION.md#report-a-question) |
| REQ-QUIZ-015 | Score the first completed Daily selection for each learner and UTC draw date. Label later completions as practice. | [Local patch](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md) |
| REQ-QUIZ-016 | Pause when the account shown at quiz issuance differs from the authenticated player. Bind scoring and review to the confirmed owner. | Local patch |

## Functional requirements — CHAL (friend challenges)

| ID | Requirement | Status |
|---|---|---|
| REQ-CHAL-001 | Create a challenge: pick class + subject → receive a 6-letter code | Implemented |
| REQ-CHAL-002 | Joining via code yields the identical question set (deterministic selection) | Implemented |
| REQ-CHAL-003 | Challenge comparison leaderboard with player ranks | Implemented |
| REQ-CHAL-004 | Challenge codes expire after 24 hours | Implemented |
| REQ-CHAL-005 | Reopening an active duel as the same player resumes the first unanswered question. Keep the clock, previous choices and score, and leave the other player’s progress intact. | Implemented |
| REQ-CHAL-006 | Announce a finish only for a saved score. Resolve a lost response for the original player and allow a direct retry of eligible locked answers. | Local patch |

## Functional requirements — CURR (curriculum)

| ID | Requirement | Status |
|---|---|---|
| REQ-CURR-001 | Curriculum manifest endpoint: subjects → class levels → topics → sub-topics | Implemented |
| REQ-CURR-002 | Topics endpoint for quiz selection UI | Implemented |
| REQ-CURR-003 | Content covers B4–B9 and S1–S3 with strand, topic and difficulty labels | Implemented across [28 subject keys in the current catalogue](../02-architecture/DATABASE_SCHEMA.md#reviewed-content) |

## Functional requirements — ADM (admin)

| ID | Requirement | Status |
|---|---|---|
| REQ-ADM-001 | Separate admin authentication with roles (super_admin, question_manager, school_manager, moderator) and permission sets | Implemented |
| REQ-ADM-002 | Dashboard stats: users, questions, sessions, activity | Implemented |
| REQ-ADM-003 | User management: view, activate/deactivate, set class/school | Implemented |
| REQ-ADM-004 | Question CRUD + activate/deactivate + search/filter | Implemented |
| REQ-ADM-005 | School code management with expiry and use limits | Implemented |
| REQ-ADM-006 | Audit log of admin actions | Implemented |
| REQ-ADM-007 | Live monitor of active play | Implemented |
| REQ-ADM-008 | CSV exports: questions, users, sessions/leaderboards | Implemented |
| REQ-ADM-009 | System settings management | Implemented |
| REQ-ADM-010 | Guest cleanup (delete guest users) | Implemented |
| REQ-ADM-011 | Staff with questions permission can examine reported material, record decisions, reopen cases and attest to a retested correction without editing scores or publishing questions. | [Review](../APP_DOCUMENTATION.md#review-a-question-as-a-teacher) |

## Functional requirements — CONT (content)

| ID | Requirement | Status |
|---|---|---|
| REQ-CONT-U1 | Online Free Play supports typed and choice-based blanks and picture identification. Each of the 60 pilot items must match an indicator, two independent answer checks and a reviewed key. | Released in v53 |
| REQ-CONT-U2 | Grade exact sets of two or three and sequences of four in online Free Play. Preserve revision, notebook and first-attempt scoring. Each class and subject pair has five questions of each format with a cited indicator and two independent blind keys. | Released in v56 |
| REQ-CONT-U3 | Grade four connections per question. Provide keyboard, tap, drag, zoom, descriptions and corrections. Review 60 matches and 30 diagram tasks against the curriculum, two blind keys and the rendered artwork. | Released in PR #97 |
| REQ-CONT-U4 | Offer complete three-question passage groups in online English Free Play. Pause the speed timer for reading, support adjustable text and show evidence after answering. Check every passage and question against curriculum, answer and readability criteria. | First release in PR #103 |
| REQ-CONT-U5 | Support keyboard and keypad calculations in online BS4–BS6 Mathematics. Enforce requested notation, omit speed bonuses and provide two hints, working space and solution steps. Require curriculum references, two independent answers and arithmetic verification per question. | Implemented on the Upgrade 5 branch |
| REQ-CONT-U6 | Provide 60 recordings and 120 reviewed English listening questions for BS4–BS6. Support untimed playback, replay, speed control, transcript assistance, dictation and revision. Require curriculum mapping, two independent answer checks, transcript and audio review. | Verified live in v61 |
| REQ-CONT-001 | Multiple question types: mcq (4 options), true_false (2 options), image_mcq (with diagram) | Implemented (DB currently: 7,636 mcq + 74 image_mcq; true_false supported by code) |
| REQ-CONT-002 | Every question carries a 1–4 sentence explanation | Implemented |
| REQ-CONT-003 | Image questions served from `/media/questions/*.svg` (10 diagrams) | Implemented |

## Non-functional requirements

| ID | Requirement | Status |
|---|---|---|
| REQ-SEC-001 | No secrets in code or git history; CI secret scanning (gitleaks) | Implemented |
| REQ-SEC-002 | JWT secret must come from env (no default) | Implemented |
| REQ-SEC-003 | Rate limiting on sensitive endpoints | Implemented (slowapi) |
| REQ-SEC-004 | Security headers on responses | Implemented (hardening commits) |
| REQ-SEC-005 | Cookie-based auth support (hardened alternative to localStorage JWT) | Implemented (`d17a252`) |
| REQ-SEC-006 | CORS restricted via `ALLOWED_ORIGINS` env | Implemented |
| REQ-SEC-007 | Child-appropriate data handling with public Privacy/Terms/Cookie policies | Implemented (policy pages + `policy-check` tests) |
| REQ-NFR-001 | Mobile-first, low-data operation on low-end Android over 3G | Implemented (design constraint) |
| REQ-NFR-002 | PWA: installable, offline app shell via service worker | Implemented |
| REQ-NFR-003 | Android app via Capacitor (`com.kwizbox.app`), APK buildable | Implemented |
| REQ-NFR-004 | Accessibility: focus rings, skip-nav, `prefers-reduced-motion` support | Implemented (incl. JS-motion guards) |
| REQ-NFR-005 | Postgres (Supabase) as production database | **Rejected (M1)** — owner kept SQLite |
| REQ-NFR-006 | Public backend deployment (Fly.io) | **Implemented 2026-11-14** — <https://kwizbox-gh.fly.dev> |
| REQ-NFR-007 | Play Store publication | **Pending (M4)** |

## Acceptance criteria convention

A requirement is "Done" only when: implemented in code, covered by at least one
automated or scripted check (see TRACEABILITY), and recorded in TEST_RESULTS
with the actual command and outcome.

## 2026-12-24 | Live duel chat

Updated 29 December for Phase 1. Only the host and the first opponent
may exchange preset replies. Guests may be that opponent. Keep room mute,
allow families to switch off all chat in this browser and let either player
block or report the other. Keep message contents out of reports. See
[ADR 021](../07-project-history/decisions/ADR-021-duel-controls.md).
