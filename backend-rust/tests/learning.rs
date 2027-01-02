//! Private learning history on both HTTP prefixes, using disposable quiz records.
#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};

const LEARNING: &str = "/quiz/learning?class_level=B9";

async fn learning(env: &Env, token: &str) -> Value {
    let (status, headers, body) = env.get(LEARNING, Some(token)).await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(headers["cache-control"], "private, no-store");
    body
}

// OtherProbe contains a single fixture, question 8 with correct option 1.
async fn issue(env: &Env, token: &str, daily: bool, selected: i64) -> Value {
    let mut body = json!({
        "class_level":"B9", "subject":"Mathematics", "topic":"OtherProbe",
        "daily":daily, "practice_catalogue":!daily,
    });
    let (status, headers, pack) = env.pack(body.clone(), Some(token)).await;
    assert_eq!(status, 200, "{pack}");
    assert_eq!(pack[0]["id"], 8);
    body["attempt_id"] = json!(headers["x-quiz-attempt-id"].to_str().unwrap());
    body["question_ids"] = json!([8]);
    body["answers"] = json!([{"question_id":8, "selected_index":selected}]);
    body
}

async fn play(env: &Env, token: &str, daily: bool, selected: i64) {
    let payload = issue(env, token, daily, selected).await;
    let (status, _, body) = env.submit(payload, Some(token)).await;
    assert_eq!(status, 200, "{body}");
}

#[tokio::test]
async fn only_completed_answers_of_this_learner_and_class_are_visible() {
    let env = Env::new().await;
    let token = env.guest("learner").await;
    let id = env.user_id("learner").await;
    let other = env.guest("classmate").await;
    assert_eq!(env.get(LEARNING, None).await.0, 401);
    assert_eq!(
        env.get("/quiz/learning?class_level=S4", Some(&token))
            .await
            .0,
        400
    );

    let payload = issue(&env, &token, false, 0).await;
    let check = json!({"question_id":8, "selected_index":0, "attempt_id":payload["attempt_id"]});
    assert_eq!(env.check(check, Some(&token)).await.0, 200);
    let initial = learning(&env, &token).await;
    assert_eq!(initial["mistakes"], json!([]));
    assert_eq!(initial["activity"], json!([]));
    assert!(!initial.to_string().contains("correct_index"));
    assert_eq!(env.submit(payload, Some(&token)).await.0, 200);

    let before = env.snapshot_user(id).await;
    let report = learning(&env, &token).await;
    let (status, _, alias) = env.get(&format!("/api{LEARNING}"), Some(&token)).await;
    assert_eq!(status, 200);
    assert_eq!(report, alias);
    assert_eq!(before, env.snapshot_user(id).await);
    let miss = &report["mistakes"][0];
    assert_eq!(miss["question"]["id"], 8);
    assert_eq!(miss["selected_index"], 0);
    assert_eq!(miss["correct_index"], 1);
    assert_eq!(miss["explanation"], "Ten minus four is six.");
    assert!(!report.to_string().contains("attempt_id"));

    let stranger = learning(&env, &other).await;
    let (status, _, different_class) = env.get("/quiz/learning?class_level=S1", Some(&token)).await;
    assert_eq!(status, 200);
    for data in [stranger, different_class] {
        for field in ["subjects", "mistakes", "activity"] {
            assert_eq!(data[field], json!([]));
        }
        assert!(data["topics"]
            .as_array()
            .unwrap()
            .iter()
            .all(|t| t["questions_answered"] == 0));
    }
}

#[tokio::test]
async fn latest_grade_supersedes_a_mistake_and_only_live_matching_content_returns() {
    let env = Env::new().await;
    let token = env.guest("revision").await;
    play(&env, &token, false, 0).await;
    play(&env, &token, false, 2).await;
    let report = learning(&env, &token).await;
    assert_eq!(report["mistakes"].as_array().unwrap().len(), 1);
    assert_eq!(report["mistakes"][0]["selected_index"], 2);
    play(&env, &token, false, 1).await;
    assert_eq!(learning(&env, &token).await["mistakes"], json!([]));

    play(&env, &token, false, 0).await;
    for change in [
        "UPDATE questions SET is_active = 0 WHERE id = 8",
        "UPDATE questions SET is_active = 1, answer_index = 2 WHERE id = 8",
        "UPDATE questions SET answer_index = 1, question = 'Changed stem' WHERE id = 8",
    ] {
        sqlx::query(change).execute(&env.pool).await.unwrap();
        assert_eq!(learning(&env, &token).await["mistakes"], json!([]));
    }
}

#[tokio::test]
async fn two_tabs_completed_in_reverse_order_use_the_precise_finish_time() {
    let env = Env::new().await;
    let token = env.guest("two tabs").await;
    let first = issue(&env, &token, false, 1).await;
    let second = issue(&env, &token, false, 0).await;
    let (status, _, result) = env.submit(second, Some(&token)).await;
    assert_eq!(status, 200);
    assert_eq!(env.submit(first, Some(&token)).await.0, 200);
    // Force both completions into the same second, even on a slow CI host.
    sqlx::query("UPDATE quiz_attempts SET completed_at = unixepoch('now')")
        .execute(&env.pool)
        .await
        .unwrap();
    sqlx::query(
        "UPDATE quiz_sessions SET ended_at = \
         datetime((SELECT completed_at FROM quiz_attempts WHERE session_id = quiz_sessions.id), 'unixepoch') \
         || CASE WHEN id = ?1 THEN '.100000' ELSE '.900000' END"
    ).bind(result["session_id"].as_i64().unwrap()).execute(&env.pool).await.unwrap();
    assert_eq!(learning(&env, &token).await["mistakes"], json!([]));
}

#[tokio::test]
async fn remap_daily_marks_to_current_practice_labels_once_without_rewriting_history() {
    let env = Env::new().await;
    let token = env.guest("daily").await;
    play(&env, &token, true, 1).await;
    let first = learning(&env, &token).await;
    play(&env, &token, true, 0).await;
    assert_eq!(learning(&env, &token).await, first);
    // A second credited Daily mark from another UTC selection day, also
    // finished today. Keep both marks to exercise historical topic remapping.
    sqlx::query("UPDATE quiz_attempts SET created_at = created_at - 86400")
        .execute(&env.pool)
        .await
        .unwrap();
    play(&env, &token, true, 0).await;
    // Simulate a practice catalogue that moves #8 into a topic with older
    // progress, while keeping the old topic playable through another item.
    sqlx::query(
        "UPDATE questions SET topic = CASE id WHEN 8 THEN 'ParityProbe' ELSE 'OtherProbe' END \
         WHERE id IN (8,9)",
    )
    .execute(&env.pool)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO topic_progress (user_id, class_level, subject, topic, questions_answered, correct) \
         VALUES (?1, 'B9', 'Mathematics', 'ParityProbe', 8, 7)"
    )
    .bind(env.user_id("daily").await)
    .execute(&env.pool)
    .await
    .unwrap();
    let report = learning(&env, &token).await;
    let topics = report["topics"].as_array().unwrap();
    let old = topics.iter().find(|t| t["topic"] == "OtherProbe").unwrap();
    let new = topics.iter().find(|t| t["topic"] == "ParityProbe").unwrap();
    assert_eq!(old["questions_answered"], 0);
    assert_eq!(new["questions_answered"], 10);
    assert_eq!(new["correct"], 8);
    assert_eq!(new["mastered"], true);
    assert_eq!(new["mastery_score"], 0.8);
    assert_eq!(new["today"], 2);
    assert_eq!(new["today_correct"], 1);
    assert_eq!(report["mistakes"][0]["question"]["topic"], "ParityProbe");
    let original: i64 = sqlx::query_scalar(
        "SELECT questions_answered FROM topic_progress WHERE topic='OtherProbe'",
    )
    .fetch_one(&env.pool)
    .await
    .unwrap();
    assert_eq!(original, 2);
}

#[tokio::test]
async fn activity_returns_two_utc_weeks_of_answer_counts_by_completion_date() {
    let env = Env::new().await;
    let token = env.guest("report").await;
    let id = env.user_id("report").await;
    // Vary round sizes. A duel has only a creation date. A normal quiz may
    // start on a different day. Neither a future nor an older round counts.
    for (offset, total, correct, duel) in [
        (-14, 4, 3, false),
        (-13, 3, 1, false),
        (0, 1, 0, false),
        (0, 12, 9, true),
        (1, 5, 3, false),
    ] {
        sqlx::query(
            "INSERT INTO quiz_sessions (user_id, class_level, subject, total, correct, score, \
             accuracy, status, created_at, ended_at, challenge_code) \
             VALUES (?1, 'B9', 'Mathematics', ?2, ?3, 0, 0, 'completed', \
                CASE WHEN ?4 THEN date('now') ELSE date('now', ?5, '-1 day') END, \
                CASE WHEN ?4 THEN NULL ELSE date('now', ?5) END, \
                CASE WHEN ?4 THEN 'ABCDEF' ELSE NULL END)",
        )
        .bind(id)
        .bind(total)
        .bind(correct)
        .bind(duel)
        .bind(format!("{offset} days"))
        .execute(&env.pool)
        .await
        .unwrap();
    }
    let report = learning(&env, &token).await;
    let days = report["activity"].as_array().unwrap();
    assert_eq!(days.len(), 2);
    assert_eq!(days[0]["total"], 3);
    assert_eq!(
        days[1],
        json!({"day":report["today"], "sessions":2, "total":13, "correct":9})
    );
    assert_eq!(report["mistakes"], json!([]));
}

#[tokio::test]
async fn interactive_formats_require_opt_in_and_grade_complete_responses_once() {
    let env = Env::new().await;
    let token = env.guest("reasoning").await;
    let auth = Some(token.as_str());
    for (kind, key, correct, wrong) in [
        ("multi_select", 5, json!([0, 2]), json!([0, 1])),
        ("ordering", 3142, json!([2, 0, 3, 1]), json!([2, 0, 1, 3])),
    ] {
        sqlx::query("UPDATE questions SET question_type = ?, answer_index = ? WHERE id = 8")
            .bind(kind)
            .bind(key)
            .execute(&env.pool)
            .await
            .unwrap();
        let mut body = json!({
            "class_level":"B9", "subject":"Mathematics", "topic":"OtherProbe",
            "practice_catalogue":true, "mixed_formats":true
        });
        assert_eq!(env.pack(body.clone(), auth).await.0, 404);
        body["interactive_formats"] = json!(true);
        assert_eq!(env.offline_pack(body.clone(), auth).await.0, 404);
        for (flag, value) in [
            ("daily", true),
            ("mixed_formats", false),
            ("practice_catalogue", false),
        ] {
            let mut forbidden = body.clone();
            forbidden[flag] = json!(value);
            assert_eq!(env.pack(forbidden, auth).await.0, 404);
        }
        for (flag, visible) in [("false", false), ("true", true)] {
            let path =
                format!("/curriculum/topics?practice_catalogue=true&interactive_formats={flag}");
            let (status, _, topics) = env.get(&path, auth).await;
            assert_eq!(status, 200);
            assert_eq!(
                topics["Mathematics"]["B9"].get("OtherProbe").is_some(),
                visible
            );
        }
        let (status, headers, pack) = env.pack(body.clone(), auth).await;
        assert_eq!(status, 200, "{pack}");
        assert_eq!(pack[0]["question_type"], kind);
        for field in [
            "answer_index",
            "correct_index",
            "correct_indices",
            "explanation",
        ] {
            assert!(pack[0].get(field).is_none());
        }
        if kind == "multi_select" {
            assert_eq!(pack[0]["required_count"], 2);
        } else {
            assert!(pack[0].get("required_count").is_none());
        }
        let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
        body["attempt_id"] = json!(attempt);
        body["question_ids"] = json!([8]);
        for mut invalid in [
            json!({"selected_index":key}),
            json!({"selected_index":-1,"selected_indices":[0,0]}),
            json!({"selected_index":-1,"selected_indices":correct,"answer_text":"forged"}),
        ] {
            invalid["question_id"] = json!(8);
            invalid["attempt_id"] = json!(attempt);
            assert_eq!(env.check(invalid.clone(), auth).await.0, 400);
            body["answers"] = json!([invalid]);
            assert_eq!(env.submit(body.clone(), auth).await.0, 400);
        }
        let mut check = json!({"question_id":8,"selected_index":-1,"selected_indices":correct});
        assert_eq!(env.check(check.clone(), auth).await.0, 400);
        check["attempt_id"] = json!(attempt);
        let (status, _, mark) = env.check(check, auth).await;
        assert_eq!(status, 200);
        assert_eq!(mark["is_correct"], true);
        assert_eq!(mark["correct_indices"], correct);
        // Final grading must use the submitted response, irrespective of check.
        body["answers"] = json!([{"question_id":8,"selected_index":-1,"selected_indices":wrong}]);
        let (status, _, result) = env.submit(body.clone(), auth).await;
        assert_eq!(status, 200, "{result}");
        assert_eq!(result["correct"], 0);
        let feedback = &result["feedback"][0];
        assert_eq!(feedback["points"], 0);
        assert_eq!(feedback["correct_indices"], correct);
        assert_eq!(feedback["selected_indices"], wrong);
        assert_eq!(feedback["question_type"], kind);
        if kind == "multi_select" {
            body["answers"][0]["selected_indices"] = json!([1, 0]);
        }
        assert_eq!(env.submit(body.clone(), auth).await.2, result);
        body["answers"][0]["selected_indices"] = correct.clone();
        assert_eq!(env.submit(body.clone(), auth).await.0, 409);
        assert_eq!(learning(&env, &token).await["mistakes"], json!([]));
        let report = env
            .get(&format!("{LEARNING}&interactive_formats=true"), auth)
            .await
            .2;
        let miss = &report["mistakes"][0];
        assert_eq!(miss["selected_indices"], wrong);
        assert_eq!(miss["correct_indices"], correct);
        let (_, headers, _) = env.pack(body.clone(), auth).await;
        body["attempt_id"] = json!(headers["x-quiz-attempt-id"].to_str().unwrap());
        let (status, _, result) = env.submit(body, auth).await;
        assert_eq!(status, 200, "{result}");
        assert_eq!(result["correct"], 1);
        let report = env
            .get(&format!("{LEARNING}&interactive_formats=true"), auth)
            .await
            .2;
        assert_eq!(report["mistakes"], json!([]));
    }
    let usage: (i64, i64) =
        sqlx::query_as("SELECT times_answered, times_correct FROM questions WHERE id = 8")
            .fetch_one(&env.pool)
            .await
            .unwrap();
    assert_eq!(usage, (4, 2));
}

#[tokio::test]
async fn pair_formats_require_both_capabilities_and_grade_four_distinct_choices() {
    for (kind, image) in [
        ("matching", None),
        ("diagram_label", Some("/media/questions/u3-18.svg")),
    ] {
        let env = Env::new().await;
        let token = env.guest("pairing").await;
        let auth = Some(token.as_str());
        sqlx::query(
            r#"UPDATE questions SET question_type = ?, answer_index = 3142, image_url = ?,
               option_a = '["one","2"]', option_b = '["two","4"]',
               option_c = '["three","1"]', option_d = '["four","3"]' WHERE id = 8"#,
        )
        .bind(kind)
        .bind(image)
        .execute(&env.pool)
        .await
        .unwrap();

        let mut body = json!({
            "class_level":"B9", "subject":"Mathematics", "topic":"OtherProbe",
            "practice_catalogue":true, "mixed_formats":true,
            "interactive_formats":true, "pair_formats":true
        });
        assert_eq!(env.offline_pack(body.clone(), auth).await.0, 404);
        for (flag, value) in [
            ("daily", true),
            ("mixed_formats", false),
            ("practice_catalogue", false),
            ("interactive_formats", false),
            ("pair_formats", false),
        ] {
            let mut forbidden = body.clone();
            forbidden[flag] = json!(value);
            assert_eq!(env.pack(forbidden, auth).await.0, 404);
        }
        for (flags, visible) in [
            ("interactive_formats=true", false),
            ("pair_formats=true", false),
            ("interactive_formats=true&pair_formats=true", true),
        ] {
            let path = format!("/curriculum/topics?practice_catalogue=true&{flags}");
            let (status, _, topics) = env.get(&path, auth).await;
            assert_eq!(status, 200);
            assert_eq!(
                topics["Mathematics"]["B9"].get("OtherProbe").is_some(),
                visible
            );
        }

        let (status, headers, pack) = env.pack(body.clone(), auth).await;
        assert_eq!(status, 200, "{pack}");
        let assert_columns = |q: &Value| {
            assert_eq!(q["prompts"], json!(["one", "two", "three", "four"]));
            assert_eq!(q["options"], json!(["2", "4", "1", "3"]));
            assert_eq!(q["image_url"], json!(image));
            assert_eq!(q["question_type"], kind);
        };
        assert_columns(&pack[0]);
        for field in [
            "answer_index",
            "correct_index",
            "correct_indices",
            "matched_count",
            "explanation",
        ] {
            assert!(pack[0].get(field).is_none());
        }
        let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
        body["attempt_id"] = json!(attempt);
        body["question_ids"] = json!([8]);
        let answer = |indices: Value| {
            json!({
                "attempt_id":attempt, "question_id":8, "selected_index":-1, "selected_indices":indices
            })
        };
        for invalid in [json!([2, 0, 3]), json!([2, 0, 3, 3]), json!([2, 0, 4, 1])] {
            assert_eq!(env.check(answer(invalid.clone()), auth).await.0, 400);
            body["answers"] = json!([answer(invalid)]);
            assert_eq!(env.submit(body.clone(), auth).await.0, 400);
        }
        let correct = json!([2, 0, 3, 1]);
        let partial = json!([2, 0, 1, 3]);
        let (status, _, checked) = env.check(answer(partial.clone()), auth).await;
        assert_eq!(status, 200, "{checked}");
        assert_columns(&checked);
        assert_eq!(checked["is_correct"], false);
        assert_eq!(checked["matched_count"], 2);
        assert_eq!(checked["correct_indices"], correct);
        assert_eq!(checked["selected_indices"], partial);

        body["answers"] = json!([answer(partial.clone())]);
        let (status, _, result) = env.submit(body.clone(), auth).await;
        assert_eq!(status, 200, "{result}");
        assert_eq!(result["correct"], 0);
        let feedback = &result["feedback"][0];
        assert_columns(feedback);
        assert_eq!(feedback["points"], 0);
        assert_eq!(feedback["matched_count"], 2);
        assert_eq!(feedback["correct_indices"], correct);
        assert_eq!(feedback["selected_indices"], partial);
        assert_eq!(env.submit(body.clone(), auth).await.2, result);
        body["answers"][0]["selected_indices"] = correct.clone();
        assert_eq!(env.submit(body.clone(), auth).await.0, 409);

        for flags in ["interactive_formats=true", "pair_formats=true"] {
            let (status, _, old) = env.get(&format!("{LEARNING}&{flags}"), auth).await;
            assert_eq!(status, 200);
            assert_eq!(old["mistakes"], json!([]));
        }
        let learning_path = format!("{LEARNING}&interactive_formats=true&pair_formats=true");
        let report = env.get(&learning_path, auth).await.2;
        let miss = &report["mistakes"][0];
        assert_columns(&miss["question"]);
        assert_eq!(miss["selected_indices"], partial);
        assert_eq!(miss["correct_indices"], correct);
        assert_eq!(miss["matched_count"], 2);

        let (_, headers, _) = env.pack(body.clone(), auth).await;
        body["attempt_id"] = json!(headers["x-quiz-attempt-id"].to_str().unwrap());
        body["answers"] = json!([{"question_id":8,"selected_index":-1,"selected_indices":correct}]);
        let (status, _, result) = env.submit(body, auth).await;
        assert_eq!(status, 200, "{result}");
        assert_eq!(result["correct"], 1);
        assert_eq!(result["feedback"][0]["matched_count"], 4);
        assert!(result["feedback"][0]["points"].as_i64().unwrap() > 0);
        assert_eq!(env.get(&learning_path, auth).await.2["mistakes"], json!([]));
    }
}
