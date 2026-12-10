use std::path::Path;
use std::str::FromStr;
use std::time::Duration;

use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};
use sqlx::SqlitePool;

fn options_for(path: &Path, enforce_foreign_keys: bool) -> SqliteConnectOptions {
    SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(Duration::from_secs(5))
        .foreign_keys(enforce_foreign_keys)
}

async fn connect_with_options(options: SqliteConnectOptions) -> Result<SqlitePool, sqlx::Error> {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(5))
        .connect_with(options)
        .await?;

    Ok(pool)
}

/// Open the existing SQLite database with the same durability/locking
/// behaviour as the Python runtime (WAL, 5s busy timeout). Foreign keys stay
/// disabled until the legacy orphan cleanup is rehearsed and approved (Phase 2).
pub async fn connect(
    database_url: &str,
    enforce_foreign_keys: bool,
) -> Result<SqlitePool, sqlx::Error> {
    let options = SqliteConnectOptions::from_str(database_url)?
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(Duration::from_secs(5))
        .foreign_keys(enforce_foreign_keys);
    connect_with_options(options).await
}

/// Open a database by filesystem path (used by integration tests).
pub async fn connect_path(
    path: &Path,
    enforce_foreign_keys: bool,
) -> Result<SqlitePool, sqlx::Error> {
    connect_with_options(options_for(path, enforce_foreign_keys)).await
}
