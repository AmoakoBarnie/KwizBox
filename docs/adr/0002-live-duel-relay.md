# ADR 0002: Live duels over a thin, display-only WebSocket relay

- **Status:** Accepted (2026-11-12)
- **Context:** Engagement upgrade Group D. Make friend challenges feel live, so you can see who joined and watch the rival advance, without weakening the existing server-authoritative scoring model.

## Decision

A duel is a friend challenge. There is no separate duel entity, no second question generator and no client-trusted score path.

1. The room key is the challenge code. The creator gets a 6-character code from the existing `/quiz/challenge/create` endpoint. Both players join the same deterministic question pack through `/quiz/challenge/{code}/questions`.
2. The WebSocket is display only. `GET /ws/duel/{code}?nickname=…` upgrades to WebSocket and keeps an in-memory room of connected players per code. It relays:
   - `joined`, a private snapshot with you, the current players and peers' last progress
   - `presence`, unique nicknames and a count
   - `progress`, the question index, total, correct so far and the display score
   - `finished`, the final display score, correct and total
   - `left`

   It never accepts answers, never grades, never writes to the database and never changes challenge status.
3. Scores stay server-authoritative. The only score that counts is the response from `POST /quiz/challenge/{code}/submit`, which re-grades every answer against stored answer keys and marks the challenge completed once two distinct players have submitted.
4. Identity. During the handshake the server reads the existing HttpOnly `kwizbox_access` cookie and uses the account nickname when present, so a signed-in player cannot impersonate another by editing the query string. Cookie-less or guest callers fall back to a sanitised `nickname` query value, accepting letters, digits, spaces, `.`, `-` and `'`, with a maximum of 24 characters.
5. Robustness. Messages are JSON and capped at 4 KB, and unknown types are ignored. Numeric fields are clamped, and a late `progress` can never un-finish a player. Rooms are capped at 32 connections and deleted when empty. The client reconnects with capped exponential backoff from 1 s to 15 s.
6. Dev transport. Vite proxies `/ws` to `ws://127.0.0.1:8001` so the handshake is same-origin and the auth cookie is sent, mirroring the fetch API. Production uses the same origin as the app, with `wss://` under HTTPS.

## Consequences

- No new dependency: FastAPI and Starlette WebSockets, no broker, no database migration, no challenge changes.
- The relay is intentionally single-process. Rooms live in the worker's memory. A future multi-worker deployment must add a shared pub/sub layer, such as Redis, or sticky sessions. Until then the feature degrades gracefully, players simply do not see each other, while the quiz and official scoring keep working.
- Cheating the display board is possible by design. A modified client could send fake progress. It cannot affect the leaderboard, badges or XP.
- Chat and moderation are out of scope. There is no chat message type.

## Verification

- Backend: `backend/tests/test_duel_ws.py` (3 tests), covering presence, relay, clamping, late-joiner snapshot, nickname sanitising and invalid code rejection.
- Browser: `frontend/tests/e2e-duel.mjs`, with two isolated contexts that register, create and join one code, see each other in the lobby and quiz, watch progress advance to 1/12 and `Finished`, and produce zero fatal page errors.
- Evidence: `docs/05-testing/TEST_RESULTS.md` (2026-11-12, Group D).