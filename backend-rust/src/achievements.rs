//! Server-side trophies, subject ranks and personal records (Stage 3).
//!
//! Badge rules are ported from `frontend/src/badges.js` but evaluated only
//! from server-side evidence: completed quiz sessions (normal packs only —
//! never friend challenges), subject progress and account aggregates.
//! Evaluation happens inside the quiz-submit transaction and is lazily
//! backfilled on progress reads, so trophies persist across devices and
//! cannot be forged in browser storage. Stage 5 adds the one-off
//! `welcome_back` trophy for a 21+ day break between completed sessions.
//! The localStorage badge list in the
//! frontend is legacy/display-only once this server block is present.

use serde_json::{json, Value};
use sqlx::SqliteConnection;

use crate::error::AppError;
use crate::rewards::{
    adjusted_accuracy_percent, rank_evidence_gates, scaled_subject_rank_thresholds,
    SubjectRankThreshold,
};
use crate::scoring::round_to;

/// Badge ids in the same catalogue order as `frontend/src/badges.js`.
/// Display names/icons stay client-side; the server owns earning.
pub const BADGE_IDS: &[&str] = &[
    "first_quiz",
    "streak_3",
    "streak_5",
    "perfect_12",
    "score_500",
    "score_1000",
    "subject_math",
    "subject_sci",
    "subject_comp",
    "subject_eng",
    "subject_sst",
    "subject_fr",
    "subject_gl",
    "subject_hist",
    "subject_owwop",
    "subject_ca",
    "subject_pe",
    "subject_rme",
    "subject_ct",
    "subject_ar",
    "accuracy_90",
    "class_b4",
    "class_b9",
    "streak_8",
    "day_streak_3",
    "day_streak_7",
    "day_streak_14",
    "day_streak_30",
    "daily_player",
    "level_5",
    "level_10",
    "welcome_back",
];

/// Lowercase subject name -> badge id, mirroring the frontend catalogue.
const SUBJECT_BADGES: &[(&str, &str)] = &[
    ("mathematics", "subject_math"),
    ("science", "subject_sci"),
    ("computing", "subject_comp"),
    ("english", "subject_eng"),
    ("social studies", "subject_sst"),
    ("french", "subject_fr"),
    ("ghanaian language", "subject_gl"),
    ("history", "subject_hist"),
    ("our world and our people", "subject_owwop"),
    ("creative arts", "subject_ca"),
    ("physical education", "subject_pe"),
    ("religious and moral education", "subject_rme"),
    ("career technology", "subject_ct"),
    ("arabic", "subject_ar"),
];

const SUBJECT_BADGE_CORRECT_THRESHOLD: i64 = 20;

/// Minimum session length for the comparable best-accuracy record.
const RECORD_MIN_QUESTIONS: i64 = 10;

/// Minimum gap between consecutive completed normal-pack sessions that
/// counts as a comeback break (Stage 5). Measured between completed
/// learning sessions, never logins, so absence itself earns nothing: the
/// trophy requires a later verified completion.
pub const COMEBACK_BREAK_SECS: i64 = 21 * 86_400;

#[derive(sqlx::FromRow)]
struct SessionEvidence {
    sessions: i64,
    best_streak: i64,
    perfect_runs: i64,
    b4_sessions: i64,
    b9_sessions: i64,
    daily_sessions: i64,
    /// Longest gap between consecutive completed sessions (filled in by
    /// `session_evidence`; not part of the aggregate query).
    #[sqlx(default)]
    longest_break_secs: i64,
}

#[derive(sqlx::FromRow)]
struct UserEvidence {
    lifetime_score: i64,
    total_questions: i64,
    total_correct: i64,
    current_streak: i64,
}

/// Overall accuracy percent rounded like the frontend's `Math.round`.
fn rounded_accuracy_percent(correct: i64, answered: i64) -> i64 {
    if answered <= 0 {
        return 0;
    }
    (200 * correct.max(0) + answered) / (2 * answered)
}

/// Pure badge-rule evaluation over server aggregates. Kept separate from
/// SQL so the ported rules stay directly unit-testable.
fn earned_badges(
    sessions: &SessionEvidence,
    user: &UserEvidence,
    subject_correct: &[(&str, i64)],
) -> Vec<&'static str> {
    let mut earned: Vec<&'static str> = Vec::new();
    let mut grant = |id: &'static str| earned.push(id);

    if sessions.sessions >= 1 {
        grant("first_quiz");
    }
    if sessions.best_streak >= 3 {
        grant("streak_3");
    }
    if sessions.best_streak >= 5 {
        grant("streak_5");
    }
    if sessions.best_streak >= 8 {
        grant("streak_8");
    }
    if sessions.perfect_runs >= 1 {
        grant("perfect_12");
    }
    if user.lifetime_score >= 500 {
        grant("score_500");
    }
    if user.lifetime_score >= 1000 {
        grant("score_1000");
    }
    if rounded_accuracy_percent(user.total_correct, user.total_questions) >= 90 {
        grant("accuracy_90");
    }
    if sessions.b4_sessions >= 1 {
        grant("class_b4");
    }
    if sessions.b9_sessions >= 1 {
        grant("class_b9");
    }
    if user.current_streak >= 3 {
        grant("day_streak_3");
    }
    if user.current_streak >= 7 {
        grant("day_streak_7");
    }
    if user.current_streak >= 14 {
        grant("day_streak_14");
    }
    if user.current_streak >= 30 {
        grant("day_streak_30");
    }
    if sessions.daily_sessions >= 1 {
        grant("daily_player");
    }
    if user.lifetime_score >= 1000 {
        grant("level_5");
    }
    if user.lifetime_score >= 4500 {
        grant("level_10");
    }
    if sessions.longest_break_secs >= COMEBACK_BREAK_SECS {
        grant("welcome_back");
    }
    for (subject, badge_id) in SUBJECT_BADGES {
        let correct = subject_correct
            .iter()
            .find(|(name, _)| name == subject)
            .map(|(_, correct)| *correct)
            .unwrap_or(0);
        if correct >= SUBJECT_BADGE_CORRECT_THRESHOLD {
            grant(badge_id);
        }
    }
    earned
}

async fn session_evidence(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<SessionEvidence, AppError> {
    let mut evidence = sqlx::query_as::<_, SessionEvidence>(
        "SELECT COUNT(*) AS sessions, \
                COALESCE(MAX(max_streak), 0) AS best_streak, \
                COALESCE(SUM(CASE WHEN total >= 12 AND correct = total THEN 1 ELSE 0 END), 0) \
                    AS perfect_runs, \
                COALESCE(SUM(CASE WHEN class_level = 'B4' THEN 1 ELSE 0 END), 0) AS b4_sessions, \
                COALESCE(SUM(CASE WHEN class_level = 'B9' THEN 1 ELSE 0 END), 0) AS b9_sessions, \
                COALESCE(SUM(CASE WHEN is_daily = 1 THEN 1 ELSE 0 END), 0) AS daily_sessions \
         FROM quiz_sessions \
         WHERE user_id = ?1 AND status = 'completed' AND challenge_code IS NULL",
    )
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    let times = completed_session_times(connection, user_id).await?;
    evidence.longest_break_secs = longest_break_secs(&times);
    Ok(evidence)
}

/// Completed normal-pack session start times (Unix seconds), ascending.
/// `created_at` is stored as a UTC datetime string by the submit path;
/// numeric legacy values are honoured too.
async fn completed_session_times(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Vec<i64>, AppError> {
    let rows: Vec<(Option<i64>,)> = sqlx::query_as(
        "SELECT CASE \
             WHEN typeof(created_at) IN ('integer', 'real') THEN CAST(created_at AS INTEGER) \
             ELSE CAST(strftime('%s', created_at) AS INTEGER) \
         END AS ts \
         FROM quiz_sessions \
         WHERE user_id = ?1 AND status = 'completed' AND challenge_code IS NULL \
         ORDER BY ts ASC",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows.into_iter().filter_map(|row| row.0).collect())
}

/// Longest gap between consecutive session timestamps (0 with fewer than 2).
fn longest_break_secs(times: &[i64]) -> i64 {
    times
        .windows(2)
        .map(|pair| pair[1] - pair[0])
        .max()
        .unwrap_or(0)
}

/// Whether the learner returned today after a `COMEBACK_BREAK_SECS` break
/// between their last two completed normal-pack sessions. Detected from
/// learning activity (completed sessions), never from logins.
pub async fn returned_after_break_today(
    connection: &mut SqliteConnection,
    user_id: i64,
    now: i64,
) -> Result<bool, AppError> {
    let times = completed_session_times(connection, user_id).await?;
    if times.len() < 2 {
        return Ok(false);
    }
    let day_start = now - now.rem_euclid(86_400);
    let latest = times[times.len() - 1];
    let previous = times[times.len() - 2];
    Ok(latest >= day_start && latest - previous >= COMEBACK_BREAK_SECS)
}

async fn user_evidence(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<UserEvidence, AppError> {
    let evidence = sqlx::query_as::<_, UserEvidence>(
        "SELECT COALESCE(lifetime_score, 0) AS lifetime_score, \
                COALESCE(total_questions, 0) AS total_questions, \
                COALESCE(total_correct, 0) AS total_correct, \
                COALESCE(current_streak, 0) AS current_streak \
         FROM users WHERE id = ?1",
    )
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    Ok(evidence)
}

async fn subject_correct_totals(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Vec<(String, i64)>, AppError> {
    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT LOWER(subject), COALESCE(SUM(correct), 0) \
         FROM subject_progress WHERE user_id = ?1 GROUP BY LOWER(subject)",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows)
}

/// Evaluate every badge rule from server evidence and persist any newly
/// earned badges. Returns the badge ids earned by this call, in catalogue
/// order. Idempotent: safe to call on every submit and progress read.
pub async fn evaluate_achievements(
    connection: &mut SqliteConnection,
    user_id: i64,
    now: i64,
) -> Result<Vec<String>, AppError> {
    let sessions = session_evidence(connection, user_id).await?;
    let user = user_evidence(connection, user_id).await?;
    let subjects = subject_correct_totals(connection, user_id).await?;
    let subject_refs: Vec<(&str, i64)> = subjects
        .iter()
        .map(|(name, correct)| (name.as_str(), *correct))
        .collect();
    let earned = earned_badges(&sessions, &user, &subject_refs);

    let mut newly: Vec<String> = Vec::new();
    for badge_id in BADGE_IDS {
        if !earned.contains(badge_id) {
            continue;
        }
        let inserted = sqlx::query(
            "INSERT OR IGNORE INTO user_achievements (user_id, badge_id, earned_at) \
             VALUES (?1, ?2, ?3)",
        )
        .bind(user_id)
        .bind(badge_id)
        .bind(now)
        .execute(&mut *connection)
        .await?;
        if inserted.rows_affected() == 1 {
            newly.push((*badge_id).to_string());
        }
    }
    Ok(newly)
}

/// One earned trophy as exposed to clients.
#[derive(Clone, Debug, PartialEq)]
pub struct AchievementView {
    pub badge_id: String,
    pub earned_at: i64,
}

impl AchievementView {
    pub fn to_json(&self) -> Value {
        json!({
            "badge_id": self.badge_id,
            "earned_at": self.earned_at,
        })
    }
}

pub async fn earned_achievements(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Vec<AchievementView>, AppError> {
    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT badge_id, earned_at FROM user_achievements \
         WHERE user_id = ?1 ORDER BY earned_at ASC, badge_id ASC",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(badge_id, earned_at)| AchievementView {
            badge_id,
            earned_at,
        })
        .collect())
}

fn threshold_met(
    threshold: &SubjectRankThreshold,
    distinct_correct: i64,
    adjusted_accuracy: i64,
    mastered_topics: i64,
) -> bool {
    distinct_correct >= threshold.min_distinct_correct
        && adjusted_accuracy >= threshold.min_adjusted_accuracy_percent
        && mastered_topics >= threshold.min_mastered_topics
}

/// The next rank the learner is working toward, with the (pool-scaled)
/// requirements for it, so clients can explain small-pool targets.
#[derive(Clone, Debug, PartialEq)]
pub struct NextRankView {
    pub name: &'static str,
    pub min_distinct_seen: i64,
    pub min_distinct_correct: i64,
    pub min_adjusted_accuracy_percent: i64,
    pub min_mastered_topics: i64,
}

impl NextRankView {
    fn to_json(&self) -> Value {
        json!({
            "name": self.name,
            "min_distinct_seen": self.min_distinct_seen,
            "min_distinct_correct": self.min_distinct_correct,
            "min_adjusted_accuracy_percent": self.min_adjusted_accuracy_percent,
            "min_mastered_topics": self.min_mastered_topics,
        })
    }
}

/// Highest subject rank whose pool-scaled thresholds are all met, plus
/// the next rank to work toward (`None` at Master). Below the evidence
/// gate the rank is `None` and the next rank is Beginner, labelled with
/// the gate itself. Requirements scale to the playable pool (see
/// [`scaled_subject_rank_thresholds`]) so every rank stays attainable.
fn rank_and_next(
    distinct_seen: i64,
    distinct_correct: i64,
    adjusted_accuracy: i64,
    mastered_topics: i64,
    pool_size: i64,
    topics_in_pool: i64,
) -> (Option<&'static str>, Option<NextRankView>) {
    let (min_seen, min_correct) = rank_evidence_gates(pool_size);
    let thresholds = scaled_subject_rank_thresholds(pool_size, topics_in_pool);
    if distinct_seen < min_seen || distinct_correct < min_correct {
        return (
            None,
            Some(NextRankView {
                name: thresholds[0].name,
                min_distinct_seen: min_seen,
                min_distinct_correct: min_correct,
                min_adjusted_accuracy_percent: thresholds[0].min_adjusted_accuracy_percent,
                min_mastered_topics: thresholds[0].min_mastered_topics,
            }),
        );
    }
    let mut rank_index: Option<usize> = None;
    for (index, threshold) in thresholds.iter().enumerate() {
        if threshold_met(
            threshold,
            distinct_correct,
            adjusted_accuracy,
            mastered_topics,
        ) {
            rank_index = Some(index);
        }
    }
    let next = rank_index.and_then(|index| {
        thresholds.get(index + 1).map(|threshold| NextRankView {
            name: threshold.name,
            min_distinct_seen: min_seen,
            min_distinct_correct: threshold.min_distinct_correct,
            min_adjusted_accuracy_percent: threshold.min_adjusted_accuracy_percent,
            min_mastered_topics: threshold.min_mastered_topics,
        })
    });
    (
        rank_index.map(|index| thresholds[index].name),
        next,
    )
}

/// Highest subject rank whose evidence thresholds are all met, or `None`
/// below the evidence gate.
pub fn subject_rank(
    distinct_seen: i64,
    distinct_correct: i64,
    adjusted_accuracy: i64,
    mastered_topics: i64,
    pool_size: i64,
    topics_in_pool: i64,
) -> Option<&'static str> {
    rank_and_next(
        distinct_seen,
        distinct_correct,
        adjusted_accuracy,
        mastered_topics,
        pool_size,
        topics_in_pool,
    )
    .0
}

/// One class/subject rank row as exposed to clients. `pool_size` and
/// `topics_in_pool` describe the playable (reviewed, active) pool the
/// scaled thresholds were computed from, and `next_rank` explains the
/// next target — together they let clients explain small pools instead
/// of showing an eternally blank rank.
#[derive(Clone, Debug, PartialEq)]
pub struct SubjectRankView {
    pub class_level: String,
    pub subject: String,
    pub rank: Option<&'static str>,
    pub distinct_correct: i64,
    pub distinct_seen: i64,
    pub adjusted_accuracy_percent: i64,
    pub mastered_topics: i64,
    pub pool_size: i64,
    pub topics_in_pool: i64,
    pub next_rank: Option<NextRankView>,
}

impl SubjectRankView {
    pub fn to_json(&self) -> Value {
        json!({
            "class_level": self.class_level,
            "subject": self.subject,
            "rank": self.rank,
            "distinct_correct": self.distinct_correct,
            "distinct_seen": self.distinct_seen,
            "adjusted_accuracy_percent": self.adjusted_accuracy_percent,
            "mastered_topics": self.mastered_topics,
            "pool_size": self.pool_size,
            "topics_in_pool": self.topics_in_pool,
            "next_rank": self.next_rank.as_ref().map(|next| next.to_json()),
        })
    }
}

#[derive(sqlx::FromRow)]
struct SubjectRankRow {
    class_level: String,
    subject: String,
    answered: i64,
    correct: i64,
    distinct_correct: i64,
    distinct_seen: i64,
    mastered_topics: i64,
    pool_size: i64,
    topics_in_pool: i64,
}

/// Subject ranks for every class/subject the learner has evidence in.
/// Evidence is counted against the reviewed learner catalogue
/// (`learner_questions`): the same bank learners actually play, with the
/// reviewed class/subject labels progress is keyed by — not the raw
/// stored labels, which disagree for reclassified questions. Withdrawn
/// questions no longer count toward ranks.
pub async fn subject_ranks(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<Vec<SubjectRankView>, AppError> {
    let rows: Vec<SubjectRankRow> = sqlx::query_as(
        "SELECT sp.class_level AS class_level, sp.subject AS subject, \
                COALESCE(sp.questions_answered, 0) AS answered, \
                COALESCE(sp.correct, 0) AS correct, \
                (SELECT COUNT(*) FROM user_question_correct uqc \
                 JOIN learner_questions q ON q.id = uqc.question_id \
                 WHERE uqc.user_id = ?1 AND q.is_active = 1 \
                   AND q.class_level = sp.class_level \
                   AND q.subject = sp.subject) AS distinct_correct, \
                (SELECT COUNT(*) FROM user_question_seen uqs \
                 JOIN learner_questions q ON q.id = uqs.question_id \
                 WHERE uqs.user_id = ?1 AND q.is_active = 1 \
                   AND q.class_level = sp.class_level \
                   AND q.subject = sp.subject) AS distinct_seen, \
                (SELECT COUNT(*) FROM topic_progress tp \
                 WHERE tp.user_id = ?1 AND tp.class_level = sp.class_level \
                   AND tp.subject = sp.subject AND tp.mastered = 1) AS mastered_topics, \
                (SELECT COUNT(*) FROM learner_questions q \
                 WHERE q.is_active = 1 AND q.class_level = sp.class_level \
                   AND q.subject = sp.subject) AS pool_size, \
                (SELECT COUNT(DISTINCT q.topic) FROM learner_questions q \
                 WHERE q.is_active = 1 AND q.class_level = sp.class_level \
                   AND q.subject = sp.subject) AS topics_in_pool \
         FROM subject_progress sp WHERE sp.user_id = ?1 \
         ORDER BY sp.class_level ASC, sp.subject ASC",
    )
    .bind(user_id)
    .fetch_all(&mut *connection)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| {
            let adjusted = adjusted_accuracy_percent(row.correct, row.answered);
            let (rank, next_rank) = rank_and_next(
                row.distinct_seen,
                row.distinct_correct,
                adjusted,
                row.mastered_topics,
                row.pool_size,
                row.topics_in_pool,
            );
            SubjectRankView {
                rank,
                next_rank,
                class_level: row.class_level,
                subject: row.subject,
                distinct_correct: row.distinct_correct,
                distinct_seen: row.distinct_seen,
                adjusted_accuracy_percent: adjusted,
                mastered_topics: row.mastered_topics,
                pool_size: row.pool_size,
                topics_in_pool: row.topics_in_pool,
            }
        })
        .collect())
}

/// Personal records derived from comparable completed sessions (normal
/// packs only; best accuracy requires at least
/// [`RECORD_MIN_QUESTIONS`] questions so lengths are comparable).
/// `best_accuracy_percent` is `None` (JSON `null`) until the learner has
/// a qualifying round — a 0% would read as failure for a learner who
/// simply plays short quizzes; clients explain the minimum via
/// `comparable_min_questions`.
#[derive(Clone, Debug, PartialEq)]
pub struct PersonalRecords {
    pub sessions_completed: i64,
    pub best_score: i64,
    pub best_accuracy_percent: Option<f64>,
    pub perfect_runs: i64,
    pub longest_quiz_streak: i64,
    pub best_day_score: i64,
}

impl PersonalRecords {
    pub fn to_json(&self) -> Value {
        json!({
            "sessions_completed": self.sessions_completed,
            "best_score": self.best_score,
            "best_accuracy_percent": self.best_accuracy_percent.map(|value| round_to(value, 1)),
            "perfect_runs": self.perfect_runs,
            "longest_quiz_streak": self.longest_quiz_streak,
            "best_day_score": self.best_day_score,
            "comparable_min_questions": RECORD_MIN_QUESTIONS,
        })
    }
}

#[derive(sqlx::FromRow)]
struct RecordRow {
    sessions_completed: i64,
    best_score: i64,
    best_accuracy: Option<f64>,
    perfect_runs: i64,
    longest_quiz_streak: i64,
}

pub async fn personal_records(
    connection: &mut SqliteConnection,
    user_id: i64,
) -> Result<PersonalRecords, AppError> {
    let row = sqlx::query_as::<_, RecordRow>(
        "SELECT COUNT(*) AS sessions_completed, \
                COALESCE(MAX(score), 0) AS best_score, \
                MAX(CASE WHEN total >= 10 \
                    THEN CAST(correct AS REAL) / total END) AS best_accuracy, \
                COALESCE(SUM(CASE WHEN total >= 12 AND correct = total THEN 1 ELSE 0 END), 0) \
                    AS perfect_runs, \
                COALESCE(MAX(max_streak), 0) AS longest_quiz_streak \
         FROM quiz_sessions \
         WHERE user_id = ?1 AND status = 'completed' AND challenge_code IS NULL",
    )
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    // Best day groups by completion day (ended_at), not pack creation:
    // a quiz issued before midnight and finished after it belongs to
    // the day it was completed. Legacy rows without ended_at fall back
    // to created_at.
    let best_day_score: i64 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(day_score), 0) FROM ( \
             SELECT SUM(score) AS day_score FROM quiz_sessions \
             WHERE user_id = ?1 AND status = 'completed' AND challenge_code IS NULL \
             GROUP BY date(COALESCE(ended_at, created_at)))",
    )
    .bind(user_id)
    .fetch_one(&mut *connection)
    .await?;
    Ok(PersonalRecords {
        sessions_completed: row.sessions_completed,
        best_score: row.best_score,
        best_accuracy_percent: row.best_accuracy.map(|accuracy| accuracy * 100.0),
        perfect_runs: row.perfect_runs,
        longest_quiz_streak: row.longest_quiz_streak,
        best_day_score,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn evidence() -> (SessionEvidence, UserEvidence) {
        (
            SessionEvidence {
                sessions: 0,
                best_streak: 0,
                perfect_runs: 0,
                b4_sessions: 0,
                b9_sessions: 0,
                daily_sessions: 0,
                longest_break_secs: 0,
            },
            UserEvidence {
                lifetime_score: 0,
                total_questions: 0,
                total_correct: 0,
                current_streak: 0,
            },
        )
    }

    #[test]
    fn catalogue_matches_frontend_badge_ids() {
        assert_eq!(BADGE_IDS.len(), 32);
        assert_eq!(BADGE_IDS[0], "first_quiz");
        assert_eq!(BADGE_IDS[BADGE_IDS.len() - 1], "welcome_back");
        // Every subject badge in the catalogue has a rule, and vice versa.
        for (_, badge_id) in SUBJECT_BADGES {
            assert!(BADGE_IDS.contains(badge_id), "{badge_id}");
        }
    }

    #[test]
    fn welcome_back_requires_a_long_break() {
        let (mut sessions, user) = evidence();
        sessions.sessions = 2;
        assert!(!earned_badges(&sessions, &user, &[]).contains(&"welcome_back"));
        sessions.longest_break_secs = COMEBACK_BREAK_SECS - 1;
        assert!(!earned_badges(&sessions, &user, &[]).contains(&"welcome_back"));
        sessions.longest_break_secs = COMEBACK_BREAK_SECS;
        assert!(earned_badges(&sessions, &user, &[]).contains(&"welcome_back"));
    }

    #[test]
    fn longest_break_finds_the_widest_gap() {
        assert_eq!(longest_break_secs(&[]), 0);
        assert_eq!(longest_break_secs(&[10]), 0);
        assert_eq!(longest_break_secs(&[0, 100, 250, 300]), 150);
        assert_eq!(longest_break_secs(&[5, 5, 5]), 0);
    }

    #[test]
    fn rules_mirror_frontend_thresholds() {
        let (mut sessions, mut user) = evidence();
        assert!(earned_badges(&sessions, &user, &[]).is_empty());

        sessions.sessions = 1;
        sessions.best_streak = 5;
        sessions.perfect_runs = 1;
        sessions.b9_sessions = 1;
        sessions.daily_sessions = 1;
        user.lifetime_score = 1000;
        user.total_questions = 100;
        user.total_correct = 90;
        user.current_streak = 7;
        let earned = earned_badges(&sessions, &user, &[("mathematics", 20)]);
        for want in [
            "first_quiz",
            "streak_3",
            "streak_5",
            "perfect_12",
            "score_500",
            "score_1000",
            "subject_math",
            "accuracy_90",
            "class_b9",
            "day_streak_3",
            "day_streak_7",
            "daily_player",
            "level_5",
        ] {
            assert!(earned.contains(&want), "missing {want}: {earned:?}");
        }
        for unwanted in ["streak_8", "class_b4", "level_10", "subject_sci"] {
            assert!(!earned.contains(&unwanted), "unexpected {unwanted}");
        }
    }

    #[test]
    fn accuracy_rounding_matches_js_math_round() {
        assert_eq!(rounded_accuracy_percent(1, 1), 100);
        assert_eq!(rounded_accuracy_percent(89, 100), 89);
        assert_eq!(rounded_accuracy_percent(179, 200), 90);
        assert_eq!(rounded_accuracy_percent(0, 0), 0);
    }

    #[test]
    fn subject_rank_needs_evidence_then_thresholds() {
        // Large pool: scaled thresholds equal the base bars. Below the
        // gate: no rank even with perfect accuracy.
        assert_eq!(subject_rank(19, 19, 100, 10, 400, 20), None);
        assert_eq!(subject_rank(40, 9, 100, 10, 400, 20), None);
        // Gate met but Explorer accuracy unmet: Beginner only.
        assert_eq!(subject_rank(40, 35, 54, 5, 400, 20), Some("Beginner"));
        assert_eq!(subject_rank(40, 35, 55, 1, 400, 20), Some("Explorer"));
        assert_eq!(subject_rank(200, 160, 80, 7, 400, 20), Some("Expert"));
        assert_eq!(subject_rank(400, 320, 90, 12, 400, 20), Some("Master"));
    }

    #[test]
    fn subject_rank_scales_to_small_pools() {
        // A 12-question, 2-topic pool: the gate scales to the pool and
        // every rank below Master is reachable with strong play.
        assert_eq!(subject_rank(11, 10, 90, 2, 12, 2), None);
        assert_eq!(subject_rank(9, 12, 90, 2, 12, 2), None);
        assert_eq!(subject_rank(12, 8, 90, 2, 12, 2), None);
        assert_eq!(
            subject_rank(12, 10, 90, 2, 12, 2),
            Some("Expert"),
            "Master needs 11 distinct correct in a 12-question pool"
        );
        assert_eq!(subject_rank(12, 11, 90, 2, 12, 2), Some("Master"));
        let (rank, next) = rank_and_next(12, 10, 90, 2, 12, 2);
        assert_eq!(rank, Some("Expert"));
        let next = next.expect("next rank");
        assert_eq!(next.name, "Master");
        assert_eq!(next.min_distinct_seen, 12);
        assert_eq!(next.min_distinct_correct, 11);
    }
}
