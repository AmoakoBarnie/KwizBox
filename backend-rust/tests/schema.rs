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
async fn fresh_schema_creates_all_thirteen_tables() {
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
    assert_eq!(tables, 13);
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
