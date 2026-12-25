//! Phase 6 live parity: replay the Python-oracle challenge scenario (create /
//! questions / submit / compare, duplicate submits, expiry, 410s, invalid ids)
//! against the Rust app on a fresh, identically seeded SQLite DB, comparing
//! status, JSON bodies and the challenge/quiz session tables after every step.
//!
//! Fixture: `tests/fixtures/challenge/scenario.json`, captured by
//! `tests/fixtures/challenge/capture.py` from the Python FastAPI oracle.
//!
//! Run: cargo test --test challenge_parity

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{Map, Value};
use sqlx::{Column, Row};
use std::collections::{HashMap, HashSet};

const CORPUS: &str = include_str!("fixtures/challenge/questions.json");
const SCENARIO: &str = include_str!("fixtures/challenge/scenario.json");

fn is_timestamp(value: &str) -> bool {
    // Same shape the capture script normalises; no regex dependency.
    let bytes = value.as_bytes();
    if bytes.len() < 19 {
        return false;
    }
    if bytes[4] != b'-' || bytes[7] != b'-' || bytes[10] != b'T' && bytes[10] != b' ' {
        return false;
    }
    if bytes[13] != b':' || bytes[16] != b':' {
        return false;
    }
    value
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, '-' | 'T' | ' ' | ':' | '.'))
}

fn scrub_codes(value: &mut Value, codes: &[String]) {
    match value {
        Value::String(text) => {
            for code in codes {
                if text.contains(code) {
                    *text = text.replace(code, "<code>");
                }
            }
            if is_timestamp(text) {
                *text = "<ts>".to_string();
            } else if text.starts_with("$2b$")
                || text.starts_with("$2a$")
                || text.starts_with("$2y$")
            {
                *text = "<hash>".to_string();
            }
        }
        Value::Array(items) => {
            for item in items {
                scrub_codes(item, codes);
            }
        }
        Value::Object(object) => {
            for item in object.values_mut() {
                scrub_codes(item, codes);
            }
        }
        _ => {}
    }
}

fn scrub_db(value: &mut Value, codes: &[String]) {
    match value {
        Value::Object(object) => {
            let keys: Vec<String> = object.keys().cloned().collect();
            for key in keys {
                let mut item = object.get(&key).cloned().unwrap_or(Value::Null);
                if key == "duration_seconds" {
                    item = Value::String("<duration>".to_string());
                } else {
                    scrub_db(&mut item, codes);
                }
                object.insert(key, item);
            }
        }
        Value::Array(items) => {
            for item in items {
                scrub_db(item, codes);
            }
        }
        _ => scrub_codes(value, codes),
    }
}

fn option_text(question: &Value, key: &str) -> String {
    question
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

async fn fetch_rows(pool: &sqlx::SqlitePool, table: &str) -> Vec<sqlx::sqlite::SqliteRow> {
    match table {
        "challenges" => sqlx::query("SELECT * FROM challenges ORDER BY id")
            .fetch_all(pool)
            .await
            .expect("snapshot challenges"),
        "challenge_sessions" => sqlx::query("SELECT * FROM challenge_sessions ORDER BY id")
            .fetch_all(pool)
            .await
            .expect("snapshot challenge_sessions"),
        "quiz_sessions" => sqlx::query("SELECT * FROM quiz_sessions ORDER BY id")
            .fetch_all(pool)
            .await
            .expect("snapshot quiz_sessions"),
        other => panic!("unknown snapshot table {other}"),
    }
}

async fn snapshot_tables(pool: &sqlx::SqlitePool) -> Value {
    let mut tables = Map::new();
    for table in ["challenges", "challenge_sessions", "quiz_sessions"] {
        let rows = fetch_rows(pool, table).await;
        let mut values = Vec::with_capacity(rows.len());
        for row in rows {
            let columns = row.columns();
            let mut object = Map::new();
            for (index, column) in columns.iter().enumerate() {
                let name = column.name().to_string();
                let value = if let Ok(Some(value)) = row.try_get::<Option<i64>, _>(index) {
                    Value::Number(value.into())
                } else if let Ok(Some(value)) = row.try_get::<Option<f64>, _>(index) {
                    Value::Number(
                        serde_json::Number::from_f64(value)
                            .unwrap_or_else(|| serde_json::Number::from(0)),
                    )
                } else if let Ok(Some(value)) = row.try_get::<Option<String>, _>(index) {
                    Value::String(value)
                } else if let Ok(Some(value)) = row.try_get::<Option<bool>, _>(index) {
                    Value::Bool(value)
                } else {
                    Value::Null
                };
                object.insert(name, value);
            }
            values.push(Value::Object(object));
        }
        tables.insert(table.to_string(), Value::Array(values));
    }
    Value::Object(tables)
}

/// Seed the challenge corpus and the three guest users the capture logs in as
/// (Alpha/Beta/Gamma, ids 1-3) so fixture ids and session ids line up.
async fn seed_fixture(env: &Env) -> HashMap<&'static str, String> {
    let corpus: Vec<Value> = serde_json::from_str(CORPUS).expect("questions.json is an array");
    sqlx::query("DELETE FROM questions WHERE id IN (SELECT id FROM questions)")
        .execute(&env.pool)
        .await
        .expect("clear fixture questions");
    for question in &corpus {
        let id = question["id"].as_i64().expect("question id");
        sqlx::query(
            "INSERT INTO questions \
             (id, class_level, subject, topic, sub_topic, strand, difficulty, question, \
              option_a, option_b, option_c, option_d, answer_index, explanation, \
              question_type, image_url, is_active, times_answered, times_correct) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, 1, 0, 0)",
        )
        .bind(id)
        .bind(question["class_level"].as_str().expect("class_level"))
        .bind(question["subject"].as_str().expect("subject"))
        .bind(question["topic"].as_str().expect("topic"))
        .bind(question.get("sub_topic").and_then(Value::as_str))
        .bind(question["strand"].as_str().expect("strand"))
        .bind(question["difficulty"].as_str().expect("difficulty"))
        .bind(question["question"].as_str().expect("question"))
        .bind(option_text(question, "option_a"))
        .bind(option_text(question, "option_b"))
        .bind(option_text(question, "option_c"))
        .bind(option_text(question, "option_d"))
        .bind(question["answer_index"].as_i64().expect("answer_index"))
        .bind(question.get("explanation").and_then(Value::as_str).unwrap_or(""))
        .bind(question["question_type"].as_str().expect("question_type"))
        .bind(question.get("image_url").and_then(Value::as_str))
        .execute(&env.pool)
        .await
        .expect("insert fixture question");
    }

    for (id, nickname) in [(1i64, "Alpha"), (2, "Beta"), (3, "Gamma")] {
        sqlx::query(
            "INSERT INTO users (id, nickname, class_level, is_guest, is_active) \
             VALUES (?1, ?2, 'B9', 1, 1)",
        )
        .bind(id)
        .bind(nickname)
        .execute(&env.pool)
        .await
        .expect("seed guest user");
    }

    let mut tokens = HashMap::new();
    for (id, nickname) in [(1i64, "Alpha"), (2, "Beta"), (3, "Gamma")] {
        tokens.insert(nickname, env.token_for(id, false));
    }
    tokens
}

#[tokio::test]
async fn live_challenge_scenario_matches_oracle_except_rejected_partial_submit() {
    let env = Env::new().await;
    let tokens = seed_fixture(&env).await;
    enable_social(&env).await;

    let scenario: Value = serde_json::from_str(SCENARIO).expect("parse scenario fixture");
    let mut steps = scenario["steps"]
        .as_array()
        .expect("scenario has steps")
        .clone();
    assert_eq!(steps.len(), 23, "scenario capture has 23 steps");

    // BUG-043 intentionally rejects the oracle's three-answer submission to
    // a twelve-question challenge. Keep the captured fixture immutable, but
    // spell out its changed response and the absence of its downstream rows.
    // All other request/response fields and database rows remain compared.
    let mut partial_rejected = false;
    for step in &mut steps {
        if step["name"] == "submit_second_without_join" {
            partial_rejected = true;
            step["response"]["status"] = serde_json::json!(400);
            step["response"]["body"] = serde_json::json!({"detail":"Submit exactly one answer for every challenge question"});
        }
        if partial_rejected {
            for table in ["challenge_sessions", "quiz_sessions"] {
                step["db"][table]
                    .as_array_mut()
                    .expect("fixture table")
                    .retain(|row| row["id"] != 3);
            }
            if matches!(
                step["name"].as_str(),
                Some("compare_second_user2" | "compare_expired_user3")
            ) {
                step["response"]["body"]["leaderboard"] = serde_json::json!([]);
                step["response"]["body"]["player_count"] = serde_json::json!(0);
            }
        }
    }

    let mut codes: Vec<String> = Vec::new();
    let mut failures: Vec<String> = Vec::new();

    for (index, step) in steps.iter().enumerate() {
        let name = step["name"].as_str().unwrap_or("<unnamed>");

        if step["request"].is_null() {
            // expire_current: move the newest challenge into the past, exactly
            // like capture.py, then compare the DB snapshot.
            let code = codes.last().cloned().expect("expiry step needs a code");
            sqlx::query("UPDATE challenges SET expires_at = ?1 WHERE code = ?2")
                .bind("2020-01-01 00:00:00.000000")
                .bind(&code)
                .execute(&env.pool)
                .await
                .expect("expire challenge in replay");
        } else {
            let request = &step["request"];
            let method = request["method"].as_str().expect("method");
            let template = request["path"].as_str().expect("path");
            let current = codes.last().cloned().unwrap_or_default();
            let mut path = template.replace("<code>", &current);
            if name.ends_with("_lowercase") {
                path = path.replace(&current, &current.to_lowercase());
            }

            let auth = request["auth"].as_str().expect("auth");
            let token = if auth == "none" {
                None
            } else {
                Some(
                    tokens
                        .get(auth)
                        .unwrap_or_else(|| panic!("unknown auth nickname {auth}"))
                        .clone(),
                )
            };
            let body = request.get("body").cloned();

            let (status, _, actual) = env
                .call(method, &path, token.as_deref(), body.as_ref())
                .await;

            if method == "POST" && path.ends_with("/create") && status == 200 {
                let code = actual["code"].as_str().expect("create response has code");
                if !codes.iter().any(|existing| existing == code) {
                    codes.push(code.to_string());
                }
            }

            let expected = step["response"]["body"].clone();
            let expected_status = step["response"]["status"]
                .as_u64()
                .expect("expected status");

            let mut expected = expected;
            let mut actual = actual;
            scrub_codes(&mut expected, &codes);
            scrub_codes(&mut actual, &codes);

            if status.as_u16() as u64 != expected_status || expected != actual {
                failures.push(format!(
                    "step {index} ({name}): HTTP {status} != {expected_status}\n\
                     path: {method} {path}\n\
                     expected: {expected}\n\
                     actual:   {actual}"
                ));
            }
        }

        // DB snapshot after every step (including the expiry step).
        let expected_db = step["db"].clone();
        let actual_db = snapshot_tables(&env.pool).await;
        let mut expected_db = expected_db;
        let mut actual_db = actual_db;
        scrub_db(&mut expected_db, &codes);
        scrub_db(&mut actual_db, &codes);
        if expected_db != actual_db {
            failures.push(format!(
                "step {index} ({name}): DB snapshot diverges\n\
                 expected: {expected_db}\n\
                 actual:   {actual_db}"
            ));
        }
    }

    assert!(
        failures.is_empty(),
        "{} challenge parity divergences:\n\n{}",
        failures.len(),
        failures.join("\n\n")
    );
}

/// Family controls are additive to the challenge contract: the parity fixtures
/// represent households that have opted in, so seed a private-by-default family
/// with social permissions enabled for every fixture account.
async fn enable_social(env: &Env) {
    sqlx::query(
        "INSERT INTO family_accounts (user_id, alias, pin_hash, created_at)
         SELECT id, 'kwiz-parity-' || id, 'x', 0 FROM users
         WHERE NOT EXISTS (SELECT 1 FROM family_accounts a WHERE a.user_id = users.id)",
    )
    .execute(&env.pool)
    .await
    .expect("seed family_accounts");
    sqlx::query(
        "INSERT INTO family_members (family_id, user_id, role, joined_at)
         SELECT a.id, a.user_id, 'guardian', 0 FROM family_accounts a
         WHERE NOT EXISTS (SELECT 1 FROM family_members m WHERE m.family_id = a.id AND m.user_id = a.user_id)",
    )
    .execute(&env.pool)
    .await
    .expect("seed family_members");
    sqlx::query(
        "INSERT INTO family_permissions (family_id, leaderboard, challenges, duels, sharing, profile_visible)
         SELECT id, 1, 1, 1, 1, 1 FROM family_accounts
         WHERE NOT EXISTS (SELECT 1 FROM family_permissions p WHERE p.family_id = family_accounts.id)
         ON CONFLICT(family_id) DO UPDATE
         SET leaderboard = 1, challenges = 1, duels = 1, sharing = 1, profile_visible = 1",
    )
    .execute(&env.pool)
    .await
    .expect("seed family_permissions");
}

#[tokio::test]
async fn live_challenge_question_ids_match_python_rng() {
    // The very first create must draw exactly the ids the Python oracle picked
    // for B9/Mathematics (validates the vendored MT19937 + ordering).
    let env = Env::new().await;
    let tokens = seed_fixture(&env).await;
    enable_social(&env).await;

    let (status, _, body) = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(tokens.get("Alpha").unwrap()),
            Some(&serde_json::json!({"class_level": "B9", "subject": "Mathematics"})),
        )
        .await;
    assert_eq!(status, 200, "create failed: {body}");
    let code = body["code"].as_str().expect("code");
    let (status, _, questions) = env
        .call(
            "GET",
            &format!("/quiz/challenge/{code}/questions"),
            Some(tokens.get("Alpha").unwrap()),
            None,
        )
        .await;
    assert_eq!(status, 200, "questions failed: {questions}");
    let ids: Vec<i64> = questions["questions"]
        .as_array()
        .expect("questions array")
        .iter()
        .map(|question| question["id"].as_i64().expect("question id"))
        .collect();
    assert_eq!(
        ids,
        vec![4, 5, 6, 9, 101, 108, 110, 113, 115, 116, 118, 122],
        "challenge pack does not match the Python RNG draw"
    );
}

#[tokio::test]
async fn live_challenge_lowercase_code_and_expiry_compare() {
    // The oracle serves the same pack for an uppercase/lowercase code, and a
    // still-comparable expired challenge keeps serving its leaderboard while
    // reads/submits return 410.
    let env = Env::new().await;
    let tokens = seed_fixture(&env).await;
    enable_social(&env).await;

    let (_, _, created) = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(tokens.get("Alpha").unwrap()),
            Some(&serde_json::json!({"class_level": "B9", "subject": "Mathematics"})),
        )
        .await;
    let code = created["code"].as_str().expect("code").to_string();
    let upper = format!("/quiz/challenge/{code}/questions");
    let lower = format!("/quiz/challenge/{}/questions", code.to_lowercase());
    let (upper_status, _, upper_body) = env
        .call("GET", &upper, Some(tokens.get("Alpha").unwrap()), None)
        .await;
    let (lower_status, _, lower_body) = env
        .call("GET", &lower, Some(tokens.get("Alpha").unwrap()), None)
        .await;
    assert_eq!(upper_status, 200);
    assert_eq!(lower_status, 200);
    assert_eq!(
        upper_body, lower_body,
        "lowercase code must serve the same pack"
    );

    // Expire the challenge, then read questions/submit (410) but still compare.
    sqlx::query("UPDATE challenges SET expires_at = ?1 WHERE code = ?2")
        .bind("2020-01-01 00:00:00.000000")
        .bind(&code)
        .execute(&env.pool)
        .await
        .expect("expire");
    let (status, _, body) = env
        .call("GET", &upper, Some(tokens.get("Alpha").unwrap()), None)
        .await;
    assert_eq!(status, 410, "expired questions must be 410, got {body}");
    let (status, _, body) = env
        .call(
            "POST",
            &format!("/quiz/challenge/{code}/submit"),
            Some(tokens.get("Alpha").unwrap()),
            Some(&serde_json::json!([])),
        )
        .await;
    assert_eq!(status, 410, "expired submit must be 410, got {body}");
    let (status, _, body) = env
        .call(
            "GET",
            &format!("/quiz/challenge/{code}/compare"),
            Some(tokens.get("Alpha").unwrap()),
            None,
        )
        .await;
    assert_eq!(status, 200, "expired compare must still work, got {body}");
    assert!(
        body["leaderboard"].is_array(),
        "compare needs a leaderboard"
    );
}

#[test]
fn scenario_fixture_is_scrubbed_and_complete() {
    let scenario: Value = serde_json::from_str(SCENARIO).expect("parse scenario fixture");
    let steps = scenario["steps"].as_array().expect("steps");
    assert_eq!(steps.len(), 23);
    let names: HashSet<&str> = steps
        .iter()
        .map(|step| step["name"].as_str().expect("name"))
        .collect();
    for expected in [
        "create_first",
        "questions_first_user1",
        "questions_first_anon",
        "questions_first_user2_lowercase",
        "submit_first_user1",
        "submit_first_duplicate",
        "submit_second_user2_all_wrong",
        "questions_finished_user3",
        "submit_finished_user3",
        "compare_first_user1",
        "compare_first_user2",
        "compare_first_anon",
        "create_insufficient_questions",
        "create_anonymous",
        "create_second",
        "submit_invalid_question_ids",
        "questions_second_anon",
        "submit_second_without_join",
        "compare_second_user2",
        "expire_second",
        "questions_expired_user3",
        "submit_expired_user3",
        "compare_expired_user3",
    ] {
        assert!(names.contains(expected), "scenario is missing {expected}");
    }
}

#[tokio::test]
async fn duel_subjects_match_active_exact_subjects_and_same_room_pack() {
    let env = Env::new().await;
    let host = env
        .register("AvailabilityHost", "availability-password-123")
        .await;
    let guest = env.guest("AvailabilityGuest").await;
    // Make a complete Physics/ICT/Computing pool, but only 11 active
    // Elective Mathematics questions. These are disposable test records.
    for (subject, active_count, offset) in [
        ("Physics", 12, 1000),
        ("ICT", 12, 2000),
        ("Computing", 12, 3000),
        ("Elective Mathematics", 11, 4000),
    ] {
        for i in 0..12 {
            sqlx::query(
                "INSERT INTO questions (id, class_level, subject, topic, strand, difficulty,
                 question, option_a, option_b, option_c, option_d, answer_index, explanation,
                 is_active, question_type)
                 VALUES (?1, 'S1', ?2, 'Fixture', 'Fixture', 'Easy', ?3,
                         'A', 'B', 'C', 'D', 0, 'Fixture', ?4, 'mcq')",
            )
            .bind(offset + i)
            .bind(subject)
            .bind(format!("Fixture {subject} {i}"))
            .bind(i < active_count)
            .execute(&env.pool)
            .await
            .expect("seed availability fixture");
        }
    }
    let before = snapshot_tables(&env.pool).await;
    let (status, _, available) = env.get("/quiz/challenge/subjects", None).await;
    assert_eq!(status, 200);
    assert_eq!(
        available["S1"],
        serde_json::json!(["Computing", "ICT", "Physics"])
    );
    assert_eq!(
        snapshot_tables(&env.pool).await,
        before,
        "availability is read-only"
    );
    let (status, _, room) = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(&host),
            Some(&serde_json::json!({"class_level": "S1", "subject": "Physics"})),
        )
        .await;
    assert_eq!(status, 200, "{room}");
    let code = room["code"].as_str().unwrap();
    let path = format!("/quiz/challenge/{code}/questions");
    let (status, _, host_pack) = env.get(&path, Some(&host)).await;
    assert_eq!(status, 200);
    assert_eq!(host_pack["questions"].as_array().unwrap().len(), 12);
    assert!(host_pack["questions"]
        .as_array()
        .unwrap()
        .iter()
        .all(|q| q["class_level"] == "S1" && q["subject"] == "Physics"));
    let (status, _, guest_pack) = env.get(&path, Some(&guest)).await;
    assert_eq!(status, 200);
    assert_eq!(guest_pack, host_pack);

    // Availability follows a withdrawal immediately; Create is authoritative
    // even if the selection came from an earlier menu.
    sqlx::query("UPDATE questions SET is_active = 0 WHERE id = 1000")
        .execute(&env.pool)
        .await
        .unwrap();
    let (_, _, updated) = env.get("/quiz/challenge/subjects", None).await;
    assert_eq!(updated["S1"], serde_json::json!(["Computing", "ICT"]));
    let (status, _, _) = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(&host),
            Some(&serde_json::json!({"class_level": "S1", "subject": "Physics"})),
        )
        .await;
    assert_eq!(status, 400);
    let (status, _, _) = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(&host),
            Some(&serde_json::json!({"class_level": "S1", "subject": "Elective Mathematics"})),
        )
        .await;
    assert_eq!(status, 400);
}
