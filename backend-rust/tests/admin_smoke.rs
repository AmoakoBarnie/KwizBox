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
