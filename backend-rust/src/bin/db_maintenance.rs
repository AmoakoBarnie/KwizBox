use std::path::{Path, PathBuf};
use std::process::ExitCode;

use kwizbox_backend::database;
use kwizbox_backend::error::AppError;
use kwizbox_backend::maintenance;
use kwizbox_backend::schema;

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), AppError> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some(command) = args.first() else {
        usage();
        return Ok(());
    };

    match command.as_str() {
        "init" => {
            let url = required(&args, 1)?;
            let pool = database::connect(&url, false).await?;
            let status = schema::ensure_schema(&pool).await?;
            let violations = schema::fk_violation_count(&pool).await?;
            println!("schema: {status:?}");
            println!("foreign_key_check violations: {violations}");
            Ok(())
        }
        "audit" => {
            let url = required(&args, 1)?;
            let pool = database::connect(&url, false).await?;
            let report = maintenance::audit(&pool).await?;
            print_audit(&report);
            Ok(())
        }
        "verify" => {
            let url = required(&args, 1)?;
            let pool = database::connect(&url, false).await?;
            let integrity = schema::integrity_check(&pool).await?;
            let violations = schema::fk_violation_count(&pool).await?;
            let enabled = schema::foreign_keys_enabled(&pool).await?;
            println!("integrity: {integrity}");
            println!("foreign_key_check violations: {violations}");
            println!("foreign_keys pragma: {enabled}");
            if integrity != "ok" || violations > 0 {
                return Err(AppError::Schema(format!(
                    "verification failed: integrity={integrity}, violations={violations}"
                )));
            }
            Ok(())
        }
        "backup" => {
            let url = required(&args, 1)?;
            let destination = required(&args, 2)?;
            let pool = database::connect(&url, false).await?;
            let size = maintenance::backup_database(&pool, Path::new(&destination)).await?;
            println!("backup ok: {destination} ({size} bytes)");
            Ok(())
        }
        "restore" => {
            let backup = required(&args, 1)?;
            let destination = required(&args, 2)?;
            let size =
                maintenance::restore_database(Path::new(&backup), Path::new(&destination)).await?;
            println!("restore ok: {destination} ({size} bytes)");

            let pool = database::connect_path(Path::new(&destination), false).await?;
            let integrity = schema::integrity_check(&pool).await?;
            let violations = schema::fk_violation_count(&pool).await?;
            println!("integrity: {integrity}");
            println!("foreign_key_check violations: {violations}");
            Ok(())
        }
        "clean" => {
            let apply = args.iter().any(|argument| argument == "--apply");
            let backup = arg_value(&args, "--backup");
            let url = required(&args, 1)?;
            let pool = database::connect(&url, false).await?;

            if !apply {
                let plan = maintenance::cleanup_plan(&pool).await?;
                print_plan(&plan);
                if !plan.is_safe() {
                    eprintln!("blocked items present; dry run only (no changes made)");
                }
                return Ok(());
            }

            let backup = backup.ok_or_else(|| {
                AppError::Schema("clean --apply requires --backup <PATH>".to_string())
            })?;
            let backup_path = Path::new(&backup);

            ensure_backup_is_distinct(&url, backup_path)?;

            if !backup_path.exists() {
                let size = maintenance::backup_database(&pool, backup_path).await?;
                println!(
                    "created pre-clean backup: {} ({size} bytes)",
                    backup_path.display()
                );
            } else {
                let size = std::fs::metadata(backup_path)
                    .map_err(|error| AppError::Schema(format!("backup metadata failed: {error}")))?
                    .len();
                let check = database::connect_path(backup_path, false).await?;
                let integrity = schema::integrity_check(&check).await?;
                if integrity != "ok" {
                    return Err(AppError::Schema(format!(
                        "backup is not a valid database (integrity={integrity})"
                    )));
                }
                println!(
                    "using pre-clean backup: {} ({size} bytes)",
                    backup_path.display()
                );
            }

            let report = maintenance::apply_cleanup(&pool, backup_path).await?;
            print_report(&report);
            Ok(())
        }
        "--help" | "-h" | "help" => {
            usage();
            Ok(())
        }
        other => Err(AppError::Schema(format!("unknown command: {other}"))),
    }
}

fn required(args: &[String], index: usize) -> Result<String, AppError> {
    args.get(index)
        .cloned()
        .ok_or_else(|| AppError::Schema("missing required argument".to_string()))
}

/// Extract the filesystem path from a `sqlite:` URL so the CLI can refuse to
/// use the live database as its own backup.
fn sqlite_path(url: &str) -> Option<PathBuf> {
    let rest = url.strip_prefix("sqlite:")?;
    let rest = rest.strip_prefix("//").unwrap_or(rest);
    Some(PathBuf::from(rest))
}

fn ensure_backup_is_distinct(db_url: &str, backup: &Path) -> Result<(), AppError> {
    let Some(db) = sqlite_path(db_url) else {
        return Ok(());
    };
    let db = std::fs::canonicalize(&db).unwrap_or(db);
    let backup = std::fs::canonicalize(backup).unwrap_or_else(|_| backup.to_path_buf());
    if db == backup {
        return Err(AppError::Schema(
            "refusing to use the live database as its own backup".to_string(),
        ));
    }
    Ok(())
}

fn arg_value(args: &[String], flag: &str) -> Option<String> {
    args.iter()
        .position(|argument| argument == flag)
        .and_then(|index| args.get(index + 1))
        .cloned()
}

fn usage() {
    println!(
        "KwizBox DB maintenance

  init <sqlite-url>
  audit <sqlite-url>
  verify <sqlite-url>
  backup <sqlite-url> <destination>
  restore <backup> <destination>
  clean <sqlite-url> [--apply] [--backup <path>]

  --apply    perform the reviewed cleanup inside one transaction
  --backup   pre-clean backup path (created with --apply if missing)"
    );
}

fn print_audit(report: &maintenance::AuditReport) {
    println!("integrity: {}", report.integrity);
    println!("foreign_key_check violations: {}", report.fk_violations);
    println!("tables:");
    for (table, count) in &report.counts {
        println!("  {table}: {count}");
    }
    if report.orphan_groups.is_empty() {
        println!("orphans: none");
    } else {
        println!("orphans:");
        for (label, count) in &report.orphan_groups {
            println!("  {label}: {count}");
        }
    }
}

fn print_plan(plan: &maintenance::CleanupPlan) {
    println!("safe rows: {}", plan.safe_rows());
    println!("nullable NULLs:");
    for (label, count) in &plan.nullable_nulls {
        println!("  {label}: {count}");
    }
    println!(
        "delete orphan challenges: {}",
        plan.deletable_orphan_challenges
    );
    println!(
        "delete orphan leaderboard rows: {}",
        plan.deletable_leaderboard_orphans
    );
    if plan.blocked_orphan_challenges > 0 || !plan.blocked_other.is_empty() {
        println!("BLOCKED:");
        if plan.blocked_orphan_challenges > 0 {
            println!(
                "  orphan challenges with children: {}",
                plan.blocked_orphan_challenges
            );
        }
        for (label, count) in &plan.blocked_other {
            println!("  {label}: {count}");
        }
    }
}

fn print_report(report: &maintenance::CleanupReport) {
    for (label, affected) in &report.changes {
        println!("{label}: {affected} rows");
    }
    println!("remaining FK violations: {}", report.remaining_violations);
    println!("integrity: {}", report.integrity);
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn rejects_live_database_as_backup() {
        let dir = tempdir().expect("temp dir");
        let db = dir.path().join("live.db");
        std::fs::write(&db, b"").expect("write");
        let url = format!("sqlite://{}", db.display());
        assert!(ensure_backup_is_distinct(&url, &db).is_err());
    }

    #[test]
    fn accepts_distinct_backup() {
        let dir = tempdir().expect("temp dir");
        let db = dir.path().join("live.db");
        let backup = dir.path().join("backup.db");
        std::fs::write(&db, b"").expect("write db");
        std::fs::write(&backup, b"").expect("write backup");
        let url = format!("sqlite://{}", db.display());
        assert!(ensure_backup_is_distinct(&url, &backup).is_ok());
    }
}
