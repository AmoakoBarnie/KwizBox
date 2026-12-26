# Learner reward system roadmap

Status: **Stage 0 foundation implemented; rewards remain disabled by default.**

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

## Stage 2 — Daily and weekly missions

Add `user_missions`, missed-question tracking and verified revision events.
Generate missions lazily from the learner class, weak topics, missed
questions and actual question-pool sizes. Complete missions once per period
with a unique ledger event (`5` daily / `20` weekly).

Done when missions are attainable in small pools and cannot be farmed by
repeating the same quiz or counting ungraded in-round retries.

## Stage 3 — Trophies, subject ranks and personal records

Add server-side `user_achievements`, port badge rules from
`frontend/src/badges.js`, and backfill only from reliable server evidence.
Local badges become legacy/display-only during migration, not a source of
truth. Compute class/subject ranks from distinct correct answers, distinct
seen questions, adjusted accuracy and mastered topics, with an evidence gate.
Derive personal records from comparable completed sessions.

Done when trophies/ranks persist across devices and cannot be forged in
browser storage.

## Stage 4 — Cosmetic shop and themes

Add a fixed-price catalogue, owned-cosmetic records and atomic unlocks.
Purchases deduct coins and grant ownership in one transaction, with
idempotency keys and ownership checks preventing double charges. Theme
selection validates free/default or owned items.

Done when coins can only buy cosmetics and purchases cannot affect questions,
scores, difficulty, XP or rankings.

## Stage 5 — Comeback rewards

Detect a break from the last completed learning activity, not last login.
After the next verified submission, optionally grant a one-off welcome-back
achievement and a manageable revision mission. Credit only normal mission
completion; never reward absence itself and never remove earned items or
punish a break.

Done when returning learners are welcomed without guilt-based pressure or an
inaction farming exploit.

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
