# SCOPE.md

> Part of `docs/01-project-planning/`. What is in and out of scope, and the
> rule for changing it. Reflects the owner's decisions on the release path
> and what is out of scope.

### January gameplay scoring patch

Cover owner verification for online packs, one credited completion per Daily selection and UTC draw date, and official Duo result recovery. Keep the current selection algorithm for new Duo rooms and preserve existing rooms and scores. See [ADR 025](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md).

### Question reports

Include signed-in and guest reports on owned, completed online quiz attempts, plus staff decisions and correction retests. Offline work stays on the device. Duel scoring uses a different record and is outside this reporting flow. Editing the reviewed bank, retroactive grading, free-text messaging and new staff roles are outside this change.

### Free Play pilot

The BS4–BS6 pilot introduces typed blanks, choice-based blanks and picture identification in online Free Play. New rows require curriculum and answer review. Expansion into Daily, Live Duel and offline packs is separate work.

### Interactive Free Play

Upgrade 2 covers reviewed multiple-answer and ordering questions, admin authoring, feedback and unscored review. The first 90 entries cover BS4–BS6 English, Mathematics and Science. Daily, duel and offline packs keep their existing question types.

### Matching and diagrams

Upgrade 3 adds four-pair matching, numbered diagram labelling and their review controls in online Free Play for BS4–BS6. It uses 18 original SVGs. Daily, duels, offline packs and clients without format support keep their existing question pools.

Upgrade 4 covers online BS4–BS6 English reading practice. The 30 original passages and 90 single-answer questions include curriculum references, independent answer checks, readability review and supporting text. Each passage stays available in feedback and revision.

Upgrade 5 adds optional online calculation practice for BS4–BS6 Mathematics. It includes 120 original problems, fixed units, exact numeric grading, progressive hints, a private working space, step-by-step feedback and unscored review. Daily, duels and offline downloads keep their existing pools.

## In scope for the remaining release path (M3-M4)

M1, the SQLite-to-Postgres migration, was rejected on 2026-11-11 and is not
in this list. M2, the Fly.io deployment, is done (2026-11-14).

1. Android APK rebuild: point `VITE_API_URL` at the public backend, rebuild debug and release builds.
2. Play Store submission: developer account, listing (screenshots, description, privacy policy), signed release artifact.
3. Release hardening completion: finish REMEDIATION_PLAN/HARDENING_LOG items (P0/P1/P2), CORS finalization for the deployed frontend origin.
4. Maintenance of the existing feature set: auth, quiz, challenges, leaderboards, admin, content tooling.

## 2026-12-26 | Personal learning

REQ-QUIZ-012 covers a learner’s own journey, daily plan, revision recommendations, mistake notebook, mastery map, weekly report and guided tutor. The feature uses the existing Rust service, graded attempts and reviewed catalogue.

## 2026-12-25 | Learning through questions

Within the chosen filters, Free Play can select related new examples and spaced reviews. Free Play and Offline Practice can revisit a checked answer for practice. Competition questions and official scoring stay fixed. See REQ-QUIZ-011.

## In scope: standing concerns

- Question bank quality and growth, reviewed additions only (for example PR #2).
- Security and privacy of a children's app, with OWASP-aligned review stages.
- Documentation and memory upkeep (the system established 2026-11-10).

## Out of scope for now (the roadmap's Later queue; do not start without approval)

- Offline quiz packs beyond the PWA shell (low-connectivity areas).
- Push notifications (daily reminders, streak alerts).
- Multi-language (Twi, Ga, Ewe).
- Cross-learner analytics dashboards (popular topics, weak areas, engagement).
- Automatic level changes beyond the learner’s chosen filters.
- Monetization and payments.

## Scope-change rule

Anything that moves between these lists is a decision, not drift. It gets an
ADR if the change is architectural, a new REQ-ID in `REQUIREMENTS.md`, and
owner approval before work starts. Feature requests that arrive during a
milestone go to the roadmap's "Next" queue, not into the current sprint.
## 2026-12-24 | Private live duel messages

Two-player chat covers the lobby, quiz and immediate post-game exchange.
There is no public channel, attachment upload or persistent inbox.
