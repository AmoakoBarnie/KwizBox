//! End-to-end API checks for the reviewed listening library on disposable SQLite.
#[path = "common/parity_harness.rs"]
mod parity_harness;

use kwizbox_backend::scoring::question_points;
use parity_harness::Env;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

const BATCH: &str = "2026-12-28-listening-120";
const BANK: &str = include_str!("../src/reviewed_questions.json");

async fn library() -> Env {
    let env = Env::with_options(true, true).await;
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
        "class_level":class, "subject":"English", "practice_catalogue":true, "listening":true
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

fn recordings() -> HashMap<i64, Value> {
    let clips: Vec<Value> =
        serde_json::from_str(include_str!("../src/reviewed_listening.json")).unwrap();
    assert_eq!(clips.len(), 60);
    let mut bank = HashMap::new();
    for mut clip in clips {
        let ids = clip.as_object_mut().unwrap().remove("ids").unwrap();
        for id in ids.as_array().unwrap() {
            assert!(bank.insert(id.as_i64().unwrap(), clip.clone()).is_none());
        }
    }
    assert_eq!(bank.len(), 120);
    bank
}

fn key(row: &Value) -> &str {
    let field = ["option_a", "option_b", "option_c", "option_d"]
        [row["answer_index"].as_u64().unwrap() as usize];
    row[field].as_str().unwrap()
}

#[tokio::test]
async fn listening_is_explicit_online_english_only() {
    let env = library().await;
    let body = selection("B4");
    for (field, value) in [
        ("daily", json!(true)),
        ("subject", json!("Mixed")),
        ("subject", json!("Mathematics")),
        ("class_level", json!("B7")),
        ("practice_catalogue", json!(false)),
        ("reading_passages", json!(true)),
        ("calculations", json!(true)),
    ] {
        let mut bad = body.clone();
        bad[field] = value;
        assert_eq!(env.pack(bad, None).await.0, 400, "{field}");
    }
    assert_eq!(env.offline_pack(body.clone(), None).await.0, 400);
    let (_, _, round) = env.pack(body, None).await;
    assert_eq!(round.as_array().unwrap().len(), 12);
    let mut old = json!({"class_level":"B4","subject":"English"});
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
    assert_eq!(env.offline_pack(old.clone(), None).await.0, 404);
    old["transcript_assist"] = json!(true);
    assert_eq!(env.pack(old, None).await.0, 400);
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
    assert!(topics["English"].get("B4").is_none());
}

#[tokio::test]
async fn all_questions_rotate_hide_transcripts_and_grade_without_speed() {
    let env = library().await;
    let bank = rows();
    let clips = recordings();
    let token = env.guest("listener").await;
    let auth = Some(token.as_str());
    let mut seen = HashSet::new();
    let mut dictations = 0;
    for class in ["B4", "B5", "B6"] {
        let mut body = selection(class);
        body["count"] = json!(20);
        for _ in 0..2 {
            let (status, headers, pack) = env.pack(body.clone(), auth).await;
            assert_eq!(status, 200, "{pack}");
            let issued = pack.as_array().unwrap();
            assert_eq!(issued.len(), 20);
            let mut urls = HashSet::new();
            let mut ids = Vec::new();
            let mut answers = Vec::new();
            for q in issued {
                let id = q["id"].as_i64().unwrap();
                assert!(seen.insert(id));
                ids.push(id);
                assert_eq!(q["class_level"], class);
                assert_eq!(q["question_type"], bank[&id]["question_type"]);
                let preview = &q["audio"];
                assert!(urls.insert(preview["url"].as_str().unwrap()));
                assert_eq!(preview.as_object().unwrap().len(), 2);
                assert_eq!(preview["url"], clips[&id]["url"]);
                assert_eq!(preview["category"], clips[&id]["category"]);
                for field in [
                    "transcript",
                    "answer_index",
                    "explanation",
                    "review_options",
                    "correct_index",
                ] {
                    assert!(q.get(field).is_none());
                }
                let answer = if q["question_type"] == "dictation" {
                    dictations += 1;
                    assert_eq!(q["options"], json!([]));
                    json!({"question_id":id,"selected_index":-1,"answer_text":key(&bank[&id]).to_uppercase(),"seconds_taken":0.1})
                } else {
                    assert_eq!(q["question_type"], "listening");
                    assert_eq!(q["options"].as_array().unwrap().len(), 4);
                    json!({"question_id":id,"selected_index":bank[&id]["answer_index"],"seconds_taken":0.1})
                };
                answers.push(answer);
            }
            let mut payload = json!({
                "attempt_id":headers["x-quiz-attempt-id"].to_str().unwrap(),
                "subject":"English", "class_level":class,
                "question_ids":ids, "answers":answers
            });
            let (status, _, saved) = env.submit(payload.clone(), auth).await;
            assert_eq!(status, 200, "{saved}");
            assert_eq!(saved["correct"], 20);
            for (i, q) in issued.iter().enumerate() {
                let feedback = &saved["feedback"][i];
                assert_eq!(feedback["audio"], clips[&ids[i]]);
                assert_eq!(feedback["question_type"], q["question_type"]);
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
    assert_eq!(dictations, 24);
    let count:i64=sqlx::query_scalar("SELECT SUM(times_answered) FROM questions WHERE question_type IN ('listening','dictation')")
        .fetch_one(&env.pool).await.unwrap();
    assert_eq!(count, 120);
}

#[tokio::test]
async fn transcript_support_excludes_dictation_and_preserves_first_correct_awards() {
    let env = library().await;
    let bank = rows();
    let clips = recordings();
    let token = env.register("StoryReader", "password123").await;
    let auth = Some(token.as_str());
    for class in ["B4", "B5", "B6"] {
        let mut body = selection(class);
        body["transcript_assist"] = json!(true);
        body["count"] = json!(20);
        let (status, _, pack) = env.pack(body.clone(), auth).await;
        assert_eq!(status, 200, "{pack}");
        let set = pack.as_array().unwrap();
        assert_eq!(set.len(), 16);
        for q in set {
            let id = q["id"].as_i64().unwrap();
            assert_eq!(q["question_type"], "listening");
            assert_eq!(q["audio"], clips[&id]);
            assert!(!q["audio"]["transcript"].as_str().unwrap().is_empty());
        }
        let id = set[0]["id"].as_i64().unwrap();
        body["exclude_ids"] = json!(bank
            .keys()
            .copied()
            .filter(|n| *n != id)
            .collect::<Vec<_>>());
        for reward in [1, 0] {
            let (_, headers, single) = env.pack(body.clone(), auth).await;
            assert_eq!(single.as_array().unwrap().len(), 1);
            let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
            let answer = json!({"question_id":id,"selected_index":bank[&id]["answer_index"]});
            assert_eq!(env.check(answer.clone(), auth).await.0, 400);
            let mut check = answer.clone();
            check["attempt_id"] = json!(attempt);
            let (status, _, graded) = env.check(check, auth).await;
            assert_eq!(status, 200);
            assert_eq!(graded["audio"], clips[&id]);
            assert_eq!(graded["review_options"], single[0]["options"]);
            assert_eq!(graded["is_correct"], true);
            let payload = json!({"subject":"English","class_level":class,
                "attempt_id":attempt,"question_ids":[id],"answers":[answer]});
            let (status, _, saved) = env.submit(payload.clone(), auth).await;
            assert_eq!(status, 200, "{saved}");
            assert_eq!(saved["rewards"]["coins_earned"], reward);
            assert!(saved["score"].as_i64().unwrap() > 0);
            assert_eq!(env.submit(payload, auth).await.2, saved);
        }
    }
}

#[tokio::test]
async fn dictation_checks_use_the_owners_snapshot_and_respect_withdrawal() {
    let env = library().await;
    let token = env.guest("writer").await;
    let auth = Some(token.as_str());
    let bank = rows();
    let clips = recordings();
    let id = -1134211;
    let mut body = selection("B4");
    body["exclude_ids"] = json!(bank
        .keys()
        .copied()
        .filter(|n| *n != id)
        .collect::<Vec<_>>());
    let (_, headers, pack) = env.pack(body.clone(), auth).await;
    assert_eq!(pack[0]["id"], id);
    assert_eq!(pack[0]["question_type"], "dictation");
    body["transcript_assist"] = json!(true);
    assert_eq!(env.pack(body, auth).await.0, 404);
    let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
    let mut check = json!({"question_id":id,"selected_index":-1,"answer_text":"a private miss"});
    assert_eq!(env.check(check.clone(), auth).await.0, 400);
    let mut payload = json!({"subject":"English","class_level":"B4",
        "attempt_id":attempt,"question_ids":[id],"answers":[check]});
    check["attempt_id"] = json!(attempt);
    assert_eq!(env.check(check.clone(), None).await.0, 404);
    for (field, value) in [
        ("selected_index", bank[&id]["answer_index"].clone()),
        ("selected_indices", json!([0, 1])),
        ("answer_text", json!("123")),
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
    assert_eq!(graded["selected_index"], -1);
    assert_eq!(graded["audio"], clips[&id]);
    assert_eq!(graded["review_options"].as_array().unwrap().len(), 4);
    sqlx::query("UPDATE questions SET is_active=0 WHERE id=?")
        .bind(id)
        .execute(&env.pool)
        .await
        .unwrap();
    check["answer_text"] = json!(key(&bank[&id]));
    assert_eq!(env.check(check.clone(), auth).await.2["is_correct"], true);
    let (status, _, saved) = env.submit(payload.clone(), auth).await;
    assert_eq!(status, 200, "{saved}");
    assert_eq!(saved["correct"], 0);
    payload["answers"][0]["answer_text"] = check["answer_text"].clone();
    assert_eq!(env.submit(payload, auth).await.0, 409);
    let path = "/quiz/learning?class_level=B4";
    let opted = format!("{path}&listening=true");
    assert_eq!(env.get(&opted, auth).await.2["mistakes"], json!([]));
    sqlx::query("UPDATE questions SET is_active=1 WHERE id=?")
        .bind(id)
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.get(path, auth).await.2["mistakes"], json!([]));
    let report = env.get(&opted, auth).await.2;
    let miss = &report["mistakes"][0];
    assert_eq!(miss["question"]["audio"], graded["audio"]);
    assert_eq!(miss["question"]["options"], graded["review_options"]);
    assert_eq!(miss["correct_index"], graded["correct_index"]);
    let stored: String =
        sqlx::query_scalar("SELECT request_json FROM quiz_attempts WHERE attempt_id=?")
            .bind(attempt)
            .fetch_one(&env.pool)
            .await
            .unwrap();
    assert!(!stored.contains("answer_text") && !stored.contains("a private miss"));
}
