use std::path::Path;

use sqlx::SqlitePool;

use crate::database;
use crate::error::AppError;
use crate::schema;

const TABLES: &[&str] = &[
    "users",
    "questions",
    "quiz_sessions",
    "subject_progress",
    "topic_progress",
    "leaderboard_periods",
    "school_codes",
    "user_question_seen",
    "admin_users",
    "audit_logs",
    "system_settings",
    "challenges",
    "challenge_sessions",
];

const ORPHAN_CHALLENGE_NO_CHILDREN: &str = "SELECT COUNT(*) FROM challenges c WHERE c.creator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = c.creator_id) AND NOT EXISTS (SELECT 1 FROM challenge_sessions s WHERE s.challenge_code = c.code) AND NOT EXISTS (SELECT 1 FROM quiz_sessions s WHERE s.challenge_code = c.code)";
const ORPHAN_CHALLENGE_WITH_CHILDREN: &str = "SELECT COUNT(*) FROM challenges c WHERE c.creator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = c.creator_id) AND (EXISTS (SELECT 1 FROM challenge_sessions s WHERE s.challenge_code = c.code) OR EXISTS (SELECT 1 FROM quiz_sessions s WHERE s.challenge_code = c.code))";

#[derive(Debug, Default, Clone)]
pub struct AuditReport {
    pub integrity: String,
    pub fk_violations: usize,
    pub counts: Vec<(&'static str, i64)>,
    pub orphan_groups: Vec<(&'static str, i64)>,
}

#[derive(Debug, Default, Clone)]
pub struct CleanupPlan {
    pub nullable_nulls: Vec<(&'static str, i64)>,
    pub deletable_orphan_challenges: i64,
    pub blocked_orphan_challenges: i64,
    pub deletable_leaderboard_orphans: i64,
    pub blocked_other: Vec<(&'static str, i64)>,
}

impl CleanupPlan {
    pub fn is_safe(&self) -> bool {
        self.blocked_orphan_challenges == 0 && self.blocked_other.is_empty()
    }

    pub fn safe_rows(&self) -> i64 {
        self.nullable_nulls
            .iter()
            .map(|(_, count)| *count)
            .sum::<i64>()
            + self.deletable_orphan_challenges
            + self.deletable_leaderboard_orphans
    }
}

#[derive(Debug, Default, Clone)]
pub struct CleanupReport {
    pub changes: Vec<(&'static str, u64)>,
    pub remaining_violations: usize,
    pub integrity: String,
}

async fn count(pool: &SqlitePool, sql: &'static str) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar(sql).fetch_one(pool).await?)
}

async fn has_quiz_attempts(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(count(
        pool,
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='quiz_attempts'",
    )
    .await?
        != 0)
}

async fn has_reward_tables(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(count(
        pool,
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='reward_transactions'",
    )
    .await?
        != 0)
}

async fn has_mission_tables(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(count(
        pool,
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='user_missions'",
    )
    .await?
        != 0)
}

async fn has_achievement_table(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(count(
        pool,
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='user_achievements'",
    )
    .await?
        != 0)
}

async fn has_cosmetic_table(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(count(
        pool,
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='user_cosmetics'",
    )
    .await?
        != 0)
}

async fn quiz_attempt_orphans(pool: &SqlitePool) -> Result<Vec<(&'static str, i64)>, AppError> {
    if !has_quiz_attempts(pool).await? {
        return Ok(Vec::new());
    }
    Ok(vec![
        ("quiz_attempts.user_id -> users", count(pool,
            "SELECT COUNT(*) FROM quiz_attempts a WHERE a.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id=a.user_id)").await?),
        ("quiz_attempts.session_id -> quiz_sessions", count(pool,
            "SELECT COUNT(*) FROM quiz_attempts a WHERE a.session_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM quiz_sessions s WHERE s.id=a.session_id)").await?),
    ])
}

async fn table_counts(pool: &SqlitePool) -> Result<Vec<(&'static str, i64)>, AppError> {
    use sqlx::{QueryBuilder, Sqlite};

    let mut counts = Vec::with_capacity(TABLES.len());
    for table in TABLES {
        let mut builder: QueryBuilder<Sqlite> = QueryBuilder::new("SELECT COUNT(*) FROM ");
        builder.push(*table);
        let count: i64 = builder.build_query_scalar().fetch_one(pool).await?;
        counts.push((*table, count));
    }
    if has_quiz_attempts(pool).await? {
        counts.push((
            "quiz_attempts",
            count(pool, "SELECT COUNT(*) FROM quiz_attempts").await?,
        ));
    }
    if has_reward_tables(pool).await? {
        counts.push((
            "reward_transactions",
            count(pool, "SELECT COUNT(*) FROM reward_transactions").await?,
        ));
        counts.push((
            "user_question_correct",
            count(pool, "SELECT COUNT(*) FROM user_question_correct").await?,
        ));
    }
    if has_mission_tables(pool).await? {
        counts.push((
            "user_missions",
            count(pool, "SELECT COUNT(*) FROM user_missions").await?,
        ));
        counts.push((
            "user_question_missed",
            count(pool, "SELECT COUNT(*) FROM user_question_missed").await?,
        ));
        counts.push((
            "mission_question_progress",
            count(pool, "SELECT COUNT(*) FROM mission_question_progress").await?,
        ));
        counts.push((
            "user_active_days",
            count(pool, "SELECT COUNT(*) FROM user_active_days").await?,
        ));
    }
    if has_achievement_table(pool).await? {
        counts.push((
            "user_achievements",
            count(pool, "SELECT COUNT(*) FROM user_achievements").await?,
        ));
    }
    if has_cosmetic_table(pool).await? {
        counts.push((
            "user_cosmetics",
            count(pool, "SELECT COUNT(*) FROM user_cosmetics").await?,
        ));
        counts.push((
            "user_theme_selection",
            count(pool, "SELECT COUNT(*) FROM user_theme_selection").await?,
        ));
    }
    Ok(counts)
}

async fn orphan_audit_counts(pool: &SqlitePool) -> Result<Vec<(&'static str, i64)>, AppError> {
    let mut counts = vec![
        (
            "audit_logs.admin_id -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM audit_logs a WHERE a.admin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = a.admin_id)",
            )
            .await?,
        ),
        (
            "admin_users.created_by -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM admin_users a WHERE a.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = a.created_by)",
            )
            .await?,
        ),
        (
            "system_settings.updated_by -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM system_settings s WHERE s.updated_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = s.updated_by)",
            )
            .await?,
        ),
        (
            "school_codes.created_by -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM school_codes s WHERE s.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.created_by)",
            )
            .await?,
        ),
        (
            "challenges.creator_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM challenges c WHERE c.creator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = c.creator_id)",
            )
            .await?,
        ),
        (
            "leaderboard_periods.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM leaderboard_periods l WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = l.user_id)",
            )
            .await?,
        ),
        (
            "quiz_sessions.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM quiz_sessions s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "quiz_sessions.challenge_code -> challenges",
            count(
                pool,
                "SELECT COUNT(*) FROM quiz_sessions s WHERE s.challenge_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM challenges c WHERE c.code = s.challenge_code)",
            )
            .await?,
        ),
        (
            "challenge_sessions.player_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM challenge_sessions s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.player_id)",
            )
            .await?,
        ),
        (
            "challenge_sessions.challenge_code -> challenges",
            count(
                pool,
                "SELECT COUNT(*) FROM challenge_sessions s WHERE NOT EXISTS (SELECT 1 FROM challenges c WHERE c.code = s.challenge_code)",
            )
            .await?,
        ),
        (
            "user_question_seen.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM user_question_seen s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "user_question_seen.question_id -> questions",
            count(
                pool,
                "SELECT COUNT(*) FROM user_question_seen s WHERE NOT EXISTS (SELECT 1 FROM questions q WHERE q.id = s.question_id)",
            )
            .await?,
        ),
        (
            "subject_progress.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM subject_progress s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "topic_progress.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM topic_progress s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
    ];
    counts.extend(quiz_attempt_orphans(pool).await?);
    Ok(counts)
}

pub async fn audit(pool: &SqlitePool) -> Result<AuditReport, AppError> {
    let integrity = schema::integrity_check(pool).await?;
    let fk_violations = schema::fk_violation_count(pool).await?;
    let counts = table_counts(pool).await?;
    let orphan_groups = orphan_audit_counts(pool)
        .await?
        .into_iter()
        .filter(|(_, count)| *count > 0)
        .collect();

    Ok(AuditReport {
        integrity,
        fk_violations,
        counts,
        orphan_groups,
    })
}

pub async fn cleanup_plan(pool: &SqlitePool) -> Result<CleanupPlan, AppError> {
    let nullable_nulls = vec![
        (
            "audit_logs.admin_id -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM audit_logs a WHERE a.admin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = a.admin_id)",
            )
            .await?,
        ),
        (
            "system_settings.updated_by -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM system_settings s WHERE s.updated_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = s.updated_by)",
            )
            .await?,
        ),
        (
            "admin_users.created_by -> admin_users",
            count(
                pool,
                "SELECT COUNT(*) FROM admin_users a WHERE a.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = a.created_by)",
            )
            .await?,
        ),
        (
            "school_codes.created_by -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM school_codes s WHERE s.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.created_by)",
            )
            .await?,
        ),
        (
            "quiz_sessions.challenge_code -> challenges",
            count(
                pool,
                "SELECT COUNT(*) FROM quiz_sessions s WHERE s.challenge_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM challenges c WHERE c.code = s.challenge_code)",
            )
            .await?,
        ),
    ];

    let deletable_orphan_challenges = count(pool, ORPHAN_CHALLENGE_NO_CHILDREN).await?;
    let blocked_orphan_challenges = count(pool, ORPHAN_CHALLENGE_WITH_CHILDREN).await?;
    let deletable_leaderboard_orphans = count(
        pool,
        "SELECT COUNT(*) FROM leaderboard_periods l WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = l.user_id)",
    )
    .await?;

    let mut blocked_other: Vec<(&'static str, i64)> = vec![
        (
            "quiz_sessions.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM quiz_sessions s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "challenge_sessions.player_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM challenge_sessions s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.player_id)",
            )
            .await?,
        ),
        (
            "challenge_sessions.challenge_code -> challenges",
            count(
                pool,
                "SELECT COUNT(*) FROM challenge_sessions s WHERE NOT EXISTS (SELECT 1 FROM challenges c WHERE c.code = s.challenge_code)",
            )
            .await?,
        ),
        (
            "user_question_seen.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM user_question_seen s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "user_question_seen.question_id -> questions",
            count(
                pool,
                "SELECT COUNT(*) FROM user_question_seen s WHERE NOT EXISTS (SELECT 1 FROM questions q WHERE q.id = s.question_id)",
            )
            .await?,
        ),
        (
            "subject_progress.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM subject_progress s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
        (
            "topic_progress.user_id -> users",
            count(
                pool,
                "SELECT COUNT(*) FROM topic_progress s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)",
            )
            .await?,
        ),
    ]
    .into_iter()
    .filter(|(_, count)| *count > 0)
    .collect();

    blocked_other.extend(
        quiz_attempt_orphans(pool)
            .await?
            .into_iter()
            .filter(|(_, count)| *count > 0),
    );

    Ok(CleanupPlan {
        nullable_nulls,
        deletable_orphan_challenges,
        blocked_orphan_challenges,
        deletable_leaderboard_orphans,
        blocked_other,
    })
}

const NULL_STATEMENTS: &[(&str, &str)] = &[
    (
        "audit_logs.admin_id -> NULL",
        "UPDATE audit_logs SET admin_id = NULL WHERE admin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = audit_logs.admin_id)",
    ),
    (
        "system_settings.updated_by -> NULL",
        "UPDATE system_settings SET updated_by = NULL WHERE updated_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = system_settings.updated_by)",
    ),
    (
        "admin_users.created_by -> NULL",
        "UPDATE admin_users SET created_by = NULL WHERE created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.id = admin_users.created_by)",
    ),
    (
        "school_codes.created_by -> NULL",
        "UPDATE school_codes SET created_by = NULL WHERE created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = school_codes.created_by)",
    ),
    (
        "quiz_sessions.challenge_code -> NULL",
        "UPDATE quiz_sessions SET challenge_code = NULL WHERE challenge_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM challenges c WHERE c.code = quiz_sessions.challenge_code)",
    ),
];

const DELETE_STATEMENTS: &[(&str, &str)] = &[
    (
        "orphan challenges without children",
        "DELETE FROM challenges WHERE creator_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = challenges.creator_id) AND NOT EXISTS (SELECT 1 FROM challenge_sessions s WHERE s.challenge_code = challenges.code) AND NOT EXISTS (SELECT 1 FROM quiz_sessions s WHERE s.challenge_code = challenges.code)",
    ),
    (
        "orphan leaderboard periods",
        "DELETE FROM leaderboard_periods WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = leaderboard_periods.user_id)",
    ),
];

pub async fn apply_cleanup(pool: &SqlitePool, backup: &Path) -> Result<CleanupReport, AppError> {
    if !backup.exists() {
        return Err(AppError::Schema(format!(
            "backup not found: {}",
            backup.display()
        )));
    }

    let plan = cleanup_plan(pool).await?;
    if !plan.is_safe() {
        return Err(AppError::Schema(format!(
            "refusing unsafe cleanup plan (blocked orphan challenges: {}, blocked other: {plan:?}",
            plan.blocked_orphan_challenges
        )));
    }

    let mut tx = pool.begin().await?;
    let mut changes = Vec::new();

    for (label, sql) in NULL_STATEMENTS.iter().copied() {
        let affected = sqlx::query(sql).execute(&mut *tx).await?.rows_affected();
        changes.push((label, affected));
    }
    for (label, sql) in DELETE_STATEMENTS.iter().copied() {
        let affected = sqlx::query(sql).execute(&mut *tx).await?.rows_affected();
        changes.push((label, affected));
    }

    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM pragma_foreign_key_check")
        .fetch_one(&mut *tx)
        .await?;
    if remaining > 0 {
        tx.rollback().await?;
        return Err(AppError::Schema(format!(
            "cleanup would leave {remaining} foreign-key violations; rolled back"
        )));
    }

    tx.commit().await?;

    let integrity = schema::integrity_check(pool).await?;
    let remaining_after = schema::fk_violation_count(pool).await?;
    Ok(CleanupReport {
        changes,
        remaining_violations: remaining_after,
        integrity,
    })
}

pub async fn backup_database(pool: &SqlitePool, destination: &Path) -> Result<u64, AppError> {
    if destination.exists() {
        return Err(AppError::Schema(format!(
            "backup already exists: {}",
            destination.display()
        )));
    }

    let path = destination.to_string_lossy();
    let escaped = path.replace('\'', "''");
    sqlx::query(sqlx::AssertSqlSafe(format!("VACUUM INTO '{escaped}'")))
        .execute(pool)
        .await?;

    Ok(std::fs::metadata(destination)
        .map_err(|err| AppError::Schema(format!("backup metadata failed: {err}")))?
        .len())
}

/// Restore a verified backup into a new destination path. The destination must
/// not exist; the backup must pass integrity/schema checks before it is copied.
pub async fn restore_database(backup: &Path, destination: &Path) -> Result<u64, AppError> {
    if !backup.exists() {
        return Err(AppError::Schema(format!(
            "backup not found: {}",
            backup.display()
        )));
    }
    if destination.exists() {
        return Err(AppError::Schema(format!(
            "restore destination already exists: {}",
            destination.display()
        )));
    }

    let source = database::connect_path(backup, false).await?;
    let integrity = schema::integrity_check(&source).await?;
    if integrity != "ok" {
        return Err(AppError::Schema(format!(
            "backup integrity check failed: {integrity}"
        )));
    }
    schema::verify_schema(&source).await?;

    backup_database(&source, destination).await
}
