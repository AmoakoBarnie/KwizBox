# Gameplay scoring patch | 1 January 2027

This handoff covers the first change set from the January gameplay audit. See [ADR 025](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md) and [test results](TEST_RESULTS.md).

## Player changes

- Free Play and Daily pause if another tab has changed the active learner.
- The first Daily finish for each learner, selection and UTC draw day counts. Replays show answer review as practice.
- Duo checks the saved score after a lost reply and offers a direct retry with locked choices when eligible. The rival’s confirmed finish survives reconnects. New saved plays use the best streak from the locked answers.

## Resolved findings

- **Duo final status.** The client announced a finish with the final answer and treated a lost response as an unofficial result. A committed score now signals a board refresh. A player can check an uncertain save and retry a missing eligible result.
- **Shared browser.** Another tab could change the session before pack issuance. The server now checks the displayed player on the pack request and the client verifies the response owner.
- **Daily credit.** Distinct attempts could each earn points. The owner chose one scored finish per learner, selection and UTC day. The grading transaction enforces it, even across tabs.

Regression coverage is in `gameplay_integrity.rs` and `score-recovery.mjs`. See [ADR 025](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md).

## Implementation notes

Authentication at pack issuance and the UI’s displayed identity can diverge across tabs. Bind the expectation to the issuance request itself. For Daily, use the UTC draw timestamp and server-issued selection, then decide credit under the submission write lock after exact retry handling. A duel submit can fail in transit after a successful commit. Resolve the official row by code and player ID. The compare endpoint’s accuracy is a percentage, submit’s is a fraction, and `my_rank` can refer to the creator. Compute the display fraction from correct and total.

## Release checks

Keep Rust and the web client together. Existing tabs must refresh to send the displayed player precondition. Run the normal backup and restore checks before any approved deployment. No historical points or active rooms need a migration.
