# SQLite schema

The Rust migrations define **28 application tables**. The 13 baseline tables are joined by `quiz_attempts`, `challenge_question_versions`, `reward_transactions`, `user_question_correct`, `user_missions`, `user_question_missed`, `mission_question_progress`, `user_active_days`, `user_achievements`, `user_cosmetics`, `user_theme_selection`, `duel_chat_blocks`, `question_reports`, `user_avatar_style` and `duel_progress`. This excludes SQLx bookkeeping, SQLite internals and connection-local views. A deployed database requires separate verification.

## Reviewed content

From the repository root, reproduce the [overview](../../README.md) counts without opening a database.

```bash
python3 - <<'PYTHON'
import json
from collections import Counter
from pathlib import Path

rows = json.loads(Path("backend-rust/src/reviewed_questions.json").read_text(encoding="utf-8"))
pools = Counter((r["class_level"], r["subject"]) for r in rows)
assert len({r["id"] for r in rows}) == len(rows)
print("questions", len(rows), "subjects", len({s for c, s in pools}))
print("classes", len({c for c, s in pools}), "pools", len(pools))
print("pools with at least 12 questions", sum(n >= 12 for n in pools.values()))

paths = json.loads(Path("backend-rust/src/reviewed_curriculum.json").read_text(encoding="utf-8"))
mapped = {i: (p["class_level"], p["subject"]) for p in paths for i in p["ids"]}
assert len(mapped) == sum(len(p["ids"]) for p in paths)
assert set(mapped) <= {r["id"] for r in rows}
print("mapped", len(mapped), "held", len(rows) - len(mapped), "paths", len(paths))
print("mapped subjects", len({s for c, s in mapped.values()}))
for band in (("B4", "B5", "B6"), ("B7", "B8", "B9"), ("S1", "S2", "S3")):
    groups = Counter((c, s) for c, s in mapped.values() if c in band)
    print(band, "class-subject pairs", len(groups), "mapped questions", sum(groups.values()))
PYTHON
```

With the [primary](../05-testing/PRIMARY_72.md), [SHS 1](../05-testing/SHS1_138.md), [SHS 2](../05-testing/SHS2_214.md), [coverage](../05-testing/COVERAGE_605.md), [SHS 1 Biology](../05-testing/SHS1_BIOLOGY_76.md), [SHS 3 Biology](../05-testing/SHS3_BIOLOGY_60.md), [seven second rounds](../05-testing/SECOND_ROUNDS_84.md), [JHS expansion](../05-testing/JHS_432.md), [SHS Chemistry](../05-testing/SHS_CHEMISTRY_128.md), [two SHS diagram sets](../05-testing/SHS_SCIENCE_24.md), [General Science](../05-testing/SHS_GENERAL_SCIENCE_48.md) and [SHS 1 Accounting](../05-testing/SHS1_ACCOUNTING_12.md) additions this yields 5,669 unique IDs, 28 subjects, nine classes and 123 pools. The smallest source and mapped pools each have 12 questions before live and date filters. Keep these three inventories separate.

| Inventory | What determines membership |
| --- | --- |
| Stored bank | The database's `questions` table, including inactive and unreviewed records. |
| Reviewed catalogue | The JSON embedded at build time. Adding an authored batch to Git alone leaves the mounted database unchanged. |
| Playable questions | In reviewed mode, [learner_questions](../../backend-rust/src/learner_questions.sql) requires a matching active ID and the original or reviewed subject, class and question text. The reviewed row supplies the answer and explanation. |

[Database setup](../../backend-rust/src/database.rs) creates the temporary objects on each connection. [Practice questions](../../backend-rust/src/practice_questions.sql) require a supported curriculum path and a match on ID, original class and subject. The path supplies the current teaching labels. Of 5,669 reviewed records, 5,662 remain before live and format filters. The map covers 1,069 class-specific subtopics and includes 4,792 classic questions. All 123 class–subject pairs have at least 12 classic questions in the complete fixture. Seven excluded IDs stay in the source bank. Classic selection uses the same mapping with its format filter. Old challenge versions still resolve the original payload. See [ADR 020](../07-project-history/decisions/ADR-020-nacca-alignment.md). Daily has separate eligibility dates and selection rules. Local parity fixtures without reviewed mode point both views at the editable bank.

### Interactive answer keys

The question type determines how to read `answer_index`. Multiple-answer sets use bits 0–3 for options A–D. Ordering uses a four-digit permutation of 1234. For example, C, A, D, B becomes 3142. The scored attempt stores its selected answer in the same representation. The [Rust codec](../../backend-rust/src/routes/quiz/interactive.rs) validates both. A value for these types must never be used as a direct array index. No persistent schema migration is needed.

### Matching and diagram storage

Batch `2026-12-27-visual-90` uses IDs −1132651 through −1132740. For matching and diagram labels only, each of `option_a` through `option_d` stores JSON `[prompt, choice]`. The columns are independent. Only the one-based permutation in `answer_index` connects them. For example 3142 assigns choice C to prompt 1, A to 2, D to 3 and B to 4. Admin edits use those cells and key, while learners receive separate arrays. The stored attempt and replay schema stays unchanged.

Batch `2026-12-27-jhs-interactive-45` uses IDs −1132901 through −1132945. All 45 items use existing online practice formats. The nine new approved paths are `/media/questions/jhs-01.svg` through `/media/questions/jhs-09.svg`. The classic pool at that release contained 2,826 questions.

The proposed extension `2026-12-28-jhs-diagrams-18` adds IDs −1134001 through −1134018 and assets `jhs-10.svg` through `jhs-27.svg`. It retains all prior IDs, the 2,942 classic questions on b6540111 and the existing four-pair format. [Item evidence](../05-testing/JHS_DIAGRAMS_18.json) includes indicator pages and artwork hashes. No migration or history rewrite is required.

Batch `2026-12-30-shs-diagrams-24` adds IDs −1143001 through −1143024 and images `shs-01.svg` through `shs-24.svg`. Each ID joins an existing SHS teaching path. It uses the same four-pair storage and requires both Free Play capabilities. [Evidence](../05-testing/SHS_DIAGRAMS_24.json) records the expected labels, the independent answers and the asset hashes.

Batch `2026-12-30-shs-science-24` adds IDs −1143025 through −1143048 and images `shs-25.svg` through `shs-48.svg`. It uses the same storage and eligibility rules. At that point the fixture had 105 diagram questions, including 48 for SHS. The [second set evidence](../05-testing/SHS_SCIENCE_24.json) pins the new keys and assets.

The General Science batches add 36 classic items (−1144001 through −1144036) and 12 four-pair diagrams (−1144037 through −1144048). Only the 36 classic items receive a Daily start date. The reviewed fixture now has 117 diagrams, 60 of them for SHS. Images `gs-01.svg` through `gs-12.svg` use the existing storage contract. Three contain embedded JPEGs, with attribution in the SVG metadata and [feedback credits](../../frontend/src/questionPhotoCredits.json). [General Science evidence](../05-testing/SHS_GENERAL_SCIENCE_48.json) records the source and answer checks. No schema change is needed.

## Reading passages

Batch `2026-12-27-jhs-reading-72` adds IDs −1133401 through −1133472. Each of B7, B8 and B9 has eight texts with three questions each. The four batches together give 84 passages and 252 questions. Reading remains an explicit online English Free Play mode.

Batch `2026-12-27-reading-discovery-45` adds IDs −1133301 through −1133345. Its 15 texts use passage numbers 16–20 for each of BS4, BS5 and BS6. The three BS4–BS6 reading batches together contain 60 texts and 180 reading questions. These remain online Free Play content.

Batch `2026-12-27-reading-extension-45` adds IDs −1133201 through −1133245 for English Free Play in BS4–BS6. Five more texts per class bring the reading catalogue to 45 texts and 135 questions. Deploying the rebuilt passage catalogue and installing the authored rows are separate operations.

Batch `2026-12-27-reading-90` adds 90 reviewed English rows of type `reading` (IDs −1132741 through −1132830). [The passage catalogue](../../backend-rust/src/reviewed_passages.json) binds each title and text to three ordered IDs and their evidence excerpts. It is compiled into Rust. There is no new table or migration.

The existing installer inserts the questions. Disabling one member removes that group from new reading packs and the notebook. Attempt snapshots retain the original text and evidence. Signed-in reading submissions refresh the existing seen time for each reading item so the next selection can prioritise less recent texts.

## Mathematical calculations

The reviewed installer adds batch `2026-12-28-calculations-120` with IDs −1133801 through −1133920. Each stored question uses four different numeric values and the existing answer index. The frontend offers free entry. [Calculation metadata](../../backend-rust/src/reviewed_calculations.json) supplies the fixed unit, format and two hints by ID. The server freezes this metadata with the options and explanation. Each line in the explanation is one step.

A submitted value maps to a matching option or −1. Only the reviewed index earns credit. The original typed answer is discarded before the submission record is stored. Working notes and strokes stay on the device. No new tables or migrations are needed. Use activation controls to withdraw a linked question. Changes to the question or its metadata require a fresh review.

## Sources and conventions

The schema sources are
[0001_initial_sqlite_schema.sql](../../backend-rust/migrations/0001_initial_sqlite_schema.sql),
[0002_quiz_attempts.sql](../../backend-rust/migrations/0002_quiz_attempts.sql),
[0003_challenge_question_versions.sql](../../backend-rust/migrations/0003_challenge_question_versions.sql),
[0004_rewards.sql](../../backend-rust/migrations/0004_rewards.sql)
and [schema.rs](../../backend-rust/src/schema.rs). The Python ORM and earlier
migration captures remain historical compatibility references.

- The Rust runtime uses SQLite with WAL and a five-second busy timeout.
- Most legacy primary keys are integers. `system_settings.key` and the new
  `quiz_attempts.attempt_id` are text primary keys.
- Legacy timestamps are UTC date/time values. Attempt lifecycle timestamps
  are integer Unix seconds; snapshot and request/response documents are JSON
  stored as text.
- Foreign-key declarations exist, but **runtime enforcement is configurable**.
  `ENABLE_FOREIGN_KEYS` defaults to false. Do not infer enforcement from the
  DDL or assume an existing production database has already been cleaned.
- Unique constraints/indexes prevent duplicate progress buckets, seen rows and
  player/challenge membership. SQLite type declarations and application
  validation have different responsibilities; a `VARCHAR(n)` declaration is
  not evidence of application length validation.

Sources: [database.rs](../../backend-rust/src/database.rs),
[config.rs](../../backend-rust/src/config.rs).

## Tables

### users

Learner and guest accounts. Identity fields include `nickname`, `class_level`,
`school_code`, `is_guest`, `password_hash`, `is_active`, `age`, `gender`, legacy
contact/security fields and avatar settings. Progress aggregates are
`lifetime_score`, `total_questions`, `total_correct`, `current_streak`,
`longest_streak` and `last_played`. `created_at`, `last_login` and `last_ip`
record account/activity metadata. A guest has no password hash. Current auth
routes validate sign-up age/gender and distinguish registered nickname lookup
from guest rows.

### questions

Question-bank rows hold `class_level`, `subject`, `topic`, `sub_topic`, `strand`,
`difficulty`, question text, `option_a` through `option_d`, `answer_index`,
`explanation`, `question_type`, `image_url`, `is_active`, `times_answered` and
`times_correct`. Types include `mcq`, `true_false`, `image_mcq`, `blank_choice`, `fill_blank` and `picture_id`; true/false
output exposes two options. The class/subject/difficulty composite index
supports pack filtering. Normal attempts retain their issued content separately,
so later bank edits/deletions do not change those attempts' grading.

### quiz_sessions

Authenticated normal pack issuance opens an `active` row. Finalization changes
that exact row to `completed` for a scored attempt or `practice` for a Daily
replay. Each tab has a different bound session. A practice session retains
review counts and zero points. Existing records are unchanged.
Legacy `abandoned` rows also exist. Columns include owner, selection, totals,
score, accuracy, duration, streak, status, timestamps, school code, `is_daily`
and nullable `challenge_code`.

Friend challenge completion creates its own completed quiz-session row. The
baseline stores `challenge_code` as a nullable association; unlike the challenge
membership table, the checked baseline DDL does not declare a foreign key for
this column. Maintenance still audits that association. Anonymous normal
practice has an attempt but no quiz-session row.

### quiz_attempts

Added by migration `0002`; there is no historical Python counterpart.

| Column | Storage and invariant |
|---|---|
| `attempt_id` | Text primary key, non-null, length exactly 64; runtime generates 32 random bytes and encodes them as hex |
| `user_id` | Nullable user reference; null represents anonymous practice |
| `session_id` | Nullable, unique quiz-session reference; authenticated normal packs bind their own session |
| `config_json` | Non-null issued class, subject, difficulty, topic, sub-topic and daily selection |
| `questions_json` | Non-null ordered snapshot containing all grading and feedback data, including answer keys/options/difficulty/topic |
| `created_at` | Non-null Unix issuance timestamp |
| `expires_at` | Non-null Unix timestamp, issuance plus 24 hours |
| `request_json` | Canonical serialized typed submission; null until completion |
| `response_json` | Stored response for identical retries; null until completion |
| `completed_at` | Unix completion timestamp; null until completion |

A `CHECK` constraint requires all three completion fields to be null together
or non-null together. Foreign keys on `user_id` and `session_id` declare
`ON DELETE CASCADE`. Explicit owner cleanup also exists in account deletion
and stale-guest cleanup because legacy databases may have enforcement disabled.
Indexes cover `user_id` and `expires_at`; the unique session reference prevents
multiple attempt rows from binding one session.

Daily eligibility uses `user_id`, the UTC interval containing `created_at`,
the stored Daily `config_json` and non-null `completed_at`. The first completion
is decided inside the existing immediate write transaction. This also covers
pre-patch completions for the same selection. See [ADR 025](../07-project-history/decisions/ADR-025-gameplay-score-confirmation.md).

The snapshot is intentionally not a question-table foreign key. It must survive
an in-flight question edit/deletion. If the bank row has been deleted, normal
completion still grades its snapshot and awards its valid account progress,
but does not insert a dangling `user_question_seen` reference.

An initial finalization and every `/quiz/check` must be before `expires_at`.
A completed identical `/quiz/submit` retry returns its stored response even
after expiry, with owner validation still applied. Expiry does not delete the
row or automatically abandon its quiz session. **No retention duration or
scheduled purge has been specified or implemented.** Completed responses and
expired pending attempts remain stored; a future cleanup design must define
its effect on retry guarantees.

See [ADR-007](../07-project-history/decisions/ADR-007-server-issued-quiz-attempts.md)
and [quiz routes](../../backend-rust/src/routes/quiz.rs).

### subject_progress

One row per user, class and subject. `questions_answered` and `correct` are
protected by the unique `(user_id, class_level, subject)` constraint.

### topic_progress

One row per user, class, subject and topic. Stores `questions_answered`,
`correct`, `mastery_score` and `mastered`, with the corresponding four-column
unique constraint. Normal finalization updates this from its frozen snapshot.

### leaderboard_periods

Weekly/monthly point buckets: `user_id`, `kind`, `period` and `points`.
`(user_id, kind, period)` is unique. Normal attempt finalization adds points in
the same transaction as the completed session and stored response, preventing
an identical retry from adding them again.

The restored public leaderboard routes read these existing aggregates; they
add no tables. Individual weekly/monthly rankings use the current UTC bucket
and keep their historical response-field naming. School rankings sum positive
current-month buckets for active registered players grouped by their non-empty
school code, with names resolved from `school_codes`. Public results expose
only the documented display/statistic fields. See
[the API contract](API_DOCUMENTATION.md#public-leaderboards) and
[leaderboard.rs](../../backend-rust/src/routes/leaderboard.rs).

### school_codes

Issued codes with unique `code`, display `name`/`school`, optional creator,
creation/expiry timestamps, `is_active`, `max_uses` and `used_count`.

### user_question_seen

Unique `(user_id, question_id)` references plus `seen_at`, used for normal
unseen-first/recycling selection. Daily selection ignores browser exclusions.
Offline practice does not write these rows.

### admin_users

Separate administrator accounts: unique `username`, password hash, role,
active flag, timestamps and optional self-referencing `created_by`. Permission
sets are implemented in the Rust authentication module.

### audit_logs

Administrator action metadata: `admin_id`, `admin_username`, `action`, `target`,
`detail`, `ip` and `created_at`. Historical nullable orphan references are
handled only by the reviewed maintenance cleanup policy.

### system_settings

Text primary key `key`, text `value`, update timestamp and optional admin
`updated_by`. Besides application settings, the current auth implementation
stores token epochs/revocations under its `auth.epoch.*` and `auth.rev.*` keys.

### challenges

Friend-challenge containers with integer ID, unique six-character share code,
creator, class, subject, comma-separated `question_ids`, creation/expiry time
and status. Share codes may contain letters and digits. Current creation
selects 12 questions and gives the challenge a 24-hour lifetime.

### challenge_question_versions

Migration `0003` adds a text primary key `challenge_code` referencing `challenges.code` with cascading deletion and a required text `pack_digest`. Reviewed challenge creation records a digest of the ordered pack. [Retrieval and submission](../../backend-rust/src/routes/challenge.rs) check that the current pack still matches. Missing or changed versions require a new code. Existing scores remain intact. The digest cannot reconstruct the original questions.

### reward_transactions

Added by migration `0004`. The append-only KwizCoin ledger; a user's balance is `SUM(amount)` over their rows, never a separately stored counter. `event_key` is unique and scoped per awardable event (Stage 1: `first_correct:{user_id}:{utc_date}:{question_id}`), so retries, replays and repeated submissions cannot double-credit. `kind` names the award rule, `amount` is signed (credits positive in Stage 1), `rules_version` records the rule set in force, `question_id`/`attempt_id` link the graded evidence, `period_key` is the UTC day for daily-capped kinds, and `created_at` is a Unix timestamp. Awards are inserted inside the quiz-submit transaction, only for registered users on server-verified Free Play/Daily packs.

### user_question_correct

Added by migration `0004`. One row per distinct question a user has answered correctly at least once on a server-verified pack, with the question's subject, first/last correct timestamps (Unix) and `times_correct`. This is the distinct-correct evidence later subject ranks and personal records build on; it is tracked whether or not the answer earned coins (daily cap or same-day repeat).

### user_missions

Added by migration `0005`. One row per learner, period (`daily`/`weekly` with a UTC `period_key` date — the Monday for weeks), and mission kind; a unique index over `(user_id, period_kind, period_key, mission_kind, IFNULL(subject, ''))` makes lazy generation idempotent and completion once-per-period. `mission_kind` is one of `distinct_answered`, `revise_missed`, `subject_correct` or `active_days`; `subject` is set only for subject missions. Targets are clamped to what the learner's active class pool and evidence can supply. Completion flips `status` to `completed` and pays through the ledger with event key `mission_complete:{mission_id}` (5 coins daily, 20 weekly), inside the quiz-submit transaction.

### user_question_missed

Added by migration `0005`. One row per distinct question answered incorrectly on a verified submission, with first/last missed timestamps (Unix), `times_missed` and `resolved_at` (set when the same question is later answered correctly in a verified submission). Unresolved rows size and gate the `revise_missed` mission; ungraded in-round retries never write here.

### mission_question_progress

Added by migration `0005`. Primary key `(user_id, mission_id, question_id)` with `counted_at`. Records every distinct question counted toward a mission, so repeating a quiz cannot farm progress; only the first verified submission containing a question advances a given mission.

### user_achievements

Added by migration `0006`. One row per trophy a learner has earned on the server, keyed by `(user_id, badge_id)` with `earned_at` (Unix). Badge rules are ported from the frontend catalogue but evaluated only from server evidence — completed normal-pack sessions (never friend challenges), subject progress and account aggregates — inside the quiz-submit transaction, with lazy backfill on progress reads. The primary key makes evaluation idempotent across retries and devices; browser storage is never consulted. Stage 5 adds the server-evaluated `welcome_back` trophy (a 21+ day gap between completed normal-pack sessions; listed in the frontend catalogue for display only, never granted by local evaluation). No new tables: comeback revision missions reuse the Stage 2 mission tables.

### user_cosmetics

Added by migration `0007`. One row per owned cosmetic (currently themes), keyed by `(user_id, cosmetic_id)` with `purchased_at` (Unix). A purchase inserts this row and a negative `cosmetic_purchase` ledger entry (event key `cosmetic_purchase:{user_id}:{idempotency_key}`) in one transaction, after a balance check, so coins are debited exactly once and never without ownership; the primary key and the unique ledger key make retries idempotent.

### user_theme_selection

Added by migration `0007`. One row per learner holding the equipped `theme_id` and `updated_at`. Equipping validates server-side that the theme is the free default or owned, so the selection can be trusted across devices; a stored value outside the catalogue falls back to the default. Cosmetics are presentation-only and never affect questions, scores, XP or rankings.

### user_active_days

Added by migration `0005`. Primary key `(user_id, day_key)`, recording UTC days with a completed verified submission; backs the weekly `active_days` mission.

### duel_progress

[Migration 0011](../../backend-rust/migrations/0011_duel_progress.sql) adds one temporary row per active challenge session. `answers_json` stores ordered question IDs, selected indices and elapsed milliseconds. `question_started_ms` is the current server clock origin. `expires_at` is the room expiry in Unix seconds. Successful submission clears the row in the grading transaction. A session deletion trigger also covers databases with foreign keys disabled. Resume removes expired records.

### challenge_sessions

One row per player/challenge, enforced by a unique `(challenge_code, player_id)`
index. Contains player and challenge references, status and lifecycle timestamps,
plus legacy score/count columns. The current Rust route leaves those legacy
score columns at their initial values and stores the official score in
`quiz_sessions`; challenge comparison reads the completed quiz sessions.
Completion now validates one answer per stored challenge question and commits
quiz/membership/challenge status changes together.

## Relevant relationships

| Parent / record | Related record | Contract |
|---|---|---|
| User | Quiz sessions | One user may have several active/completed sessions |
| User | Quiz attempts | Many owned attempts; anonymous attempts have no user |
| Normal quiz session | Quiz attempt | At most one attempt per session through the unique reference |
| Quiz attempt | Issued questions | Ordered JSON snapshot, not live-row foreign keys |
| User | Subject/topic progress and period buckets | Unique aggregate keys described above |
| User and question | Seen row | Unique pair; both references must remain meaningful |
| Challenge | Player memberships | One row per challenge/player |
| Completed challenge score | Quiz session | Associated by `challenge_code`; comparison reads this score |

## Additive upgrade and read-only inspection

For a fresh database, `ensure_schema` runs the SQLx migrations and verifies all
required tables. For an existing database, it first verifies the 13 legacy
tables/critical columns, then applies the additive `0002`–`0010` SQL in one
transaction and verifies the required columns of the new tables before serving requests.
Existing user, question, session and progress rows are not rewritten.

The existing-database path neither replays `0001` nor invents SQLx baseline
history for Python-era databases. `CREATE TABLE/INDEX IF NOT EXISTS` makes this
specific additive step repeatable; it is not a general promise that arbitrary
future migrations can be rerun safely.

`verify_schema` and maintenance inspection can still inspect a pre-upgrade
legacy database without installing the attempt table. When present,
`verify_schema` validates the attempt table's required columns. Maintenance
includes its row count and reports non-null owner/session references that no
longer resolve; `maintenance::audit` does not call `verify_schema`. Valid
anonymous null references are not orphans. Unknown attempt orphans block the
existing cleanup plan rather than being silently removed.

Sources: [schema.rs](../../backend-rust/src/schema.rs),
[maintenance.rs](../../backend-rust/src/maintenance.rs),
[account deletion](../../backend-rust/src/routes/auth.rs),
[guest cleanup](../../backend-rust/src/routes/admin.rs).

## Historical migration/count evidence

The earlier November 2026 reference described 13 Python tables and reported
7,890 question rows and 141 quiz sessions. Those were dated captures, not
current production counts. They have not been re-measured for this change.

The Python `migrate_sqlite_to_pg.py` rehearsal and its 13-table count checks are
historical. The owner rejected that deployment direction; see
[ADR-004](../07-project-history/decisions/ADR-004-postgres-supabase-migration.md)
and [ADR-006](../07-project-history/decisions/ADR-006-fly-machines-sqlite-deployment.md).
A future database port would have to account for `quiz_attempts`, its JSON
snapshot/retry semantics and transactional invariants explicitly. The old
13-table checks do not validate the new schema.

## Reproducible checks and data handling

From the repository root, with the required Rust toolchain installed:

```bash
cd backend-rust
cargo test --test schema --test maintenance --test gameplay_integrity
cargo test --test admin_parity --test auth
cargo test --test public_leaderboards
```

These test targets use disposable databases; this document does not claim a
full suite, remote CI or production migration succeeded. Actual execution
results belong in [TEST_RESULTS.md](../05-testing/TEST_RESULTS.md).
Before a real migration/release, use the established
[backup/recovery procedure](../06-deployment/BACKUP_AND_RECOVERY.md) and verify a
restored copy. Do not replace the production database with a fixture or seed.

Account metadata, answers and attempt ownership are private application data.
The answer-key snapshot and attempt capability are not public leaderboard or
share-card fields. Account deletion removes owned attempts; broader retention
for abandoned/expired attempts remains an explicit unresolved policy.

### Listening material

Batch `2026-12-28-listening-120` uses IDs −1134201 through −1134320. Each BS4–BS6 English class has 32 `listening` rows and eight `dictation` rows. Each pair maps to one entry in `backend-rust/src/reviewed_listening.json`. The Vite build copies the same-origin MP3s under `frontend/public/listening`. The database holds the key and explanation. The attempt freezes the associated recording URL, category and transcript.

The reviewed installer is insert-only. Withdraw an item using the activation switch. Do not replace the bytes behind an existing URL for a changed script. Allocate a fresh path and repeat the content review. The v61 installation required no schema migration. See the [release verification](../05-testing/TEST_RESULTS.md).

### duel_chat_blocks

[Migration 0008](../../backend-rust/migrations/0008_duel_chat_blocks.sql) adds one row per blocking and blocked account pair. A non-null `reported_at` records the first report in Unix seconds. The pair is removed on account deletion or guest cleanup. Guests with owned duels, quiz or challenge sessions are retained during bulk cleanup. The table stores no transcript, nickname, duel code or message. Verify a backup before release. Fresh and existing databases both apply the migration.

### question_reports

[Migration 0009](../../backend-rust/migrations/0009_question_reports.sql) stores a case ID, signed question ID, reason, issued question JSON, UTC report date, status, revision, most recent staff username and decision time, and optional correction PR. The unique key combines question ID, reason and snapshot. A changed version can be reviewed independently. The queue index covers status and ID.

No foreign key to users, attempts or the mutable bank is needed. Deleting an account or withdrawing a question leaves the editorial history intact. A decision updates one matching revision and writes `question.review` in `audit_logs` in the same transaction. See [ADR 023](../07-project-history/decisions/ADR-023-question-reports.md).

### user_avatar_style

[Migration 0010](../../backend-rust/migrations/0010_avatar_style.sql) stores an optional hair and outfit selection per user. Unlike a question report, the selection belongs to an account and is deleted with it. A database that already has avatar selections receives the missing report table at next startup. The additive migrations leave saved selections intact.
