//! Learner rewards: versioned rules plus the KwizCoins wallet service.
//!
//! Stage 0 defined the rules and pure period helpers. Stage 1 adds the
//! ledger-backed wallet behind `Config::rewards_enabled`: awards are made
//! only inside the server-verified quiz-submit transaction, never computed
//! in the browser. Nothing here affects XP, quiz scores, leaderboards,
//! Daily Challenge selection, duels or offline practice.

use serde_json::{json, Value};
use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::timeutil::{civil_from_days, now_unix};

/// Version of the reward rules encoded in this module.
///
/// Bump this when coin values, caps or mission targets change so historical
/// ledger entries and tests can be interpreted against the rules that were
/// in force when they were created.
pub const REWARD_RULES_VERSION: u32 = 1;

/// Coins for the first correct answer to a distinct question on a UTC day.
pub const FIRST_CORRECT_COINS: i64 = 1;
/// Maximum base coins from first-correct answers per UTC day.
/// Mission completion coins are separate and do not consume this cap.
pub const FIRST_CORRECT_DAILY_CAP: i64 = 10;
/// Coins awarded once for completing a daily mission.
pub const DAILY_MISSION_COINS: i64 = 5;
/// Coins awarded once for completing a weekly mission.
pub const WEEKLY_MISSION_COINS: i64 = 20;
/// Planned one-time coins for mastering a new topic for the first time.
///
/// Stage 0 only defines the rule. It is not awarded until the mastery
/// transition can be detected server-side in a later stage.
pub const TOPIC_MASTERY_COINS: i64 = 10;

/// Default daily mission target: distinct questions answered.
pub const DAILY_DISTINCT_TARGET: i64 = 8;
/// Default weekly mission target: distinct questions answered.
pub const WEEKLY_DISTINCT_TARGET: i64 = 30;
/// Default weekly mission target: separate active learning days.
pub const WEEKLY_ACTIVE_DAYS_TARGET: i64 = 3;

/// Minimum distinct questions seen before a subject rank is shown.
pub const RANK_MIN_DISTINCT_SEEN: i64 = 20;
/// Minimum distinct questions answered correctly before a subject rank.
pub const RANK_MIN_DISTINCT_CORRECT: i64 = 10;

/// One subject-rank threshold. Accuracy is stored as a whole percent and is
/// intended to be compared against [`adjusted_accuracy_percent`], not raw
/// accuracy, so very small samples do not rank highly.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SubjectRankThreshold {
    pub name: &'static str,
    pub min_distinct_correct: i64,
    pub min_adjusted_accuracy_percent: i64,
    pub min_mastered_topics: i64,
}

/// Subject ranks in ascending order. The evidence gate in
/// [`RANK_MIN_DISTINCT_SEEN`] / [`RANK_MIN_DISTINCT_CORRECT`] applies before
/// even Beginner is shown.
pub const SUBJECT_RANK_THRESHOLDS: &[SubjectRankThreshold] = &[
    SubjectRankThreshold {
        name: "Beginner",
        min_distinct_correct: 0,
        min_adjusted_accuracy_percent: 0,
        min_mastered_topics: 0,
    },
    SubjectRankThreshold {
        name: "Explorer",
        min_distinct_correct: 30,
        min_adjusted_accuracy_percent: 55,
        min_mastered_topics: 1,
    },
    SubjectRankThreshold {
        name: "Scholar",
        min_distinct_correct: 75,
        min_adjusted_accuracy_percent: 65,
        min_mastered_topics: 3,
    },
    SubjectRankThreshold {
        name: "Expert",
        min_distinct_correct: 150,
        min_adjusted_accuracy_percent: 75,
        min_mastered_topics: 6,
    },
    SubjectRankThreshold {
        name: "Master",
        min_distinct_correct: 300,
        min_adjusted_accuracy_percent: 85,
        min_mastered_topics: 10,
    },
];

/// Fraction of a playable pool's distinct questions each rank above
/// Beginner requires, aligned with [`SUBJECT_RANK_THRESHOLDS`]. Scaling
/// keeps every rank attainable in every class/subject pool (the largest
/// reviewed pool has 271 questions, so the absolute Master bar of 300
/// distinct correct could never be met anywhere); the base thresholds
/// remain the cap wherever a pool is large enough.
const RANK_DISTINCT_FRACTIONS: &[(i64, i64)] = &[(0, 1), (1, 10), (1, 4), (1, 2), (9, 10)];

/// Fraction of a playable pool's distinct topics each rank requires,
/// aligned with [`SUBJECT_RANK_THRESHOLDS`].
const RANK_TOPIC_FRACTIONS: &[(i64, i64)] = &[(0, 1), (1, 10), (3, 10), (3, 5), (9, 10)];

/// Distinct-evidence gates for a rank in a pool of `pool_size` playable
/// questions: the full minimum evidence wherever the pool can supply it,
/// scaled down only when the pool itself is smaller than the gate (so a
/// small pool still demands all the evidence it has to give).
pub fn rank_evidence_gates(pool_size: i64) -> (i64, i64) {
    let pool = pool_size.max(0);
    (
        RANK_MIN_DISTINCT_SEEN.min(pool),
        RANK_MIN_DISTINCT_CORRECT.min(pool),
    )
}

fn scaled_requirement(base: i64, fraction: (i64, i64), pool: i64, floor: i64) -> i64 {
    if base <= 0 {
        return 0;
    }
    if pool <= 0 {
        return base;
    }
    let (numerator, denominator) = fraction;
    let scaled = (pool * numerator + denominator - 1) / denominator;
    scaled.max(floor).min(base)
}

/// [`SUBJECT_RANK_THRESHOLDS`] scaled to a playable pool of `pool_size`
/// questions spanning `topics_in_pool` topics. Accuracy bars are
/// pool-independent and unchanged. For any pool of at least one question
/// and one topic, every requirement is attainable: distinct-correct
/// requirements never exceed the pool size and mastered-topic
/// requirements never exceed the topic count.
pub fn scaled_subject_rank_thresholds(
    pool_size: i64,
    topics_in_pool: i64,
) -> Vec<SubjectRankThreshold> {
    let pool = pool_size.max(0);
    let topics = topics_in_pool.max(0);
    let (_, min_correct) = rank_evidence_gates(pool);
    SUBJECT_RANK_THRESHOLDS
        .iter()
        .enumerate()
        .map(|(index, base)| SubjectRankThreshold {
            name: base.name,
            min_distinct_correct: scaled_requirement(
                base.min_distinct_correct,
                RANK_DISTINCT_FRACTIONS[index],
                pool,
                min_correct,
            ),
            min_adjusted_accuracy_percent: base.min_adjusted_accuracy_percent,
            min_mastered_topics: scaled_requirement(
                base.min_mastered_topics,
                RANK_TOPIC_FRACTIONS[index],
                topics,
                1,
            ),
        })
        .collect()
}

/// Accuracy percent with a 50%-accuracy prior of 16 pseudo-answers:
/// `(correct + 8) * 100 / (answered + 16)`. This keeps `3/3` well below a
/// high rank while still rewarding genuinely strong larger samples.
pub fn adjusted_accuracy_percent(correct: i64, answered: i64) -> i64 {
    if answered <= 0 {
        return 0;
    }
    (correct.max(0) + 8) * 100 / (answered + 16)
}

/// UTC date key (`YYYY-MM-DD`) for a Unix timestamp in seconds.
pub fn utc_date_key(unix_secs: i64) -> String {
    let (year, month, day) = civil_from_days(unix_secs.div_euclid(86_400));
    format!("{year:04}-{month:02}-{day:02}")
}

/// Daily mission/reward period start for a Unix timestamp: the UTC date.
pub fn daily_period_start(unix_secs: i64) -> String {
    utc_date_key(unix_secs)
}

/// Weekly mission period start: the Monday (UTC) of the containing week as
/// a `YYYY-MM-DD` date key.
pub fn weekly_period_start(unix_secs: i64) -> String {
    let days = unix_secs.div_euclid(86_400);
    // 1970-01-01 (day 0) was a Thursday. This mirrors `timeutil::iso_week`.
    let weekday_sunday_based = (days + 4).rem_euclid(7); // 0 = Sunday
    let monday_offset = (weekday_sunday_based + 6) % 7; // 0 = Monday
    utc_date_key((days - monday_offset) * 86_400)
}

/// Ledger kind recorded for first-correct-of-the-day awards.
pub const KIND_FIRST_CORRECT: &str = "first_correct";

/// Ledger kind recorded for cosmetic purchases (negative amounts).
pub const KIND_COSMETIC_PURCHASE: &str = "cosmetic_purchase";

/// Current wallet state for one learner, read from the ledger.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WalletSummary {
    pub balance: i64,
    pub first_correct_today: i64,
}

/// Outcome of one first-correct awarding pass over a graded submission.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FirstCorrectAward {
    pub coins_earned: i64,
    pub balance: i64,
    pub first_correct_today: i64,
}

/// Unique ledger key for a first-correct award. The user, UTC day and
/// question scope makes retries and repeated submissions idempotent.
pub fn first_correct_event_key(user_id: i64, period_key: &str, question_id: i64) -> String {
    format!("first_correct:{user_id}:{period_key}:{question_id}")
}

/// Total coins in a wallet: the sum of every ledger entry for the user.
pub async fn wallet_balance(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<i64, AppError> {
    let balance: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1",
    )
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    Ok(balance)
}

/// Base first-correct coins already earned in one UTC day period.
pub async fn first_correct_today(
    connection: &mut SqliteConnection,
    user_id: i64,
    period_key: &str,
) -> Result<i64, AppError> {
    let earned: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(amount), 0) FROM reward_transactions \
         WHERE user_id = ?1 AND kind = ?2 AND period_key = ?3",
    )
    .bind(user_id)
    .bind(KIND_FIRST_CORRECT)
    .bind(period_key)
    .fetch_one(&mut *connection)
    .await?;
    Ok(earned)
}

/// Wallet state as of now (balance plus today's first-correct progress).
pub async fn wallet_summary(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<WalletSummary, AppError> {
    let balance = wallet_balance(connection, user_id).await?;
    let period_key = daily_period_start(now_unix());
    let today = first_correct_today(connection, user_id, &period_key).await?;
    Ok(WalletSummary {
        balance,
        first_correct_today: today,
    })
}

/// JSON wallet block embedded in progress and wallet responses.
pub fn wallet_json(summary: WalletSummary) -> Value {
    json!({
        "balance": summary.balance,
        "first_correct_today": summary.first_correct_today,
        "first_correct_daily_cap": FIRST_CORRECT_DAILY_CAP,
        "rules_version": REWARD_RULES_VERSION,
    })
}

/// JSON block stored in a submit response for one awarding pass.
pub fn award_json(award: FirstCorrectAward) -> Value {
    json!({
        "coins_earned": award.coins_earned,
        "balance": award.balance,
        "first_correct_today": award.first_correct_today,
        "first_correct_daily_cap": FIRST_CORRECT_DAILY_CAP,
        "rules_version": REWARD_RULES_VERSION,
    })
}

/// Award first-correct-of-the-day coins for questions graded correct in one
/// server-verified submission.
///
/// Must run inside the quiz-submit transaction after grading: the unique
/// `event_key` makes the insert a no-op when the same question was already
/// credited today (including a replayed submission, which never reaches
/// this code anyway), and the daily cap stops further base coins. Distinct
/// correct answers are always tracked in `user_question_correct`, awarded
/// or not. `correct_questions` are distinct `(question_id, subject)` pairs.
pub async fn award_first_correct(
    connection: &mut SqliteConnection,
    user_id: i64,
    attempt_id: &str,
    correct_questions: &[(i64, String)],
    now: i64,
) -> Result<FirstCorrectAward, AppError> {
    let period_key = daily_period_start(now);
    let mut earned_today = first_correct_today(connection, user_id, &period_key).await?;
    let mut coins_earned = 0i64;

    for (question_id, subject) in correct_questions {
        // The question may have been deleted after the pack was issued.
        // The frozen snapshot still grades it, but linked evidence rows
        // must not reference a missing question: skip the distinct-correct
        // row and keep any ledger credit with a NULL question reference
        // (the column is ON DELETE SET NULL), so submission never aborts
        // and an identical retry stays idempotent via the event key.
        let still_exists: Option<i64> =
            sqlx::query_scalar("SELECT id FROM questions WHERE id = ?1")
                .bind(question_id)
                .fetch_optional(&mut *connection)
                .await?;
        if still_exists.is_some() {
            sqlx::query(
                "INSERT INTO user_question_correct \
                 (user_id, question_id, subject, first_correct_at, last_correct_at, times_correct) \
                 VALUES (?1, ?2, ?3, ?4, ?4, 1) \
                 ON CONFLICT(user_id, question_id) DO UPDATE SET \
                 times_correct = user_question_correct.times_correct + 1, \
                 last_correct_at = excluded.last_correct_at",
            )
            .bind(user_id)
            .bind(question_id)
            .bind(subject)
            .bind(now)
            .execute(&mut *connection)
            .await?;
        }

        if earned_today >= FIRST_CORRECT_DAILY_CAP {
            continue;
        }
        let event_key = first_correct_event_key(user_id, &period_key, *question_id);
        let inserted = sqlx::query(
            "INSERT OR IGNORE INTO reward_transactions \
             (user_id, event_key, kind, amount, rules_version, question_id, attempt_id, \
              period_key, created_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        )
        .bind(user_id)
        .bind(&event_key)
        .bind(KIND_FIRST_CORRECT)
        .bind(FIRST_CORRECT_COINS)
        .bind(i64::from(REWARD_RULES_VERSION))
        .bind(still_exists)
        .bind(attempt_id)
        .bind(&period_key)
        .bind(now)
        .execute(&mut *connection)
        .await?;
        if inserted.rows_affected() == 1 {
            coins_earned += FIRST_CORRECT_COINS;
            earned_today += FIRST_CORRECT_COINS;
        }
    }

    let balance = wallet_balance(connection, user_id).await?;
    Ok(FirstCorrectAward {
        coins_earned,
        balance,
        first_correct_today: earned_today,
    })
}

/// Runtime view of one awarding pass, after mission earnings are merged.
/// Used by the submit response `rewards` block.
#[derive(Clone, Debug, PartialEq)]
pub struct MergedAward {
    pub award: FirstCorrectAward,
    pub mission_coins: i64,
    pub completed_mission_ids: Vec<i64>,
    pub new_badges: Vec<String>,
}

/// Add mission coins paid by `record_submit` inside the same transaction
/// to the already-computed first-correct award, refreshing the balance.
pub async fn merge_mission_earnings(
    connection: &mut SqliteConnection,
    user_id: i64,
    award: FirstCorrectAward,
    completed_missions: &[crate::missions::MissionView],
    new_badges: Vec<String>,
) -> Result<MergedAward, AppError> {
    let mission_coins: i64 = completed_missions.iter().map(|m| m.reward_coins).sum();
    let balance = wallet_balance(connection, user_id).await?;
    Ok(MergedAward {
        award: FirstCorrectAward { balance, ..award },
        mission_coins,
        completed_mission_ids: completed_missions.iter().map(|m| m.id).collect(),
        new_badges,
    })
}

/// JSON submit `rewards` block combining first-correct coins and any
/// mission completion coins from the same submission.
pub fn merged_award_json(merged: &MergedAward) -> Value {
    json!({
        "coins_earned": merged.award.coins_earned,
        "mission_coins": merged.mission_coins,
        "total_coins_earned": merged.award.coins_earned + merged.mission_coins,
        "completed_mission_ids": merged.completed_mission_ids,
        "new_badges": merged.new_badges,
        "balance": merged.award.balance,
        "first_correct_today": merged.award.first_correct_today,
        "first_correct_daily_cap": FIRST_CORRECT_DAILY_CAP,
        "rules_version": REWARD_RULES_VERSION,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::timeutil::days_from_civil;

    #[test]
    fn scaled_rank_thresholds_stay_attainable_in_every_pool() {
        // Every pool size up to well past the largest reviewed pool (271)
        // and every plausible topic count: requirements must stay within
        // what the pool can supply, never exceed the base bars, and keep
        // the ladder ordered.
        for pool in 1..=400 {
            let (min_seen, min_correct) = rank_evidence_gates(pool);
            assert!(min_seen <= pool && min_correct <= pool, "pool {pool}");
            assert_eq!(min_seen, RANK_MIN_DISTINCT_SEEN.min(pool));
            assert_eq!(min_correct, RANK_MIN_DISTINCT_CORRECT.min(pool));
            for topics in 1..=40 {
                let scaled = scaled_subject_rank_thresholds(pool, topics);
                assert_eq!(scaled.len(), SUBJECT_RANK_THRESHOLDS.len());
                let mut prev_distinct = 0;
                let mut prev_topics = 0;
                for (got, base) in scaled.iter().zip(SUBJECT_RANK_THRESHOLDS.iter()) {
                    assert_eq!(got.name, base.name);
                    assert!(
                        got.min_distinct_correct <= pool,
                        "pool {pool} topics {topics}: {got:?} exceeds pool"
                    );
                    assert!(got.min_distinct_correct <= base.min_distinct_correct);
                    assert!(
                        got.min_mastered_topics <= topics,
                        "pool {pool} topics {topics}: {got:?} exceeds topics"
                    );
                    assert!(got.min_mastered_topics <= base.min_mastered_topics);
                    assert_eq!(
                        got.min_adjusted_accuracy_percent,
                        base.min_adjusted_accuracy_percent
                    );
                    assert!(got.min_distinct_correct >= prev_distinct);
                    assert!(got.min_mastered_topics >= prev_topics);
                    prev_distinct = got.min_distinct_correct;
                    prev_topics = got.min_mastered_topics;
                }
            }
        }

        // Spot checks: a 40-question, single-topic pool scales down, and a
        // pool past the reference size keeps the original bars.
        let small = scaled_subject_rank_thresholds(40, 1);
        assert_eq!(small[1].min_distinct_correct, 10);
        assert_eq!(small[4].min_distinct_correct, 36);
        assert_eq!(small[4].min_mastered_topics, 1);
        let largest = scaled_subject_rank_thresholds(271, 12);
        assert_eq!(largest[4].min_distinct_correct, 244);
        let big = scaled_subject_rank_thresholds(400, 20);
        assert_eq!(big[1].min_distinct_correct, 30);
        assert_eq!(big[2].min_distinct_correct, 75);
        assert_eq!(big[3].min_distinct_correct, 150);
        assert_eq!(big[4].min_distinct_correct, 300);
        assert_eq!(big[4].min_mastered_topics, 10);
    }

    #[test]
    fn stage0_rules_are_positive_and_ordered() {
        assert_eq!(REWARD_RULES_VERSION, 1);
        const { assert!(FIRST_CORRECT_COINS > 0) }
        const { assert!(FIRST_CORRECT_DAILY_CAP >= FIRST_CORRECT_COINS) }
        const { assert!(WEEKLY_MISSION_COINS > DAILY_MISSION_COINS) }
        const { assert!(WEEKLY_DISTINCT_TARGET >= DAILY_DISTINCT_TARGET) }
        assert_eq!(SUBJECT_RANK_THRESHOLDS.len(), 5);
        assert!(
            SUBJECT_RANK_THRESHOLDS[1].min_distinct_correct
                > SUBJECT_RANK_THRESHOLDS[0].min_distinct_correct
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[2].min_distinct_correct
                > SUBJECT_RANK_THRESHOLDS[1].min_distinct_correct
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[3].min_distinct_correct
                > SUBJECT_RANK_THRESHOLDS[2].min_distinct_correct
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[4].min_distinct_correct
                > SUBJECT_RANK_THRESHOLDS[3].min_distinct_correct
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[1].min_adjusted_accuracy_percent
                >= SUBJECT_RANK_THRESHOLDS[0].min_adjusted_accuracy_percent
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[2].min_adjusted_accuracy_percent
                >= SUBJECT_RANK_THRESHOLDS[1].min_adjusted_accuracy_percent
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[3].min_adjusted_accuracy_percent
                >= SUBJECT_RANK_THRESHOLDS[2].min_adjusted_accuracy_percent
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[4].min_adjusted_accuracy_percent
                >= SUBJECT_RANK_THRESHOLDS[3].min_adjusted_accuracy_percent
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[1].min_mastered_topics
                >= SUBJECT_RANK_THRESHOLDS[0].min_mastered_topics
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[2].min_mastered_topics
                >= SUBJECT_RANK_THRESHOLDS[1].min_mastered_topics
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[3].min_mastered_topics
                >= SUBJECT_RANK_THRESHOLDS[2].min_mastered_topics
        );
        assert!(
            SUBJECT_RANK_THRESHOLDS[4].min_mastered_topics
                >= SUBJECT_RANK_THRESHOLDS[3].min_mastered_topics
        );
    }

    #[test]
    fn first_correct_event_keys_are_scoped_per_user_day_and_question() {
        assert_eq!(
            first_correct_event_key(7, "2026-12-26", 42),
            "first_correct:7:2026-12-26:42"
        );
        assert_ne!(
            first_correct_event_key(7, "2026-12-26", 42),
            first_correct_event_key(7, "2026-12-27", 42)
        );
        assert_ne!(
            first_correct_event_key(7, "2026-12-26", 42),
            first_correct_event_key(8, "2026-12-26", 42)
        );
    }

    #[test]
    fn adjusted_accuracy_shrinks_tiny_samples() {
        assert_eq!(adjusted_accuracy_percent(0, 0), 0);
        assert_eq!(adjusted_accuracy_percent(3, 3), 57);
        assert_eq!(adjusted_accuracy_percent(90, 100), 84);
        assert_eq!(adjusted_accuracy_percent(48, 100), 48);
    }

    #[test]
    fn daily_and_weekly_periods_use_utc_boundaries() {
        let monday_2024_01_01 = days_from_civil(2024, 1, 1) * 86_400;
        assert_eq!(daily_period_start(monday_2024_01_01), "2024-01-01");
        assert_eq!(weekly_period_start(monday_2024_01_01), "2024-01-01");

        // Sunday 2024-01-07 still belongs to the week starting Monday 2024-01-01.
        let sunday_2024_01_07 = days_from_civil(2024, 1, 7) * 86_400;
        assert_eq!(weekly_period_start(sunday_2024_01_07), "2024-01-01");

        // Next Monday starts a new weekly period.
        let monday_2024_01_08 = days_from_civil(2024, 1, 8) * 86_400;
        assert_eq!(weekly_period_start(monday_2024_01_08), "2024-01-08");

        // The Unix epoch was a Thursday; its week started Monday 1969-12-29.
        assert_eq!(weekly_period_start(0), "1969-12-29");
    }
}
