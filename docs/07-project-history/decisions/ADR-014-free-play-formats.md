# ADR 014 | Introduce new question formats in Free Play

26 December 2026 · Implemented on the Upgrade 1 branch

## Decision

Use the existing reviewed catalogue, four choices and frozen attempt snapshot. A typed question hides the review options before the response. The server maps the answer to the matching option or −1 for a miss outside that set. This preserves existing score and progress calculations without keeping raw learner input.

Clients explicitly opt into mixed formats. A connection-local SQLite view keeps competitive, offline and older clients on the classic pool. Admin editing cannot add unreviewed content to a reviewed learner catalogue. No permanent table migration is needed.

## Limits

This first version covers one word or one unsigned whole number. Free-form sentences, alternative spellings and fractional answers require new editorial rules. Two out-of-set incorrect responses count as the same miss when retrying a completed submission.
