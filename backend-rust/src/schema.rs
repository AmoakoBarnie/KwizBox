use sqlx::SqlitePool;

use crate::error::AppError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SchemaStatus {
    Fresh,
    Existing,
}

// Table + critical column inventory. A populated database is baseline-verified,
// never re-migrated; a missing table/column is a startup error, not a silent DDL.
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
        Ok(SchemaStatus::Fresh)
    } else {
        verify_schema(pool).await?;
        Ok(SchemaStatus::Existing)
    }
}

pub async fn verify_schema(pool: &SqlitePool) -> Result<(), AppError> {
    for (table, required_columns) in TABLES {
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
