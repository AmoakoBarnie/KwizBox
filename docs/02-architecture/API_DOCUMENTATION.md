# Rust API reference

See the [router](../../backend-rust/src/app.rs) for mounts and the [web client](../../frontend/src/api.js) for request construction. Verify a deployed image separately.

## Question reports

The [report handlers](../../backend-rust/src/routes/quiz/reports.rs) accept JSON. For the learner route the active user or guest must own the completed attempt. Staff need their own admin token and the `questions` permission.

| Request | Contract |
| --- | --- |
| `POST /quiz/question-reports` | Supply only `attempt_id`, signed integer `question_id` and `reason` (`answer`, `wording`, `explanation`, `level`, `media`). Success and duplicate retries both return `{"received":true}`. The `/api/quiz` alias shares the limit of 30 per minute per IP. |
| `GET /admin/question-reports?status=open` | Optional `question_id` and `after` (last case ID). Returns `cases` in ascending ID order, up to 20, and `more`. Each case includes the question as issued, reason, report date, decision, revision and latest review details. The response uses `Cache-Control: no-store`. |
| `POST /admin/question-reports/{id}` | Send the displayed `revision`, next `status` and boolean `checked`. A retest also requires `correction_pr` (integer 1 to 2147483647). Returns `{"saved":true}`. |

Allowed transitions are `open` to `verified` or `needs_fix`, `needs_fix` to `retested`, and any reviewed status to `open`. All except reopening require `checked: true`. A retest records staff confirmation against a PR number. It does not verify GitHub or change the catalogue.

A missing login returns 401 and insufficient staff permission returns 403. Missing, unfinished, unrelated and other players’ attempts return the same 404. Invalid reports return 422, invalid decisions 400 and stale or disallowed transitions 409. Refresh the queue after a conflict. Retrying a report never changes a decision.

## Free Play question formats

For online Free Play, send `practice_catalogue: true` and `mixed_formats: true` to `POST /quiz/pack`. Older callers, Daily, duels and offline packs keep the classic pool. The Rust service uses the same attempt lifetime, owner and order checks across formats.

| Type | Pack | Response on check and submit |
| --- | --- | --- |
| `blank_choice` | One blank and four completions | Original zero-based `selected_index` |
| `picture_id` | Diagram URL and four options | Original zero-based `selected_index` |
| `fill_blank` | Single blank and empty `options` | `selected_index: -1` and `answer_text` |

Typed responses accept 1–32 ASCII letters for a word or digits for Mathematics after trimming. Comparison ignores letter case or leading zeroes. Only the reviewed key earns credit. A typed check returns `review_options` after the response for local recall. The server grades again on submit. Stored submissions retain the matched review index or −1 for another answer. Equivalent answers share retry identity. The server does not save the raw input. See [ADR 014](../07-project-history/decisions/ADR-014-free-play-formats.md).

### Multiple answers and ordering

The new client sends `interactive_formats: true` **in addition to** both Free Play flags above. For topic discovery use `/curriculum/topics?practice_catalogue=true&interactive_formats=true`. To include these questions in the notebook use `/quiz/learning?class_level=B4&interactive_formats=true`.

Both types have four options. Keep their original zero-based indices even when shuffling the visible list. A `multi_select` question exposes `required_count` (2 or 3). An `ordering` response must contain all four indices in the chosen sequence. Neither pack contains the key.

For example, for a two-answer question in a server-issued pack, post the following to `/quiz/check`.

```json
{"attempt_id":"<issued attempt>","question_id":-1132562,"selected_index":-1,"selected_indices":[3,2]}
```

Send the same response fields in the corresponding `answers` entry in `/quiz/submit`, with the attempt ID at the top level. Duplicate indices, out-of-range values, an incorrect count, a pre-encoded key or simultaneous text are invalid. A valid but incorrect answer earns zero. The server grades against the frozen pack on both calls. Feedback includes `selected_indices` and `correct_indices`. Use these arrays for display. The integer fields encode the response for comparisons and replay as described in [ADR 015](../07-project-history/decisions/ADR-015-interactive-answers.md).

### Matching and diagram labelling

Current online Free Play clients send `pair_formats: true` with `practice_catalogue`, `mixed_formats` and `interactive_formats` on packs. Include both capability flags on practice topic and notebook requests. The new types are `matching` and `diagram_label`. The server supplies four independent `prompts` and four `options`. Diagram prompts describe numbered markers 1–4 on the local `image_url`.

For check and submit, use `selected_index: -1` and a permutation of zero-based choice indices in original **prompt** order. For example, `selected_indices: [2,0,3,1]` links the first prompt to the third choice. Shuffling the screen leaves this mapping unchanged. The server rejects duplicate or incomplete selections. A valid response earns credit only for an exact match. Feedback adds the two index arrays and `matched_count`. Unanswered packs omit keys and explanations.

### Reading comprehension

Send this body to `POST /quiz/pack` for a standard online reading round.

```json
{"class_level":"B4","subject":"English","practice_catalogue":true,"reading_passages":true,"count":12}
```

Use B4, B5, B6, B7, B8 or B9 with English. Supply a multiple of three from 3 to 18. Only complete, eligible groups can appear, so a reduced pool may yield a shorter pack. Daily and offline requests reject the reading flag. Omitting the flag keeps reading out of ordinary packs.

Each `reading` question has four options and a `passage` with `id`, `title`, `text` and one-based `position` in the group. Keep the server order. Send the attempt ID and the original zero-based `selected_index` through the usual check and submit flow. The pack excludes keys and evidence. Feedback includes `evidence`, a verbatim excerpt from the frozen passage. For signed-in notebook practice opt in with `GET /quiz/learning?class_level=B4&reading_passages=true`. See [ADR 017](../07-project-history/decisions/ADR-017-reading-passages.md).

### English listening

Request a round with `POST /quiz/pack`.

```json
{"class_level":"B4","subject":"English","practice_catalogue":true,"listening":true,"count":12}
```

Only online BS4–BS6 English practice accepts this opt-in. Each pack has at most one question per recording. The class library has 20 clips. Adding `"transcript_assist":true` limits selection to the 16 multiple-choice clips per class and includes `audio.transcript`. A standard pack provides only `audio.url` and `audio.category`.

Keep the issued attempt identifier. For `listening`, use a choice index. For `dictation`, send `selected_index: -1` and `answer_text` with at most 128 characters and at least one ASCII letter. The server compares the entire response ignoring case, whitespace differences, straight versus curly apostrophes and one final sentence mark. `POST /quiz/check` and submission feedback include the transcript. Timing does not change points or retry identity. Add `listening=true` to the learning query to include listening mistakes.

`GET` and `HEAD /listening/u6-01.mp3` through `u6-60.mp3` serve public MPEG audio with range support and a one-day cache lifetime. No external speech service runs during play.

### Mathematical calculations

Send the following body to `POST /quiz/pack` for a standard online round.

```json
{"class_level":"B5","subject":"Mathematics","practice_catalogue":true,"calculations":true,"count":12}
```

The option supports B4, B5 and B6. Daily, offline and reading requests reject it. Each `calculation` item has an empty `options` array and a `calculation` object containing `unit`, `format` and two `hints`. No keys or solutions appear in a pack.

Use the issued attempt ID for check and submit. For each answer send `question_id`, `selected_index: -1` and a string `answer_text`, for example `"6.50"`. Omit units. Use nonnegative whole numbers, decimals or fractions with a nonzero denominator. Thousands separators must group three digits in the integer part. Limit input to 32 ASCII characters after trimming, 12 digits in a whole number or decimal, or 12 per fraction component. Invalid syntax is a bad request.

The server compares exact values. The default format is `number`. The formats `simplest_fraction`, `decimal_1` and `decimal_2` also require the stated notation. An otherwise valid number in the wrong format counts as a miss. The check returns `format_mismatch`, `review_options`, `correct_index` and a newline-separated explanation. Calculation timing is ignored. For notebook practice include `calculations=true` in `GET /quiz/learning?class_level=B5&calculations=true`. See [ADR 018](../07-project-history/decisions/ADR-018-mathematical-calculations.md).

## Base URL and conventions

- Local Rust backend default: `http://localhost:8001`. Vite commonly uses
  `5173` or `5174` and proxies API requests.
- Production origin: <https://kwizbox-gh.fly.dev>. Check deployment evidence
  separately before assuming that a candidate contract is live there.
- The same-origin web build uses an empty `VITE_API_URL`. Other builds may
  configure their backend origin explicitly.
- Request bodies are deserialized with Serde/Axum. Application errors usually
  return `{"detail":"..."}`; clients must also handle HTTP status and non-JSON
  extractor errors. Rust does not expose FastAPI-generated `/docs`.
- User credentials normally travel in the HttpOnly, Secure, SameSite=Strict
  `kwizbox_access` cookie. Bearer credentials remain supported; the user
  credential resolver prefers the cookie. Admin routes require an admin
  credential from `POST /admin/token`.
- Optional authentication resolves an invalid, expired, revoked or disabled
  user's credential as anonymous. It does not grant access to an attempt
  owned by the former user.

Sources: [application routing](../../backend-rust/src/app.rs),
[configuration](../../backend-rust/src/config.rs),
[authentication](../../backend-rust/src/auth.rs).

## Online quiz attempts

The normal online flow is **pack → check answers → submit the issued attempt**.
The server binds an immutable question snapshot to its owner, selection and
specific quiz session. See
[ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
and [the attempt schema](DATABASE_SCHEMA.md#quiz_attempts).

### `POST /quiz/pack`

| Request field | Contract |
|---|---|
| `class_level` | Required: `B4`–`B9` or `S1`–`S3` |
| `subject` | Required subject; `Mixed` selects across subjects |
| `difficulty` | Optional `Easy`, `Medium` or `Hard` |
| `topic`, `sub_topic` | Optional filters |
| `count` | Integer 1–20; default 12; a smaller eligible bank may return fewer |
| `exclude_ids` | Optional array, honored for free play and ignored for daily packs |
| `practice_catalogue` | Optional boolean, default false. Selects practice labels outside Daily. The web client enables this for Free Play and offline packs. |
| `daily` | Boolean, default false; deterministic selection for the UTC date and eligible pool |

The response remains a JSON **array of public question objects**. It does not
include `answer_index` or `explanation`. Public fields are `id`, `class_level`,
`subject`, `topic`, `sub_topic`, `strand`, `difficulty`, `question`, `options`,
`question_type` and `image_url`.

| Response header | Meaning |
|---|---|
| `X-Quiz-Player` | The authenticated player’s decimal ID, or `anonymous` when signed out |
| `X-Daily-Practice` | `true` when this learner already completed that Daily selection for the issued UTC day |
| `X-Quiz-Attempt-Id` | Present for every successful online pack, including anonymous practice; 64 hexadecimal characters generated from 32 random bytes |
| `X-Session-Id` | Present for authenticated users, including guests; identifies the session created for this pack |
| `X-Question-Ids` | Present with that session; ascending IDs for compatibility, not the public question-array order |

CORS exposes these headers. The official client sends the displayed `X-Quiz-Player`
as a request precondition. A mismatch with the session returns 409 before
issuance. Legacy clients may omit it. A successful private, uncached response
must echo the same player before the web client accepts the questions.
`api.packWithAttempt()` returns `{questions, attemptId, ownerId, dailyPractice}`.
`api.pack()` retains its legacy array return value. Answers must follow the **public array order**.
The attempt identifier is a capability and should not appear in share links or
analytics.

Issuance stores the full question/key/options/difficulty/topic snapshot,
selection metadata and owner. For an authenticated user, the active quiz
session and attempt are created in one transaction. Anonymous issuance creates
an attempt without a user or quiz-session row. Daily selection ignores browser
exclusions; a changed eligible question bank or selection can still change the
pack.

### Selection rules

Free Play requests `GET /curriculum/topics?practice_catalogue=true&interactive_formats=true&pair_formats=true&activity_subjects=true`. A class key with an empty topic map identifies an activity-only subject. Keep it selectable on its own. Offer All subjects (`Mixed`) when at least two standard subjects have topics for that class and mode. Daily uses `?daily=true`. Offline uses the default classic menu, with `?text_only=true` in low-data mode. Pass the same `text_only` boolean to `POST /quiz/offline-pack`. The low-data filter uses the mapped image field before grouping. It excludes practice-only formats even if a practice flag is also present and does not alter Daily. An unavailable saved selection requires an explicit replacement.

For an online chooser append `&availability=true&class_level=B4` to the relevant topics request. This read-only preview requires one class. Omitting `availability` keeps the original topic tree for older clients.

| Field | Meaning |
| --- | --- |
| `topics` | Existing topic tree for that mode and class, including subjects that have only playable activities |
| `sizes[subject].total` | Active regular questions before the 12-question cap or local history exclusions |
| `sizes[subject].topics[name]` | Topic total and a `sub_topics` map of counts |
| `sizes.Mixed` | Total when at least two standard subjects qualify for the shared pool |
| `activities` | Counts for `reading` in complete triples, `listening` in unique clips, `assisted` without dictation and `calculations` with reviewed metadata |
| `refresh_in` | Seconds to the next UTC day for Daily, otherwise null |

The preview returns no question IDs or answers. It creates no attempt. The actual pack rechecks eligibility. The web chooser uses a maximum of 12 and requires a full pool for Perfect Run.

With a user session and practice mode enabled, [adaptive selection](../04-development/ADAPTIVE_PRACTICE.md) uses up to 32 completed non-Daily attempts in scope. Offline downloads use unseen-first selection. Recall prompts run locally and never submit a second answer.

Daily uses the reviewed teaching map in reviewed mode and ignores personal history. In reviewed mode the server applies [row eligibility dates](../../backend-rust/src/routes/reviewed_daily_start_dates.json) and [named pool launches](../../backend-rust/src/routes/reviewed_daily_named_launches.json) before [UTC rotation](../../backend-rust/README.md#selecting-questions). A row can be available for practice before Daily.

### `POST /quiz/check`

Normal online requests send the attempt ID with the selected answer:

```json
{
  "attempt_id": "<value from X-Quiz-Attempt-Id>",
  "question_id": 301,
  "selected_index": 1
}
```

The ID in this example is illustrative; use a question from the actual issued
pack. With an attempt ID, the server validates owner, expiry, question membership
and option bounds. It returns `question_id`, `selected_index`, `correct_index`,
`is_correct` and `explanation` from the frozen snapshot. A later edit or deletion
of the question-bank row does not change this feedback.

An attempt expires **24 hours after issuance**. `/check` always enforces that
expiry, even if the result has already been finalized. A terminal HTTP 410
requires a new quiz, not a connection retry.

Checks without `attempt_id` remain available for the friend-challenge and
legacy practice flow. Those checks read the current question bank. This does
not provide an unbound normal-submission fallback.

### `POST /quiz/submit`

| Request field | Contract |
|---|---|
| `attempt_id` | Required non-empty identifier issued for this pack |
| `class_level`, `subject`, `difficulty`, `topic`, `sub_topic`, `daily` | Must match the issued selection; optional fields retain their null/default-false semantics |
| `question_ids` | Every issued question exactly once, in the original public array order |
| `answers` | Same IDs and order; each item contains `question_id`, `selected_index`, and optional `seconds_taken` |
| `duration_seconds` | Optional non-negative integer |
| `seconds_taken` | If present, finite and non-negative; remains client-reported timing |

Per-answer `max_streak` is accepted for compatibility but is not trusted for
scoring. The server computes score and streak. Unknown JSON fields are ignored
by the typed deserializer; they are not idempotency inputs.

Finalization reads the attempt under `BEGIN IMMEDIATE`. The bound session,
account totals, subject/topic mastery, period points, question usage, seen
records, KwizCoin ledger awards (when rewards are enabled) and the stored
result are committed in one SQLite transaction. The route
does not choose the user's latest open session. Failure of any write rolls back
all finalization writes.

Daily submissions also return `daily_practice`. The first completion for a learner,
UTC issuance day and selection receives credit even if the score is zero.
The selection comprises class, subject, difficulty, topic and subtopic.
The transaction checks this again because another tab can finish after issuance.
A practice replay includes feedback with zero points and omits rewards.
It leaves progress, question usage, seen history and competitive totals unchanged.

An identical retry returns the stored response without additional credit.
Equality uses the deserialized and serialized request, so JSON whitespace and
object-key order do not matter. Recognized answer fields, timing, selection and
array order do matter. The client must retain its entire first submission
payload rather than recomputing elapsed time on retry.

First finalization must occur before expiry. A completed identical submission
retry remains readable **after** expiry, subject to the same ownership check.
Its response is historical: `lifetime_score` is the value from that original
completion, even if the player has subsequently played another quiz.

Response fields remain `session_id`, `total`, `correct`, `accuracy`, `score`,
`streak`, `points_breakdown`, `feedback`, `points_breakdown_list`, `best_streak`,
`daily_streak` and `lifetime_score`. When `KWIZBOX_REWARDS_ENABLED` is on and
the caller is a registered (non-guest) user finishing a scored round, the response also carries a
`rewards` block — `coins_earned`, `balance`, `first_correct_today`,
`first_correct_daily_cap` and `rules_version` — awarding 1 KwizCoin for the
first correct answer to each distinct question that UTC day, capped at 10 per
day. The block is part of the stored response, so an identical retry returns
it without crediting twice. Coins never affect XP, score or leaderboards.
`GET /quiz/progress` (and the `progress` field of `/auth/me`) includes the
same wallet block under `rewards` while the flag is on; `GET /rewards/wallet`
returns the balance, today's first-correct progress and the 20 most recent
ledger entries, and answers 404 while the flag is off. The submit `rewards`
block also carries Stage 2 mission earnings — `mission_coins`,
`total_coins_earned` and `completed_mission_ids` — when a verified submission
completes a daily (5 coins) or weekly (20 coins) mission; the progress
`rewards` block includes the current `missions` list, and
`GET /rewards/missions` returns the same list (404 while the flag is off).
Missions use active reviewed questions in the learner's class, including
when selecting missed questions and the weakest subject. They count distinct questions in
verified submissions, so repeats and ungraded in-round retries cannot farm
them. On a comeback day (the first completed session after a 21+ day
break between completed sessions) the daily revision mission target drops
to at most 2. The submit `rewards` block also lists `new_badges` — trophies
earned by that submission under server-evaluated rules, including the
one-off `welcome_back` trophy for such a break — and the progress
`rewards` block carries `achievements` (earned trophies with timestamps),
`subject_ranks` (per class/subject rank with its distinct-evidence counts)
and `personal_records` (best score/accuracy/perfect runs from comparable
completed sessions), plus a `themes` shop block — the fixed-price catalogue
with ownership flags, the equipped theme and the balance. `GET /shop/catalog`
returns the same shop state; `POST /shop/purchase` `{theme_id,
idempotency_key}` debits coins and grants ownership in one transaction
(retrying with the same key or after purchase never charges twice, and an
unaffordable theme answers 409); `POST /shop/equip` `{theme_id}` equips the
free default or an owned theme on the account. During rollout, `KWIZBOX_REWARDS_TEST_USER_IDS` (comma-separated user ids)
enables the same rewards surface — wallet, missions, trophies, shop — for
just those accounts while the global flag stays off; admin exports then
include the `kwizcoins` column. With neither switch on, every rewards
surface stays inert and disabled outputs are unchanged. Shop routes answer 404 while
the flag is off and reject guest accounts. Purchases are cosmetic only:
they never change questions, scores, XP or rankings. Anonymous practice
returns `session_id: 0`
and zero account totals. Its result and once-only question usage are stored,
but no user, quiz session or account credit is created.

| Condition | HTTP result |
|---|---|
| Missing attempt | 400: `This quiz cannot be saved. Reload the page and start a new quiz.` |
| Unknown attempt or wrong owner | 404 |
| First finalization or check after expiry | 410 |
| Changed replay of a completed attempt | 409 |
| Changed selection, question set/order, duplicate/missing answers, invalid option or negative time | 400 |
| Invalid class/difficulty | 422 |
| Identical completed retry | 200 with the stored response |

Malformed JSON or incompatible field types may be rejected by Axum before the
handler. Structural guards also run before the attempt lookup, so a malformed
replay may receive its validation error before a completed-attempt conflict.
Sources: [quiz routes](../../backend-rust/src/routes/quiz.rs),
[client API](../../frontend/src/api.js), [quiz UI](../../frontend/src/pages/Quiz.jsx).

### Coordinated release and old clients

Release the additive migration, Rust attempt contract and updated frontend
together. The old frontend does not send `attempt_id`; the new frontend requires
the issuance header. An already-open old tab must **reload the full page and
start a new quiz**. Navigating between screens inside its old JavaScript bundle
is insufficient. The former unbound submission path is intentionally rejected.

No automatic attempt purge is implemented. Completed responses remain stored
for retries; expired pending attempts also remain. Retention duration, cleanup
scheduling and the retry guarantee after any future purge are unspecified.

## Quiz and challenge endpoints

| Method & path | Purpose | Authentication |
|---|---|---|
| `POST /quiz/pack` | Issue an online pack and attempt | Optional user |
| `POST /quiz/offline-pack` | Device-local practice with answer keys, 1–36 classic questions. Optional `text_only: true` excludes diagrams. Rejects Daily and makes no attempt, session, progress or seen writes. | Optional user |
| `POST /quiz/check` | Grade one answer, using its frozen snapshot when an attempt is supplied | Optional user |
| `POST /quiz/submit` | Finalize the bound normal attempt | Optional user, matching the issued owner |
| `GET /quiz/progress` | Subject/topic progress and mastery | User |
| `GET /rewards/wallet` | KwizCoin balance, today's first-correct progress and recent ledger entries; 404 while rewards are disabled | Registered user |
| `GET /rewards/missions` | Current daily/weekly missions with progress and rewards; generated lazily; 404 while rewards are disabled | Registered user |
| `GET /shop/catalog` | Theme catalogue with prices/ownership, equipped theme and KwizCoin balance; 404 while rewards are disabled | Registered user |
| `POST /shop/purchase` | Buy a theme `{theme_id, idempotency_key}`: atomic ledger debit + ownership; 409 on insufficient coins; 400 on unknown theme/key | Registered user |
| `POST /shop/equip` | Equip an owned or free theme `{theme_id}` on the account; 409 when not owned | Registered user |
| `GET /quiz/learning?class_level=S1` | Private class-specific learning view | User, including an authenticated guest |
| `GET /quiz/leaderboard` | Public individual lifetime or period leaderboard | None |
| `GET /quiz/leaderboard/schools` | Public school ranking for the current month | None |
| `GET /quiz/challenge/subjects` | Read class-specific named subjects with 12 or more active learner questions | None |
| `POST /quiz/challenge/create` | Create a 12-question friend challenge | User |
| `GET /quiz/challenge/{code}/questions` | Retrieve shared questions; an authenticated request also joins | Optional user |
| `POST /quiz/challenge/{code}/play` | Resume play or save the next answer | Host or first opponent |
| `POST /quiz/challenge/{code}/submit` | Finalize the complete challenge answer set | Host or first opponent |
| `GET/POST /quiz/challenge/{code}/chat` | Read messages or send `{"text":"Ready?"}` | Host or first other participant with a valid session |
| `GET /quiz/challenge/{code}/compare` | Challenge leaderboard and rank information | Optional user |

Normal quiz routes are also mounted under `/api/quiz`. Friend challenge routes
are mounted only under `/quiz`. Offline answer keys are the deliberate exception
to the public online-pack key restriction; see
[the offline-practice decision](../adr/0003-offline-practice-answer-keys.md).

### Personal learning

`GET /quiz/learning?class_level=S1` also works under `/api/quiz`. Supply one B4–B9 or S1–S3 class code. Missing credentials return 401 and invalid classes return 400. The authenticated session supplies the owner. Successful responses carry `Cache-Control: private, no-store`.

| Field | Meaning |
|---|---|
| `learner_id`, `class_level`, `today`, `reviewed` | Session owner for the client identity check, selected class, UTC date and whether the reviewed view is active |
| `topics` | Playable subject/topic pairs with available count, answered and correct counts, mastery score and flag, and today’s answered and correct counts |
| `subjects` | Stored per-subject totals for the selected class |
| `mistakes` | One row per unresolved question, most recent first. Includes the current public question, previous choice, correct index, explanation and Unix time of the miss |
| `activity` | UTC day, session count, total questions and correct answers on active days in the last 14 days including today |

See [ADR 013](../07-project-history/decisions/ADR-013-my-learning.md) for alignment and privacy boundaries. A guided example requests one non-Daily practice question through the existing offline pack route and keeps it in memory.

### Friend challenge availability

`GET /quiz/challenge/subjects` returns a JSON object keyed by stored class code
with alphabetically ordered subject arrays, e.g. `{"S1":["ICT","Physics"]}`.
Missing class keys mean no qualifying named subjects. Rust uses the same
active reviewed learner view and 12-question threshold as the create route;
Mixed is excluded from this menu because it is not a wildcard for duels.
Creation still validates availability at the time of the request. This read
does not create rooms, attempts or scores.

### Live Duel progress

For missing submit confirmation, request `GET /quiz/challenge/{code}/compare` with
`X-Duel-Player`. A missing or changed session returns 409. Match the exact room and
`user_id` in the official leaderboard. Use the saved `session_id`, score, counts
and `max_streak`. Compare expresses accuracy as a percentage and submit uses a
fraction. A successful guarded comparison adds `retry_available`, true only
for a missing result with a complete pending play in an eligible room. Only then
resubmit the same locked answers. If comparison fails, retry the lookup.
The public comparison omits retry eligibility. Both responses are private and uncached.

Send the current player ID in `X-Duel-Player` on questions, play and submit. This is a precondition against a changed browser session. Authentication determines ownership. A different player receives 409. The creator and first other participant occupy the two playing positions.

Use `POST /quiz/challenge/{code}/play` with `{"action":"resume"}` on entry or reconnect. The private response includes the ordered public questions, class, subject, code, this player's ordered `answers` with feedback and `elapsed_ms`. The answer count gives the next index. A complete list awaits submission. The first resume starts the clock. Subsequent intervals start on the previous saved answer.

Send `{"action":"answer","question_id":123,"selected_index":1}` to the same route. Feedback returns the saved choice, correctness, correct index, explanation, elapsed milliseconds and `next_elapsed_ms`. A retry of the same latest choice returns feedback without changing the clock. Changed, skipped or stale choices return 409. Expiry or a changed reviewed pack returns 410. Reload on a conflict to read the saved state. See [ADR 024](../07-project-history/decisions/ADR-024-duel-resume.md).

### Friend challenge submission

The HTTP body is an **array of answer objects**, not `{code, answers}`. Each
object contains `question_id` and `selected_index`. The frontend adapter accepts
`{code, answers}` locally, puts the code in the URL and sends only the array.
Every stored challenge question must appear exactly once, with a valid option.
Challenge order does not affect its fixed per-question points.

Invalid sets return 400 before score writes. Missing question-bank rows or an
unavailable/expired challenge return 410. Submission and completion are atomic;
a completed player cannot create another scored session. After play starts, every submitted choice must match the complete saved set. A conflict returns 409. Legacy clients without a play record retain join-and-complete for an available seat.
This route does not offer the normal-attempt stored-response retry contract:
repeat completion is rejected with 409, or 410 when the challenge itself is
closed.

In reviewed mode, question retrieval and submission check the [stored pack digest](DATABASE_SCHEMA.md#challenge_question_versions). A missing or changed version returns HTTP 410. Create a new challenge. Outside reviewed mode, the version check is skipped.

Challenge scores are stored in completed `quiz_sessions`; this route does not
add the normal quiz's lifetime, mastery or period credits.

Source: [challenge routes](../../backend-rust/src/routes/challenge.rs).

### Duel chat

The same chat POST accepts one of nine exact preset texts for every player. Other texts return 400. Read the opaque `seat` tag from chat when both players are present. Capture it when opening confirmation, then send `{"action":"block","seat":"…"}` or `{"action":"report","seat":"…"}` to stop replies in both directions. The server derives the other seat. A changed seat or stale tag after a restart returns 410 without recording the action. Reporting also blocks. Repeating either action preserves the first report. Blocked reads and replies return 410. A block leaves play and scoring unchanged. Staff with the users permission can read `GET /admin/chat-reports` for the reported player ID, guest flag, count and latest timestamp only. See [ADR 021](../07-project-history/decisions/ADR-021-duel-controls.md).

Chat uses authenticated HTTP requests. The host can post before anyone joins. The first other participant can be a guest. The socket signals updates without transmitting message text. The server holds up to 30 messages per room in memory for up to 30 minutes. Access ends at expiry or five minutes after completion, whichever comes first. See [chat implementation](../../backend-rust/src/routes/duel_chat.rs) and [ADR-012](../07-project-history/decisions/ADR-012-duel-chat.md).

### Live duel relay

`WS /ws/duel/{code}?nickname=…` relays presence, progress and finish events for
display. Client `progress`/`finished` messages may contain score counters, but
these are not authoritative scoring inputs. The official result comes from the
challenge submission route. After committing a score, the server sends
`score_saved` without a player identity or points. On this signal and each
`joined` event, check the board for a saved rival score. See [relay source](../../backend-rust/src/routes/duel.rs)
and the historical [relay decision](../adr/0002-live-duel-relay.md).

## Public leaderboards

BUG-054 restores the public Rust routes used by the leaderboard screen. Both
`GET /quiz/leaderboard` and `GET /quiz/leaderboard/schools` also exist under
`/api/quiz`. They require no authentication and do not mutate progress.
Each endpoint has its own per-IP, per-process limit of 20 requests per minute;
its two URL prefixes share that endpoint's rate-limit bucket.
Excess requests return HTTP 429 with
`{"error":"Rate limit exceeded: 20 per 1 minute"}`.

### Individual ranking: `GET /quiz/leaderboard`

The default `scope` is `global` and the default `limit` is 50. The scope/filter
behavior follows the Python source contract:

| `scope` | Ranked value and filters |
|---|---|
| `global` | Positive lifetime scores; ignores `class_level` and `school_code` |
| `class` | Positive lifetime scores; optional non-empty `class_level` filter |
| `school` | Positive lifetime scores; optional non-empty `school_code` filter |
| `weekly` | Current UTC ISO-week points; optional non-empty `class_level`; ignores `school_code` |
| `monthly` | Current UTC month points; optional non-empty `class_level`; ignores `school_code` |
| Any other value | Global lifetime behavior |

All scopes require `users.is_guest = 0`; true or null guest flags are excluded.
For compatibility, individual rankings include inactive registered accounts.
Weekly/monthly scopes keep zero or negative period points when such a bucket
exists, while lifetime scopes require a positive lifetime total. They do not
merge old/future periods into the current bucket.

Each entry contains exactly `rank`, `nickname`, nullable `class_level`,
`lifetime_score`, `total_questions`, `accuracy` and `is_guest: false`.
For weekly/monthly scopes, the compatibility field `lifetime_score` holds that
period's points. `total_questions` and the accuracy ratio remain lifetime
statistics; accuracy is rounded to four decimal places, with a denominator of
one when the question count is zero. Ties use user ID as a stable internal
ordering, but that ID is not returned. `rank` is the one-based result position.

### School ranking: `GET /quiz/leaderboard/schools`

The default `limit` is 20. This board sums **positive current-month points**
for active registered players with a non-null, non-empty school code. It
excludes inactive accounts, guests and non-positive monthly contributions.
Each school entry contains `rank`, `school_code`, `school_name`, `points`,
`players`, `top_player` and `period`. `players` counts contributing players;
`top_player` contains only `nickname` and `points`. The period is the current
UTC month string.

The display name comes from `school_codes.name`, falling back to the code when
the record/name is missing or empty. School-code record activity itself does
not determine eligibility. Equal school totals are ordered by school code;
equal top-player points are ordered by user ID.

Both routes preserve the existing SQLite limit convention: `limit=0` returns
an empty array, and a negative limit is unbounded. A malformed integer limit
returns HTTP 422 with `{"detail":"Invalid leaderboard query"}`. Responses omit
account IDs, contact details, age/gender, password hashes, answer data and
attempt capabilities.

Sources: [Rust public leaderboard routes](../../backend-rust/src/routes/leaderboard.rs),
[shared rate limits](../../backend-rust/src/rate_limit.rs),
[historical Python contract](../../backend/src/routes/quiz.py),
[disposable HTTP regressions](../../backend-rust/tests/public_leaderboards.rs).

## Other Rust routes

| Method & path | Purpose |
|---|---|
| `GET /health`, `GET /ready` | Process health and SQLite readiness |
| `GET /`, `/quiz`, `/admin`, other client routes | Built frontend/SPA entry when its distribution is present |
| `GET /manifest.webmanifest`, `/sw.js`, `/workbox-*.js` | Minimal manifest and disabled-worker recovery assets |
| `GET /media/questions/{file}` | Question media |
| `POST /auth/register`, `/auth/login`, `/auth/guest` | Account, login and guest credentials |
| `GET /auth/me`, `PATCH /auth/me/avatar`, `PUT /auth/me/password` | Current user, avatar and password |
| `DELETE /auth/me` | Delete own account and owned attempts; 204 with an expired session cookie |
| `POST /auth/logout` | Revoke the presented user credential when applicable and expire the cookie; safe to repeat |
| `GET /curriculum/manifest`, `/curriculum/topics` | Curriculum selection data |
| `POST /admin/token`, `/admin/logout`; `GET /admin/me` | Admin authentication/session |
| `GET /admin/dashboard`, `/admin/monitor` | Admin aggregates and activity |
| `GET /admin/users`, `/admin/users/{id}`; `POST /admin/users/{id}/status` | User administration |
| `GET/POST /admin/questions`; `PUT/DELETE /admin/questions/{id}`; `POST /admin/questions/{id}/active` | Question administration |
| `GET/POST /admin/school-codes`; `PATCH /admin/school-codes/{id}` | School-code administration |
| `GET /admin/leaderboard`, `/admin/settings`, `/admin/audit`; `PUT /admin/settings/{key}` | Admin reports/settings |
| `GET/POST /admin/admins`; `POST /admin/admins/{id}/status` | Admin management |
| `DELETE /admin/cleanup/guests` | Dry run by default; remove sufficiently old sessionless guests and their owned attempts |
| `GET /admin/export/questions`, `/admin/export/users`, `/admin/export/leaderboard`, `/admin/export/game-history` | CSV exports |

Unknown API subroutes and missing built assets return JSON 404 responses.
Static files are constrained to the configured distribution root. Sources:
[auth routes](../../backend-rust/src/routes/auth.rs),
[admin routes](../../backend-rust/src/routes/admin.rs),
[static fallback](../../backend-rust/src/static_files.rs).

## Configuration and reproducible checks

The Rust backend uses SQLite. Relevant settings include `DATABASE_URL`, required
`JWT_SECRET`, `PORT`, `ALLOWED_ORIGINS`, `REQUEST_TIMEOUT_SECS`, `MAX_BODY_BYTES`,
`ENABLE_FOREIGN_KEYS`, `FRONTEND_DIST`, `STATIC_QUESTIONS_DIR`,
`ACCESS_TOKEN_EXPIRE_MINUTES` and `ADMIN_TOKEN_EXPIRE_MINUTES`.
The Rust configuration defaults the user token lifetime to 43,200
minutes (30 days), converting minutes to seconds once; the admin default is
120 minutes. See [config.rs](../../backend-rust/src/config.rs). This describes
source defaults, not an inspected production environment value.

From the repository root, with the required Rust toolchain installed:

```bash
cd backend-rust
cargo test --test gameplay_integrity --test quiz_parity_live --test challenge_parity
cargo test --test schema --test maintenance --test admin_parity
cargo test --test public_leaderboards
```

These suites use disposable fixtures and do not require production traffic.
Historical Python fixture captures remain historical. Explicitly labeled test
adjustments cover the stricter attempt and complete-answer contracts without
restoring their former unsafe acceptance behavior. Consult
[TEST_RESULTS.md](../05-testing/TEST_RESULTS.md) for commands actually run against
a candidate revision; listing commands here is not a full-suite or CI claim.
