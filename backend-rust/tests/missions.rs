//! Stage 2 daily/weekly missions: lazy generation from actual pool sizes,
//! distinct-question progress that cannot be farmed by repeating a quiz,
//! verified revision of missed questions, once-per-period ledger payout,
//! and the disabled-flag inert path.
//!
//! In-round (ungraded) retries never reach mission evaluation: only a
//! verified server-side submit calls `record_submit`, so a client-side
//! re-answer inside a round cannot create or resolve missed state.
//!
//! Run: cargo test --test missions

#[path = "common/parity_harness.rs"]
mod parity_harness;

use axum::http::StatusCode;
use parity_harness::Env;
use serde_json::{json, Value};

/// Answer keys of the seeded fixture questions (see quiz_fixtures).
/// MissionProbe questions seeded below all use answer_index 0.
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

/// Twelve extra B9 Mathematics questions (ids 100..112, answer_index 0)
/// under the MissionProbe topic, so packs can be forced to exact sets.
async fn seed_mission_probe(env: &Env) {
    for id in 100..112i64 {
        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, 'B9', 'Mathematics', 'MissionProbe', NULL, 'Number', 'Easy', ?2, \
              'a', 'b', 'c', 'd', 0, 'Mission probe.', 'mcq', NULL, 1, 0, 0)",
        )
        .bind(id)
        .bind(format!("Mission probe {id}"))
        .execute(&env.pool)
        .await
        .expect("insert mission probe question");
    }
}

/// Play one MissionProbe pack to completion. Returns (question_ids, body).
async fn play_probe(
    env: &Env,
    token: &str,
    count: i64,
    exclude_ids: &[i64],
    all_correct: bool,
) -> (Vec<i64>, Value) {
    let (status, headers, pack) = env
        .pack(
            json!({
                "class_level": "B9", "subject": "Mathematics", "topic": "MissionProbe",
                "count": count, "exclude_ids": exclude_ids,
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
    assert_eq!(question_ids.len() as i64, count, "pack not full: {pack}");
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
        "topic": "MissionProbe",
        "question_ids": question_ids,
        "answers": answers,
        "duration_seconds": 20,
    });
    let (status, _, body) = env.submit(request, Some(token)).await;
    assert_eq!(status, 200, "submit failed: {body}");
    (question_ids, body)
}

async fn missions(env: &Env, token: &str) -> Vec<Value> {
    let (status, _, body) = env.get("/rewards/missions", Some(token)).await;
    assert_eq!(status, 200, "missions failed: {body}");
    body["missions"].as_array().expect("missions array").clone()
}

fn mission<'a>(missions: &'a [Value], period_kind: &str, kind: &str) -> &'a Value {
    missions
        .iter()
        .find(|m| m["period_kind"] == period_kind && m["mission_kind"] == kind)
        .unwrap_or_else(|| panic!("mission {period_kind}/{kind} missing: {missions:?}"))
}

async fn ledger_rows(env: &Env, kind: &str) -> Vec<(String, i64)> {
    sqlx::query_as("SELECT event_key, amount FROM reward_transactions WHERE kind = ?1 ORDER BY id")
        .bind(kind)
        .fetch_all(&env.pool)
        .await
        .expect("ledger rows")
}

#[tokio::test]
async fn daily_distinct_mission_pays_once_and_cannot_be_farmed_by_repeats() {
    let env = Env::with_rewards_enabled(true).await;
    seed_mission_probe(&env).await;
    let token = env.register("MissionUser", "password123").await;

    // Lazy generation: pool is 9 fixture + 12 seeded B9 questions, so the
    // daily target is the full 8 and the weekly distinct target is the
    // whole 21-question pool (attainable, never above the pool).
    let initial = missions(&env, &token).await;
    let daily = mission(&initial, "daily", "distinct_answered");
    assert_eq!(daily["target"], 8, "{daily}");
    assert_eq!(daily["reward_coins"], 5, "{daily}");
    assert_eq!(daily["status"], "active", "{daily}");
    let weekly_distinct = mission(&initial, "weekly", "distinct_answered");
    assert_eq!(weekly_distinct["target"], 21, "{weekly_distinct}");
    assert_eq!(weekly_distinct["reward_coins"], 20, "{weekly_distinct}");
    let weekly_active = mission(&initial, "weekly", "active_days");
    assert_eq!(weekly_active["target"], 3, "{weekly_active}");

    // First pack of four distinct correct answers: progress 4, no payout.
    let (first_ids, first_body) = play_probe(&env, &token, 4, &[], true).await;
    assert_eq!(first_body["rewards"]["mission_coins"], 0, "{first_body}");

    // Repeating the exact same four questions earns no mission progress:
    // distinct counting is deduplicated per mission and period.
    let others: Vec<i64> = (100..112).filter(|id| !first_ids.contains(id)).collect();
    let (_, repeat_body) = play_probe(&env, &token, 4, &others, true).await;
    assert_eq!(repeat_body["rewards"]["mission_coins"], 0, "{repeat_body}");
    let after_repeat = missions(&env, &token).await;
    assert_eq!(
        mission(&after_repeat, "daily", "distinct_answered")["progress"],
        4,
        "{after_repeat:?}"
    );

    // Four new distinct questions complete the daily mission exactly once:
    // +5 mission coins on top of the 4 first-correct coins.
    let (second_ids, second_body) = play_probe(&env, &token, 4, &first_ids, true).await;
    assert_eq!(second_body["rewards"]["coins_earned"], 4, "{second_body}");
    assert_eq!(second_body["rewards"]["mission_coins"], 5, "{second_body}");
    assert_eq!(
        second_body["rewards"]["total_coins_earned"], 9,
        "{second_body}"
    );
    assert_eq!(second_body["rewards"]["balance"], 13, "{second_body}");
    let completed_ids = second_body["rewards"]["completed_mission_ids"]
        .as_array()
        .expect("completed ids");
    assert_eq!(completed_ids.len(), 1, "{second_body}");
    assert_eq!(completed_ids[0], daily["id"], "{second_body}");

    // Further distinct questions today pay no second daily reward. Once
    // Mathematics evidence passes 10 answers the weakest-subject mission
    // is generated and completes during this pack instead; that is a
    // different mission and must not re-pay the daily one.
    let mut played = first_ids.clone();
    played.extend(second_ids.iter().copied());
    let (_, third_body) = play_probe(&env, &token, 4, &played, true).await;
    let third_completed = third_body["rewards"]["completed_mission_ids"]
        .as_array()
        .expect("completed ids");
    assert!(
        !third_completed.iter().any(|id| id == &daily["id"]),
        "{third_body}"
    );
    // First-correct coins are capped at 10/day: 8 + 2 here, plus the
    // 5-coin subject mission, taking the balance from 13 to 20.
    assert_eq!(third_body["rewards"]["coins_earned"], 2, "{third_body}");
    assert_eq!(third_body["rewards"]["balance"], 20, "{third_body}");

    let daily_event_key = format!("mission_complete:{}", daily["id"].as_i64().unwrap());
    let daily_payouts: Vec<(String, i64)> = ledger_rows(&env, "mission_complete")
        .await
        .into_iter()
        .filter(|(key, _)| key == &daily_event_key)
        .collect();
    assert_eq!(daily_payouts.len(), 1, "{daily_payouts:?}");
    assert_eq!(daily_payouts[0].1, 5);

    let final_missions = missions(&env, &token).await;
    let done = mission(&final_missions, "daily", "distinct_answered");
    assert_eq!(done["status"], "completed", "{done}");
    assert_eq!(done["progress"], 8, "{done}");
    assert_eq!(
        mission(&final_missions, "weekly", "active_days")["progress"],
        1,
        "{final_missions:?}"
    );
}

#[tokio::test]
async fn revise_missed_mission_requires_verified_new_correct_answers() {
    let env = Env::with_rewards_enabled(true).await;
    seed_mission_probe(&env).await;
    let token = env.register("ReviseUser", "password123").await;

    // Three verified wrong answers create missed-question state.
    let (missed_ids, wrong_body) = play_probe(&env, &token, 3, &[], false).await;
    assert_eq!(wrong_body["rewards"]["mission_coins"], 0, "{wrong_body}");
    let missed_rows: Vec<(i64, i64, Option<i64>)> = sqlx::query_as(
        "SELECT question_id, times_missed, resolved_at FROM user_question_missed ORDER BY question_id",
    )
    .fetch_all(&env.pool)
    .await
    .expect("missed rows");
    assert_eq!(missed_rows.len(), 3);
    assert!(missed_rows
        .iter()
        .all(|(_, times, resolved)| *times == 1 && resolved.is_none()));

    // The revision mission now exists, sized by the unresolved evidence.
    let generated = missions(&env, &token).await;
    let revise = mission(&generated, "daily", "revise_missed");
    assert_eq!(revise["target"], 3, "{revise}");
    assert_eq!(revise["progress"], 0, "{revise}");

    // Answering the same questions wrong again does not progress revision.
    let others: Vec<i64> = (100..112).filter(|id| !missed_ids.contains(id)).collect();
    let (_, wrong_again) = play_probe(&env, &token, 3, &others, false).await;
    assert_eq!(wrong_again["rewards"]["mission_coins"], 0, "{wrong_again}");
    let after_wrong = missions(&env, &token).await;
    assert_eq!(
        mission(&after_wrong, "daily", "revise_missed")["progress"],
        0
    );

    // Answering them correctly in a new verified submission resolves the
    // missed state and completes the mission exactly once.
    let (_, fixed_body) = play_probe(&env, &token, 3, &others, true).await;
    assert_eq!(fixed_body["rewards"]["mission_coins"], 5, "{fixed_body}");
    let resolved: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM user_question_missed WHERE resolved_at IS NOT NULL",
    )
    .fetch_one(&env.pool)
    .await
    .expect("resolved count");
    assert_eq!(resolved, 3);
    let unresolved: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM user_question_missed WHERE resolved_at IS NULL")
            .fetch_one(&env.pool)
            .await
            .expect("unresolved count");
    assert_eq!(unresolved, 0);

    // A second correct pass over already-resolved questions cannot re-pay.
    let (_, again_body) = play_probe(&env, &token, 3, &others, true).await;
    assert_eq!(again_body["rewards"]["mission_coins"], 0, "{again_body}");
    let payouts = ledger_rows(&env, "mission_complete").await;
    assert_eq!(payouts.len(), 1, "{payouts:?}");
    assert_eq!(payouts[0].1, 5);
}

#[tokio::test]
async fn subject_mission_targets_weakest_evidenced_subject() {
    let env = Env::with_rewards_enabled(true).await;
    seed_mission_probe(&env).await;
    let token = env.register("SubjectUser", "password123").await;
    let user_id = env.user_id("SubjectUser").await;

    // Seed server-side evidence: Mathematics is weak (5/20), Science strong.
    for (subject, answered, correct) in [("Mathematics", 20, 5), ("Science", 20, 18)] {
        sqlx::query(
            "INSERT INTO subject_progress (user_id, class_level, subject, questions_answered, correct) \
             VALUES (?1, 'B9', ?2, ?3, ?4)",
        )
        .bind(user_id)
        .bind(subject)
        .bind(answered)
        .bind(correct)
        .execute(&env.pool)
        .await
        .expect("seed subject progress");
    }

    let generated = missions(&env, &token).await;
    let subject_mission = mission(&generated, "daily", "subject_correct");
    assert_eq!(
        subject_mission["subject"], "Mathematics",
        "{subject_mission}"
    );
    assert_eq!(subject_mission["target"], 5, "{subject_mission}");

    // Five distinct correct Mathematics answers complete it.
    let (_, body) = play_probe(&env, &token, 5, &[], true).await;
    assert_eq!(body["rewards"]["mission_coins"], 5, "{body}");
    let after = missions(&env, &token).await;
    assert_eq!(
        mission(&after, "daily", "subject_correct")["status"],
        "completed"
    );
}

#[tokio::test]
async fn small_pool_targets_stay_attainable() {
    let env = Env::with_rewards_enabled(true).await;
    // Shrink the active B9 pool to five questions: the daily distinct
    // target must clamp to the pool instead of demanding eight.
    sqlx::query("UPDATE questions SET is_active = 0 WHERE id NOT IN (4, 5, 6, 7, 9)")
        .execute(&env.pool)
        .await
        .expect("shrink pool");
    let token = env.register("SmallPoolUser", "password123").await;

    let generated = missions(&env, &token).await;
    assert_eq!(
        mission(&generated, "daily", "distinct_answered")["target"],
        5
    );
    assert_eq!(
        mission(&generated, "weekly", "distinct_answered")["target"],
        5
    );
}

#[tokio::test]
async fn disabled_flag_keeps_missions_inert() {
    let env = Env::new().await;
    seed_mission_probe(&env).await;
    let token = env.register("PlainMissionUser", "password123").await;

    let (_, body) = play_probe(&env, &token, 3, &[], true).await;
    assert!(body.get("rewards").is_none(), "{body}");

    let (status, _, _) = env.get("/rewards/missions", Some(&token)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let mission_rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_missions")
        .fetch_one(&env.pool)
        .await
        .expect("mission rows");
    assert_eq!(mission_rows, 0);
    let missed_rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_question_missed")
        .fetch_one(&env.pool)
        .await
        .expect("missed rows");
    assert_eq!(missed_rows, 0);
    let progress_rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM mission_question_progress")
        .fetch_one(&env.pool)
        .await
        .expect("mission progress rows");
    assert_eq!(progress_rows, 0);
    let active_rows: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_active_days")
        .fetch_one(&env.pool)
        .await
        .expect("active day rows");
    assert_eq!(active_rows, 0);

    let (status, _, progress) = env.get("/quiz/progress", Some(&token)).await;
    assert_eq!(status, 200, "{progress}");
    assert!(progress.get("rewards").is_none(), "{progress}");
}

#[tokio::test]
async fn missions_use_only_playable_questions_from_the_learners_class() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("ClassMissionUser", "password123").await;
    let user_id = env.user_id("ClassMissionUser").await;
    sqlx::query("UPDATE questions SET is_active = 0 WHERE id NOT IN (4, 5)")
        .execute(&env.pool)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO subject_progress (user_id, class_level, subject, questions_answered, correct)
        VALUES (?1, 'B8', 'Science', 20, 0), (?1, 'B9', 'Mathematics', 20, 3)",
    )
    .bind(user_id)
    .execute(&env.pool)
    .await
    .unwrap();
    sqlx::query("INSERT INTO user_question_missed (user_id, question_id, subject, first_missed_at, last_missed_at, times_missed)
        VALUES (?1, 6, 'Mathematics', 1, 1, 1)")
        .bind(user_id).execute(&env.pool).await.unwrap();
    let generated = missions(&env, &token).await;
    let target = mission(&generated, "daily", "subject_correct");
    assert_eq!(target["subject"], "Mathematics");
    assert_eq!(target["target"], 2);
    assert!(!generated
        .iter()
        .any(|m| m["mission_kind"] == "revise_missed"));
}
