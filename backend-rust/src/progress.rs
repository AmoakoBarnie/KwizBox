//! Build the user progress payload, mirroring `backend/src/progress.py`.
//!
//! The payload contains overall totals, per-subject/topic mastery, the XP
//! level (lifetime points), the weekly league (current-week points) and the
//! last-8-weeks daily activity used by the streak calendar. It is exposed by
//! `/auth/me` (inside `progress`) and `/quiz/progress`.

use serde_json::{json, Value};
use sqlx::SqlitePool;

use crate::auth;
use crate::error::AppError;
use crate::scoring::round_to;
use crate::timeutil::{month_period, utc_ago_string, week_period};
use crate::xp::{league_info, level_info};

/// Number of daily activity rows returned (8 weeks), matching Python.
pub const ACTIVITY_DAYS: i64 = 56;

pub async fn build_progress(
    pool: &SqlitePool,
    user_id: i64,
    rewards_enabled: bool,
) -> Result<Value, AppError> {
    let Some(user) = auth::find_user(pool, user_id).await? else {
        return Err(AppError::NotFoundDetail("User not found".to_string()));
    };
    build_progress_for(pool, &user, rewards_enabled).await
}

async fn build_progress_for(
    pool: &SqlitePool,
    user: &auth::UserRow,
    rewards_enabled: bool,
) -> Result<Value, AppError> {
    let mut subjects: Vec<Value> = Vec::new();

    let subject_rows: Vec<(String, String, i64, i64)> = sqlx::query_as(
        "SELECT class_level, subject, \
                COALESCE(questions_answered, 0), COALESCE(correct, 0) \
         FROM subject_progress WHERE user_id = ?1",
    )
    .bind(user.id)
    .fetch_all(pool)
    .await?;

    for (class_level, subject, answered, correct) in subject_rows {
        let topic_rows: Vec<(String, i64, i64, Option<f64>, bool)> = sqlx::query_as(
            "SELECT topic, \
                    COALESCE(questions_answered, 0), COALESCE(correct, 0), \
                    mastery_score, COALESCE(mastered, 0) \
             FROM topic_progress \
             WHERE user_id = ?1 AND class_level = ?2 AND subject = ?3",
        )
        .bind(user.id)
        .bind(&class_level)
        .bind(&subject)
        .fetch_all(pool)
        .await?;

        let mut topics = Vec::with_capacity(topic_rows.len());
        for (topic, topic_answered, topic_correct, mastery_score, mastered) in topic_rows {
            let accuracy = if topic_answered > 0 {
                round_to(topic_correct as f64 / topic_answered as f64, 4)
            } else {
                0.0
            };
            topics.push(json!({
                "topic": topic,
                "questions_answered": topic_answered,
                "correct": topic_correct,
                "accuracy": accuracy,
                "mastery_score": mastery_score,
                "mastered": mastered,
            }));
        }

        let accuracy = if answered > 0 {
            round_to(correct as f64 / answered as f64, 4)
        } else {
            0.0
        };

        subjects.push(json!({
            "class_level": class_level,
            "subject": subject,
            "questions_answered": answered,
            "correct": correct,
            "accuracy": accuracy,
            "topics": topics,
        }));
    }

    let topics_mastered: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM topic_progress WHERE user_id = ?1 AND mastered = 1",
    )
    .bind(user.id)
    .fetch_one(pool)
    .await?;

    let weekly_points = period_points(pool, user.id, "weekly", &week_period()).await?;
    let monthly_points = period_points(pool, user.id, "monthly", &month_period()).await?;
    let activity = daily_activity(pool, user.id).await?;

    let total_questions = user.total_questions.unwrap_or(0);
    let total_correct = user.total_correct.unwrap_or(0);

    // Stage 1 wallet + Stage 2 missions: only when rewards are enabled,
    // and never for guest accounts (guests cannot earn coins).
    let rewards = if rewards_enabled && !user.is_guest {
        let mut connection = pool.acquire().await?;
        let mut wallet = crate::rewards::wallet_json(
            crate::rewards::wallet_summary(&mut connection, user.id).await?,
        );
        let missions = crate::missions::ensure_missions(
            &mut connection,
            user.id,
            user.class_level.as_deref(),
            crate::timeutil::now_unix(),
        )
        .await?;
        wallet["missions"] = json!(missions
            .iter()
            .map(|mission| mission.to_json())
            .collect::<Vec<_>>());
        // Stage 3: backfill trophies from server evidence, then read the
        // earned list plus subject ranks and personal records.
        crate::achievements::evaluate_achievements(
            &mut connection,
            user.id,
            crate::timeutil::now_unix(),
        )
        .await?;
        let achievements =
            crate::achievements::earned_achievements(&mut connection, user.id).await?;
        wallet["achievements"] = json!(achievements
            .iter()
            .map(|badge| badge.to_json())
            .collect::<Vec<_>>());
        let ranks = crate::achievements::subject_ranks(&mut connection, user.id).await?;
        wallet["subject_ranks"] =
            json!(ranks.iter().map(|rank| rank.to_json()).collect::<Vec<_>>());
        let records = crate::achievements::personal_records(&mut connection, user.id).await?;
        wallet["personal_records"] = records.to_json();
        // Stage 4: shop catalogue with ownership flags and equipped theme.
        wallet["themes"] = crate::shop::shop_json(&mut connection, user.id).await?;
        Some(wallet)
    } else {
        None
    };

    let mut value = json!({
        "overall": {
            "questions_answered": total_questions,
            "correct": total_correct,
            "accuracy": if total_questions > 0 {
                round_to(total_correct as f64 / total_questions as f64, 4)
            } else {
                0.0
            },
            "lifetime_score": user.lifetime_score.unwrap_or(0),
            "current_streak": user.current_streak.unwrap_or(0),
            "longest_streak": user.longest_streak.unwrap_or(0),
        },
        "subjects": subjects,
        "topics_mastered": topics_mastered,
        "xp": level_info(user.lifetime_score.unwrap_or(0)),
        "league": league_info(weekly_points),
        "weekly_points": weekly_points,
        "monthly_points": monthly_points,
        "activity": activity,
    });
    if let Some(rewards) = rewards {
        value["rewards"] = rewards;
    }
    Ok(value)
}

async fn period_points(
    pool: &SqlitePool,
    user_id: i64,
    kind: &str,
    period: &str,
) -> Result<i64, AppError> {
    let points: Option<i64> = sqlx::query_scalar(
        "SELECT points FROM leaderboard_periods \
         WHERE user_id = ?1 AND kind = ?2 AND period = ?3",
    )
    .bind(user_id)
    .bind(kind)
    .bind(period)
    .fetch_optional(pool)
    .await?;
    Ok(points.unwrap_or(0))
}

#[derive(sqlx::FromRow)]
struct ActivityRow {
    day: String,
    sessions: i64,
    correct: i64,
    score: i64,
}

/// One row per active UTC day for the last 8 weeks, ordered by day.
///
/// Mirrors `progress._daily_activity`: completed sessions only, the same
/// 56-day window, and sums of sessions/correct/score per calendar day.
async fn daily_activity(pool: &SqlitePool, user_id: i64) -> Result<Vec<Value>, AppError> {
    let cutoff = utc_ago_string(ACTIVITY_DAYS);
    let rows: Vec<ActivityRow> = sqlx::query_as(
        "SELECT date(created_at) AS day, COUNT(*) AS sessions, \
                COALESCE(SUM(correct), 0) AS correct, \
                COALESCE(SUM(score), 0) AS score \
         FROM quiz_sessions \
         WHERE user_id = ?1 AND status = 'completed' AND created_at >= ?2 \
         GROUP BY day ORDER BY day",
    )
    .bind(user_id)
    .bind(cutoff)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| {
            json!({
                "day": row.day,
                "sessions": row.sessions,
                "correct": row.correct,
                "score": row.score,
            })
        })
        .collect())
}
