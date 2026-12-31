# ADR 023 | Review a question as issued

31 December 2026 · Phase 2.4 · REQ-QUIZ-014 and REQ-ADM-011

## Decision

Use the completed [online attempt](ADR-007-server-issued-quiz-attempts.md) to prove ownership and recover the exact material. Checking only the current bank could show a teacher a later version. The server stores a question snapshot with its key, reason and report date, separate from the learner. Media references identify resources, so their original bytes still require the reviewed asset history.

Merge equivalent reports by question ID, reason and version, including after a decision. This avoids counts that retries could inflate. The trade-off is that the queue cannot measure how many different learners experienced an issue. Separate issues or changed versions can create new cases. The learner sends no free text. Reports remain available for editorial review after account deletion.

## Staff workflow

Use the existing questions permission. Check the snapshot and record a decision with optimistic concurrency and an atomic audit entry. A correction requires a separate reviewed change. Staff confirm the retest and enter its PR number. The app records that assertion without contacting GitHub. Reopening preserves earlier decisions in the log.

The reporting path cannot publish content, withdraw a question, regrade an attempt or change rewards. Offline packs stay private and duels have no eligible attempt. [The release checklist](../../05-testing/PHASE_2_4_CHECKS.md#release-and-rollback) covers the additive migration and rollback.
