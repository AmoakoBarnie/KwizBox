//! Stage 3 trophies, subject ranks and personal records: server-side
//! evaluation from verified evidence, lazy backfill on progress reads,
//! persistence in the database (never browser storage), and the
//! disabled-flag inert path.
//!
//! Run: cargo test --test achievements

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};

/// Answer keys of the seeded fixture questions (see quiz_fixtures).
fn correct_index(question_id: i64) -> i64 {
    match question_id {
        4 | 5 | 8 | 9 | 12 => 1,
        6 | 7 => 2,
        _ => 0,
    }
}

fn header(headers: &axum::http::HeaderMap, name: &str) -> String {
    headers
        .get(name)
        .unwrap_or_else(|| panic!("missing header {name}"))
        .to_str()
        .expect("header value")
        .to_string()
}

/// Play one ParityProbe pack to completion. Returns the submit body.
async fn play(env: &Env, token: &str, count: i64, all_correct: bool) -> Value {
    let (status, headers, pack) = env
        .pack(
            json!({
                "class_level": "B9", "subject": "Mathematics", "topic": "ParityProbe",
                "count": count, "exclude_ids": [],
            }),
            Some(token),
        )
        .await;
    assert_eq!(status, 200, "pack failed: {pack}");
    let attempt_id = header(&headers, "x-quiz-attempt-id");
    let question_ids: Vec<i64> = pack
        .as_array()
        .expect("pack array")
        .iter()
        .map(|question| question["id"].as_i64().expect("question id"))
        .collect();
    let answers: Vec<Value> = question_ids
        .iter()
        .map(|id| {
            let correct = correct_index(*id);
            let selected = if all_correct {
                correct
            } else {
                (correct + 1) % 4
            };
            json!({"question_id": id, "selected_index": selected, "seconds_taken": 5.0})
        })
        .collect();
    let request = json!({
        "attempt_id": attempt_id,
        "class_level": "B9",
        "subject": "Mathematics",
        "topic": "ParityProbe",
        "question_ids": question_ids,
        "answers": answers,
        "duration_seconds": 20,
    });
    let (status, _, body) = env.submit(request, Some(token)).await;
    assert_eq!(status, 200, "submit failed: {body}");
    body
}

#[allow(clippy::too_many_arguments)]
async fn insert_session(
    env: &Env,
    user_id: i64,
    class_level: &str,
    subject: &str,
    total: i64,
    correct: i64,
    score: i64,
    max_streak: i64,
    is_daily: bool,
    challenge_code: Option<&str>,
    created_at: &str,
) {
    sqlx::query(
        "INSERT INTO quiz_sessions \
         (user_id, class_level, subject, topic, total, correct, score, accuracy, \
          status, is_daily, max_streak, challenge_code, created_at) \
         VALUES (?1, ?2, ?3, 'Probe', ?4, ?5, ?6, ?7, 'completed', ?8, ?9, ?10, ?11)",
    )
    .bind(user_id)
    .bind(class_level)
    .bind(subject)
    .bind(total)
    .bind(correct)
    .bind(score)
    .bind(correct as f64 / total as f64)
    .bind(i64::from(is_daily))
    .bind(max_streak)
    .bind(challenge_code)
    .bind(created_at)
    .execute(&env.pool)
    .await
    .expect("insert session");
}

async fn progress_rewards(env: &Env, token: &str) -> Value {
    let (status, _, progress) = env.get("/quiz/progress", Some(token)).await;
    assert_eq!(status, 200, "progress failed: {progress}");
    progress["rewards"].clone()
}

fn badge_ids(rewards: &Value) -> Vec<String> {
    rewards["achievements"]
        .as_array()
        .expect("achievements array")
        .iter()
        .map(|badge| badge["badge_id"].as_str().expect("badge id").to_string())
        .collect()
}

fn new_badges(body: &Value) -> Vec<String> {
    body["rewards"]["new_badges"]
        .as_array()
        .expect("new_badges array")
        .iter()
        .map(|badge| badge.as_str().expect("badge id").to_string())
        .collect()
}

#[tokio::test]
async fn badges_awarded_on_submit_and_persist_in_progress() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("TrophyUser", "password123").await;

    let body = play(&env, &token, 3, true).await;
    let awarded = new_badges(&body);
    for want in ["first_quiz", "streak_3", "accuracy_90"] {
        assert!(
            awarded.iter().any(|id| id == want),
            "missing {want}: {awarded:?}"
        );
    }

    // Earned trophies persist server-side and show in progress.
    let rewards = progress_rewards(&env, &token).await;
    let earned = badge_ids(&rewards);
    for want in ["first_quiz", "streak_3"] {
        assert!(
            earned.iter().any(|id| id == want),
            "missing {want}: {earned:?}"
        );
    }
    let stored: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_achievements")
        .fetch_one(&env.pool)
        .await
        .expect("achievement rows");
    assert_eq!(stored as usize, earned.len());

    // A later submission does not re-award the same badges.
    let second = play(&env, &token, 3, true).await;
    let awarded_second = new_badges(&second);
    for badge in ["first_quiz", "streak_3", "accuracy_90"] {
        assert!(
            !awarded_second.iter().any(|id| id == badge),
            "re-awarded {badge}: {awarded_second:?}"
        );
    }
}

#[tokio::test]
async fn backfill_grants_trophies_from_existing_session_evidence() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("BackfillUser", "password123").await;
    let user_id = env.user_id("BackfillUser").await;

    insert_session(
        &env,
        user_id,
        "B9",
        "Mathematics",
        12,
        12,
        600,
        8,
        true,
        None,
        "2026-01-01 10:00:00",
    )
    .await;
    insert_session(
        &env,
        user_id,
        "B5",
        "Science",
        4,
        2,
        50,
        2,
        false,
        None,
        "2026-01-02 10:00:00",
    )
    .await;
    // A perfect B4 friend-challenge session must not count: challenges are
    // unofficial and never earn trophies.
    insert_session(
        &env,
        user_id,
        "B4",
        "Mathematics",
        12,
        12,
        600,
        12,
        false,
        Some("ABC123"),
        "2026-01-03 10:00:00",
    )
    .await;
    sqlx::query("UPDATE users SET lifetime_score = 1200 WHERE id = ?1")
        .bind(user_id)
        .execute(&env.pool)
        .await
        .expect("seed lifetime score");

    let rewards = progress_rewards(&env, &token).await;
    let earned = badge_ids(&rewards);
    for want in [
        "first_quiz",
        "perfect_12",
        "streak_8",
        "streak_5",
        "class_b9",
        "daily_player",
        "score_500",
        "score_1000",
        "level_5",
    ] {
        assert!(
            earned.iter().any(|id| id == want),
            "missing {want}: {earned:?}"
        );
    }
    for unwanted in ["class_b4", "level_10"] {
        assert!(
            !earned.iter().any(|id| id == unwanted),
            "unexpected {unwanted}: {earned:?}"
        );
    }
}

#[tokio::test]
async fn subject_accuracy_and_day_streak_badges_from_aggregates() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("AggregateUser", "password123").await;
    let user_id = env.user_id("AggregateUser").await;

    sqlx::query(
        "UPDATE users SET total_questions = 10, total_correct = 9, current_streak = 7 \
         WHERE id = ?1",
    )
    .bind(user_id)
    .execute(&env.pool)
    .await
    .expect("seed user aggregates");
    sqlx::query(
        "INSERT INTO subject_progress (user_id, class_level, subject, questions_answered, correct) \
         VALUES (?1, 'B9', 'Mathematics', 30, 20)",
    )
    .bind(user_id)
    .execute(&env.pool)
    .await
    .expect("seed subject progress");

    let rewards = progress_rewards(&env, &token).await;
    let earned = badge_ids(&rewards);
    for want in [
        "accuracy_90",
        "day_streak_3",
        "day_streak_7",
        "subject_math",
    ] {
        assert!(
            earned.iter().any(|id| id == want),
            "missing {want}: {earned:?}"
        );
    }
    for unwanted in ["day_streak_14", "subject_sci"] {
        assert!(
            !earned.iter().any(|id| id == unwanted),
            "unexpected {unwanted}: {earned:?}"
        );
    }
}

async fn seed_rank_questions(env: &Env) {
    // Forty extra B9 Mathematics questions (ids 300..340, answer_index 0).
    for id in 300..340i64 {
        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, 'B9', 'Mathematics', 'RankProbe', NULL, 'Number', 'Easy', ?2, \
              'a', 'b', 'c', 'd', 0, 'Rank probe.', 'mcq', NULL, 1, 0, 0)",
        )
        .bind(id)
        .bind(format!("Rank probe {id}"))
        .execute(&env.pool)
        .await
        .expect("insert rank probe question");
    }
}

#[tokio::test]
async fn subject_ranks_respect_evidence_gate_and_thresholds() {
    let env = Env::with_rewards_enabled(true).await;
    seed_rank_questions(&env).await;
    let token = env.register("RankUser", "password123").await;
    let user_id = env.user_id("RankUser").await;

    // Mathematics evidence: 100 answered / 80 correct (adjusted accuracy
    // 75), 40 distinct seen, 35 distinct correct, 3 mastered topics.
    sqlx::query(
        "INSERT INTO subject_progress (user_id, class_level, subject, questions_answered, correct) \
         VALUES (?1, 'B9', 'Mathematics', 100, 80), (?1, 'B9', 'Science', 12, 4)",
    )
    .bind(user_id)
    .execute(&env.pool)
    .await
    .expect("seed subject progress");
    for id in 300..340i64 {
        sqlx::query(
            "INSERT INTO user_question_seen (user_id, question_id, seen_at) \
             VALUES (?1, ?2, '2026-01-01 09:00:00')",
        )
        .bind(user_id)
        .bind(id)
        .execute(&env.pool)
        .await
        .expect("seed seen row");
        if id < 335 {
            sqlx::query(
                "INSERT INTO user_question_correct \
                 (user_id, question_id, subject, first_correct_at, last_correct_at, times_correct) \
                 VALUES (?1, ?2, 'Mathematics', 1767225600, 1767225600, 1)",
            )
            .bind(user_id)
            .bind(id)
            .execute(&env.pool)
            .await
            .expect("seed correct row");
        }
    }
    for topic in ["Algebra", "Geometry", "Fractions"] {
        sqlx::query(
            "INSERT INTO topic_progress \
             (user_id, class_level, subject, topic, questions_answered, correct, mastery_score, mastered) \
             VALUES (?1, 'B9', 'Mathematics', ?2, 10, 9, 0.9, 1)",
        )
        .bind(user_id)
        .bind(topic)
        .execute(&env.pool)
        .await
        .expect("seed mastered topic");
    }
    // Science: seen only the three fixture questions -> below the gate.
    for id in [10, 11, 12] {
        sqlx::query(
            "INSERT INTO user_question_seen (user_id, question_id, seen_at) \
             VALUES (?1, ?2, '2026-01-01 09:00:00')",
        )
        .bind(user_id)
        .bind(id)
        .execute(&env.pool)
        .await
        .expect("seed science seen row");
    }

    let rewards = progress_rewards(&env, &token).await;
    let ranks = rewards["subject_ranks"]
        .as_array()
        .expect("subject_ranks array");
    let math = ranks
        .iter()
        .find(|rank| rank["subject"] == "Mathematics")
        .unwrap_or_else(|| panic!("Mathematics rank missing: {ranks:?}"));
    assert_eq!(math["distinct_seen"], 40, "{math}");
    assert_eq!(math["distinct_correct"], 35, "{math}");
    assert_eq!(math["adjusted_accuracy_percent"], 75, "{math}");
    assert_eq!(math["mastered_topics"], 3, "{math}");
    // Review 05/06: thresholds scale to the playable reviewed pool
    // (40 seeded + 6 fixture B9 Mathematics questions, 3 topics), so
    // this evidence reaches Expert; Master is next at 42 distinct
    // correct (90% of 46), explained via next_rank.
    assert_eq!(math["pool_size"], 46, "{math}");
    assert_eq!(math["topics_in_pool"], 3, "{math}");
    assert_eq!(math["rank"], "Expert", "{math}");
    assert_eq!(math["next_rank"]["name"], "Master", "{math}");
    assert_eq!(math["next_rank"]["min_distinct_seen"], 20, "{math}");
    assert_eq!(math["next_rank"]["min_distinct_correct"], 42, "{math}");
    assert_eq!(
        math["next_rank"]["min_adjusted_accuracy_percent"], 85,
        "{math}"
    );
    assert_eq!(math["next_rank"]["min_mastered_topics"], 3, "{math}");

    let science = ranks
        .iter()
        .find(|rank| rank["subject"] == "Science")
        .unwrap_or_else(|| panic!("Science rank missing: {ranks:?}"));
    assert!(science["rank"].is_null(), "gate must hide rank: {science}");
    // The 3-question Science pool scales the gate to the pool itself,
    // and next_rank explains what Beginner needs there.
    assert_eq!(science["pool_size"], 3, "{science}");
    assert_eq!(science["next_rank"]["name"], "Beginner", "{science}");
    assert_eq!(science["next_rank"]["min_distinct_seen"], 3, "{science}");
    assert_eq!(science["next_rank"]["min_distinct_correct"], 3, "{science}");
}

#[tokio::test]
async fn personal_records_come_from_comparable_completed_sessions() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("RecordUser", "password123").await;
    let user_id = env.user_id("RecordUser").await;

    insert_session(
        &env,
        user_id,
        "B9",
        "Mathematics",
        12,
        12,
        500,
        5,
        false,
        None,
        "2026-01-01 09:00:00",
    )
    .await;
    insert_session(
        &env,
        user_id,
        "B9",
        "Mathematics",
        20,
        10,
        300,
        2,
        false,
        None,
        "2026-01-01 15:00:00",
    )
    .await;
    insert_session(
        &env,
        user_id,
        "B9",
        "Science",
        5,
        5,
        999,
        5,
        false,
        None,
        "2026-01-02 09:00:00",
    )
    .await;
    insert_session(
        &env,
        user_id,
        "B9",
        "Science",
        12,
        6,
        100,
        1,
        false,
        None,
        "2026-01-02 12:00:00",
    )
    .await;
    // Friend-challenge records are not comparable and must be ignored.
    insert_session(
        &env,
        user_id,
        "B9",
        "Mathematics",
        12,
        12,
        10000,
        12,
        false,
        Some("XYZ789"),
        "2026-01-02 18:00:00",
    )
    .await;

    let rewards = progress_rewards(&env, &token).await;
    let records = &rewards["personal_records"];
    assert_eq!(records["sessions_completed"], 4, "{records}");
    assert_eq!(records["best_score"], 999, "{records}");
    assert_eq!(records["best_accuracy_percent"], 100.0, "{records}");
    assert_eq!(records["perfect_runs"], 1, "{records}");
    assert_eq!(records["longest_quiz_streak"], 5, "{records}");
    assert_eq!(records["best_day_score"], 1099, "{records}");
}

/// Review 08: best day groups by completion day (ended_at), not pack
/// creation, and best accuracy stays null until a qualifying
/// (>= comparable_min_questions) round exists — never a misleading 0%.
#[tokio::test]
async fn best_day_uses_completion_day_and_accuracy_stays_empty_until_qualifying() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("RecordCrossingUser", "password123").await;
    let user_id = env.user_id("RecordCrossingUser").await;

    // Only short rounds so far: no qualifying round for best accuracy.
    insert_session(
        &env,
        user_id,
        "B9",
        "Mathematics",
        5,
        5,
        100,
        5,
        false,
        None,
        "2026-03-01 10:00:00",
    )
    .await;
    let rewards = progress_rewards(&env, &token).await;
    let records = &rewards["personal_records"];
    assert!(
        records["best_accuracy_percent"].is_null(),
        "no qualifying round yet, accuracy must be empty: {records}"
    );
    assert_eq!(records["comparable_min_questions"], 10, "{records}");

    // A 60-point quiz issued before midnight but completed after it,
    // plus a 70-point quiz completed the same (next) day. Completion-day
    // grouping gives best day 130; creation-day grouping would split
    // them (160 on Mar 1 incl. the short round, 70 on Mar 2).
    for (score, created_at, ended_at) in [
        (60, "2026-03-01 23:50:00", "2026-03-02 00:10:00"),
        (70, "2026-03-02 09:00:00", "2026-03-02 09:30:00"),
    ] {
        sqlx::query(
            "INSERT INTO quiz_sessions \
             (user_id, class_level, subject, topic, total, correct, score, accuracy, \
              status, is_daily, max_streak, challenge_code, created_at, ended_at) \
             VALUES (?1, 'B9', 'Mathematics', 'Probe', 12, 12, ?2, 1.0, \
              'completed', 0, 12, NULL, ?3, ?4)",
        )
        .bind(user_id)
        .bind(score)
        .bind(created_at)
        .bind(ended_at)
        .execute(&env.pool)
        .await
        .expect("seed crossing session");
    }

    let rewards = progress_rewards(&env, &token).await;
    let records = &rewards["personal_records"];
    assert_eq!(records["best_day_score"], 130, "{records}");
    assert_eq!(records["best_accuracy_percent"], 100.0, "{records}");
}

#[tokio::test]
async fn disabled_flag_keeps_achievements_inert() {
    let env = Env::new().await;
    let token = env.register("PlainTrophyUser", "password123").await;

    let body = play(&env, &token, 2, true).await;
    assert!(body.get("rewards").is_none(), "{body}");
    let stored: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_achievements")
        .fetch_one(&env.pool)
        .await
        .expect("achievement rows");
    assert_eq!(stored, 0);

    let (status, _, progress) = env.get("/quiz/progress", Some(&token)).await;
    assert_eq!(status, 200, "{progress}");
    assert!(progress.get("rewards").is_none(), "{progress}");
}
