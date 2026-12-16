# DATABASE_SCHEMA.md

Part of `docs/02-architecture/`. The 13-table schema, verified from `backend/src/models.py` and the live SQLite database on 2026-12-11.

## Conventions

- Primary keys are integer autoincrement columns, except `system_settings.key`.
- Timestamps are UTC, produced by the `utcnow()` helper.
- Foreign keys are enforced. Uniques use named constraints such as `uq_*`.
- Migrations are idempotent. `database.py` runs `ALTER TABLE ... ADD COLUMN` and `CREATE UNIQUE INDEX` statements on startup, because SQLite `create_all()` never alters existing tables.

## Tables

### users

Learner and guest accounts. The table stores `nickname` (40), `class_level` (20), `school_code`, `is_guest`, `password_hash` (nullable, because guests have none), and `is_active`. It captures `age` (5–99) and `gender` (`male`, `female`, or `other`) at sign-up. Lifetime aggregates are `lifetime_score`, `total_questions`, `total_correct`, `current_streak`, `longest_streak`, and `last_played`. Avatar customization lives in `avatar_skin`, `avatar_hat`, `avatar_accessory`, and `avatar_gender`. It also stores `last_ip`, `last_login`, the legacy `security_question` and `security_answer_hash` fields (the reset flow is retired), and `created_at`. Relationships point to `quiz_sessions`, `subject_progress`, and `topic_progress`.

### questions

The question bank. Fields are `class_level`, `subject`, `topic`, `sub_topic`, `strand`, `difficulty`, the question text, options `option_a` through `option_d`, `answer_index` (0–3), `explanation`, `question_type` (`mcq`, `true_false`, or `image_mcq`), `image_url`, `is_active`, and usage stats `times_answered` and `times_correct`. A composite index covers `(class_level, subject, difficulty)`.

As of 2026-12-11 the bank holds 7,922 questions: 7,761 MCQ, 80 image MCQ, and 17 true/false. It spans 16 subjects and 12 class levels (B4–B9, S1–S3, and SHS 1–3).

### quiz_sessions

One row per completed quiz: `user_id` as a foreign key, the filters used, `total`, `correct`, `score`, `accuracy`, `duration_seconds`, `max_streak`, `status`, `started_at` and `ended_at`, `school_code`, `is_daily`, and a nullable `challenge_code` foreign key.

### subject_progress

Per user, class, and subject: `questions_answered` and `correct`. The unique key is (`user_id`, `class_level`, `subject`).

### topic_progress

Per user, class, subject, and topic: `questions_answered`, `correct`, `mastery_score` (a float), and `mastered` (a boolean).

### leaderboard_periods

Weekly and monthly point buckets: `user_id`, `kind` (`weekly` or `monthly`), `period` (a string bucket), and `points`. The unique key is (user, kind, period).

### school_codes

Issued codes: `code` (unique), `name`, `school`, `created_by` as a foreign key, `expires_at` for expiry, `is_active`, `max_uses`, and `used_count`.

### user_question_seen

No-repeat tracking: a unique (user, question) pair and `seen_at`. This drives REQ-QUIZ-005.

### admin_users

Admin accounts, separate from players: `username` (unique), `password_hash`, `role` (`super_admin`, `question_manager`, `school_manager`, or `moderator`, with permission sets defined in `ROLE_PERMISSIONS`), `is_active`, `last_login`, and `created_by` as a self-referencing foreign key.

### audit_logs

The admin action trail: `admin_id` or `admin_username`, `action`, `target`, `detail`, `ip`, and `created_at`.

### system_settings

App-wide key and value configuration: `key` as the primary key, `value` as text, `updated_at`, and `updated_by` as a foreign key.

### challenges

Head-to-head containers: `code` (6 letters, unique, and the target for foreign keys), `creator_id` as a foreign key, `class_level`, `subject`, `question_ids` as a comma-separated string (a deliberate denormalization), `expires_at` at 24 hours, and `status`.

### challenge_sessions

One row per player per challenge: a unique (`challenge_code`, `player_id`) pair, plus `score`, `correct`, `wrong`, `total`, `accuracy`, `status`, and timestamps.

## Entity relationships, summarized

```
users 1─* quiz_sessions          users 1─* subject_progress
users 1─* topic_progress          users 1─* leaderboard_periods
users 1─* user_question_seen *─1 questions
users 1─* challenges (creator)    challenges 1─* challenge_sessions
users 1─* quiz_sessions *─? challenges (challenge_code)
admin_users 1─* audit_logs        admin_users 1─* system_settings (updated_by)
admin_users 1─* admin_users (created_by)
```

## Migration notes, from M1 (rejected)

The migration script was `backend/scripts/migrate_sqlite_to_pg.py`. It was proven on a 9,276-row run with three fixes: VARCHAR lengths, boolean casting, and a self-referencing foreign key.

The plan required all 13 tables to match their row counts after migration. `backend/trivia.db` was to stay intact as the rollback source, backed up first using `BACKUP_AND_RECOVERY.md`. The comma-separated `question_ids` string in `challenges` works as-is in Postgres.

The owner rejected the migration, so the app remains on SQLite. The script and notes stay in the repo for reference.

## Data-protection notes

- `users.age` and `users.gender` are child personal data. Minimize them, never expose them publicly, restrict them in the admin UI, and cover them in the policy pages.
- `users.last_ip` is retained. Review its retention period during hardening.
- Guest rows are disposable through `DELETE /admin/cleanup/guests` and are excluded from leaderboards by design.