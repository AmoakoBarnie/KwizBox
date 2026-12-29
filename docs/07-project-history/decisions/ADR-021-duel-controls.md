# ADR 021 | Duel replies and player controls

29 December 2026 · Phase 1.3. Replaces the sender names, typed input and content filtering rules of [ADR 012](ADR-012-duel-chat.md).

A duel can start before the other player is known. Neither age nor a guardian relationship is verified. Restricting the keyboard on one client would leave older clients free to send arbitrary text. Both seats therefore use the same nine preset replies, enforced by Rust. The existing two-seat limits, room expiry, rate limit, mute and in-memory history continue. Keep the quick replies visible under a safety reminder. The family switch disables chat on one browser across profiles. It is reversible and provides no age or guardian verification.

Chat labels messages as You or Opponent. Confirmation uses the original seat tag even after a refresh. A change of player closes a pending action. A confirmed block stops chat in either direction for this pair of accounts. Reporting adds a timestamp to the same pair. Staff with the users permission review aggregate reports in Users. A repeated report does not increase the count. Deletion of either account clears the pair. Guest identifiers last only for that guest record. No transcript is stored with a report. Neither a block nor a report affects grades or prevents gameplay.

Release the web app and Rust service together after a verified private backup. Migration 0008 is additive. On rollback, preserve the table and avoid reinstating an older chat service that ignores existing blocks. Keep free typing unavailable pending a separate decision about adult controls and moderation.
