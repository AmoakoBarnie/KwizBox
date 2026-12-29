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
                    "CREATE TEMP VIEW classic_questions AS SELECT * FROM practice_questions
                    WHERE COALESCE(question_type, 'mcq') NOT IN ('fill_blank','blank_choice','picture_id','multi_select','ordering','matching','diagram_label','reading','calculation','listening','dictation')",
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

    #[tokio::test]
    async fn listening_is_available_only_in_reviewed_practice() -> Result<(), sqlx::Error> {
        let dir = tempfile::tempdir().unwrap();
        let options = options_for(&dir.path().join("listening.db"), true);
        let pool = connect_with_options(options, true).await?;
        crate::schema::ensure_schema(&pool).await.unwrap();
        let inserted = sqlx::query(include_str!("install_reviewed_authored.sql"))
            .bind(include_str!("reviewed_questions.json"))
            .bind("2026-12-28-listening-120")
            .execute(&pool)
            .await?;
        assert_eq!(inserted.rows_affected(), 120);
        let totals: Vec<(String, i64, i64)> = sqlx::query_as(
            "SELECT class_level, COUNT(*), SUM(question_type = 'dictation')
             FROM practice_questions WHERE subject = 'English'
             GROUP BY class_level ORDER BY class_level",
        )
        .fetch_all(&pool)
        .await?;
        assert_eq!(
            totals,
            [
                ("B4".into(), 40, 8),
                ("B5".into(), 40, 8),
                ("B6".into(), 40, 8)
            ]
        );
        let classic: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM classic_questions")
            .fetch_one(&pool)
            .await?;
        assert_eq!(classic, 0);
        sqlx::query("UPDATE questions SET is_active=0 WHERE id=-1134201")
            .execute(&pool)
            .await?;
        sqlx::query("UPDATE questions SET question='Changed text' WHERE id=-1134211")
            .execute(&pool)
            .await?;
        let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM practice_questions")
            .fetch_one(&pool)
            .await?;
        assert_eq!(remaining, 118);
        Ok(())
    }

    #[tokio::test]
    async fn reviewed_pairs_require_active_rows_and_practice_paths() -> Result<(), sqlx::Error> {
        let dir = tempfile::tempdir().unwrap();
        let options = options_for(&dir.path().join("pairs.db"), true);
        let pool = connect_with_options(options, true).await?;
        sqlx::query(
            "CREATE TABLE questions AS SELECT id, subject, class_level, question, 1 AS is_active
             FROM reviewed_questions WHERE id BETWEEN -1132740 AND -1132651",
        )
        .execute(&pool)
        .await?;
        let totals: Vec<(String, i64, i64)> = sqlx::query_as(
            "SELECT question_type, COUNT(*), COUNT(DISTINCT NULLIF(image_url, ''))
             FROM practice_questions GROUP BY question_type ORDER BY question_type",
        )
        .fetch_all(&pool)
        .await?;
        assert_eq!(
            totals,
            vec![("diagram_label".into(), 30, 18), ("matching".into(), 60, 0)]
        );
        let classic: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM classic_questions")
            .fetch_one(&pool)
            .await?;
        assert_eq!(classic, 0);

        sqlx::query("UPDATE questions SET is_active = 0 WHERE id = -1132651")
            .execute(&pool)
            .await?;
        sqlx::query("UPDATE questions SET question = 'Pending review' WHERE id = -1132740")
            .execute(&pool)
            .await?;
        let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM practice_questions")
            .fetch_one(&pool)
            .await?;
        assert_eq!(remaining, 88);
        Ok(())
    }
}

#[cfg(test)]
mod catalogue_tests;
