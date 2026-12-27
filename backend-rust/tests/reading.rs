//! Exercise the reviewed reading batch as issued, checked and replayed over HTTP.
#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};

async fn library() -> Env {
    let env = Env::new().await;
    for (batch, expected) in [
        ("2026-12-27-reading-90", 90),
        ("2026-12-27-reading-extension-45", 45),
        ("2026-12-27-reading-discovery-45", 45),
        ("2026-12-27-jhs-reading-72", 72),
    ] {
        let installed = sqlx::query(include_str!("../src/install_reviewed_authored.sql"))
            .bind(include_str!("../src/reviewed_questions.json"))
            .bind(batch)
            .execute(&env.pool)
            .await
            .unwrap();
        assert_eq!(installed.rows_affected(), expected);
    }
    env
}

fn selection() -> Value {
    json!({
        "class_level":"B4","subject":"English","practice_catalogue":true,
        "mixed_formats":true,"interactive_formats":true,"pair_formats":true,
        "reading_passages":true
    })
}

async fn response(env: &Env, pack: &Value, attempt: &str, correct: bool) -> Value {
    let keys: HashMap<i64, i64> = sqlx::query_as::<_, (i64, i64)>(
        "SELECT id, answer_index FROM questions WHERE question_type='reading'",
    )
    .fetch_all(&env.pool)
    .await
    .unwrap()
    .into_iter()
    .collect();
    let ids: Vec<_> = pack
        .as_array()
        .unwrap()
        .iter()
        .map(|q| q["id"].as_i64().unwrap())
        .collect();
    let answers: Vec<_> = ids
        .iter()
        .map(|id| {
            let chosen = (keys[id] + i64::from(!correct)) % 4;
            json!({"question_id":id,"selected_index":chosen})
        })
        .collect();
    json!({
        "attempt_id":attempt,"class_level":"B4","subject":"English",
        "question_ids":ids,"answers":answers
    })
}

fn passages(pack: &Value, count: usize) -> HashSet<String> {
    let rows = pack.as_array().unwrap();
    assert_eq!(rows.len(), count);
    let mut ids = HashSet::new();
    for group in rows.as_chunks::<3>().0 {
        let story = &group[0]["passage"];
        assert!(ids.insert(story["id"].as_str().unwrap().to_string()));
        for (index, q) in group.iter().enumerate() {
            assert_eq!(q["question_type"], "reading");
            assert_eq!(q["passage"]["position"], index + 1);
            for name in ["id", "title", "text"] {
                assert_eq!(q["passage"][name], story[name]);
                assert!(!story[name].as_str().unwrap().is_empty());
            }
            assert_eq!(q["options"].as_array().unwrap().len(), 4);
            for field in [
                "answer_index",
                "correct_index",
                "explanation",
                "evidence",
                "questions",
            ] {
                assert!(q.get(field).is_none() && q["passage"].get(field).is_none());
            }
        }
    }
    ids
}

#[tokio::test]
async fn reading_is_an_explicit_online_selection_and_never_splits_a_story() {
    let env = library().await;
    let body = selection();
    for (key, value) in [
        ("daily", json!(true)),
        ("practice_catalogue", json!(false)),
        ("subject", json!("Mixed")),
        ("class_level", json!("S1")),
        ("count", json!(5)),
    ] {
        let mut bad = body.clone();
        bad[key] = value;
        assert_eq!(env.pack(bad, None).await.0, 400, "{key}");
    }
    assert_eq!(env.offline_pack(body.clone(), None).await.0, 400);
    let mut older = body.clone();
    older.as_object_mut().unwrap().remove("reading_passages");
    assert_eq!(env.pack(older.clone(), None).await.0, 404);
    assert_eq!(env.offline_pack(older.clone(), None).await.0, 404);
    older["daily"] = json!(true);
    assert_eq!(env.pack(older, None).await.0, 404);
    let (status, _, topics) = env
        .get(
            "/curriculum/topics?practice_catalogue=true&interactive_formats=true&pair_formats=true",
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert!(topics["English"]["B4"].get("Reading").is_none());
    let (status, _, duel) = env.get("/quiz/challenge/subjects", None).await;
    assert_eq!(status, 200);
    assert!(duel.get("B4").is_none());

    // Exclude a member of each group except the last. Only the last may appear.
    let stories: Vec<Value> =
        serde_json::from_str(include_str!("../src/reviewed_passages.json")).unwrap();
    let grade: Vec<_> = stories
        .iter()
        .filter(|s| s["class_level"] == "B4")
        .collect();
    assert_eq!(grade.len(), 20);
    let (last, others) = grade.split_last().unwrap();
    let mut filter = body;
    filter["exclude_ids"] = Value::Array(
        others
            .iter()
            .map(|s| s["questions"][1]["id"].clone())
            .collect(),
    );
    let (status, _, pack) = env.pack(filter, None).await;
    assert_eq!(status, 200);
    passages(&pack, 3);
    assert_eq!(pack[0]["passage"]["id"], last["id"]);
}

#[tokio::test]
async fn jhs_english_rotates_two_full_rounds_without_repeating_a_passage() {
    let env = library().await;
    for level in ["B7", "B8", "B9"] {
        let token = env.guest(&format!("reader{level}")).await;
        let auth = Some(token.as_str());
        let mut config = selection();
        config["class_level"] = json!(level);
        assert_eq!(env.offline_pack(config.clone(), auth).await.0, 400);
        let mut daily = config.clone();
        daily["daily"] = json!(true);
        assert_eq!(env.pack(daily, auth).await.0, 400);
        let mut seen = HashSet::new();
        for _ in 0..2 {
            let (status, headers, pack) = env.pack(config.clone(), auth).await;
            assert_eq!(status, 200, "{level}: {pack}");
            let current = passages(&pack, 12);
            assert!(current.is_disjoint(&seen));
            seen.extend(current);
            let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
            let mut payload = response(&env, &pack, attempt, true).await;
            payload["class_level"] = json!(level);
            let (status, _, saved) = env.submit(payload, auth).await;
            assert_eq!(status, 200, "{level}: {saved}");
            assert_eq!(saved["correct"], 12);
        }
        assert_eq!(seen.len(), 8);
    }
}

#[tokio::test]
async fn reading_attempts_freeze_evidence_and_rotate_complete_groups() {
    let env = library().await;
    let token = env.guest("reader").await;
    let auth = Some(token.as_str());
    let mut previous = HashSet::new();
    let mut all = HashSet::new();
    for round in 0..6 {
        let (status, headers, pack) = env.pack(selection(), auth).await;
        assert_eq!(status, 200, "{pack}");
        let current = passages(&pack, 12);
        assert!(previous.is_disjoint(&current));
        all.extend(current.iter().cloned());
        previous = current;
        if round == 4 {
            assert_eq!(all.len(), 20);
        }
        let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
        let payload = response(&env, &pack, attempt, true).await;
        let (status, _, saved) = env.submit(payload.clone(), auth).await;
        assert_eq!(status, 200, "{saved}");
        assert_eq!(saved["correct"], 12);
        for (q, feedback) in pack
            .as_array()
            .unwrap()
            .iter()
            .zip(saved["feedback"].as_array().unwrap())
        {
            assert_eq!(feedback["passage"], q["passage"]);
            assert_eq!(feedback["question_type"], "reading");
            let evidence = feedback["evidence"].as_str().unwrap();
            assert!(
                !evidence.is_empty() && q["passage"]["text"].as_str().unwrap().contains(evidence)
            );
        }
        assert_eq!(env.submit(payload, auth).await.2, saved);
    }
}

#[tokio::test]
async fn reading_notebook_shows_current_evidence_and_hides_incomplete_passages() {
    let env = library().await;
    let token = env.guest("story").await;
    let auth = Some(token.as_str());
    let mut config = selection();
    config["count"] = json!(3);
    let (_, headers, pack) = env.pack(config, auth).await;
    passages(&pack, 3);
    let attempt = headers["x-quiz-attempt-id"].to_str().unwrap();
    let payload = response(&env, &pack, attempt, false).await;
    let ids = payload["question_ids"].as_array().unwrap();
    let answers = payload["answers"].as_array().unwrap();
    assert_eq!(env.check(answers[0].clone(), auth).await.0, 400);
    let mut check = answers[0].clone();
    let mut bad = payload.clone();
    bad["answers"][0]["selected_index"] = json!(4);
    assert_eq!(env.submit(bad, auth).await.0, 400);
    check["attempt_id"] = json!(attempt);
    let (status, _, checked) = env.check(check.clone(), auth).await;
    assert_eq!(status, 200);
    assert_eq!(checked["is_correct"], false);
    assert_eq!(checked["passage"], pack[0]["passage"]);
    assert!(checked["evidence"].is_string());
    // A withdrawal after issue cannot change frozen feedback, but the entire
    // story is unavailable for new practice, including the notebook.
    sqlx::query("UPDATE questions SET is_active=0 WHERE id=?")
        .bind(ids[1].as_i64().unwrap())
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.check(check, auth).await.2, checked);
    let (status, _, saved) = env.submit(payload.clone(), auth).await;
    assert_eq!(status, 200, "{saved}");
    assert_eq!(saved["correct"], 0);
    let path = "/quiz/learning?class_level=B4&reading_passages=true";
    assert_eq!(env.get(path, auth).await.2["mistakes"], json!([]));
    sqlx::query("UPDATE questions SET is_active=1 WHERE id=?")
        .bind(ids[1].as_i64().unwrap())
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(
        env.get(
            "/quiz/learning?class_level=B4&pair_formats=true&interactive_formats=true",
            auth
        )
        .await
        .2["mistakes"],
        json!([])
    );
    let (status, _, report) = env.get(path, auth).await;
    assert_eq!(status, 200);
    let misses = report["mistakes"].as_array().unwrap();
    assert_eq!(misses.len(), 3);
    for miss in misses {
        let pos = ids
            .iter()
            .position(|id| *id == miss["question"]["id"])
            .unwrap();
        assert_eq!(miss["question"], pack[pos]);
        assert_eq!(miss["evidence"], saved["feedback"][pos]["evidence"]);
    }
}
