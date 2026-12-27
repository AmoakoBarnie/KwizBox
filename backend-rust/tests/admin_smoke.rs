//! Temporary smoke test for the Phase 9 admin routes (prints responses while
//! the parity/security suites are built).

#[path = "common/admin_harness.rs"]
mod admin_harness;

use admin_harness::AdminEnv;
use serde_json::json;

#[tokio::test]
async fn smoke_admin_surface() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;

    let (status, _, body) = env
        .call("GET", "/admin/dashboard", Some(&token), None)
        .await;
    println!("DASHBOARD {status} {body}");

    let (status, _, body) = env.call("GET", "/admin/users", Some(&token), None).await;
    println!("USERS {status} {body}");

    let (status, _, body) = env
        .call("GET", "/admin/questions", Some(&token), None)
        .await;
    println!("QUESTIONS {status} {body}");

    let (status, _, body) = env.call("GET", "/admin/settings", Some(&token), None).await;
    println!("SETTINGS {status} {body}");

    let (status, _, body) = env.call("GET", "/admin/monitor", Some(&token), None).await;
    println!("MONITOR {status} {body}");

    let (status, headers, body) = env
        .raw("GET", "/admin/export/users", Some(&token), None)
        .await;
    println!(
        "EXPORT_USERS {status} ct={} cd={} body={body}",
        headers
            .get("content-type")
            .and_then(|value| value.to_str().ok())
            .unwrap_or(""),
        headers
            .get("content-disposition")
            .and_then(|value| value.to_str().ok())
            .unwrap_or("")
    );

    let (status, _, body) = env
        .call("GET", "/admin/leaderboard?scope=weekly", Some(&token), None)
        .await;
    println!("LEADERBOARD_WEEKLY {status} {body}");

    let (status, _, body) = env
        .call(
            "POST",
            "/admin/questions",
            Some(&token),
            Some(&json!({
                "class_level": "B4",
                "subject": "Mathematics",
                "topic": "Smoke",
                "difficulty": "Easy",
                "question": "Smoke question",
                "options": ["A", "B", "C", "D"],
                "answer_index": 0,
                "question_type": "mcq"
            })),
        )
        .await;
    println!("CREATE_QUESTION {status} {body}");
}

#[tokio::test]
async fn interactive_create_and_update_validate_the_full_key() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;
    for (kind, valid, bad) in [("ordering", 2341, 2234), ("multi_select", 13, 15)] {
        let mut row = json!({
            "class_level":"B4","subject":"Mathematics","topic":"Whole Numbers",
            "difficulty":"Easy","question":"Compare these numbers.",
            "question_type":kind,"options":["4","1","2","3"],"answer_index":bad
        });
        let path = "/admin/questions";
        assert_eq!(
            env.call("POST", path, Some(&token), Some(&row)).await.0,
            400
        );
        row["answer_index"] = json!(valid);
        let (status, _, created) = env.call("POST", path, Some(&token), Some(&row)).await;
        assert_eq!(status, 200, "{created}");
        assert_eq!(created["answer_index"], valid);
        let target = format!("{path}/{}", created["id"]);
        for update in [
            json!({"options":["1","2","3"," 3 "]}),
            json!({"answer_index":bad}),
        ] {
            assert_eq!(
                env.call("PUT", &target, Some(&token), Some(&update))
                    .await
                    .0,
                400
            );
        }
        let (status, _, saved) = env
            .call(
                "PUT",
                &target,
                Some(&token),
                Some(&json!({"difficulty":"Medium"})),
            )
            .await;
        assert_eq!(status, 200, "{saved}");
        assert_eq!(saved["answer_index"], valid);
    }
}
