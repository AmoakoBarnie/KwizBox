//! Phase 9 administrator parity/security suite.
//!
//! Expectations were captured from the Python oracle
//! (`backend/src/routes/admin.py` + `schemas_admin.py`) running against the
//! same `tests/fixtures/admin/seed.sql`, including the Python quirks:
//!   * `status=active` means "has a password hash", `status=disabled` is a no-op;
//!   * `/admin/leaderboard?scope=daily` ignores class/school filters and includes
//!     guests/abandoned sessions;
//!   * weekly/monthly leaderboards ignore `school_code`;
//!   * CSV floats render like Python (`1.0`, not `1`) and formula-leading cells
//!     are prefixed with an apostrophe;
//!   * `count=0` on school-code creation still creates one code (max(1, count)).

#[path = "common/admin_harness.rs"]
mod admin_harness;

use admin_harness::AdminEnv;
use serde_json::{json, Value};

/// Insert a registered account with no password hash, mirroring the oracle probe.
/// This is what makes the Python `status=active` quirk observable.
async fn insert_nohash_user(env: &AdminEnv) {
    sqlx::query(
        "INSERT INTO users (id, nickname, is_guest, is_active, created_at, class_level, \
         school_code, lifetime_score, total_questions, total_correct) \
         VALUES (9, 'nohash', 0, 1, '2026-12-09 08:00:00.000000', 'B6', 'GH-00002', 0, 0, 0)",
    )
    .execute(&env.pool)
    .await
    .expect("insert nohash user");
}

async fn insert_formula_user(env: &AdminEnv) {
    sqlx::query(
        "INSERT INTO users (id, nickname, is_guest, is_active, created_at, class_level) \
         VALUES (10, '=cmd|'' /C calc''!A0', 0, 1, '2026-12-10 13:00:00.000000', 'B4')",
    )
    .execute(&env.pool)
    .await
    .expect("insert formula user");
}

fn ids(body: &Value) -> Vec<i64> {
    body.as_array()
        .expect("array")
        .iter()
        .map(|entry| entry["id"].as_i64().expect("id"))
        .collect()
}

fn nicknames(body: &Value) -> Vec<&str> {
    body.as_array()
        .expect("array")
        .iter()
        .map(|entry| entry["nickname"].as_str().expect("nickname"))
        .collect()
}

// ---------------------------------------------------------------------------
// Auth and the ROLE_PERMISSIONS matrix
// ---------------------------------------------------------------------------

#[tokio::test]
async fn admin_auth_and_permission_matrix() {
    let env = AdminEnv::new().await;

    // No token / malformed token / regular user token / inactive admin.
    let (status, _, body) = env.call("GET", "/admin/users", None, None).await;
    assert_eq!(status, 401, "no token: {body}");
    let (status, _, body) = env
        .call("GET", "/admin/users", Some("not.a.token"), None)
        .await;
    assert_eq!(status, 401, "garbage token: {body}");
    let user_token = env.user_token(1);
    let (status, _, body) = env
        .call("GET", "/admin/users", Some(&user_token), None)
        .await;
    assert_eq!(status, 401, "user token on admin route: {body}");

    let retired_password = env
        .credentials()
        .pointer("/admins/retired")
        .and_then(Value::as_str)
        .expect("retired password");
    let (status, _, body) = env
        .raw(
            "POST",
            "/admin/token",
            None,
            Some(&json!({ "username": "retired", "password": retired_password })),
        )
        .await;
    assert_eq!(status, 401, "inactive admin login: {body}");

    let super_token = env.super_token().await;
    let qmanager = env.qmanager_token().await;
    let smanager = env.smanager_token().await;
    let moderator = env.moderator_token().await;

    let cases: &[(&str, &str, u16)] = &[
        // endpoint, token, expected status
        ("/admin/dashboard", "super", 200),
        ("/admin/dashboard", "qmanager", 403),
        ("/admin/dashboard", "smanager", 200),
        ("/admin/dashboard", "moderator", 200),
        ("/admin/users", "super", 200),
        ("/admin/users", "qmanager", 403),
        ("/admin/users", "smanager", 200),
        ("/admin/users", "moderator", 200),
        ("/admin/users/1", "super", 200),
        ("/admin/users/1", "qmanager", 403),
        ("/admin/users/1", "smanager", 200),
        ("/admin/users/1", "moderator", 200),
        ("/admin/questions", "super", 200),
        ("/admin/questions", "qmanager", 200),
        ("/admin/questions", "smanager", 403),
        ("/admin/questions", "moderator", 403),
        ("/admin/school-codes", "super", 200),
        ("/admin/school-codes", "qmanager", 403),
        ("/admin/school-codes", "smanager", 200),
        ("/admin/school-codes", "moderator", 403),
        ("/admin/leaderboard", "super", 200),
        ("/admin/leaderboard", "qmanager", 200),
        ("/admin/leaderboard", "smanager", 200),
        ("/admin/leaderboard", "moderator", 200),
        ("/admin/monitor", "super", 200),
        ("/admin/monitor", "qmanager", 200),
        ("/admin/monitor", "smanager", 200),
        ("/admin/monitor", "moderator", 200),
        ("/admin/settings", "super", 200),
        ("/admin/settings", "qmanager", 403),
        ("/admin/settings", "smanager", 403),
        ("/admin/settings", "moderator", 403),
        ("/admin/audit", "super", 200),
        ("/admin/audit", "qmanager", 403),
        ("/admin/audit", "smanager", 403),
        ("/admin/audit", "moderator", 403),
        ("/admin/export/users", "super", 200),
        ("/admin/export/users", "qmanager", 403),
        ("/admin/export/users", "smanager", 403),
        ("/admin/export/users", "moderator", 403),
        ("/admin/admins", "super", 200),
        ("/admin/admins", "qmanager", 403),
        ("/admin/admins", "smanager", 200),
        ("/admin/admins", "moderator", 200),
        ("/admin/me", "super", 200),
        ("/admin/me", "qmanager", 200),
        ("/admin/me", "smanager", 200),
        ("/admin/me", "moderator", 200),
    ];

    for (endpoint, role, expected) in cases {
        let token = match *role {
            "super" => super_token.as_str(),
            "qmanager" => qmanager.as_str(),
            "smanager" => smanager.as_str(),
            "moderator" => moderator.as_str(),
            other => panic!("unknown role {other}"),
        };
        // Export endpoints return CSV, not JSON.
        if endpoint.starts_with("/admin/export/") {
            let (status, headers, text) = env.raw("GET", endpoint, Some(token), None).await;
            assert_eq!(
                status, *expected,
                "GET {endpoint} as {role} (expected {expected})"
            );
            if status == 200 {
                let content_type = headers
                    .get("content-type")
                    .and_then(|value| value.to_str().ok())
                    .unwrap_or("");
                assert!(
                    content_type.starts_with("text/csv"),
                    "{endpoint}: {content_type}"
                );
                assert!(!text.is_empty(), "{endpoint} produced an empty body");
            }
            continue;
        }
        let (status, _, body) = env.call("GET", endpoint, Some(token), None).await;
        assert_eq!(
            status, *expected,
            "GET {endpoint} as {role} (expected {expected}): {body}"
        );
    }

    // Mutating endpoints use the same permission dependency.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&qmanager),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "T",
                "difficulty": "Easy", "question": "Q", "options": ["A", "B", "C", "D"],
                "answer_index": 0
            })),
        )
        .await;
    assert_eq!(status, 200, "qmanager creating a question: {body}");
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/users/4/status",
            Some(&qmanager),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 403, "qmanager changing a user: {body}");
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/school-codes",
            Some(&moderator),
            Some(&json!({ "name": "X" })),
        )
        .await;
    assert_eq!(status, 403, "moderator creating school codes: {body}");
    let (status, _, body) = env
        .post_json(
            "PUT",
            "/admin/settings/maintenance_mode",
            Some(&smanager),
            Some(&json!({ "value": "true" })),
        )
        .await;
    assert_eq!(status, 403, "smanager changing settings: {body}");
    let (status, _, body) = env
        .delete("DELETE", "/admin/cleanup/guests", Some(&qmanager), None)
        .await;
    assert_eq!(status, 403, "qmanager cleaning guests: {body}");

    // Super admin can perform the mutations.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&super_token),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "T",
                "difficulty": "Easy", "question": "Q", "options": ["A", "B", "C", "D"],
                "answer_index": 0
            })),
        )
        .await;
    assert_eq!(status, 200, "super creating a question: {body}");
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

#[tokio::test]
async fn dashboard_counts_and_recent_activity() {
    let env = AdminEnv::new().await;
    // The captured oracle seed remains historical (2026-12-11). Move only
    // this test's last-played window to the current UTC clock so its original
    // three active registered players stay meaningful on later CI runs.
    sqlx::query("UPDATE users SET last_played = CASE WHEN id IN (1,5,7) THEN CURRENT_TIMESTAMP ELSE datetime('now','-7 days') END WHERE last_played IS NOT NULL")
        .execute(&env.pool).await.unwrap();
    let token = env.super_token().await;
    let (status, _, body) = env
        .call("GET", "/admin/dashboard", Some(&token), None)
        .await;
    assert_eq!(status, 200);

    assert_eq!(body["registered_users"], 6);
    assert_eq!(body["active_players"], 3);
    assert_eq!(body["online_players"], 1);
    assert_eq!(body["total_questions"], 8);
    assert_eq!(body["active_questions"], 7);
    assert_eq!(body["schools"], 3);
    assert_eq!(body["games_played"], 6);
    assert_eq!(body["avg_accuracy"], 0.7387);
    assert_eq!(body["total_school_codes"], 3);

    let recent: Vec<Value> = body["recent_activity"].as_array().expect("recent").clone();
    let expected: Vec<(&str, &str)> = vec![
        ("2026-12-07T08:00:00", "grace registered"),
        ("2026-12-03T11:00:00", "qmanager: export.users"),
        ("2026-12-02T10:00:00", "moderator: user.status (user:4)"),
        ("2026-12-01T11:00:00", "heidi registered"),
        ("2026-12-01T10:00:00", "=1+1 registered"),
        (
            "2026-12-01T09:00:00",
            "superadmin: question.create (question:1001)",
        ),
        ("2026-11-25T08:00:00", "dave registered"),
        ("2026-11-20T08:00:00", "bob registered"),
    ];
    assert_eq!(recent.len(), expected.len(), "recent activity: {recent:?}");
    for (entry, (time, text)) in recent.iter().zip(expected) {
        assert_eq!(entry["time"].as_str(), Some(time), "recent time: {entry:?}");
        assert_eq!(entry["text"].as_str(), Some(text), "recent text: {entry:?}");
    }

    // The dashboard's 5-registration window and 15-row cap are observable when
    // a new registered user (no password hash) arrives.
    insert_nohash_user(&env).await;
    let (status, _, body) = env
        .call("GET", "/admin/dashboard", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body["registered_users"], 7);
    assert_eq!(body["active_players"], 3, "nohash has no last_played");
    assert_eq!(body["recent_activity"][0]["text"], "nohash registered");
    assert_eq!(body["recent_activity"].as_array().unwrap().len(), 8);
}

// ---------------------------------------------------------------------------
// Users: filters, pagination and the status=active quirk
// ---------------------------------------------------------------------------

#[tokio::test]
async fn users_list_filters_pagination_and_active_quirk() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;
    insert_nohash_user(&env).await;

    let (status, _, body) = env.call("GET", "/admin/users", Some(&token), None).await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![9, 7, 8, 5, 4, 2, 1]);
    assert_eq!(body[0]["nickname"], "nohash");
    assert_eq!(body[0]["accuracy"], 0.0);
    assert_eq!(body[0]["account_status"], "active");

    // Python: status=active filters password_hash IS NOT NULL; the disabled
    // dave row still appears because he has a hash. status=disabled is a no-op.
    let (status, _, body) = env
        .call("GET", "/admin/users?status=active", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![7, 8, 5, 4, 2, 1]);
    assert_eq!(
        nicknames(&body),
        vec!["grace", "heidi", "=1+1", "dave", "bob", "alice"]
    );

    let (status, _, body) = env
        .call("GET", "/admin/users?status=disabled", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![9, 7, 8, 5, 4, 2, 1]);

    let (status, _, body) = env
        .call("GET", "/admin/users?search=ali", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![1]);

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/users?school_code=GH-00002",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![9, 5, 4]);

    // limit/offset paginate the same created_at DESC ordering; a negative LIMIT
    // means "no limit" in SQLite (and in Python's .limit()).
    let (status, _, body) = env
        .call("GET", "/admin/users?limit=2&offset=2", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![8, 5]);
    let (status, _, body) = env
        .call("GET", "/admin/users?limit=-1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body).len(), 7);

    // is_online reflects an active session (alice has session 2).
    assert_eq!(body[0]["is_online"], false);
    let (status, _, body) = env
        .call("GET", "/admin/users?limit=1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body[0]["nickname"], "nohash");
    let (status, _, body) = env
        .call("GET", "/admin/users?limit=1&offset=6", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body[0]["nickname"], "alice");
    assert_eq!(body[0]["is_online"], true);
}

// ---------------------------------------------------------------------------
// User detail and status changes
// ---------------------------------------------------------------------------

#[tokio::test]
async fn user_detail_games_and_status_audit() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    let (status, _, body) = env.call("GET", "/admin/users/1", Some(&token), None).await;
    assert_eq!(status, 200);
    assert_eq!(body["nickname"], "alice");
    assert_eq!(body["school"], "School A");
    assert_eq!(body["school_code"], "GH-00001");
    assert_eq!(body["lifetime_score"], 500);
    assert_eq!(body["total_questions"], 100);
    assert_eq!(body["total_correct"], 80);
    assert_eq!(body["accuracy"], 0.8);
    assert_eq!(body["current_streak"], 5);
    assert_eq!(body["longest_streak"], 12);
    assert_eq!(body["account_status"], "active");
    assert_eq!(body["games_played"], 3);
    assert_eq!(body["mastered_count"], 1);
    assert_eq!(body["subject_accuracy"][0]["subject"], "Mathematics");
    assert_eq!(body["subject_accuracy"][0]["questions"], 100);
    assert_eq!(body["subject_accuracy"][0]["accuracy"], 0.8);

    // Python `record_from_session` reports the full ended_at/created_at
    // timestamp, not a date-only string.
    let games: Vec<Value> = body["games"].as_array().expect("games").clone();
    assert_eq!(games.len(), 3);
    assert_eq!(games[0]["id"], 2);
    assert_eq!(games[0]["date"], "2026-12-11T12:40:00");
    assert_eq!(games[0]["status"], "active");
    assert_eq!(games[0]["accuracy"], 0.5);
    assert_eq!(games[1]["id"], 1);
    assert_eq!(games[1]["date"], "2026-12-11T10:10:00");
    assert_eq!(games[1]["score"], 120);
    assert_eq!(games[2]["id"], 6);
    assert_eq!(games[2]["date"], "2026-10-31T10:10:00");

    let (status, _, body) = env
        .call("GET", "/admin/users/9999", Some(&token), None)
        .await;
    assert_eq!(status, 404);
    assert_eq!(body["detail"], "user not found");

    // Disabling writes Python-cased "active=False"; re-activating writes "True".
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/users/4/status",
            Some(&token),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["detail"], "ok");
    assert_eq!(body["account_status"], "disabled");
    assert!(!env.user_is_active("dave").await);
    let audits = env.audit_actions().await;
    assert!(
        audits.iter().any(|(action, target, detail)| {
            action == "user.status"
                && target.as_deref() == Some("user:4")
                && detail.as_deref() == Some("active=False")
        }),
        "audit: {audits:?}"
    );

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/users/4/status",
            Some(&token),
            Some(&json!({ "is_active": true })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert!(env.user_is_active("dave").await);
    assert!(
        env.audit_actions()
            .await
            .iter()
            .any(|(_, target, detail)| target.as_deref() == Some("user:4")
                && detail.as_deref() == Some("active=True")),
        "audit should record re-activation"
    );

    // Guests and missing users are 404.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/users/3/status",
            Some(&token),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 404, "guest status change: {body}");
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/users/9999/status",
            Some(&token),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 404, "missing user status change: {body}");
}

// ---------------------------------------------------------------------------
// Questions: listing, filters, CRUD, validation and audit
// ---------------------------------------------------------------------------

#[tokio::test]
async fn questions_crud_validation_and_audit() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    let (status, _, body) = env
        .call("GET", "/admin/questions", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    let questions: Vec<Value> = body.as_array().expect("questions").clone();
    assert_eq!(questions.len(), 8);
    assert_eq!(questions[0]["id"], 1001);
    assert_eq!(questions[0]["correct_rate"], 0.7);
    assert_eq!(questions[1]["correct_rate"], Value::Null);
    assert_eq!(questions[2]["question_type"], "true_false");
    assert_eq!(questions[2]["options"], json!(["True", "False"]));
    assert_eq!(questions[3]["image_url"], "/media/questions/lever.svg");
    assert_eq!(questions[4]["is_active"], false);
    assert_eq!(questions[5]["correct_rate"], Value::Null);

    // Filters combine with AND; is_active=true is an exact boolean filter.
    let (status, _, body) = env
        .call(
            "GET",
            "/admin/questions?class_level=B5&subject=Science&difficulty=Easy&question_type=true_false&is_active=true",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![1003]);

    let (status, _, body) = env
        .call("GET", "/admin/questions?search=lever", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![1004]);

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/questions?limit=3&offset=5",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![1006, 1007, 1008]);
    let (status, _, body) = env
        .call("GET", "/admin/questions?limit=-1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 8);

    // Creates: mcq, true_false (2 options) and image_mcq.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "Parity",
                "sub_topic": "Test", "strand": "Number", "difficulty": "Easy",
                "question": "Parity question?", "options": ["A", "B", "C", "D"],
                "answer_index": 1, "explanation": "expl", "question_type": "mcq"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["id"], 1009);
    assert_eq!(body["sub_topic"], "Test");
    assert_eq!(body["strand"], "Number");
    assert_eq!(body["options"], json!(["A", "B", "C", "D"]));
    assert_eq!(body["is_active"], true);

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B5", "subject": "Science", "topic": "Forces",
                "difficulty": "Medium", "question": "True or false?",
                "options": ["True", "False"], "answer_index": 0,
                "question_type": "true_false"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["id"], 1010);
    assert_eq!(body["options"], json!(["True", "False"]));

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B6", "subject": "English", "topic": "Grammar",
                "difficulty": "Hard", "question": "Image?",
                "options": ["A", "B", "C", "D"], "answer_index": 2,
                "question_type": "image_mcq", "image_url": "/media/x.svg"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["id"], 1011);
    assert_eq!(body["image_url"], "/media/x.svg");

    // Semantic validation: 400 with the Python message.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "T",
                "difficulty": "Easy", "question": "Q", "options": ["A", "B"],
                "answer_index": 0
            })),
        )
        .await;
    assert_eq!(status, 400, "mcq defaults and rejects 2 options: {body}");
    assert_eq!(body["detail"], "mcq requires exactly 4 non-empty options");

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "T",
                "difficulty": "Easy", "question": "Q", "options": ["A", "B", "C", "D"],
                "answer_index": 0, "question_type": "image_mcq"
            })),
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(body["detail"], "image_mcq requires image_url");

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4", "subject": "Mathematics", "topic": "T",
                "difficulty": "Easy", "question": "Q", "options": ["True", "False"],
                "answer_index": 2, "question_type": "true_false"
            })),
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(
        body["detail"],
        "true_false answer_index must be 0 (True) or 1 (False)"
    );

    // Pydantic pattern failures: 422 with the FastAPI error body.
    let bad_class = json!({
        "class_level": "X1", "subject": "Mathematics", "topic": "T",
        "difficulty": "Easy", "question": "Q", "options": ["A", "B", "C", "D"],
        "answer_index": 0
    });
    let (status, _, body) = env
        .post_json("POST", "/admin/questions", Some(&token), Some(&bad_class))
        .await;
    assert_eq!(status, 422, "{body}");
    assert_eq!(
        body,
        json!({"detail": [{
            "type": "string_pattern_mismatch",
            "loc": ["body", "class_level"],
            "msg": "String should match pattern '^(B4|B5|B6|B7|B8|B9|S1|S2|S3)$'",
            "input": "X1",
            "ctx": { "pattern": "^(B4|B5|B6|B7|B8|B9|S1|S2|S3)$" }
        }]})
    );

    let bad_subject = json!({
        "class_level": "B4", "subject": "Nope", "topic": "T",
        "difficulty": "Easy", "question": "Q", "options": ["A", "B", "C", "D"],
        "answer_index": 0
    });
    let (status, _, body) = env
        .post_json("POST", "/admin/questions", Some(&token), Some(&bad_subject))
        .await;
    assert_eq!(status, 422);
    assert_eq!(body["detail"][0]["type"], "string_pattern_mismatch");
    assert_eq!(body["detail"][0]["loc"][1], "subject");

    let bad_difficulty = json!({
        "class_level": "B4", "subject": "Mathematics", "topic": "T",
        "difficulty": "Extreme", "question": "Q", "options": ["A", "B", "C", "D"],
        "answer_index": 0
    });
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&bad_difficulty),
        )
        .await;
    assert_eq!(status, 422);
    assert_eq!(body["detail"][0]["loc"][1], "difficulty");

    // Updates: partial fields, option replacement, type change, 404/400.
    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/questions/1001",
            Some(&token),
            Some(&json!({ "difficulty": "Hard", "explanation": "updated" })),
        )
        .await;
    assert_eq!(status, 200, "update 1001: {body}");
    assert_eq!(body["difficulty"], "Hard", "update 1001 body: {body}");
    assert_eq!(body["explanation"], "updated");
    assert_eq!(body["options"], json!(["1/2", "1/4", "2/3", "3/4"]));

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/questions/1001",
            Some(&token),
            Some(&json!({ "options": ["X", "Y", "Z", "W"], "answer_index": 3 })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["options"], json!(["X", "Y", "Z", "W"]));
    assert_eq!(body["answer_index"], 3);

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/questions/1001",
            Some(&token),
            Some(&json!({
                "question_type": "true_false", "options": ["Yes", "No"], "answer_index": 0
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["question_type"], "true_false");
    assert_eq!(body["options"], json!(["Yes", "No"]));

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/questions/9999",
            Some(&token),
            Some(&json!({ "difficulty": "Easy" })),
        )
        .await;
    assert_eq!(status, 404);
    assert_eq!(body["detail"], "question not found");

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/questions/1001",
            Some(&token),
            Some(&json!({ "options": ["A", "B"], "answer_index": 0 })),
        )
        .await;
    assert_eq!(status, 200, "true_false accepts two options: {body}");
    assert_eq!(body["question_type"], "true_false");

    // Delete + toggle.
    let (status, _, body) = env
        .delete_json("DELETE", "/admin/questions/1008", Some(&token), None)
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["detail"], "deleted");
    assert!(!env.question_exists(1008).await);
    let (status, _, _body) = env
        .delete_json("DELETE", "/admin/questions/1008", Some(&token), None)
        .await;
    assert_eq!(status, 404);

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/questions/1002/active",
            Some(&token),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["detail"], "ok");
    assert!(
        env.audit_actions()
            .await
            .iter()
            .any(
                |(_, target, detail)| target.as_deref() == Some("question:1002")
                    && detail.as_deref() == Some("active=False")
            ),
        "question.active audit should use Python casing"
    );
    let (status, _, _body) = env
        .post_json(
            "POST",
            "/admin/questions/9999/active",
            Some(&token),
            Some(&json!({ "is_active": true })),
        )
        .await;
    assert_eq!(status, 404);

    // Audit actions for the CRUD mutations (seed rows also exist, so assert
    // the specific entries rather than requiring every row to be new).
    let audits = env.audit_actions().await;
    assert!(audits.iter().any(|(action, target, _)| {
        action == "question.create" && target.as_deref() == Some("question:1009")
    }));
    assert!(audits.iter().any(|(action, target, _)| {
        action == "question.update" && target.as_deref() == Some("question:1001")
    }));
    assert!(audits.iter().any(|(action, target, _)| {
        action == "question.delete" && target.as_deref() == Some("question:1008")
    }));
}

// ---------------------------------------------------------------------------
// School codes
// ---------------------------------------------------------------------------

#[tokio::test]
async fn school_codes_crud_and_count_clamp() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    let (status, _, body) = env
        .call("GET", "/admin/school-codes", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![3, 2, 1]); // created_at DESC

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/school-codes",
            Some(&token),
            Some(&json!({
                "name": "Custom School", "school": "School C", "code": "GH-CUSTOM1"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    let created = body.as_array().expect("one code");
    assert_eq!(created.len(), 1);
    assert_eq!(created[0]["code"], "GH-CUSTOM1");
    assert_eq!(created[0]["name"], "Custom School");
    assert_eq!(created[0]["school"], "School C");
    assert_eq!(created[0]["is_active"], true);
    assert_eq!(created[0]["used_count"], 0);
    assert_eq!(created[0]["users_using"], 0);

    // Bulk creation ignores a custom code when count != 1 and generates
    // GH-XXXXXX codes (Python's alphabet is uppercase+digits).
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/school-codes",
            Some(&token),
            Some(&json!({ "name": "Bulk", "count": 3, "code": "GH-IGNOREME" })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    let bulk = body.as_array().expect("bulk codes");
    assert_eq!(bulk.len(), 3);
    let mut codes: Vec<&str> = bulk
        .iter()
        .map(|entry| entry["code"].as_str().unwrap())
        .collect();
    codes.sort();
    assert_eq!(codes.len(), 3);
    for code in &codes {
        assert!(code.starts_with("GH-"), "unexpected code {code}");
        assert_eq!(code.len(), 8, "unexpected code {code}");
        assert!(code[3..]
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()));
    }
    assert_eq!(
        bulk.iter().filter(|entry| entry["name"] == "Bulk").count(),
        3
    );

    // Python clamps count with max(1, count); 0 and negatives still create one.
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/school-codes",
            Some(&token),
            Some(&json!({ "name": "Zero", "count": 0 })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body.as_array().unwrap().len(), 1);
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/school-codes",
            Some(&token),
            Some(&json!({ "name": "Negative", "count": -3 })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body.as_array().unwrap().len(), 1);

    // PATCH updates and reports users_using; 404 when missing.
    let (status, _, body) = env
        .patch_json(
            "PATCH",
            "/admin/school-codes/1",
            Some(&token),
            Some(&json!({ "is_active": false, "name": "Renamed" })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["name"], "Renamed");
    assert_eq!(body["is_active"], false);
    assert_eq!(body["users_using"], 2); // alice + bob
    let (status, _, body) = env
        .patch_json(
            "PATCH",
            "/admin/school-codes/9999",
            Some(&token),
            Some(&json!({ "name": "X" })),
        )
        .await;
    assert_eq!(status, 404);
    assert_eq!(body["detail"], "code not found");

    let audits = env.audit_actions().await;
    assert!(audits.iter().any(|(action, target, _)| {
        action == "schoolcode.create" && target.as_deref() == Some("code:GH-CUSTOM1")
    }));
    assert!(audits.iter().any(|(action, target, _)| {
        action == "schoolcode.update" && target.as_deref() == Some("code:GH-00001")
    }));
}

// ---------------------------------------------------------------------------
// Leaderboards
// ---------------------------------------------------------------------------

#[tokio::test]
async fn leaderboard_scopes_filters_and_quirks() {
    let env = AdminEnv::new().await;
    // Keep the historical fixture unchanged. Align this test's original
    // daily/weekly/monthly membership to today without changing scores,
    // players, filters, or expected ranking; fixed dates otherwise age out.
    sqlx::query("UPDATE quiz_sessions SET created_at = CASE WHEN id IN (1,2,3,4) THEN CURRENT_TIMESTAMP ELSE datetime('now','-2 days') END")
        .execute(&env.pool).await.unwrap();
    for (kind, period) in [
        ("weekly", kwizbox_backend::timeutil::week_period()),
        ("monthly", kwizbox_backend::timeutil::month_period()),
    ] {
        sqlx::query("UPDATE leaderboard_periods SET period = ?1 WHERE kind = ?2")
            .bind(period)
            .bind(kind)
            .execute(&env.pool)
            .await
            .unwrap();
    }
    let token = env.super_token().await;

    let (status, _, body) = env
        .call("GET", "/admin/leaderboard", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    let entries = body.as_array().expect("entries");
    assert_eq!(entries.len(), 6);
    assert_eq!(entries[0]["nickname"], "alice");
    assert_eq!(entries[0]["lifetime_score"], 500);
    assert_eq!(entries[0]["accuracy"], 0.8);
    assert_eq!(entries[2]["nickname"], "=1+1");
    assert_eq!(entries[2]["lifetime_score"], 250);
    assert_eq!(entries[3]["nickname"], "dave"); // disabled but has lifetime points
    assert_eq!(entries[3]["lifetime_score"], 100);
    assert_eq!(entries[4]["nickname"], "grace");
    assert_eq!(entries[5]["nickname"], "heidi");
    for entry in entries {
        assert_eq!(
            entry.as_object().unwrap().len(),
            5,
            "global entry keys: {entry}"
        );
    }

    // Daily: sums today's sessions, includes guests/abandoned rows, ignores
    // class/school filters (Python quirk).
    let (status, _, body) = env
        .call("GET", "/admin/leaderboard?scope=daily", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    let daily: Vec<Value> = body.as_array().expect("daily").clone();
    assert_eq!(daily.len(), 3);
    assert_eq!(daily[0]["nickname"], "alice");
    assert_eq!(daily[0]["lifetime_score"], 180); // 120 + 60 today
    assert_eq!(daily[1]["nickname"], "bob");
    assert_eq!(daily[1]["lifetime_score"], 70);
    assert_eq!(daily[2]["nickname"], "carol");
    assert_eq!(daily[2]["lifetime_score"], 30); // abandoned session still counted
    assert_eq!(daily[0].as_object().unwrap().len(), 5);

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/leaderboard?scope=daily&class_level=B4&school_code=GH-00001",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 3, "daily ignores filters");

    // Weekly/monthly use leaderboard_periods; school_code is ignored, and the
    // entries carry total_questions/is_guest.
    let (status, _, body) = env
        .call("GET", "/admin/leaderboard?scope=weekly", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    let weekly: Vec<Value> = body.as_array().expect("weekly").clone();
    assert_eq!(weekly.len(), 2);
    assert_eq!(weekly[0]["nickname"], "alice");
    assert_eq!(weekly[0]["lifetime_score"], 250);
    assert_eq!(weekly[0]["total_questions"], 100);
    assert_eq!(weekly[0]["is_guest"], false);
    assert_eq!(weekly[1]["nickname"], "bob");
    assert_eq!(weekly[1]["lifetime_score"], 150);

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/leaderboard?scope=weekly&school_code=GH-00002",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(
        body.as_array().unwrap().len(),
        2,
        "weekly ignores school_code"
    );

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/leaderboard?scope=monthly&class_level=B5",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    let monthly: Vec<Value> = body.as_array().expect("monthly").clone();
    assert_eq!(monthly.len(), 1);
    assert_eq!(monthly[0]["nickname"], "bob");
    assert_eq!(monthly[0]["lifetime_score"], 200);

    // Global class/school filters.
    let (status, _, body) = env
        .call(
            "GET",
            "/admin/leaderboard?class_level=B8&school_code=GH-00002",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    let filtered: Vec<Value> = body.as_array().expect("filtered").clone();
    assert_eq!(filtered.len(), 1);
    assert_eq!(filtered[0]["nickname"], "=1+1");
    assert_eq!(filtered[0]["lifetime_score"], 250);

    let (status, _, body) = env
        .call(
            "GET",
            "/admin/leaderboard?school_code=GH-00002",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200);
    assert_eq!(nicknames(&body), vec!["=1+1", "dave"]);

    let (status, _, body) = env
        .call("GET", "/admin/leaderboard?limit=1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 1);
    assert_eq!(body[0]["nickname"], "alice");

    // Negative limit means no limit, matching SQLite/Python.
    let (status, _, body) = env
        .call("GET", "/admin/leaderboard?limit=-1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body.as_array().unwrap().len(), 6);
}

// ---------------------------------------------------------------------------
// Monitor
// ---------------------------------------------------------------------------

#[tokio::test]
async fn monitor_counts_and_live_players() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;
    let (status, _, body) = env.call("GET", "/admin/monitor", Some(&token), None).await;
    assert_eq!(status, 200);
    assert_eq!(body["active_games"], 1);
    assert_eq!(body["completed_games"], 4);
    assert_eq!(body["abandoned_games"], 1);
    assert_eq!(body["players_currently_playing"], 1);
    let live: Vec<Value> = body["live_players"].as_array().expect("live").clone();
    assert_eq!(live.len(), 1);
    assert_eq!(live[0]["nickname"], "alice");
    assert_eq!(live[0]["school"], "School A");
    assert_eq!(live[0]["score"], 60);
    assert_eq!(live[0]["status"], "active");
    assert_eq!(live[0]["started_at"], "2026-12-11T12:40:00");
}

// ---------------------------------------------------------------------------
// Settings and audit log
// ---------------------------------------------------------------------------

#[tokio::test]
async fn settings_get_update_and_audit_log() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    let (status, _, body) = env.call("GET", "/admin/settings", Some(&token), None).await;
    assert_eq!(status, 200);
    let expected = json!({
        "game_duration_seconds": "600",
        "questions_per_game": "12",
        "scoring_base_easy": "5",
        "scoring_base_medium": "10",
        "scoring_base_hard": "15",
        "maintenance_mode": "false",
        "registration_open": "true",
        "max_class_level": "B9",
        "auth.epoch.admin.1": "0",
    });
    assert_eq!(body, expected);

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/settings/maintenance_mode",
            Some(&token),
            Some(&json!({ "value": "true" })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["detail"], "ok");
    assert_eq!(body["key"], "maintenance_mode");
    assert_eq!(body["value"], "true");

    let (status, _, body) = env.call("GET", "/admin/settings", Some(&token), None).await;
    assert_eq!(status, 200);
    assert_eq!(body["maintenance_mode"], "true");

    let (status, _, body) = env
        .put_json(
            "PUT",
            "/admin/settings/not_a_setting",
            Some(&token),
            Some(&json!({ "value": "x" })),
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(body["detail"], "unknown setting");

    // Audit: seeded rows newest-first, limit, and negative limit = no limit.
    let (status, _, body) = env.call("GET", "/admin/audit", Some(&token), None).await;
    assert_eq!(status, 200);
    let audit: Vec<Value> = body.as_array().expect("audit").clone();
    assert_eq!(audit.len(), 4, "settings.update appended a row");
    assert_eq!(audit[0]["action"], "settings.update");
    assert_eq!(audit[0]["target"], "setting:maintenance_mode");
    assert_eq!(audit[0]["detail"], "true");
    assert_eq!(audit[1]["id"], 3);
    assert_eq!(audit[2]["id"], 2);
    assert_eq!(audit[3]["id"], 1);
    assert_eq!(audit[2]["detail"], "active=false"); // seeded historical row

    let (status, _, body) = env
        .call("GET", "/admin/audit?limit=2", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(ids(&body), vec![4, 3]);

    let (status, _, body) = env
        .call("GET", "/admin/audit?limit=-1", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(
        body.as_array().unwrap().len(),
        4,
        "negative limit means no limit"
    );

    // A super admin can read the audit; others cannot (covered in the matrix).
    let (status, _, body) = env
        .call(
            "GET",
            "/admin/audit",
            Some(&env.qmanager_token().await),
            None,
        )
        .await;
    assert_eq!(status, 403, "{body}");
}

// ---------------------------------------------------------------------------
// CSV exports (byte-exact, formula guard, audit rows)
// ---------------------------------------------------------------------------

#[tokio::test]
async fn exports_are_byte_exact_and_audited() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;
    insert_nohash_user(&env).await;

    let (status, headers, body) = env
        .raw("GET", "/admin/export/users", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(
        headers.get("content-type").unwrap(),
        "text/csv; charset=utf-8"
    );
    assert_eq!(
        headers.get("content-disposition").unwrap(),
        "attachment; filename=users.csv"
    );
    assert_eq!(
        body,
        "id,nickname,class,school_code,registered,last_active,score,questions,correct\r\n\
1,alice,B4,GH-00001,2026-11-10,2026-12-11,500,100,80\r\n\
2,bob,B5,GH-00001,2026-11-20,2026-12-07,300,50,40\r\n\
4,dave,B6,GH-00002,2026-11-25,2026-12-05,100,20,5\r\n\
5,'=1+1,B8,GH-00002,2026-12-01,2026-12-11,250,40,30\r\n\
7,grace,B9,GH-00003,2026-12-07,2026-12-11,50,10,8\r\n\
8,heidi,B7,GH-00003,2026-12-01,2026-12-08,5,2,1\r\n\
9,nohash,B6,GH-00002,2026-12-09,,0,0,0\r\n"
    );

    let (status, _, body) = env
        .raw("GET", "/admin/export/questions", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    // Python str(float): exact rates keep a decimal point ("1.0"/"0.0").
    assert_eq!(
        body,
        "id,class,subject,topic,difficulty,answered,correct,correct_rate\r\n\
1001,B4,Mathematics,Fractions,Easy,10,7,0.7\r\n\
1002,B4,Mathematics,Fractions,Medium,0,0,\r\n\
1003,B5,Science,Forces and energy,Easy,4,3,0.75\r\n\
1004,B5,Science,Forces and energy,Hard,2,1,0.5\r\n\
1005,B6,English,Grammar,Medium,6,6,1.0\r\n\
1006,B6,English,Grammar,Easy,1,0,0.0\r\n\
1007,B7,Computing,Networks,Medium,3,3,1.0\r\n\
1008,B7,Computing,Networks,Hard,0,0,\r\n"
    );

    let (status, _, body) = env
        .raw("GET", "/admin/export/game-history", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(
        body,
        "session_id,user_id,date,subject,total,correct,score,status\r\n\
2,1,2026-12-11,Mathematics,10,5,60,active\r\n\
4,3,2026-12-11,Mixed,5,2,30,abandoned\r\n\
3,2,2026-12-11,Science,5,4,70,completed\r\n\
1,1,2026-12-11,Mathematics,10,8,120,completed\r\n\
5,4,2026-12-07,English,10,10,150,completed\r\n\
6,1,2026-10-31,Mathematics,10,9,140,completed\r\n"
    );

    let (status, _, body) = env
        .raw("GET", "/admin/export/leaderboard", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(
        body,
        "rank,nickname,class,score,accuracy\r\n\
1,alice,B4,500,0.8\r\n\
2,bob,B5,300,0.8\r\n\
3,'=1+1,B8,250,0.75\r\n\
4,dave,B6,100,0.25\r\n\
5,grace,B9,50,0.8\r\n\
6,heidi,B7,5,0.5\r\n"
    );

    // Every export writes one audit row with the documented action/target
    // (the seed also contains non-export rows, so check for the entries).
    let audits = env.audit_actions().await;
    assert!(audits
        .iter()
        .any(|(action, target, _)| { action == "export.users" && target.is_none() }));
    assert!(audits.iter().any(|(action, target, _)| {
        action == "export.leaderboard" && target.as_deref() == Some("global")
    }));

    // Formula-injection guard: a nickname starting with "=" must be prefixed.
    insert_formula_user(&env).await;
    let (status, _, body) = env
        .raw("GET", "/admin/export/users", Some(&token), None)
        .await;
    assert_eq!(status, 200);
    assert!(
        body.contains("'=cmd|' /C calc'!A0"),
        "formula guard missing in export:\n{body}"
    );
    assert!(
        body.contains("10,'=cmd|' /C calc'!A0,B4,,2026-12-10,,0,0,0\r\n"),
        "formula row malformed:\n{body}"
    );
}

// ---------------------------------------------------------------------------
// Guest cleanup
// ---------------------------------------------------------------------------

#[tokio::test]
async fn cleanup_guests_dry_run_and_execution() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    // Nullable session references permit retained/migrated attempts. Cleanup
    // must delete only the stale guest's attempts, even without FK cascades.
    for (key, user_id) in [("a", Some(6)), ("b", Some(1)), ("c", None)] {
        sqlx::query("INSERT INTO quiz_attempts(attempt_id,user_id,config_json,questions_json,created_at,expires_at) VALUES(?1,?2,'{}','[]',0,1)")
            .bind(key.repeat(64)).bind(user_id)
            .execute(&env.pool).await.unwrap();
    }
    sqlx::raw_sql("CREATE TRIGGER require_attempt_cleanup BEFORE DELETE ON users WHEN EXISTS(SELECT 1 FROM quiz_attempts WHERE user_id=OLD.id) BEGIN SELECT RAISE(ABORT,'attempts must be deleted first'); END;")
        .execute(&env.pool).await.unwrap();

    // A guest may have a duel seat and a block before submitting any quiz.
    sqlx::raw_sql("INSERT INTO challenges(code,creator_id,class_level,subject,question_ids,status)
        VALUES('ABC888',1,'B4','Science','[]','open');
        INSERT INTO challenge_sessions(challenge_code,player_id,score,correct,wrong,total,accuracy,status)
        VALUES('ABC888',6,0,0,0,0,0,'pending');
        INSERT INTO user_avatar_style(user_id, hair) VALUES(6,'curls'),(1,'twists');
        INSERT INTO duel_chat_blocks(blocker_id,blocked_id,reported_at) VALUES(6,1,55),(2,6,NULL);")
        .execute(&env.pool).await.unwrap();
    let (_, _, seated) = env
        .delete("DELETE", "/admin/cleanup/guests", Some(&token), None)
        .await;
    assert_eq!(seated["guest_count"], 0);
    sqlx::query("DELETE FROM challenge_sessions WHERE player_id=6")
        .execute(&env.pool)
        .await
        .unwrap();

    sqlx::query("UPDATE challenges SET creator_id=6 WHERE code='ABC888'")
        .execute(&env.pool)
        .await
        .unwrap();
    let (_, _, owner) = env
        .delete("DELETE", "/admin/cleanup/guests", Some(&token), None)
        .await;
    assert_eq!(owner["guest_count"], 0);
    sqlx::query("DELETE FROM challenges WHERE code='ABC888'")
        .execute(&env.pool)
        .await
        .unwrap();

    // Default is a dry run; frank (id 6) is the only sessionless old guest.
    // carol (id 3) is old but has an abandoned session, so she is kept.
    let (status, _, body) = env
        .delete("DELETE", "/admin/cleanup/guests", Some(&token), None)
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["guest_count"], 1);
    assert_eq!(body["threshold_days"], 7);
    assert_eq!(body["dry_run"], true);
    assert_eq!(body["ids"], json!([6]));
    assert!(env.user_nicknames().await.contains(&"frank".to_string()));

    let (status, _, body) = env
        .delete(
            "DELETE",
            "/admin/cleanup/guests?days_old=1&dry_run=true",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["ids"], json!([6]), "carol has a session and is kept");
    assert_eq!(body["dry_run"], true);

    // Execution deletes the guest and writes the Python-formatted detail.
    let (status, _, body) = env
        .delete(
            "DELETE",
            "/admin/cleanup/guests?days_old=1&dry_run=false",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["guest_count"], 1);
    assert_eq!(body["ids"], Value::Null);
    assert!(!env.user_nicknames().await.contains(&"frank".to_string()));
    assert!(env.user_nicknames().await.contains(&"carol".to_string()));
    let blocks: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM duel_chat_blocks")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(blocks, 0);
    let remaining_styles: Vec<(i64, String)> =
        sqlx::query_as("SELECT user_id, hair FROM user_avatar_style")
            .fetch_all(&env.pool)
            .await
            .unwrap();
    assert_eq!(remaining_styles, vec![(1, "twists".to_owned())]);
    let attempt_owners: Vec<Option<i64>> =
        sqlx::query_scalar("SELECT user_id FROM quiz_attempts ORDER BY attempt_id")
            .fetch_all(&env.pool)
            .await
            .unwrap();
    assert_eq!(attempt_owners, vec![Some(1), None]);
    assert!(
        env.audit_actions()
            .await
            .iter()
            .any(|(_, _, detail)| detail.as_deref() == Some("Removed 1 stale guests (>1d old)")),
        "cleanup audit detail: {:?}",
        env.audit_actions().await
    );

    // A second run has nothing to remove and still audits.
    let (status, _, body) = env
        .delete(
            "DELETE",
            "/admin/cleanup/guests?days_old=1&dry_run=false",
            Some(&token),
            None,
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["guest_count"], 0);
    assert!(env
        .audit_actions()
        .await
        .iter()
        .any(|(_, _, detail)| detail.as_deref() == Some("No stale guests to remove")));

    // days_old bounds are Pydantic 422s (query params), not 400s.
    for (query, expected_type) in [
        ("0", "greater_than_equal"),
        ("366", "less_than_or_equal_to"),
    ] {
        let (status, _, body) = env
            .delete(
                "DELETE",
                &format!("/admin/cleanup/guests?days_old={query}&dry_run=true"),
                Some(&token),
                None,
            )
            .await;
        assert_eq!(status, 422, "days_old={query}: {body}");
        assert_eq!(body["detail"][0]["type"], expected_type);
        assert_eq!(body["detail"][0]["loc"][1], "days_old");
        assert_eq!(body["detail"][0]["input"], query);
    }
}

// ---------------------------------------------------------------------------
// Admin management (/admin/admins, /admin/me) and token rate limiting
// ---------------------------------------------------------------------------

#[tokio::test]
async fn admin_management_me_and_rate_limit() {
    let env = AdminEnv::new().await;
    let super_token = env.super_token().await;

    let (status, _, body) = env
        .call("GET", "/admin/admins", Some(&super_token), None)
        .await;
    assert_eq!(status, 200);
    let admins: Vec<Value> = body.as_array().expect("admins").clone();
    assert_eq!(admins.len(), 5);
    assert_eq!(admins[0]["username"], "superadmin");
    assert_eq!(admins[4]["username"], "retired");
    assert_eq!(admins[4]["is_active"], false);

    let (status, _, body) = env.call("GET", "/admin/me", Some(&super_token), None).await;
    assert_eq!(status, 200);
    assert_eq!(body["role"], "super_admin");
    assert_eq!(
        body["permissions"],
        json!([
            "audit",
            "export",
            "leaderboard",
            "monitor",
            "questions",
            "schools",
            "settings",
            "users"
        ])
    );
    assert_eq!(body["is_active"], true);

    let (status, _, body) = env
        .call("GET", "/admin/me", Some(&env.qmanager_token().await), None)
        .await;
    assert_eq!(status, 200);
    assert_eq!(body["role"], "question_manager");
    assert_eq!(
        body["permissions"],
        json!(["leaderboard", "monitor", "questions"])
    );

    // Create an admin, log in as it, then deactivate it (revokes its token).
    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/admins",
            Some(&super_token),
            Some(&json!({
                "username": "newmod",
                "password": "new-admin-pass-123",
                "full_name": "New Mod",
                "role": "moderator"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    assert_eq!(body["detail"], "ok");
    assert_eq!(body["username"], "newmod");
    assert_eq!(body["role"], "moderator");
    let new_id = body["id"].as_i64().expect("new admin id");

    let (status, _, body) = env
        .raw(
            "POST",
            "/admin/token",
            None,
            Some(&json!({
                "username": "newmod",
                "password": "new-admin-pass-123"
            })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    let login: Value = serde_json::from_str(&body).expect("login JSON");
    let new_token = login["access_token"]
        .as_str()
        .expect("access token")
        .to_string();

    let (status, _, body) = env
        .call("GET", "/admin/users", Some(new_token.as_str()), None)
        .await;
    assert_eq!(status, 200, "new moderator can list users: {body}");

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/admins",
            Some(&super_token),
            Some(&json!({
                "username": "newmod", "password": "another-pass-123", "role": "moderator"
            })),
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(body["detail"], "username already exists");

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/admins",
            Some(&super_token),
            Some(&json!({
                "username": "badrole", "password": "another-pass-123", "role": "superuser"
            })),
        )
        .await;
    assert_eq!(status, 400);
    assert_eq!(body["detail"], "invalid role");

    let (status, _, body) = env
        .post_json(
            "POST",
            "/admin/admins",
            Some(&env.qmanager_token().await),
            Some(&json!({
                "username": "qmadmin", "password": "another-pass-123", "role": "moderator"
            })),
        )
        .await;
    assert_eq!(status, 403, "qmanager cannot create admins: {body}");

    let (status, _, body) = env
        .post_json(
            "POST",
            &format!("/admin/admins/{new_id}/status"),
            Some(&super_token),
            Some(&json!({ "is_active": false })),
        )
        .await;
    assert_eq!(status, 200, "{body}");
    let (status, _, body) = env
        .raw(
            "POST",
            "/admin/token",
            None,
            Some(&json!({ "username": "newmod", "password": "new-admin-pass-123" })),
        )
        .await;
    assert_eq!(status, 401, "deactivated admin cannot log in: {body}");

    // /admin/token is rate limited to 5/minute (slowapi parity). Use a fresh
    // app so this block's own window is isolated: one superadmin login plus
    // four failures are allowed, and the fifth failure is the sixth request.
    let rate_env = AdminEnv::new().await;
    let _ = rate_env.super_token().await;
    for _ in 0..4 {
        let (status, _, body) = rate_env
            .raw(
                "POST",
                "/admin/token",
                None,
                Some(&json!({ "username": "superadmin", "password": "wrong-password" })),
            )
            .await;
        assert_eq!(status, 401, "failed login before limit: {body}");
    }
    let (status, _, body) = rate_env
        .raw(
            "POST",
            "/admin/token",
            None,
            Some(&json!({ "username": "superadmin", "password": "wrong-password" })),
        )
        .await;
    assert_eq!(status, 429, "sixth login should be rate limited: {body}");
}
