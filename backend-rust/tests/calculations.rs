//! HTTP coverage of the reviewed calculation library and frozen typed grading.
#[path = "common/parity_harness.rs"]
mod parity_harness;

use kwizbox_backend::scoring::question_points;
use parity_harness::Env;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

const BATCH: &str = "2026-12-28-calculations-120";
const BANK: &str = include_str!("../src/reviewed_questions.json");

async fn library() -> Env {
    let env = Env::new().await;
    let installed = sqlx::query(include_str!("../src/install_reviewed_authored.sql"))
        .bind(BANK)
        .bind(BATCH)
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(installed.rows_affected(), 120);
    env
}

fn selection(class: &str) -> Value {
    json!({
        "class_level": class, "subject":"Mathematics",
        "practice_catalogue":true, "calculations":true
    })
}

fn rows() -> HashMap<i64, Value> {
    serde_json::from_str::<Vec<Value>>(BANK)
        .unwrap()
        .into_iter()
        .filter(|q| q["authored_batch"] == BATCH)
        .map(|q| (q["id"].as_i64().unwrap(), q))
        .collect()
}

fn key(row: &Value) -> &str {
    let field = ["option_a", "option_b", "option_c", "option_d"]
        [row["answer_index"].as_u64().unwrap() as usize];
    row[field].as_str().unwrap()
}

#[tokio::test]
async fn exclusive_online_selection_and_legacy_clients() {
    let env = library().await;
    let body = selection("B4");
    for (k, v) in [
        ("daily", json!(true)),
        ("subject", json!("Mixed")),
        ("subject", json!("English")),
        ("class_level", json!("B7")),
        ("practice_catalogue", json!(false)),
        ("reading_passages", json!(true)),
    ] {
        let mut bad = body.clone();
        bad[k] = v;
        assert_eq!(env.pack(bad, None).await.0, 400, "{k}");
    }
    assert_eq!(env.offline_pack(body, None).await.0, 400);
    let mut old = json!({"class_level":"B4","subject":"Mathematics"});
    assert_eq!(env.pack(old.clone(), None).await.0, 404);
    for flag in [
        "practice_catalogue",
        "mixed_formats",
        "interactive_formats",
        "pair_formats",
        "daily",
    ] {
        old[flag] = json!(true);
        assert_eq!(env.pack(old.clone(), None).await.0, 404, "{flag}");
    }
    old["daily"] = json!(false);
    assert_eq!(env.offline_pack(old, None).await.0, 404);
    let (status, _, duel) = env.get("/quiz/challenge/subjects", None).await;
    assert_eq!(status, 200);
    assert!(duel.get("B4").is_none());
    let (status, _, topics) = env
        .get(
            "/curriculum/topics?practice_catalogue=true&interactive_formats=true&pair_formats=true",
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert!(topics["Mathematics"].get("B4").is_none());
}

#[tokio::test]
async fn all_calculations_grade_without_speed_bonuses_and_rotate_on_completion() {
    let env = library().await;
    let bank = rows();
    let token = env.guest("solver").await;
    let auth = Some(token.as_str());
    let mut seen = HashSet::new();
    for class in ["B4", "B5", "B6"] {
        let mut body = selection(class);
        body["count"] = json!(20);
        for _ in 0..2 {
            let (status, headers, pack) = env.pack(body.clone(), auth).await;
            assert_eq!(status, 200, "{pack}");
            let issued = pack.as_array().unwrap();
            assert_eq!(issued.len(), 20);
            let mut ids = Vec::new();
            let mut answers = Vec::new();
            for q in issued {
                let id = q["id"].as_i64().unwrap();
                assert!(seen.insert(id));
                ids.push(id);
                assert_eq!(q["class_level"], class);
                assert_eq!(q["question_type"], "calculation");
                assert_eq!(q["options"], json!([]));
                let spec = &q["calculation"];
                assert_eq!(spec.as_object().unwrap().len(), 3);
                assert!(spec["unit"].is_string() && spec["format"].is_string());
                assert_eq!(spec["hints"].as_array().unwrap().len(), 2);
                for field in [
                    "answer_index",
                    "explanation",
                    "review_options",
                    "correct_index",
                ] {
                    assert!(q.get(field).is_none());
                }
                answers.push(json!({"question_id":id, "selected_index":-1, "answer_text":key(&bank[&id]), "seconds_taken":0.1}));
            }
            let mut payload = json!({
                "attempt_id":headers["x-quiz-attempt-id"].to_str().unwrap(),
                "subject":"Mathematics", "class_level":class,
                "question_ids":ids, "answers":answers
            });
            let (status, _, saved) = env.submit(payload.clone(), auth).await;
            assert_eq!(status, 200, "{saved}");
            assert_eq!(saved["correct"], 20);
            for (i, q) in issued.iter().enumerate() {
                let feedback = &saved["feedback"][i];
                assert_eq!(feedback["calculation"], q["calculation"]);
                assert_eq!(feedback["question_type"], "calculation");
                assert_eq!(feedback["correct_index"], bank[&ids[i]]["answer_index"]);
                assert_eq!(feedback["explanation"], bank[&ids[i]]["explanation"]);
                assert_eq!(feedback["options"].as_array().unwrap().len(), 4);
                assert_eq!(
                    feedback["points"],
                    question_points(q["difficulty"].as_str().unwrap(), None, i as i64 + 1)
                );
            }
            payload["answers"][0]["seconds_taken"] = json!(500);
            assert_eq!(env.submit(payload, auth).await.2, saved);
        }
    }
    assert_eq!(seen.len(), 120);
    let count: i64 = sqlx::query_scalar(
        "SELECT SUM(times_answered) FROM questions WHERE question_type='calculation'",
    )
    .fetch_one(&env.pool)
    .await
    .unwrap();
    assert_eq!(count, 120);
}

#[tokio::test]
async fn format_misses_are_frozen_rechecked_and_available_for_revision() {
    let env = library().await;
    let token = env.guest("reviser").await;
    let auth = Some(token.as_str());
    let bank = rows();
    let spec =
        serde_json::from_str::<Vec<Value>>(include_str!("../src/reviewed_calculations.json"))
            .unwrap();
    let id = spec
        .iter()
        .find(|q| q["format"] == "simplest_fraction")
        .unwrap()["id"]
        .as_i64()
        .unwrap();
    let class = bank[&id]["class_level"].as_str().unwrap();
    let mut body = selection(class);
    body["exclude_ids"] = json!(bank
        .keys()
        .copied()
        .filter(|other| *other != id)
        .collect::<Vec<_>>());
    let (_, headers, pack) = env.pack(body, auth).await;
    assert_eq!(pack[0]["id"], id);
    let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
    let correct = key(&bank[&id]);
    let (n, d) = correct.split_once('/').unwrap();
    let wrong_form = format!("{}0/{}0", n, d);
    let mut check = json!({"question_id":id,"selected_index":-1,"answer_text":wrong_form});
    assert_eq!(env.check(check.clone(), auth).await.0, 400);
    let mut payload = json!({
        "attempt_id":attempt,"class_level":class,"subject":"Mathematics",
        "question_ids":[id],"answers":[check]
    });
    check["attempt_id"] = json!(attempt);
    for (field, value) in [
        ("selected_index", bank[&id]["answer_index"].clone()),
        ("selected_indices", json!([0, 1])),
        ("answer_text", json!("1/0")),
        ("answer_text", Value::Null),
    ] {
        let mut bad = check.clone();
        bad[field] = value;
        assert_eq!(env.check(bad.clone(), auth).await.0, 400);
        let mut invalid = payload.clone();
        invalid["answers"][0] = bad;
        assert_eq!(env.submit(invalid, auth).await.0, 400);
    }
    let (status, _, graded) = env.check(check.clone(), auth).await;
    assert_eq!(status, 200);
    assert_eq!(graded["is_correct"], false);
    assert_eq!(graded["format_mismatch"], true);
    assert_eq!(graded["selected_index"], -1);
    assert_eq!(graded["review_options"].as_array().unwrap().len(), 4);
    check["answer_text"] = json!(correct);
    assert_eq!(env.check(check.clone(), auth).await.2["is_correct"], true);
    // A withdrawal after issue leaves the attempt and its grading intact.
    sqlx::query("UPDATE questions SET is_active=0 WHERE id=?")
        .bind(id)
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.check(check, auth).await.2["is_correct"], true);
    let (status, _, saved) = env.submit(payload.clone(), auth).await;
    assert_eq!(status, 200, "{saved}");
    assert_eq!(saved["correct"], 0);
    assert_eq!(saved["feedback"][0]["selected_index"], -1);
    payload["answers"][0]["answer_text"] = json!(correct);
    assert_eq!(env.submit(payload, auth).await.0, 409);
    let path = format!("/quiz/learning?class_level={class}");
    let opted = format!("{path}&calculations=true");
    assert_eq!(env.get(&opted, auth).await.2["mistakes"], json!([]));
    sqlx::query("UPDATE questions SET is_active=1 WHERE id=?")
        .bind(id)
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.get(&path, auth).await.2["mistakes"], json!([]));
    let report = env.get(&opted, auth).await.2;
    let miss = &report["mistakes"][0];
    assert_eq!(miss["question"]["calculation"], pack[0]["calculation"]);
    assert_eq!(miss["question"]["options"], graded["review_options"]);
    assert_eq!(miss["correct_index"], graded["correct_index"]);
    let stored: String =
        sqlx::query_scalar("SELECT request_json FROM quiz_attempts WHERE attempt_id=?")
            .bind(attempt)
            .fetch_one(&env.pool)
            .await
            .unwrap();
    assert!(!stored.contains("answer_text"));
}
