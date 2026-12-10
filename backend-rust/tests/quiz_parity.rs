//! Phase 4A parity scaffold: loads the Python-oracle fixtures and pins the
//! contract that the Rust backend must match. The live parity cases are
//! `#[ignore]`d until the Rust `/api/quiz/pack` and `/api/quiz/submit`
//! endpoints exist (step 2).
//!
//! Run the scaffold:
//!   cargo test --test quiz_parity
//! Run the deferred cases (currently TODO prints):
//!   cargo test --test quiz_parity -- --ignored

#[path = "common/quiz_fixtures.rs"]
mod quiz_fixtures;

use quiz_fixtures::{ids_in, load, manifest, questions_by_key};

#[test]
fn manifest_and_questions_load() {
    let m = manifest();
    assert_eq!(m["python"].as_str().unwrap(), "KwizBox Python backend (FastAPI/SQLAlchemy)");
    assert_eq!(m["questions"].as_object().unwrap().len(), 18);

    let questions = questions_by_key();
    assert_eq!(questions.len(), 9);
    let ids: Vec<i64> = questions.iter().map(|q| q["id"].as_i64().unwrap()).collect();
    assert_eq!(ids, vec![4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert!(questions.iter().all(|q| q["class_level"] == "B9"));
    assert!(questions.iter().all(|q| q["answer_index"].is_i64()));
}

#[test]
fn pack_fixtures_have_expected_shapes() {
    let anonymous = load("pack_anonymous_parity.json");
    assert_eq!(anonymous["status"], 200);
    assert!(anonymous["headers"].get("x-session-id").is_none());
    let ids = ids_in(&anonymous["body"]);
    assert_eq!(ids.len(), 4);
    assert!(anonymous["body"]
        .as_array()
        .unwrap()
        .iter()
        .all(|q| q.get("answer_index").is_none()));
    assert!(ids.iter().all(|id| (4..=12).contains(id)));

    let authenticated = load("pack_user.json");
    assert_eq!(authenticated["status"], 200);
    assert_eq!(authenticated["headers"]["x-session-id"], "2");
    assert_eq!(
        authenticated["headers"]["x-question-ids"]
            .as_str()
            .unwrap()
            .split(", ")
            .count(),
        4
    );

    // Filters and the mixed pool.
    assert_eq!(load("pack_mixed.json")["body"].as_array().unwrap().len(), 4);
    assert_eq!(load("pack_exclude_ids.json")["body"].as_array().unwrap().len(), 4);
    assert_eq!(load("pack_difficulty_easy.json")["body"].as_array().unwrap().len(), 3);
    assert_eq!(load("pack_sub_topic.json")["body"].as_array().unwrap().len(), 1);
    assert_eq!(load("pack_empty_404.json")["status"], 404);
    assert_eq!(
        load("pack_empty_404.json")["body"]["detail"],
        "No questions found for this selection"
    );

    // The recycle includes the unseen question plus three recycled ones.
    let first: Vec<i64> = ids_in(&load("pack_user.json")["body"]);
    let recycle: Vec<i64> = ids_in(&load("pack_user_recycle.json")["body"]);
    assert_eq!(recycle.len(), 4);
    assert!(recycle.contains(&9), "recycle should include unseen q9");
    assert_eq!(recycle.iter().filter(|id| first.contains(id)).count(), 3);
}

#[test]
fn submit_fixtures_have_expected_scores() {
    let guest = load("submit_guest.json");
    assert_eq!(guest["status"], 200);
    assert_eq!(guest["body"]["session_id"], 1);
    assert_eq!(guest["body"]["total"], 4);
    assert_eq!(guest["body"]["correct"], 2);
    assert_eq!(guest["body"]["score"], 30);
    assert_eq!(guest["body"]["points_breakdown"]["Easy"], 30);

    let user = load("submit_user.json");
    assert_eq!(user["status"], 200);
    assert_eq!(user["body"]["session_id"], 2);
    assert_eq!(user["body"]["total"], 4);
    assert_eq!(user["body"]["correct"], 2);
    assert_eq!(user["body"]["score"], 35);
    assert_eq!(user["body"]["points_breakdown"]["Easy"], 15);
    assert_eq!(user["body"]["points_breakdown"]["Medium"], 20);

    let anonymous = load("submit_anonymous.json");
    assert_eq!(anonymous["body"]["session_id"], 0);
    assert_eq!(anonymous["body"]["total"], 3);
    assert_eq!(anonymous["body"]["correct"], 2);
}

#[test]
fn missing_question_quirk_is_recorded() {
    // Python oracle: the missing ID still counts in total/correct, but the
    // feedback array skips it and the subject/topic counters only see the
    // existing question. It also writes a dangling user_question_seen row
    // because the Python SQLite connection has foreign keys off.
    let missing = load("submit_missing_question.json");
    assert_eq!(missing["status"], 200);
    assert_eq!(missing["body"]["total"], 2);
    assert_eq!(missing["body"]["correct"], 1);
    assert_eq!(missing["body"]["feedback"].as_array().unwrap().len(), 1);

    let db = load("db_missing_guest.json");
    let seen: Vec<i64> = db["user_question_seen"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["question_id"].as_i64().unwrap())
        .collect();
    assert!(seen.contains(&999999), "Python oracle has a dangling seen row");
    let topic = db["topic_progress"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["topic"] == "ParityProbe")
        .expect("topic progress row");
    assert_eq!(topic["questions_answered"], 1);
}

#[test]
fn guards_and_check_fixtures() {
    assert_eq!(load("submit_duplicate_ids.json")["status"], 400);
    assert_eq!(load("submit_duplicate_answers.json")["status"], 400);
    assert_eq!(load("submit_mismatch.json")["status"], 400);
    assert_eq!(load("check_correct.json")["status"], 200);
    assert_eq!(load("check_wrong.json")["status"], 200);
    assert_eq!(load("check_missing_404.json")["status"], 404);
}

// ---------------------------------------------------------------------------
// Deferred live parity cases (step 2).
// ---------------------------------------------------------------------------

fn deferred(name: &str) {
    println!("TODO step 2: live Rust parity for {name}");
}

#[test]
#[ignore = "step 2: live Rust parity for /api/quiz/pack filters"]
fn parity_pack_filters() {
    deferred("pack filters (mixed, exclude_ids, difficulty, sub_topic, empty 404)");
}

#[test]
#[ignore = "step 2: live Rust parity for authenticated pack headers"]
fn parity_pack_headers() {
    deferred("authenticated /api/quiz/pack X-Session-Id / X-Question-Ids + recycle");
}

#[test]
#[ignore = "step 2: live Rust parity for /api/quiz/submit scoring"]
fn parity_submit_guest() {
    deferred("guest /api/quiz/submit score, feedback, session, progress, periods");
}

#[test]
#[ignore = "step 2: live Rust parity for registered-user submit"]
fn parity_submit_user() {
    deferred("registered /api/quiz/submit score, mastery, periods, seen rows");
}

#[test]
#[ignore = "step 2: live Rust parity for missing-question handling"]
fn parity_submit_missing() {
    deferred("missing ID totals/feedback and the FK-safe seen-row decision");
}

#[test]
#[ignore = "step 2: live Rust parity for submit guards and /quiz/check"]
fn parity_guards_and_check() {
    deferred("duplicate ids/answers, mismatch, missing question 404, check 200/404");
}