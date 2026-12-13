use kwizbox_backend::{database, maintenance, schema};
use sqlx::SqlitePool;

async fn raw_db() -> (tempfile::TempDir, SqlitePool) {
    let dir = tempfile::tempdir().expect("temp dir");
    let path = dir.path().join("test.db");
    let pool = database::connect_path(&path, false)
        .await
        .expect("database");
    schema::ensure_schema(&pool).await.expect("schema");
    (dir, pool)
}

async fn run(pool: &SqlitePool, sql: &'static str) {
    sqlx::query(sql).execute(pool).await.expect(sql);
}

async fn count(pool: &SqlitePool, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql)
        .fetch_one(pool)
        .await
        .expect("count")
}

#[tokio::test]
async fn cleanup_removes_only_safe_orphans_and_preserves_valid_rows() {
    let (dir, pool) = raw_db().await;

    run(
        &pool,
        "INSERT INTO users (id, nickname, is_guest, is_active, password_hash) VALUES (1000, 'valid', 0, 1, 'x')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO admin_users (id, username, password_hash, role, is_active, created_by) VALUES (2, 'mod1', 'x', 'moderator', 1, 1), (3, 'mod2', 'x', 'moderator', 1, 1), (4, 'mod3', 'x', 'moderator', 1, 1), (5, 'null', 'x', 'moderator', 1, NULL)",
    )
    .await;
    run(
        &pool,
        "INSERT INTO audit_logs (admin_id, admin_username, action) VALUES (1, 'ghost', 'test'), (1, 'ghost', 'test')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO system_settings (\"key\", value, updated_by) VALUES ('a', '1', 1), ('b', '2', 1)",
    )
    .await;
    run(
        &pool,
        "INSERT INTO challenges (code, creator_id, class_level, subject, question_ids, status) VALUES ('ORPH1', 2, 'B4', 'Science', '1', 'open')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO leaderboard_periods (user_id, kind, period, points) VALUES (9999, 'weekly', '2026-12-10', 5)",
    )
    .await;
    run(
        &pool,
        "INSERT INTO school_codes (code, name, created_by, is_active) VALUES ('ORPH', 'Orph', 9999, 1)",
    )
    .await;

    // Valid challenge, session and leaderboard row must survive cleanup.
    run(
        &pool,
        "INSERT INTO challenges (code, creator_id, class_level, subject, question_ids, status) VALUES ('OK1', 1000, 'B4', 'Science', '1', 'open')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO challenge_sessions (challenge_code, player_id, score, correct, wrong, total, accuracy, status) VALUES ('OK1', 1000, 1, 1, 0, 1, 1.0, 'completed')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO leaderboard_periods (user_id, kind, period, points) VALUES (1000, 'weekly', '2026-12-10', 7)",
    )
    .await;

    let backup = dir.path().join("backup.db");
    maintenance::backup_database(&pool, &backup)
        .await
        .expect("backup");

    let before = maintenance::cleanup_plan(&pool).await.expect("plan");
    assert!(before.is_safe(), "unexpected blocked items: {before:?}");
    assert_eq!(before.deletable_orphan_challenges, 1);
    assert_eq!(before.deletable_leaderboard_orphans, 1);
    assert_eq!(
        before
            .nullable_nulls
            .iter()
            .map(|(_, count)| *count)
            .sum::<i64>(),
        8,
        "expected 2 audit + 2 settings + 3 admin created_by + 1 school code"
    );

    let report = maintenance::apply_cleanup(&pool, &backup)
        .await
        .expect("cleanup");
    assert_eq!(report.remaining_violations, 0);
    assert_eq!(report.integrity, "ok");

    let after = maintenance::cleanup_plan(&pool).await.expect("plan after");
    assert!(after.is_safe(), "residual blocked items: {after:?}");
    assert_eq!(after.safe_rows(), 0, "cleanup must be idempotent");

    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenges WHERE code = 'ORPH1'"
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM leaderboard_periods WHERE user_id = 9999"
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM school_codes WHERE code = 'ORPH'"
        )
        .await,
        1
    );

    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM audit_logs WHERE admin_id IS NOT NULL"
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM system_settings WHERE updated_by IS NOT NULL"
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM admin_users WHERE created_by IS NOT NULL"
        )
        .await,
        0
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM school_codes WHERE created_by IS NOT NULL"
        )
        .await,
        0
    );

    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM challenges WHERE code = 'OK1'").await,
        1
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenge_sessions WHERE challenge_code = 'OK1'"
        )
        .await,
        1
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM leaderboard_periods WHERE user_id = 1000"
        )
        .await,
        1
    );
    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM users WHERE id = 1000").await,
        1
    );

    // A second apply with the same backup is a no-op.
    let second = maintenance::apply_cleanup(&pool, &backup)
        .await
        .expect("second cleanup");
    assert_eq!(second.remaining_violations, 0);
    assert!(second.changes.iter().all(|(_, affected)| *affected == 0));
}

#[tokio::test]
async fn blocked_challenge_with_children_is_refused() {
    let (dir, pool) = raw_db().await;

    run(
        &pool,
        "INSERT INTO users (id, nickname, is_guest, is_active, password_hash) VALUES (1000, 'valid', 0, 1, 'x')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO challenges (code, creator_id, class_level, subject, question_ids, status) VALUES ('BAD', 9999, 'B4', 'Science', '1', 'open')",
    )
    .await;
    run(
        &pool,
        "INSERT INTO challenge_sessions (challenge_code, player_id, score, correct, wrong, total, accuracy, status) VALUES ('BAD', 1000, 0, 0, 1, 1, 0.0, 'in_progress')",
    )
    .await;

    let plan = maintenance::cleanup_plan(&pool).await.expect("plan");
    assert_eq!(plan.blocked_orphan_challenges, 1);
    assert!(!plan.is_safe());

    let backup = dir.path().join("backup.db");
    maintenance::backup_database(&pool, &backup)
        .await
        .expect("backup");
    assert!(maintenance::apply_cleanup(&pool, &backup).await.is_err());

    assert_eq!(
        count(&pool, "SELECT COUNT(*) FROM challenges WHERE code = 'BAD'").await,
        1
    );
    assert_eq!(
        count(
            &pool,
            "SELECT COUNT(*) FROM challenge_sessions WHERE challenge_code = 'BAD'"
        )
        .await,
        1
    );
}

#[tokio::test]
async fn apply_requires_an_existing_backup() {
    let (_dir, pool) = raw_db().await;
    let missing = _dir.path().join("missing.db");
    assert!(maintenance::apply_cleanup(&pool, &missing).await.is_err());
}

#[tokio::test]
async fn restore_copies_verified_backup_and_refuses_existing_destination() {
    let (dir, pool) = raw_db().await;
    run(
        &pool,
        "INSERT INTO audit_logs (admin_id, admin_username, action) VALUES (9999, 'ghost', 'restore')",
    )
    .await;

    let backup = dir.path().join("backup.db");
    maintenance::backup_database(&pool, &backup)
        .await
        .expect("backup");
    let destination = dir.path().join("restored.db");
    let size = maintenance::restore_database(&backup, &destination)
        .await
        .expect("restore");
    assert!(size > 0);

    let restored = database::connect_path(&destination, false)
        .await
        .expect("restored database");
    assert_eq!(schema::fk_violation_count(&restored).await.expect("fk"), 1);
    assert_eq!(count(&restored, "SELECT COUNT(*) FROM audit_logs").await, 1);
    assert!(maintenance::restore_database(&backup, &destination)
        .await
        .is_err());
}

#[tokio::test]
async fn apply_cleanup_rolls_back_on_statement_failure() {
    let (dir, pool) = raw_db().await;
    run(
        &pool,
        "INSERT INTO audit_logs (admin_id, admin_username, action) VALUES (1, 'ghost', 'rollback')",
    )
    .await;
    run(
        &pool,
        "CREATE TRIGGER fail_audit_null BEFORE UPDATE OF admin_id ON audit_logs WHEN NEW.admin_id IS NULL AND OLD.admin_id = 1 BEGIN SELECT RAISE(ABORT, 'rollback test'); END",
    )
    .await;

    let backup = dir.path().join("backup.db");
    maintenance::backup_database(&pool, &backup)
        .await
        .expect("backup");

    let before: i64 = sqlx::query_scalar("SELECT admin_id FROM audit_logs")
        .fetch_one(&pool)
        .await
        .expect("before");
    assert_eq!(before, 1);
    assert!(maintenance::apply_cleanup(&pool, &backup).await.is_err());

    let after: i64 = sqlx::query_scalar("SELECT admin_id FROM audit_logs")
        .fetch_one(&pool)
        .await
        .expect("after");
    assert_eq!(after, 1, "failed apply must roll back");
    assert_eq!(schema::fk_violation_count(&pool).await.expect("fk"), 1);
}

#[tokio::test]
async fn legacy_database_audit_is_read_only_and_does_not_require_attempt_upgrade() {
    let dir = tempfile::tempdir().expect("temp dir");
    let path = dir.path().join("legacy.db");
    let pool = database::connect_path(&path, false).await.unwrap();
    sqlx::raw_sql(include_str!("../migrations/0001_initial_sqlite_schema.sql"))
        .execute(&pool)
        .await
        .unwrap();
    pool.close().await;

    let readonly = sqlx::sqlite::SqlitePoolOptions::new()
        .connect_with(
            sqlx::sqlite::SqliteConnectOptions::new()
                .filename(&path)
                .read_only(true)
                .foreign_keys(false),
        )
        .await
        .unwrap();
    schema::verify_schema(&readonly).await.unwrap();
    let report = maintenance::audit(&readonly).await.unwrap();
    assert_eq!(report.counts.len(), 13);
    assert!(report.orphan_groups.is_empty());
    assert!(maintenance::cleanup_plan(&readonly)
        .await
        .unwrap()
        .is_safe());
    assert_eq!(
        count(
            &readonly,
            "SELECT COUNT(*) FROM sqlite_master WHERE name='quiz_attempts'"
        )
        .await,
        0,
        "inspection must not install the server's additive migration"
    );
}

#[tokio::test]
async fn attempt_inventory_preserves_anonymous_rows_and_blocks_unreviewed_orphan_cleanup() {
    let (dir, pool) = raw_db().await;
    // Foreign keys are intentionally off, matching the legacy database mode.
    sqlx::query("INSERT INTO quiz_attempts(attempt_id,config_json,questions_json,created_at,expires_at) VALUES(?1,'{}','[]',0,1)")
        .bind("a".repeat(64))
        .execute(&pool).await.unwrap();
    let valid = maintenance::audit(&pool).await.unwrap();
    assert!(valid.counts.contains(&("quiz_attempts", 1)));
    assert!(
        valid.orphan_groups.is_empty(),
        "anonymous ownership is valid"
    );
    assert!(maintenance::cleanup_plan(&pool).await.unwrap().is_safe());

    sqlx::query("INSERT INTO quiz_attempts(attempt_id,user_id,session_id,config_json,questions_json,created_at,expires_at) VALUES(?1,9999,9999,'{}','[]',0,1)")
        .bind("b".repeat(64))
        .execute(&pool).await.unwrap();
    let audit = maintenance::audit(&pool).await.unwrap();
    assert!(audit.counts.contains(&("quiz_attempts", 2)));
    assert_eq!(audit.fk_violations, 2);
    assert!(audit
        .orphan_groups
        .contains(&("quiz_attempts.user_id -> users", 1)));
    assert!(audit
        .orphan_groups
        .contains(&("quiz_attempts.session_id -> quiz_sessions", 1)));
    let plan = maintenance::cleanup_plan(&pool).await.unwrap();
    assert!(!plan.is_safe());
    assert_eq!(plan.blocked_other.len(), 2);
    let backup = dir.path().join("attempt-backup.db");
    maintenance::backup_database(&pool, &backup).await.unwrap();
    assert!(maintenance::apply_cleanup(&pool, &backup).await.is_err());
    assert_eq!(count(&pool, "SELECT COUNT(*) FROM quiz_attempts").await, 2);
}
