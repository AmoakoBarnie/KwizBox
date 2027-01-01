use sqlx::SqlitePool;

use crate::error::AppError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SchemaStatus {
    Fresh,
    Existing,
}

// Legacy table + critical column inventory. A populated database is verified
// before additive upgrades; missing legacy tables/columns fail startup.
const TABLES: &[(&str, &[&str])] = &[
    (
        "users",
        &[
            "id",
            "nickname",
            "password_hash",
            "is_guest",
            "is_active",
            "created_at",
            "school_code",
            "lifetime_score",
            "total_questions",
            "total_correct",
            "current_streak",
            "longest_streak",
            "last_played",
        ],
    ),
    (
        "questions",
        &[
            "id",
            "class_level",
            "subject",
            "topic",
            "strand",
            "difficulty",
            "question",
            "option_a",
            "option_b",
            "option_c",
            "option_d",
            "answer_index",
            "explanation",
            "question_type",
            "image_url",
            "sub_topic",
            "times_answered",
            "times_correct",
            "is_active",
        ],
    ),
    (
        "quiz_sessions",
        &[
            "id",
            "user_id",
            "class_level",
            "subject",
            "difficulty",
            "topic",
            "total",
            "correct",
            "score",
            "accuracy",
            "duration_seconds",
            "status",
            "started_at",
            "ended_at",
            "school_code",
            "is_daily",
            "max_streak",
            "challenge_code",
        ],
    ),
    (
        "subject_progress",
        &[
            "id",
            "user_id",
            "class_level",
            "subject",
            "questions_answered",
            "correct",
        ],
    ),
    (
        "topic_progress",
        &[
            "id",
            "user_id",
            "class_level",
            "subject",
            "topic",
            "questions_answered",
            "correct",
            "mastery_score",
            "mastered",
        ],
    ),
    (
        "leaderboard_periods",
        &["id", "user_id", "kind", "period", "points"],
    ),
    ("school_codes", &["id", "code", "created_by"]),
    (
        "user_question_seen",
        &["id", "user_id", "question_id", "seen_at"],
    ),
    (
        "admin_users",
        &["id", "username", "password_hash", "role", "created_by"],
    ),
    (
        "audit_logs",
        &["id", "admin_id", "admin_username", "action"],
    ),
    ("system_settings", &["key", "value", "updated_by"]),
    (
        "challenges",
        &["id", "code", "creator_id", "question_ids", "status"],
    ),
    (
        "challenge_sessions",
        &["id", "challenge_code", "player_id", "score", "status"],
    ),
];

const DUEL_PROGRESS_COLUMNS: &[&str] = &[
    "session_id",
    "answers_json",
    "question_started_ms",
    "expires_at",
];

const CHALLENGE_VERSION_COLUMNS: &[&str] = &["challenge_code", "pack_digest"];

const REWARD_TRANSACTION_COLUMNS: &[&str] = &[
    "id",
    "user_id",
    "event_key",
    "kind",
    "amount",
    "rules_version",
    "question_id",
    "attempt_id",
    "period_key",
    "created_at",
];

const USER_QUESTION_CORRECT_COLUMNS: &[&str] = &[
    "user_id",
    "question_id",
    "subject",
    "first_correct_at",
    "last_correct_at",
    "times_correct",
];

const USER_MISSION_COLUMNS: &[&str] = &[
    "id",
    "user_id",
    "period_kind",
    "period_key",
    "mission_kind",
    "subject",
    "target",
    "progress",
    "status",
    "reward_coins",
    "created_at",
    "completed_at",
];

const USER_QUESTION_MISSED_COLUMNS: &[&str] = &[
    "user_id",
    "question_id",
    "subject",
    "first_missed_at",
    "last_missed_at",
    "times_missed",
    "resolved_at",
];

const MISSION_QUESTION_PROGRESS_COLUMNS: &[&str] =
    &["user_id", "mission_id", "question_id", "counted_at"];

const USER_ACTIVE_DAY_COLUMNS: &[&str] = &["user_id", "day_key", "first_active_at"];

const USER_ACHIEVEMENT_COLUMNS: &[&str] = &["user_id", "badge_id", "earned_at"];

const USER_COSMETIC_COLUMNS: &[&str] = &["user_id", "cosmetic_id", "purchased_at"];

const USER_THEME_SELECTION_COLUMNS: &[&str] = &["user_id", "theme_id", "updated_at"];

const REPORT_COLUMNS: &[&str] = &[
    "id",
    "question_id",
    "reason",
    "snapshot_json",
    "reported_on",
    "status",
    "revision",
    "reviewed_by",
    "reviewed_at",
    "correction_pr",
];

const ATTEMPT_COLUMNS: &[&str] = &[
    "attempt_id",
    "user_id",
    "session_id",
    "config_json",
    "questions_json",
    "created_at",
    "expires_at",
    "request_json",
    "response_json",
    "completed_at",
];

pub async fn ensure_schema(pool: &SqlitePool) -> Result<SchemaStatus, AppError> {
    let users: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='users'",
    )
    .fetch_one(pool)
    .await?;

    if users == 0 {
        let migrator = sqlx::migrate::Migrator::new(std::path::Path::new("./migrations"))
            .await
            .map_err(|err| AppError::Schema(format!("migration loader failed: {err}")))?;
        migrator
            .run(pool)
            .await
            .map_err(|err| AppError::Schema(format!("schema migration failed: {err}")))?;
        verify_schema(pool).await?;
        verify_tables(
            pool,
            &[
                ("quiz_attempts", ATTEMPT_COLUMNS),
                ("question_reports", REPORT_COLUMNS),
                ("challenge_question_versions", CHALLENGE_VERSION_COLUMNS),
                ("duel_progress", DUEL_PROGRESS_COLUMNS),
                ("reward_transactions", REWARD_TRANSACTION_COLUMNS),
                ("user_question_correct", USER_QUESTION_CORRECT_COLUMNS),
                ("user_missions", USER_MISSION_COLUMNS),
                ("user_question_missed", USER_QUESTION_MISSED_COLUMNS),
                (
                    "mission_question_progress",
                    MISSION_QUESTION_PROGRESS_COLUMNS,
                ),
                ("user_active_days", USER_ACTIVE_DAY_COLUMNS),
                ("user_achievements", USER_ACHIEVEMENT_COLUMNS),
                ("user_cosmetics", USER_COSMETIC_COLUMNS),
                ("user_theme_selection", USER_THEME_SELECTION_COLUMNS),
                ("user_avatar_style", &["user_id", "hair", "outfit"]),
                (
                    "duel_chat_blocks",
                    &["blocker_id", "blocked_id", "reported_at"],
                ),
            ],
        )
        .await?;
        Ok(SchemaStatus::Fresh)
    } else {
        verify_tables(pool, TABLES).await?;
        // Existing production databases predate SQLx's migration history. Do
        // not replay the baseline DDL or mark historical migrations as run.
        // This reviewed, add-only migration is safe to apply more than once.
        let mut tx = pool.begin().await?;
        sqlx::raw_sql(include_str!("../migrations/0002_quiz_attempts.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!(
            "../migrations/0003_challenge_question_versions.sql"
        ))
        .execute(&mut *tx)
        .await?;
        sqlx::raw_sql(include_str!("../migrations/0004_rewards.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0005_missions.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0006_achievements.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0007_shop.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0008_duel_chat_blocks.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0009_question_reports.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0010_avatar_style.sql"))
            .execute(&mut *tx)
            .await?;
        sqlx::raw_sql(include_str!("../migrations/0011_duel_progress.sql"))
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        verify_schema(pool).await?;
        verify_tables(
            pool,
            &[
                ("quiz_attempts", ATTEMPT_COLUMNS),
                ("question_reports", REPORT_COLUMNS),
                ("challenge_question_versions", CHALLENGE_VERSION_COLUMNS),
                ("duel_progress", DUEL_PROGRESS_COLUMNS),
                ("reward_transactions", REWARD_TRANSACTION_COLUMNS),
                ("user_question_correct", USER_QUESTION_CORRECT_COLUMNS),
                ("user_missions", USER_MISSION_COLUMNS),
                ("user_question_missed", USER_QUESTION_MISSED_COLUMNS),
                (
                    "mission_question_progress",
                    MISSION_QUESTION_PROGRESS_COLUMNS,
                ),
                ("user_active_days", USER_ACTIVE_DAY_COLUMNS),
                ("user_achievements", USER_ACHIEVEMENT_COLUMNS),
                ("user_cosmetics", USER_COSMETIC_COLUMNS),
                ("user_theme_selection", USER_THEME_SELECTION_COLUMNS),
                ("user_avatar_style", &["user_id", "hair", "outfit"]),
                (
                    "duel_chat_blocks",
                    &["blocker_id", "blocked_id", "reported_at"],
                ),
            ],
        )
        .await?;
        Ok(SchemaStatus::Existing)
    }
}

pub async fn verify_schema(pool: &SqlitePool) -> Result<(), AppError> {
    verify_tables(pool, TABLES).await?;
    // Read-only maintenance must still be able to inspect a pre-upgrade bank.
    // Bootstrap separately requires/installs the new table before serving.
    let exists: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='quiz_attempts'",
    )
    .fetch_one(pool)
    .await?;
    if exists != 0 {
        verify_tables(pool, &[("quiz_attempts", ATTEMPT_COLUMNS)]).await?;
    }
    Ok(())
}

async fn verify_tables(pool: &SqlitePool, tables: &[(&str, &[&str])]) -> Result<(), AppError> {
    for (table, required_columns) in tables {
        let exists: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1")
                .bind(table)
                .fetch_one(pool)
                .await?;
        if exists == 0 {
            return Err(AppError::Schema(format!("missing table {table}")));
        }

        let rows: Vec<(String,)> = sqlx::query_as("SELECT name FROM pragma_table_info(?1)")
            .bind(table)
            .fetch_all(pool)
            .await?;
        let columns: Vec<&str> = rows.iter().map(|(name,)| name.as_str()).collect();
        for column in *required_columns {
            if !columns.contains(column) {
                return Err(AppError::Schema(format!(
                    "table {table} is missing column {column}"
                )));
            }
        }
    }
    Ok(())
}

pub async fn fk_violation_count(pool: &SqlitePool) -> Result<usize, AppError> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM pragma_foreign_key_check")
        .fetch_one(pool)
        .await?;
    Ok(count as usize)
}

pub async fn integrity_check(pool: &SqlitePool) -> Result<String, AppError> {
    let status: String = sqlx::query_scalar("PRAGMA integrity_check")
        .fetch_one(pool)
        .await?;
    Ok(status)
}

pub async fn foreign_keys_enabled(pool: &SqlitePool) -> Result<bool, AppError> {
    let enabled: i64 = sqlx::query_scalar("PRAGMA foreign_keys")
        .fetch_one(pool)
        .await?;
    Ok(enabled != 0)
}
