# ADR 025 | Confirm quiz ownership and final scores

1 January 2027 · Local patch for `4b9c20c`

## Context

The January gameplay audit reproduced three problems. An old tab could start a new account’s quiz, a lost reply could leave both players unsure whether a duel had finished, and separate attempts on one Daily selection could all earn points. This decision extends [server-issued attempts](ADR-007-server-issued-quiz-attempts.md) and [duel recovery](ADR-024-duel-resume.md).

## Decisions

### Identity at issuance

The web client sends the player it displays with the pack request. The Rust handler compares this value with the authenticated identity on that request, including guests and the anonymous case. A mismatch stops issuance before any rows are written. The web client refreshes the account and waits for a new choice. It checks the returned owner before displaying questions and uses that owner for review. Checks and submissions still use the immutable attempt owner. A separate preliminary account request alone would leave a window for another tab to switch accounts.

### First Daily completion

The owner chose one scored completion per learner, UTC day and selection. The UTC date comes from the instant Rust draws the pack. This keeps a round open across midnight attached to the questions it received. Class, subject, difficulty, topic and subtopic identify the Daily selection. Pack length, order and exclusions do not change it. Each authenticated guest has a distinct identity. Anonymous practice earns no account credit.

An open attempt reserves nothing. The first valid submission to commit takes the scored place, including a zero score. The existing SQLite write transaction checks for an earlier completion after handling exact retries. The check uses the stored, server-serialized Daily configuration and the issuance-day interval for this user. Two tabs can both start before either finishes. The server decides on completion and returns the saved decision on retry.

Replays keep feedback, accuracy and answer streaks for review. A `practice` session adds zero points, changes no learning or leaderboard totals and grants no rewards. No historical score is adjusted. No new table or schema migration is required. Keep the serialization of existing selection fields stable, or migrate the comparison before changing their representation. Retain completed attempts through the active replay window.

### Confirmed Duo results

The user chose to keep question selection unchanged for new rooms. Existing rooms continue using their saved packs. The scoring transaction computes the best streak from saved choices in order and signals `score_saved` after commit. The signal carries no identity or points. A rival checks the official board on that signal and on connection. A client progress message at 12/12 alone cannot announce a finish.

When a submission lacks confirmation, check the original player’s row in the original room. A failed lookup offers another lookup. An absent row permits a retry only when the server finds an eligible seat and a complete set of locked answers in a valid room. A retry reuses the original payload. A committed row wins even if the room subsequently expires. A cold return after commit can recover the official score, but the server has discarded the temporary choices. The client explains why answer review is unavailable in that case.

## Compatibility and verification

Release the service and client together. Older API callers can omit the new pack precondition. Already-open old tabs need a refresh for the new account and result handling. Restoring older application code would remove the new guards. It would leave the historical records in place.

See [test evidence](../../05-testing/TEST_RESULTS.md) and `frontend/tests/score-recovery.mjs`. Other restart modes, live seat identity, timer and activity-date changes are outside this decision.
