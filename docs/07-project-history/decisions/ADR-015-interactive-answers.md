# ADR 015 | Grade interactive answers in Free Play

27 December 2026 · Implemented on the Upgrade 2 branch

## Decision

Keep four distinct choices and the frozen attempt model from [ADR 014](ADR-014-free-play-formats.md). An explicit client capability enables both formats in online Free Play. Keep the previous question pool for Daily, duels and offline packs.

A learner sends an array of original option indices. The server accepts only complete answers of the right size. It compares the exact set for multiple answers and the full sequence for ordering. A permuted set is the same submission on retry. A changed sequence is a different submission. The response includes arrays so a learner client can render the answer without knowing the storage encoding.

## Trade-offs

The [codec](../../../backend-rust/src/routes/quiz/interactive.rs) stores a four-bit set or four one-based decimal digits. This lets existing attempt snapshots, progress and scoring keep integer equality. A separate answer table would allow more choices and partial credit but would also need a migration and a new replay contract. The current design supports exactly four options and awards full credit or zero. Extending it requires a separately versioned format.

Admin tools edit the stored bank. Publishing reviewed content still requires a mapped catalogue row, review evidence and an active database match. The [batch evidence](../../05-testing/UPGRADE_2_REVIEW.json) binds every reviewed item to a content hash, two blind keys and a NaCCA page.
