# Learner reward system roadmap

Status: **Stage 6 verification implemented; global flag still off pending staged rollout.**

This upgrade adds KwizCoins, missions, trophies, subject ranks, personal
records, cosmetic themes and gentle comeback recognition in stages. It must
not change the existing learning or competition systems.

## Non-negotiable guardrails

- XP (`lifetime_score`), quiz scores, leaderboards, Daily Challenge question
  selection, duel results and offline practice behaviour do not change.
- KwizCoins are server-verified, non-transferable and cosmetic only. No real
  money, purchases that affect learning, random prizes, gambling mechanics or
  paid advantages.
- Coins are never calculated in the browser. The client only displays server
  responses.
- No reward is granted for offline practice, anonymous play, guest play or
  unverified duel progress in the first wallet stage.
- A retried or replayed quiz submission must never grant rewards twice.
- Daily periods reset at UTC midnight; weekly periods start on Monday UTC.
- Mission and rank targets must be reduced when the available question pool
  is small. Never require a difficulty or topic the bank cannot supply.
- Free light/dark modes remain free. Premium items are themes, frames or
  decorations only.
- Account deletion and data export must include reward data explicitly; do
  not rely only on SQLite foreign-key cascades because enforcement can be off.

## Stage 0 — Foundation (current)

Code changes:

- `Config::rewards_enabled` in `backend-rust/src/config.rs`, controlled by
  `KWIZBOX_REWARDS_ENABLED` and defaulting to `false`.
- `backend-rust/src/rewards.rs` with `REWARD_RULES_VERSION = 1`, coin and
  mission values, subject-rank evidence thresholds, adjusted-accuracy helper
  and UTC daily/weekly period helpers.
- No reward tables, endpoints, quiz-submit integration or frontend rewards UI
  yet. Enabling the flag should therefore have no learner-visible effect.

Baseline commands to run before Stage 1:

```bash
cd frontend && npm run build && node --test tests/*.test.js
cd backend-rust && cargo fmt --all -- --check && cargo test --locked --all-targets --no-fail-fast
```

Browser gameplay suites also require a local Chromium/Playwright browser.
In sandboxes without that browser, use GitHub Actions for the browser result
and record that limitation rather than claiming a local browser pass.

Done when:

- Existing scores, XP, leaderboards, Daily, duel and offline flows pass.
- The flag defaults off and the rules constants compile under CI.
- A disposable database copy is used for all later migration testing.

## Stage 1 — KwizCoins wallet

Add migration `0004_rewards.sql`, a Rust reward service and reward routes.
Integrate awards into the existing `BEGIN IMMEDIATE` quiz-submit transaction
after server grading and progress updates, before the response is stored in
`quiz_attempts.response_json`. Store rewards in that response for display.

Ledger rules:

- `+1` for the first correct answer to a distinct question on that UTC day.
- Base first-correct coins capped at `10/day`; mission coins are separate.
- Unique `event_key` per user/date/question and per quiz attempt prevents
  duplicate credits from retries or repeated submissions.

Done when duplicate submits, lost-response retries, concurrent submits and
day rollover cannot duplicate or lose coins.

Implemented in Stage 1:

- Migration `0004_rewards.sql` adds `reward_transactions` (unique
  `event_key`, signed `amount`, `rules_version`, question/attempt links,
  UTC `period_key`) and `user_question_correct` (distinct-correct evidence
  with repeat counts). Existing databases receive both add-only via
  `schema.rs`, like migrations `0002`/`0003`.
- `crate::rewards::award_first_correct` runs inside the existing
  `BEGIN IMMEDIATE` submit transaction after grading/progress, for
  registered (non-guest) users only, on Free Play and Daily packs
  (friend-challenge sessions are excluded). Guest, anonymous, offline,
  duel and disabled-flag submissions earn nothing.
- The submit response carries a stored `rewards` block
  (`coins_earned`, `balance`, `first_correct_today`, daily cap, rules
  version); progress/`/auth/me` carry the wallet block, and
  `GET /rewards/wallet` returns balance, today's progress and recent
  ledger entries (404 while disabled).
- Summary shows coins earned from the server block; Profile shows the
  balance chip/stat and today's first-correct progress. The client never
  computes a balance.
- Account deletion and stale-guest cleanup delete reward rows explicitly;
  the admin users CSV export gains a `kwizcoins` column only while enabled.
- Covered by `backend-rust/tests/rewards.rs`: first-correct awards,
  exact-replay safety, same-day/same-question dedupe, yesterday-does-not-
  block-today, the 10/day cap, wrong-answer/guest/anonymous earning
  nothing, and the disabled flag staying fully inert.

## Stage 2 — Daily and weekly missions

Add `user_missions`, missed-question tracking and verified revision events.
Generate missions lazily from the learner class, weak topics, missed
questions and actual question-pool sizes. Complete missions once per period
with a unique ledger event (`5` daily / `20` weekly).

Done when missions are attainable in small pools and cannot be farmed by
repeating the same quiz or counting ungraded in-round retries.

Implemented in Stage 2:

- Migration `0005_missions.sql` adds `user_missions` (one row per learner,
  UTC day/week period, mission kind and optional subject; unique index makes
  lazy generation idempotent), `user_question_missed` (verified wrong
  answers with `resolved_at`), `mission_question_progress` (per-mission
  distinct-question dedupe) and `user_active_days`. Existing databases
  receive all four add-only via `schema.rs`.
- `crate::missions::ensure_missions` lazily generates, for the learner's
  class pool: daily `distinct_answered` (target 8, clamped to the active
  pool), daily `revise_missed` (3, clamped to unresolved missed questions;
  only generated with missed evidence), daily `subject_correct` (5 correct
  in the weakest subject with at least 10 answered), weekly
  `distinct_answered` (30, clamped to the pool) and weekly `active_days`
  (3). Titles/descriptions are rendered server-side.
- `crate::missions::record_submit` runs inside the same submit transaction
  as the wallet award (registered users, Free Play/Daily only): it records
  missed/resolved questions, records the active day, and advances each
  active mission by distinct questions only (`mission_question_progress`),
  so repeating a quiz cannot farm progress and ungraded in-round retries —
  which never reach a submit — cannot count. Completion pays out once via
  the ledger (`mission_complete:{mission_id}`, 5 daily / 20 weekly).
- The submit `rewards` block gains `mission_coins`, `total_coins_earned`
  and `completed_mission_ids`; progress/`/auth/me` include the current
  `missions` list, and `GET /rewards/missions` returns it (404 while
  disabled). Summary shows mission earnings; Profile renders a missions
  section with progress bars. The client never derives progress itself.
- Account deletion and stale-guest cleanup delete mission rows explicitly.
- Covered by `backend-rust/tests/missions.rs`: lazy generation with
  pool-clamped targets, once-per-period payout, repeat-quiz no-farm,
  verified revision (wrong/repeat-correct passes cannot progress or
  re-pay), weakest-subject mission, small-pool attainability, and the
  disabled flag staying fully inert.

## Stage 3 — Trophies, subject ranks and personal records

Add server-side `user_achievements`, port badge rules from
`frontend/src/badges.js`, and backfill only from reliable server evidence.
Local badges become legacy/display-only during migration, not a source of
truth. Compute class/subject ranks from distinct correct answers, distinct
seen questions, adjusted accuracy and mastered topics, with an evidence gate.
Derive personal records from comparable completed sessions.

Done when trophies/ranks persist across devices and cannot be forged in
browser storage.

Implemented in Stage 3:

- Migration `0006_achievements.sql` adds `user_achievements`
  (`(user_id, badge_id)` primary key, `earned_at`), applied add-only to
  existing databases via `schema.rs`.
- `crate::achievements` ports all 31 badge rules from
  `frontend/src/badges.js` to server evidence: completed normal-pack
  sessions (`quiz_sessions` totals, `max_streak`, `is_daily`, class
  levels — friend-challenge sessions excluded), `subject_progress`
  correct totals per subject, and account aggregates (lifetime score,
  overall accuracy with the frontend's rounding, current day streak).
  Evaluation runs inside the submit transaction and is lazily
  backfilled on every progress read, so pre-existing learners earn
  from historical evidence; the submit response lists `new_badges`.
- Progress carries `achievements`, `subject_ranks` and
  `personal_records`. Ranks are computed per class/subject from
  distinct correct/seen questions (joined through `questions`),
  adjusted accuracy (Stage 0 prior) and mastered topics, behind the
  Stage 0 evidence gate (20 seen / 10 correct). Personal records use
  comparable completed sessions only (best accuracy requires at
  least 10 questions).
- Profile prefers the server trophy list when present (localStorage
  badges become a legacy/display-only fallback), shows subject rank
  chips and a records row; Summary mirrors server-awarded badges
  into the legacy local list for display. Nothing client-side can
  create a trophy.
- Account deletion and stale-guest cleanup delete achievement rows.
- Covered by `backend-rust/tests/achievements.rs` and unit tests:
  submit-time awarding and persistence, session-evidence backfill
  (challenge sessions excluded), aggregate-based badges, rank gate
  and thresholds, comparable-session records, and disabled-flag
  inertness.

## Stage 4 — Cosmetic shop and themes

Add a fixed-price catalogue, owned-cosmetic records and atomic unlocks.
Purchases deduct coins and grant ownership in one transaction, with
idempotency keys and ownership checks preventing double charges. Theme
selection validates free/default or owned items.

Done when coins can only buy cosmetics and purchases cannot affect questions,
scores, difficulty, XP or rankings.

Implemented in Stage 4:

- Migration `0007_shop.sql` adds `user_cosmetics` (ownership) and
  `user_theme_selection` (equipped theme), applied add-only to existing
  databases via `schema.rs`.
- `crate::shop` holds the fixed-price catalogue (free `classic` default,
  then `mono`/`ocean`/`sunset`/`royal`/`neon`). Purchases debit the ledger
  (kind `cosmetic_purchase`, event key
  `cosmetic_purchase:{user_id}:{idempotency_key}`) and insert ownership in
  one transaction after a balance check; retries and repeat purchases
  never charge twice. Equipping validates the free default or ownership.
- Progress carries `rewards.themes` (catalogue with ownership flags,
  equipped theme, balance); `GET /shop/catalog`, `POST /shop/purchase`
  and `POST /shop/equip` serve the same state. Guests are rejected and
  every route answers 404 while the flag is off.
- Profile gains a Theme Shop section (buy/equip with the server-sent
  balance); the equipped palette is applied via `data-shop-theme` CSS
  variables and stored server-side, so it follows the account.
- Account deletion and stale-guest cleanup delete cosmetic/selection rows.
- Covered by `backend-rust/tests/shop.rs` and unit tests: catalogue and
  prices, single-debit purchases and idempotent retries, ownership-gated
  equipping persisted across reads, insufficient-funds and unknown-theme
  rejection, no score/XP change from buying, and guest/disabled guards.

## Stage 5 — Comeback rewards

Detect a break from the last completed learning activity, not last login.
After the next verified submission, optionally grant a one-off welcome-back
achievement and a manageable revision mission. Credit only normal mission
completion; never reward absence itself and never remove earned items or
punish a break.

Done when returning learners are welcomed without guilt-based pressure or an
inaction farming exploit.

Implemented in Stage 5:

- `welcome_back` joins the badge catalogue (32nd trophy, listed in
  `frontend/src/badges.js` for display; local evaluation never grants
  it). It is earned once ever when two consecutive completed
  normal-pack sessions are at least 21 days apart, evaluated from
  server evidence in the submit transaction with progress-read
  backfill, like every other trophy. Logins and friend-challenge
  sessions never count as learning activity.
- On the comeback day itself — the first completed session after such
  a break — the daily revision mission is gentler (target at most 2
  instead of 3). It still pays only through normal verified revision
  progress; absence itself is never credited, and nothing earned is
  ever removed.
- No migration: the trophy uses `user_achievements` and the mission
  uses the existing Stage 2 tables.
- Covered by `backend-rust/tests/comeback.rs`: badge plus gentle
  target on a 30-day return, normal behaviour after a short break,
  challenge sessions not counting as activity, and historical-break
  backfill.

## Stage 6 — Verification and rollout

- Migration and rollback tests on disposable old databases.
- Duplicate/concurrent submit and unlock tests.
- UTC daily/weekly reset tests.
- Small-pool mission tests.
- Account isolation, export and deletion tests with foreign keys on and off.
- Regression checks: Daily selection, duels, leaderboards, XP, offline packs.
- Browser and Android checks where available.
- Verified backup/restore before deployment, flag enabled first for test
  accounts, then gradually.

Implemented in Stage 6 (verification suite; the rollout itself is an
operational procedure, now supported by code):

- `KWIZBOX_REWARDS_TEST_USER_IDS` (comma-separated ids) enables rewards
  per account while the global flag stays off, so test accounts run the
  full surface first and the audience widens by editing one env var.
  Admin surfaces key off the global switch or a non-empty allowlist.
- `backend-rust/tests/rollout.rs` adds the missing guarantees:
  allowlist scoping (listed user earns, unlisted stays inert);
  concurrent purchases debit exactly once under one idempotency key;
  concurrent duplicate submits credit once (the submit path already
  reserves the writer with `BEGIN IMMEDIATE` before grading; shop
  purchases now use the same pattern); UTC daily/weekly mission resets
  at synthetic timestamps; small-pool target clamping and empty-pool
  inertness; per-account isolation of balances, ownership, trophies
  and idempotency keys; and account deletion removing every reward
  row with foreign-key enforcement OFF, proving cleanup never relies
  on cascades. Migration/rollback safety on legacy fixtures remains
  covered by `tests/schema.rs` and `scripts/verify_rust_image.py`.
- Regression suites already running in CI cover the rest of the
  checklist: daily selection and pack/submit parity (`quiz_parity`,
  `frontend_contract_parity`), duels and challenge chat
  (`challenge_parity`, `duel_*`), leaderboards
  (`public_leaderboards`), XP/scoring (`scoring_xp_parity`), offline
  packs (`frontend_contract_parity` + frontend tests), and account
  deletion core tables (`tests/auth.rs`).
- Rollout procedure: take a verified backup (`sqlite3 .backup` plus
  `PRAGMA integrity_check`) before deploying; deploy with the flag
  off; enable `KWIZBOX_REWARDS_TEST_USER_IDS` for test accounts and
  watch the ledger/admin export; widen gradually, then flip
  `KWIZBOX_REWARDS_ENABLED`. Rollback is setting both switches off —
  all reward data is additive and inert while disabled. Browser and
  Android checks remain manual where devices are available.
