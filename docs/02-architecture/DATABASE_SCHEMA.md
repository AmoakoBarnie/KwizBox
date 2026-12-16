# Database schema

Part of `docs/02-architecture/`. The 13-table schema, verified from
`backend/src/models.py` and the live SQLite database on 2026-11-10. After M1 the
target backend is Supabase Postgres with the same schema; migration notes are below.

## Conventions

- Primary keys are integer autoincrement, except `system_settings.key`.
- Timestamps are UTC, produced by the `utcnow()` helper.
- Foreign keys are enforced, and uniques use named constraints (`uq_*`).
- Migrations run from `database.py` as idempotent `ALTER TABLE ... ADD COLUMN` and
  `CREATE UNIQUE INDEX` statements at startup. SQLite `create_all()` never alters
  an existing table, so a new column has to be added this way.

## Tables

### users

Learner and guest accounts. `nickname` runs to 40 characters and `class_level` to
20. `school_code` is optional. `is_guest` marks a guest row. `password_hash` is
nullable, because guests have no password, and `is_active` controls login.
`age` is an integer from 5 to 99 and `gender` is one of 'male', 'female' or 'other';
both are captured at sign-up. Lifetime aggregates live in `lifetime_score`,
`total_questions`, `total_correct`, `current_streak`, `longest_streak` and
`last_played`. Avatar customization uses `avatar_skin`, `avatar_hat`,
`avatar_accessory` and `avatar_gender`. `last_ip` and `last_login` track recent
activity. `security_question` and `security_answer_hash` are legacy, since the
reset flow was retired. `created_at` records sign-up. The table relates to
`quiz_sessions`, `subject_progress` and `topic_progress`.

### questions

The question bank: `class_level`, `subject`, `topic`, `sub_topic`, `strand`,
`difficulty`, the question text, options `option_a` through `option_d`,
`answer_index` (0 to 3), `explanation`, `question_type` (`mcq`, `true_false` or
`image_mcq`), `image_url`, `is_active`, and usage stats `times_answered` and
`times_correct`. There is a composite index on `(class_level, subject, difficulty)`.

Live counts (2026-12-11): 7,922 questions in total, 7,858 active. Of the
total, 7,816 are mcq and 74 image_mcq, across 16 subjects and 12 class levels
(B4–B9, S1–S3, SHS 1–3). The 64 retired duplicates stay in the file but are inactive.

### quiz_sessions

One row per completed quiz: a `user_id` foreign key, the filters used, `total`,
`correct`, `score`, `accuracy`, `duration_seconds`, `max_streak`, `status`,
`started_at` and `ended_at`, `school_code`, `is_daily`, and a nullable
`challenge_code` foreign key. Live: 141 rows.

### subject_progress

Per user, class and subject: `questions_answered` and `correct`. The combination
(`user_id`, `class_level`, `subject`) is unique.

### topic_progress

Per user, class, subject and topic: `questions_answered`, `correct`,
`mastery_score` (a float) and `mastered` (a boolean).

### leaderboard_periods

Weekly and monthly point buckets: `user_id`, `kind` ('weekly' or 'monthly'),
`period` (a string bucket) and `points`. Unique per user, kind and period.

### school_codes

Issued codes: `code` (unique), `name`, `school`, a `created_by` foreign key, an
expiry in `expires_at`, `is_active`, `max_uses` and `used_count`.

### user_question_seen

No-repeat tracking: unique on (user, question), plus `seen_at`. This drives
REQ-QUIZ-005.

### admin_users

Admin accounts, kept separate from players: `username` (unique),
`password_hash`, `role` (`super_admin`, `question_manager`, `school_manager` or
`moderator`; the permission sets live in `ROLE_PERMISSIONS`), `is_active`,
`last_login`, and `created_by`, a self-referencing foreign key.

### audit_logs

The admin action trail: `admin_id` and `admin_username`, `action`, `target`,
`detail`, `ip` and `created_at`.

### system_settings

App-wide key/value configuration: `key` (primary key), `value` (Text),
`updated_at` and an `updated_by` foreign key.

### challenges

Head-to-head containers: `code` (6 letters, unique, and the target of the
foreign key from `challenge_sessions`), `creator_id`, `class_level`, `subject`,
`question_ids` as a comma-separated string (deliberate denormalization),
`expires_at` (24 hours) and `status`.

### challenge_sessions

One row per player per challenge: unique on (`challenge_code`, `player_id`),
plus `score`, `correct`, `wrong`, `total`, `accuracy`, `status` and timestamps.

## Entity relationships (summary)

```
users 1─* quiz_sessions          users 1─* subject_progress
users 1─* topic_progress          users 1─* leaderboard_periods
users 1─* user_question_seen *─1 questions
users 1─* challenges (creator)    challenges 1─* challenge_sessions
users 1─* quiz_sessions *─? challenges (challenge_code)
admin_users 1─* audit_logs        admin_users 1─* system_settings (updated_by)
admin_users 1─* admin_users (created_by)
```

## Migration to Postgres (M1): verified notes

- The script is `backend/scripts/migrate_sqlite_to_pg.py`. It has been proven on a
  9,276-row run with three fixes: VARCHAR lengths, boolean casting, and a
  self-referencing foreign key.
- All 13 tables must match their row counts after migration. Older docs said
  "14 models", but `models.py` actually has 13 classes. The discrepancy is recorded.
- Keep `backend/trivia.db` intact as the rollback source, and back it up first
  (see BACKUP_AND_RECOVERY.md).
- The `questions.question_ids` string in `challenges` works as-is on Postgres.

## Data-protection notes

- `users.age` and `users.gender` are child personal data. Minimize them, never
  expose them publicly, restrict them in the admin UI, and cover them in the
  policy pages.
- `users.last_ip` is retained. Review its retention period during M2 hardening.
- Guest rows are disposable (`DELETE /admin/cleanup/guests`) and are excluded from
  leaderboards by design.