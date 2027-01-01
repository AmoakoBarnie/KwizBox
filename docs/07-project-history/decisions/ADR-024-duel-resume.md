# ADR 024 | Resume each player’s Live Duel

1 January 2027 · Extends the challenge contract in [ADR 007](ADR-007-server-issued-quiz-attempts.md).

A room code identifies a pack. It cannot tell which answers a player has seen. Browser storage can disappear or be shared across accounts. The socket keeps only temporary display information.

Save progress in SQLite under the existing challenge session. The host and first opponent can play. Keep the lobby pack public and start the player’s clock only on entry to the quiz. Serialize changes with final scoring in a writer transaction. Return feedback only after committing the choice. An exact retry of the latest answer recovers a lost reply. The next clock interval starts at that commit, so it includes reading feedback and time away. Duel points still depend only on correctness and difficulty.

This adds one small database update to each answer check. The app needs a connection to confirm the answer. No answer keys are copied into the progress table. Rebuild feedback for saved choices against the validated pack. Final grading requires the same choices and removes the temporary record. [API contract](../../02-architecture/API_DOCUMENTATION.md#live-duel-progress) and [schema](../../02-architecture/DATABASE_SCHEMA.md#duel_progress) describe recovery and cleanup.

Ship Rust and the web client together. Migration 0011 is additive. Keep the table on rollback. Older bundles cannot restore pending choices or enforce this flow, and old in-memory answers cannot be recovered after a reload. Legacy direct submission remains available for eligible players who have never started the new play flow. Guest recovery requires the original session. This change addresses restarts, without attempting to prevent outside help.
