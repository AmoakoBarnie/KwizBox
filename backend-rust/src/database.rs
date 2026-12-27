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

pub(crate) fn reviewed_only() -> bool {
    std::env::var_os("KWIZBOX_REVIEWED_ONLY").is_some()
        || std::env::var("FLY_APP_NAME").as_deref() == Ok("kwizbox-gh")
}

async fn connect_with_options(
    options: SqliteConnectOptions,
    reviewed: bool,
) -> Result<SqlitePool, sqlx::Error> {
    // Keep production question selection independent of editable admin data.
    // Both the catalogue and the view are local to each SQLite connection.
    let pool = SqlitePoolOptions::new()
        .after_connect(move |conn, _| {
            Box::pin(async move {
                if reviewed {
                    sqlx::query(include_str!("reviewed_questions.sql"))
                        .bind(include_str!("reviewed_questions.json"))
                        .execute(&mut *conn)
                        .await?;
                    sqlx::query("CREATE UNIQUE INDEX reviewed_id ON reviewed_questions(id)")
                        .execute(&mut *conn)
                        .await?;
                    sqlx::query(include_str!("learner_questions.sql"))
                        .execute(&mut *conn)
                        .await?;
                    // Duels keep the exact reviewed payload used to validate open codes.
                    sqlx::query(include_str!("practice_paths.sql"))
                        .bind(include_str!("reviewed_curriculum.json"))
                        .execute(&mut *conn)
                        .await?;
                    sqlx::query("CREATE UNIQUE INDEX practice_id ON practice_paths(id)")
                        .execute(&mut *conn)
                        .await?;
                    sqlx::query(include_str!("practice_questions.sql"))
                        .execute(&mut *conn)
                        .await?;
                } else {
                    // Local fixtures and the Python comparison use a synthetic bank.
                    sqlx::query("CREATE TEMP VIEW learner_questions AS SELECT * FROM questions")
                        .execute(&mut *conn)
                        .await?;
                    sqlx::query("CREATE TEMP VIEW practice_questions AS SELECT * FROM questions")
                        .execute(&mut *conn)
                        .await?;
                }
                // New formats enter opted-in Free Play first. Existing competitive
                // pools, offline packs and clients keep their original contracts.
                sqlx::query(
                    "CREATE TEMP VIEW classic_questions AS SELECT * FROM learner_questions
                    WHERE COALESCE(question_type, 'mcq') NOT IN ('fill_blank','blank_choice','picture_id','multi_select','ordering')",
                )
                .execute(&mut *conn)
                .await?;
                Ok(())
            })
        })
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
    connect_with_options(options, reviewed_only()).await
}

/// Open a database by filesystem path (used by integration tests).
pub async fn connect_path(
    path: &Path,
    enforce_foreign_keys: bool,
) -> Result<SqlitePool, sqlx::Error> {
    connect_with_options(options_for(path, enforce_foreign_keys), reviewed_only()).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reviewed_bank_is_installed_on_every_connection() -> Result<(), sqlx::Error> {
        let dir = tempfile::tempdir().unwrap();
        let options = options_for(&dir.path().join("questions.db"), true);
        let pool = connect_with_options(options, true).await?;
        let mut first = pool.acquire().await?;
        let catalogue: serde_json::Value =
            serde_json::from_str(include_str!("reviewed_questions.json")).unwrap();
        let item = catalogue
            .as_array()
            .unwrap()
            .iter()
            .find(|item| item["option_c"].is_string())
            .expect("reviewed catalogue needs at least one four-choice item");
        let expected = (
            item["id"].as_i64().unwrap(),
            item["option_c"].as_str().unwrap().to_string(),
            item["answer_index"].as_i64().unwrap(),
        );
        sqlx::query(
            "CREATE TABLE questions AS SELECT id, subject, source_question AS question, \
             source_class AS class_level, 1 AS is_active FROM reviewed_questions WHERE id = ?1",
        )
        .bind(expected.0)
        .execute(&mut *first)
        .await?;
        sqlx::query("INSERT INTO questions VALUES (999999999, 'Science', 'Unknown', 'B4', 1)")
            .execute(&mut *first)
            .await?;
        let mut second = pool.acquire().await?;
        for conn in [&mut first, &mut second] {
            let rows: Vec<(i64, String, i64)> =
                sqlx::query_as("SELECT id, option_c, answer_index FROM learner_questions")
                    .fetch_all(&mut **conn)
                    .await?;
            assert_eq!(rows, vec![expected.clone()]);
            let practice: Vec<(i64, String, i64)> =
                sqlx::query_as("SELECT id, option_c, answer_index FROM practice_questions")
                    .fetch_all(&mut **conn)
                    .await?;
            assert_eq!(practice, rows);
        }
        Ok(())
    }
}
