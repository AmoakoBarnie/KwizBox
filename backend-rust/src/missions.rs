//! Daily/weekly missions (Reward System Stage 2).
//!
//! Missions are generated lazily for the current UTC day/week from the
//! learner's class pool size, missed questions and weakest subject, then
//! progressed only by server-verified quiz submissions inside the submit
//! transaction. Distinct-question counting is deduplicated per mission via
//! `mission_question_progress`, so repeating a quiz cannot farm progress,
//! and in-round retries never reach this code. Completion pays out through
//! the reward ledger exactly once (`mission_complete:{mission_id}`).

use std::collections::HashSet;

use serde_json::{json, Value};
use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::rewards::{
    daily_period_start, weekly_period_start, DAILY_DISTINCT_TARGET, DAILY_MISSION_COINS,
    REWARD_RULES_VERSION, WEEKLY_ACTIVE_DAYS_TARGET, WEEKLY_DISTINCT_TARGET, WEEKLY_MISSION_COINS,
};

pub const KIND_DISTINCT_ANSWERED: &str = "distinct_answered";
pub const KIND_REVISE_MISSED: &str = "revise_missed";
pub const KIND_SUBJECT_CORRECT: &str = "subject_correct";
pub const KIND_ACTIVE_DAYS: &str = "active_days";
pub const LEDGER_KIND_MISSION_COMPLETE: &str = "mission_complete";

const REVISE_MISSED_TARGET: i64 = 3;
/// Gentler revision target on a comeback day (Stage 5).
const COMEBACK_REVISE_TARGET: i64 = 2;
const SUBJECT_CORRECT_TARGET: i64 = 5;

/// One mission as exposed to clients. `status` is `active` or `completed`.
#[derive(Clone, Debug, PartialEq)]
pub struct MissionView {
    pub id: i64,
    pub period_kind: String,
    pub period_key: String,
    pub mission_kind: String,
    pub title: String,
    pub description: String,
    pub subject: Option<String>,
    pub target: i64,
    pub progress: i64,
    pub status: String,
    pub reward_coins: i64,
}

impl MissionView {
    pub fn to_json(&self) -> Value {
        json!({
            "id": self.id,
            "period_kind": self.period_kind,
            "period_key": self.period_key,
            "mission_kind": self.mission_kind,
            "title": self.title,
            "description": self.description,
            "subject": self.subject,
            "target": self.target,
            "progress": self.progress,
            "status": self.status,
            "reward_coins": self.reward_coins,
        })
    }
}

#[derive(sqlx::FromRow)]
struct MissionRow {
    id: i64,
    period_kind: String,
    period_key: String,
    mission_kind: String,
    subject: Option<String>,
    target: i64,
    progress: i64,
    status: String,
    reward_coins: i64,
}

fn plural(target: i64) -> &'static str {
    if target == 1 {
        ""
    } else {
        "s"
    }
}

fn mission_copy(mission_kind: &str, target: i64, subject: Option<&str>) -> (String, String) {
    match mission_kind {
        KIND_DISTINCT_ANSWERED => (
            format!("Answer {target} different question{}", plural(target)),
            "Every different question counts once per period.".to_string(),
        ),
        KIND_REVISE_MISSED => (
            format!("Revise {target} missed question{}", plural(target)),
            "Answer questions you got wrong before, in a new quiz.".to_string(),
        ),
        KIND_SUBJECT_CORRECT => (
            format!("Get {target} correct in {}", subject.unwrap_or("a subject")),
            "Build up a subject one correct answer at a time.".to_string(),
        ),
        KIND_ACTIVE_DAYS => (
            format!("Play on {target} different day{}", plural(target)),
            "Finish a quiz on different days this week.".to_string(),
        ),
        _ => ("Mission".to_string(), String::new()),
    }
}

/// Playable pool size from the reviewed learner catalogue — the bank
/// learners actually draw from — not the raw stored questions, which
/// include rows that were never reviewed (or were withdrawn) and whose
/// labels disagree with the reviewed ones for reclassified questions.
async fn class_pool_size(
    connection: &mut SqliteConnection,
    class_level: Option<&str>,
) -> Result<i64, AppError> {
    let pool: i64 = match class_level {
        Some(class_level) => {
            sqlx::query_scalar(
                "SELECT COUNT(*) FROM learner_questions \
                 WHERE is_active = 1 AND class_level = ?1",
            )
            .bind(class_level)
            .fetch_one(&mut *connection)
            .await?
        }
        None => {
            sqlx::query_scalar(
                "SELECT COUNT(*) FROM learner_questions WHERE is_active = 1",
            )
            .fetch_one(&mut *connection)
            .await?
        }
    };
    Ok(pool)
}

/// Playable (reviewed, active) questions for one subject name — the
/// denominator for clamping the weakest-subject mission target, since
/// subject-correct counting matches on subject alone.
async fn subject_pool_size(
    connection: &mut SqliteConnection,
    subject: &str,
) -> Result<i64, AppError> {
    let pool: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM learner_questions \
         WHERE is_active = 1 AND subject = ?1",
    )
    .bind(subject)
    .fetch_one(&mut *connection)
    .await?;
    Ok(pool)
}

/// The learner's weakest sufficiently-evidenced subject, if any.
async fn weakest_subject(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Option<String>, AppError> {
    let rows: Vec<(String, i64, i64)> = sqlx::query_as(
        "SELECT subject, COALESCE(questions_answered, 0), COALESCE(correct, 0) \
         FROM subject_progress WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    let weakest = rows
        .into_iter()
        .filter(|(_, answered, _)| *answered >= 10)
        .min_by(|a, b| {
            let left = a.2 as f64 / a.1 as f64;
            let right = b.2 as f64 / b.1 as f64;
            left.partial_cmp(&right)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
    Ok(weakest.map(|(subject, _, _)| subject))
}

/// Mission fields needed to lazily create one mission row.
struct NewMission<'a> {
    period_kind: &'a str,
    period_key: &'a str,
    mission_kind: &'a str,
    subject: Option<&'a str>,
    target: i64,
    reward_coins: i64,
}

async fn insert_mission(
    connection: &mut SqliteConnection,
    user_id: i64,
    mission: &NewMission<'_>,
    now: i64,
) -> Result<(), AppError> {
    sqlx::query(
        "INSERT OR IGNORE INTO user_missions \
         (user_id, period_kind, period_key, mission_kind, subject, target, reward_coins, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    )
    .bind(user_id)
    .bind(mission.period_kind)
    .bind(mission.period_key)
    .bind(mission.mission_kind)
    .bind(mission.subject)
    .bind(mission.target)
    .bind(mission.reward_coins)
    .bind(now)
    .execute(&mut *connection)
    .await?;
    Ok(())
}

async fn current_missions(
    connection: &mut SqliteConnection,
    user_id: i64,
    daily_key: &str,
    weekly_key: &str,
) -> Result<Vec<MissionView>, AppError> {
    let rows: Vec<MissionRow> = sqlx::query_as(
        "SELECT id, period_kind, period_key, mission_kind, subject, target, progress, status, \
                reward_coins \
         FROM user_missions WHERE user_id = ?1 \
         AND ((period_kind = 'daily' AND period_key = ?2) \
              OR (period_kind = 'weekly' AND period_key = ?3)) \
         ORDER BY CASE period_kind WHEN 'daily' THEN 0 ELSE 1 END, id ASC",
    )
    .bind(user_id)
    .bind(daily_key)
    .bind(weekly_key)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| {
            let (title, description) =
                mission_copy(&row.mission_kind, row.target, row.subject.as_deref());
            MissionView {
                id: row.id,
                period_kind: row.period_kind,
                period_key: row.period_key,
                mission_kind: row.mission_kind,
                title,
                description,
                subject: row.subject,
                target: row.target,
                progress: row.progress,
                status: row.status,
                reward_coins: row.reward_coins,
            }
        })
        .collect())
}

/// Generate this period's missions if missing and return the current ones.
/// Targets never exceed what the learner's actual question pool / evidence
/// can supply, so missions stay attainable in small banks.
pub async fn ensure_missions(
    connection: &mut SqliteConnection,
    user_id: i64,
    class_level: Option<&str>,
    now: i64,
) -> Result<Vec<MissionView>, AppError> {
    let daily_key = daily_period_start(now);
    let weekly_key = weekly_period_start(now);

    let pool = class_pool_size(connection, class_level).await?;
    if pool > 0 {
        insert_mission(
            connection,
            user_id,
            &NewMission {
                period_kind: "daily",
                period_key: &daily_key,
                mission_kind: KIND_DISTINCT_ANSWERED,
                subject: None,
                target: DAILY_DISTINCT_TARGET.min(pool),
                reward_coins: DAILY_MISSION_COINS,
            },
            now,
        )
        .await?;

        let unresolved: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM user_question_missed \
             WHERE user_id = ?1 AND resolved_at IS NULL",
        )
        .bind(user_id)
        .fetch_one(&mut *connection)
        .await?;
        // Comeback day (Stage 5): the first completed session after a
        // 21+ day break gets a gentler revision target. Credited only
        // through normal revision progress; absence itself pays nothing.
        let comeback =
            crate::achievements::returned_after_break_today(connection, user_id, now).await?;
        let revise_target = if comeback {
            COMEBACK_REVISE_TARGET
        } else {
            REVISE_MISSED_TARGET
        };
        if unresolved > 0 {
            insert_mission(
                connection,
                user_id,
                &NewMission {
                    period_kind: "daily",
                    period_key: &daily_key,
                    mission_kind: KIND_REVISE_MISSED,
                    subject: None,
                    target: revise_target.min(unresolved),
                    reward_coins: DAILY_MISSION_COINS,
                },
                now,
            )
            .await?;
            if comeback {
                // The daily revise mission may already exist: it can be
                // created at login or profile load, *before* today's
                // comeback quiz was submitted (the usual returning flow).
                // The insert above is then a no-op and the too-hard
                // target would survive. Lower an existing unfinished
                // target to the comeback value (never raise it, never
                // reset progress), so the gentler mission the returner
                // is offered is the one they can complete today.
                sqlx::query(
                    "UPDATE user_missions SET target = ?1 WHERE user_id = ?2 \
                     AND period_kind = 'daily' AND period_key = ?3 \
                     AND mission_kind = ?4 AND status = 'active' \
                     AND target > ?1",
                )
                .bind(COMEBACK_REVISE_TARGET.min(unresolved))
                .bind(user_id)
                .bind(&daily_key)
                .bind(KIND_REVISE_MISSED)
                .execute(&mut *connection)
                .await?;
            }
        }

        if let Some(subject) = weakest_subject(connection, user_id).await? {
            // Clamp the target to the reviewed pool for this subject: a
            // fixed target could exceed what the playable catalogue can
            // supply for a small subject.
            let subject_pool = subject_pool_size(connection, &subject).await?;
            if subject_pool > 0 {
                insert_mission(
                    connection,
                    user_id,
                    &NewMission {
                        period_kind: "daily",
                        period_key: &daily_key,
                        mission_kind: KIND_SUBJECT_CORRECT,
                        subject: Some(&subject),
                        target: SUBJECT_CORRECT_TARGET.min(subject_pool),
                        reward_coins: DAILY_MISSION_COINS,
                    },
                    now,
                )
                .await?;
            }
        }

        insert_mission(
            connection,
            user_id,
            &NewMission {
                period_kind: "weekly",
                period_key: &weekly_key,
                mission_kind: KIND_DISTINCT_ANSWERED,
                subject: None,
                target: WEEKLY_DISTINCT_TARGET.min(pool),
                reward_coins: WEEKLY_MISSION_COINS,
            },
            now,
        )
        .await?;
        insert_mission(
            connection,
            user_id,
            &NewMission {
                period_kind: "weekly",
                period_key: &weekly_key,
                mission_kind: KIND_ACTIVE_DAYS,
                subject: None,
                target: WEEKLY_ACTIVE_DAYS_TARGET,
                reward_coins: WEEKLY_MISSION_COINS,
            },
            now,
        )
        .await?;
    }

    current_missions(connection, user_id, &daily_key, &weekly_key).await
}

async fn count_question(
    connection: &mut SqliteConnection,
    user_id: i64,
    mission_id: i64,
    question_id: i64,
    now: i64,
) -> Result<bool, AppError> {
    // A question deleted after its pack was issued must not abort the
    // submission: its frozen-snapshot answer still grades, but no linked
    // progress row may reference the missing id.
    let still_exists: Option<i64> = sqlx::query_scalar("SELECT id FROM questions WHERE id = ?1")
        .bind(question_id)
        .fetch_optional(&mut *connection)
        .await?;
    if still_exists.is_none() {
        return Ok(false);
    }
    let inserted = sqlx::query(
        "INSERT OR IGNORE INTO mission_question_progress \
         (user_id, mission_id, question_id, counted_at) VALUES (?1, ?2, ?3, ?4)",
    )
    .bind(user_id)
    .bind(mission_id)
    .bind(question_id)
    .bind(now)
    .execute(&mut *connection)
    .await?;
    Ok(inserted.rows_affected() == 1)
}

/// Record one graded submission against missed-question tracking and every
/// active mission. Returns the missions completed by this submission.
/// Must run inside the quiz-submit transaction.
pub async fn record_submit(
    connection: &mut SqliteConnection,
    user_id: i64,
    class_level: Option<&str>,
    attempt_id: &str,
    answers: &[(i64, String, bool)],
    now: i64,
) -> Result<Vec<MissionView>, AppError> {
    let missions = ensure_missions(connection, user_id, class_level, now).await?;

    let was_unresolved: HashSet<i64> = sqlx::query_scalar::<_, i64>(
        "SELECT question_id FROM user_question_missed \
         WHERE user_id = ?1 AND resolved_at IS NULL",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?
    .into_iter()
    .collect();

    for (question_id, subject, is_correct) in answers {
        if *is_correct {
            if was_unresolved.contains(question_id) {
                sqlx::query(
                    "UPDATE user_question_missed SET resolved_at = ?1 \
                     WHERE user_id = ?2 AND question_id = ?3 AND resolved_at IS NULL",
                )
                .bind(now)
                .bind(user_id)
                .bind(question_id)
                .execute(&mut *connection)
                .await?;
            }
        } else {
            // Skip missed-question tracking for a question deleted after
            // its pack was issued; the graded result still stands.
            let still_exists: Option<i64> =
                sqlx::query_scalar("SELECT id FROM questions WHERE id = ?1")
                    .bind(question_id)
                    .fetch_optional(&mut *connection)
                    .await?;
            if still_exists.is_some() {
                sqlx::query(
                    "INSERT INTO user_question_missed \
                     (user_id, question_id, subject, first_missed_at, last_missed_at, times_missed) \
                     VALUES (?1, ?2, ?3, ?4, ?4, 1) \
                     ON CONFLICT(user_id, question_id) DO UPDATE SET \
                     times_missed = user_question_missed.times_missed + 1, \
                     last_missed_at = excluded.last_missed_at, \
                     resolved_at = NULL",
                )
                .bind(user_id)
                .bind(question_id)
                .bind(subject)
                .bind(now)
                .execute(&mut *connection)
                .await?;
            }
        }
    }

    let day_key = daily_period_start(now);
    let active_inserted = sqlx::query(
        "INSERT OR IGNORE INTO user_active_days (user_id, day_key, first_active_at) \
         VALUES (?1, ?2, ?3)",
    )
    .bind(user_id)
    .bind(&day_key)
    .bind(now)
    .execute(&mut *connection)
    .await?;
    let active_today = active_inserted.rows_affected() == 1;

    let mut newly_completed: Vec<MissionView> = Vec::new();
    for mission in &missions {
        if mission.status == "completed" {
            continue;
        }
        let mut progress = mission.progress;
        match mission.mission_kind.as_str() {
            KIND_DISTINCT_ANSWERED => {
                for (question_id, _, _) in answers {
                    if count_question(connection, user_id, mission.id, *question_id, now).await? {
                        progress += 1;
                    }
                }
            }
            KIND_SUBJECT_CORRECT => {
                for (question_id, subject, is_correct) in answers {
                    if *is_correct
                        && Some(subject.as_str()) == mission.subject.as_deref()
                        && count_question(connection, user_id, mission.id, *question_id, now)
                            .await?
                    {
                        progress += 1;
                    }
                }
            }
            KIND_REVISE_MISSED => {
                for (question_id, _, is_correct) in answers {
                    if *is_correct
                        && was_unresolved.contains(question_id)
                        && count_question(connection, user_id, mission.id, *question_id, now)
                            .await?
                    {
                        progress += 1;
                    }
                }
            }
            KIND_ACTIVE_DAYS => {
                progress += i64::from(active_today);
            }
            _ => {}
        }
        let progress = progress.min(mission.target);
        if progress != mission.progress {
            sqlx::query("UPDATE user_missions SET progress = ?1 WHERE id = ?2")
                .bind(progress)
                .bind(mission.id)
                .execute(&mut *connection)
                .await?;
        }
        if progress >= mission.target {
            let updated = sqlx::query(
                "UPDATE user_missions SET status = 'completed', completed_at = ?1 \
                 WHERE id = ?2 AND status = 'active'",
            )
            .bind(now)
            .bind(mission.id)
            .execute(&mut *connection)
            .await?;
            if updated.rows_affected() == 1 {
                sqlx::query(
                    "INSERT OR IGNORE INTO reward_transactions \
                     (user_id, event_key, kind, amount, rules_version, question_id, attempt_id, \
                      period_key, created_at) \
                     VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7, ?8)",
                )
                .bind(user_id)
                .bind(format!("mission_complete:{}", mission.id))
                .bind(LEDGER_KIND_MISSION_COMPLETE)
                .bind(mission.reward_coins)
                .bind(i64::from(REWARD_RULES_VERSION))
                .bind(attempt_id)
                .bind(&mission.period_key)
                .bind(now)
                .execute(&mut *connection)
                .await?;
                let mut view = mission.clone();
                view.progress = mission.target;
                view.status = "completed".to_string();
                newly_completed.push(view);
            }
        }
    }

    Ok(newly_completed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mission_copy_pluralizes_and_names_subjects() {
        let (title, _) = mission_copy(KIND_DISTINCT_ANSWERED, 1, None);
        assert_eq!(title, "Answer 1 different question");
        let (title, _) = mission_copy(KIND_DISTINCT_ANSWERED, 8, None);
        assert_eq!(title, "Answer 8 different questions");
        let (title, _) = mission_copy(KIND_SUBJECT_CORRECT, 5, Some("Mathematics"));
        assert_eq!(title, "Get 5 correct in Mathematics");
        let (title, _) = mission_copy(KIND_ACTIVE_DAYS, 3, None);
        assert_eq!(title, "Play on 3 different days");
    }
}
