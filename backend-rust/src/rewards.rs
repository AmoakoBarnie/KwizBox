//! Stage 0 foundation for the learner rewards upgrade.
//!
//! This module intentionally contains only versioned reward rules and pure
//! period helpers for now. Wallet tables, endpoints and quiz-submit
//! integration are added in later stages behind `Config::rewards_enabled`.
//! Nothing in this module affects XP, quiz scores, leaderboards, Daily
//! Challenge selection, duels or offline practice.

use crate::timeutil::civil_from_days;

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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::timeutil::days_from_civil;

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
