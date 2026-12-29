# ADR 0003 — Offline practice ships answer keys to the device

- **Status:** Accepted (2026-11-13)
- **Context:** Owner-selected engagement upgrade — let learners practise with no
  data. Grading must work with the network switched off, so the device needs the
  correct answers at play time. That conflicts with REQ-QUIZ-002, which says quiz
  packs never include `answer_index` or `explanation`.

## Decision

Offline practice is a **separate, practice-only path** with an explicit answer-key
exception:

1. **New endpoint, same filters.** `POST /quiz/offline-pack` accepts the same
   `QuizPackRequest` body as `/quiz/pack` and reuses the same `_pool_ids` query
   helper. Only this endpoint returns `OfflineQuestionOut` (question fields +
   `answer_index` + `explanation`). `/quiz/pack` is unchanged and still hides
   both fields.
2. **No live side effects.** Downloading a pack creates no `QuizSession`, writes
   no `SubjectProgress`/`TopicProgress`, does not mark `UserQuestionSeen`, and
   awards no XP. Auth is optional (cookie/Bearer) and only used to respect the
   caller's seen-question history when choosing the pack. The endpoint is rate
   limited to 20/minute.
3. **Daily challenge packs are refused.** `daily: true` returns HTTP 400. A daily
   challenge is a live competition with the same questions for everyone; allowing
   its key to be downloaded would leak the answers before play.
4. **Grading is device-local.** The saved pack (IndexedDB
   `kwizbox-offline-practice` / store `packs` / key `active`, with a
   `localStorage` fallback) is played at `/quiz?offline=true`. `Quiz.jsx` grades
   each answer against the stored key with the same base/speed/streak rules as
   the server (`offlineQuestionPoints`), builds a result locally, and sends no
   `/quiz/check`, `/quiz/submit`, duel or challenge request.
5. **Results are practice-only.** The local result carries `offline: true` and
   `session_id: 0`. It never updates XP, badges, streak history, leaderboards or
   the server session log. The Summary screen shows a “saved on this device only”
   banner, hides the leaderboard action, and offers “Practise again”.
6. **Media is cached explicitly.** Question diagrams are fetched into Cache
   Storage (`kwizbox-offline-media`) at download time and read back as object
   URLs during offline play. The shell worker handles public app assets separately.
   As of 29 December 2026 the browser checks each required same-origin
   diagram before replacing the pack, including a read back from the media
   cache. The player checks again before timing or grading. A failed check
   offers recovery through the library. Restoration fetches only missing
   or invalid images and leaves the pack and local results unchanged.

## Consequences

- The answer key is on the device for any saved pack. A determined learner can
  inspect IndexedDB/localStorage and see it. That is accepted: the pack is
  practice-only, has no leaderboard/XP value, and never contains a live daily
  challenge.
- Offline results are not comparable across devices and are not visible to
  teachers/admins. Restoring connectivity does not sync them; the learner simply
  plays an online quiz to earn official progress.
- Web caveat: the app must stay open while offline (a reload needs a connection
  until the service worker is re-enabled). Native/Capacitor builds bundle the app
  shell locally, so they do not have this limitation.
- A future server-side sync would need a new design (result upload, anti-cheat,
  deduplication); it is deliberately out of scope.

## Verification

- Backend: `backend/tests/test_question_types.py::test_offline_pack_returns_answer_key_without_side_effects`
  — `/quiz/pack` hides the key, `/quiz/offline-pack` returns it, no
  `QuizSession`/`UserQuestionSeen` rows are created, daily packs return 400.
- Frontend unit: `frontend/tests/offlinePractice.test.js` (4 tests) — scoring
  parity, result shape, unknown-question rejection, storage fallback.
- Browser: `frontend/tests/e2e-offline.mjs` (19 checks) — download, switch the
  context offline, play the whole pack, Summary banner, no leaderboard action,
  zero quiz/auth API calls while offline.
- Evidence: `docs/05-testing/TEST_RESULTS.md` (2026-11-13, offline practice).

## 2026-12-13 extension — BUG-035 CI-verified public-shell candidate

The preceding decision and its November evidence are preserved as history.
[ADR-010](../07-project-history/decisions/ADR-010-secure-offline-cold-start.md)
adds web offline cold-start in owner-approved
[draft PR #6](https://github.com/AmoakoBarnie/KwizBox/pull/6), based on main
`291453e`. It does not change this ADR's answer-key exception or practice-only
scoring boundary. The initial local implementation left browser acceptance
pending. Subsequently, head `2c4cc788` passed all 11 jobs in hosted run
[49118239870](https://github.com/AmoakoBarnie/KwizBox/actions/runs/49118239870),
including offline browser 9/9 and auth-race browser 7/7; merge/release remain pending.

The candidate generates and precaches only the public application shell, with
integrity checks over final emitted build bytes. It does not cache practice
download API responses, official quiz responses, account identity or credentials.
The existing saved pack and explicit `kwizbox-offline-media` diagram cache remain
separate. Updating the shell preserves both and deletes only older app-owned
shell caches plus the exact legacy Workbox precache for this registration scope.

Once the active worker confirms a complete shell and the UI reports ready, the
verified web flow is to reopen the public shell offline, choose Saved practice
and play the existing device pack. A waiting legacy update follows the displayed
instruction to close all app tabs and reopen while connected; the regression
verifies activation/readiness, then another full browser shutdown and offline
restart. The earlier immediate-offline-from-waiting failure has no proven cause.
No cached login is trusted; online reconnection revalidates the HttpOnly cookie.
Offline results still do not sync or earn official progress. Native Capacitor
continues using its bundled shell and skips web worker registration.

Local Rust, Node and actual-build HTTP evidence are recorded separately in
[TEST_RESULTS.md](../05-testing/TEST_RESULTS.md). New browser cold-start/lifecycle
and auth-race regressions could not execute locally because Chromium was
unavailable and its download returned HTTP 403; Docker was unavailable too.
The later hosted browser and actual-image passes are separate evidence under
the ready-state contract, preserving those original limits and both failed runs.
Physical Android/iOS acceptance remains unrun. No merge or deployment is
authorized; the separately recorded v11 release also excludes BUG-035 and
retains the web cold-start limitation. Main's `b003e811` documentation update
is reconciled into this draft; use current PR checks for the combined revision.
