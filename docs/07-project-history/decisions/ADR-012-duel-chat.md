# ADR 012 | Private duel chat

Partly superseded by [ADR 021](ADR-021-duel-controls.md) on 29 December 2026.

Accepted 24 December 2026. The owner chose typed chat, quick replies,
room limits and mute for live duels.

## Design

The existing progress socket accepts display names and code-only
connections. It can signal that chat changed, but cannot carry chat
content. Authenticated GET and POST requests under
`/quiz/challenge/{code}/chat` check the current user, challenge expiry,
host and earliest non-host session. The host can write before anyone
joins. The first player to join by code can see the greeting. No other
player can read or post. A valid guest session can occupy that second
seat. The server supplies sender names.

The live Rust service keeps up to 30 messages per room in memory on its
single process. Retention is 30 minutes with a periodic cleanup. Access
ends five minutes after completion or at challenge expiry, whichever
comes first. No chat table, transcript export, persistent client message
cache or changes to grading are required. Multi-instance deployment
would require coordinated storage and notifications. The historical
Python reference does not serve chat.

## Safeguards and limitations

The API caps messages at 160 characters and 15 sends per player per
minute. It rejects common links, contact details and control characters.
These checks cannot detect every harmful or disguised message. Text is
rendered as text, with no attachments or clickable links. The first
joiner has access, so learners should only give the code to a trusted
friend. Mute hides chat for this duel on this device. Messages are not
end-to-end encrypted. The server can read them to deliver them.

The mobile UI collapses chat during play. If the live relay is unavailable,
an open chat falls back to periodic refresh. If chat is unavailable,
the quiz and leaderboard continue to work.
