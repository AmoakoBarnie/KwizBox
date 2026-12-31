use kwizbox_backend::{database, schema};
use sqlx::SqlitePool;

async fn empty_db() -> (tempfile::TempDir, SqlitePool) {
    let dir = tempfile::tempdir().expect("temp dir");
    let path = dir.path().join("test.db");
    let pool = database::connect_path(&path, false)
        .await
        .expect("database");
    (dir, pool)
}

async fn raw_db() -> (tempfile::TempDir, SqlitePool) {
    let (dir, pool) = empty_db().await;
    schema::ensure_schema(&pool).await.expect("schema");
    (dir, pool)
}

#[tokio::test]
async fn fresh_schema_creates_legacy_and_gameplay_tables() {
    let (dir, pool) = empty_db().await;
    let _ = &dir;

    assert_eq!(
        schema::ensure_schema(&pool).await.expect("schema"),
        schema::SchemaStatus::Fresh
    );
    schema::verify_schema(&pool).await.expect("verify");
    assert!(!schema::foreign_keys_enabled(&pool).await.expect("pragma"));

    let tables: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_sqlx%'",
    )
    .fetch_one(&pool)
    .await
    .expect("table count");
    assert_eq!(tables, 27);
}

#[tokio::test]
async fn existing_legacy_database_gets_additive_attempt_table_without_data_rewrite() {
    let (_dir, pool) = empty_db().await;
    sqlx::raw_sql(include_str!("../migrations/0001_initial_sqlite_schema.sql"))
        .execute(&pool)
        .await
        .expect("legacy schema");
    sqlx::query("INSERT INTO users(id,nickname,is_guest,is_active,lifetime_score) VALUES(1,'legacy synthetic',0,1,42)")
        .execute(&pool).await.expect("legacy row");
    for _ in 0..2 {
        assert_eq!(
            schema::ensure_schema(&pool)
                .await
                .expect("additive upgrade"),
            schema::SchemaStatus::Existing
        );
        schema::verify_schema(&pool)
            .await
            .expect("verified upgraded schema");
    }
    let score: i64 = sqlx::query_scalar("SELECT lifetime_score FROM users WHERE id=1")
        .fetch_one(&pool)
        .await
        .expect("legacy preserved");
    assert_eq!(score, 42);
    let looks: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_avatar_style")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(looks, 0);
    let reports: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM question_reports")
        .fetch_one(&pool)
        .await
        .expect("report table");
    assert_eq!(reports, 0);
    let attempts: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quiz_attempts")
        .fetch_one(&pool)
        .await
        .expect("attempt table");
    assert_eq!(attempts, 0);
    let versions: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM challenge_question_versions")
        .fetch_one(&pool)
        .await
        .expect("challenge version table");
    assert_eq!(versions, 0, "legacy codes must not be marked as reviewed");
    let transactions: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM reward_transactions")
        .fetch_one(&pool)
        .await
        .expect("reward transaction table");
    assert_eq!(transactions, 0);
    let distinct_correct: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_question_correct")
        .fetch_one(&pool)
        .await
        .expect("distinct-correct table");
    assert_eq!(distinct_correct, 0);
    let missions: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_missions")
        .fetch_one(&pool)
        .await
        .expect("mission table");
    assert_eq!(missions, 0);
    let missed: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_question_missed")
        .fetch_one(&pool)
        .await
        .expect("missed-question table");
    assert_eq!(missed, 0);
    let mission_progress: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM mission_question_progress")
            .fetch_one(&pool)
            .await
            .expect("mission progress table");
    assert_eq!(mission_progress, 0);
    let achievements: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_achievements")
        .fetch_one(&pool)
        .await
        .expect("achievement table");
    assert_eq!(achievements, 0);
    let cosmetics: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_cosmetics")
        .fetch_one(&pool)
        .await
        .expect("cosmetic table");
    assert_eq!(cosmetics, 0);
    let theme_selection: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_theme_selection")
        .fetch_one(&pool)
        .await
        .expect("theme selection table");
    assert_eq!(theme_selection, 0);
    let active_days: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_active_days")
        .fetch_one(&pool)
        .await
        .expect("active-day table");
    assert_eq!(active_days, 0);
}

#[tokio::test]
async fn existing_database_is_baseline_and_keeps_orphan_rows() {
    let (_dir, pool) = raw_db().await;

    sqlx::query(
        "INSERT INTO audit_logs (admin_id, admin_username, action) VALUES (9999, 'ghost', 'legacy')",
    )
    .execute(&pool)
    .await
    .expect("insert legacy orphan");

    assert_eq!(
        schema::ensure_schema(&pool).await.expect("schema"),
        schema::SchemaStatus::Existing
    );
    schema::verify_schema(&pool).await.expect("verify");
    assert_eq!(schema::fk_violation_count(&pool).await.expect("fk"), 1);

    let orphans: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM audit_logs WHERE admin_id = 9999")
        .fetch_one(&pool)
        .await
        .expect("orphan count");
    assert_eq!(
        orphans, 1,
        "baseline migration must not delete or rewrite data"
    );
}

#[tokio::test]
async fn missing_table_fails_verification() {
    let (_dir, pool) = raw_db().await;
    sqlx::query("DROP TABLE system_settings")
        .execute(&pool)
        .await
        .expect("drop table");

    assert!(schema::verify_schema(&pool).await.is_err());
}

#[tokio::test]
async fn foreign_keys_can_be_enforced_on_an_existing_database() {
    let (dir, pool) = raw_db().await;
    let path = dir.path().join("test.db");

    // With enforcement off the orphan is accepted, proving the default is permissive.
    sqlx::query("INSERT INTO user_question_seen (user_id, question_id) VALUES (999999, 999999)")
        .execute(&pool)
        .await
        .expect("orphan insert while FK off");
    drop(pool);

    let enforced = database::connect_path(&path, true)
        .await
        .expect("database with FK on");
    assert!(schema::foreign_keys_enabled(&enforced)
        .await
        .expect("pragma"));

    let error = sqlx::query(
        "INSERT INTO user_question_seen (user_id, question_id) VALUES (999999, 999999)",
    )
    .execute(&enforced)
    .await;
    assert!(error.is_err(), "FK enforcement must reject the orphan");
}
