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

#[tokio::test]
async fn pair_create_and_update_validate_both_columns_key_and_image() {
    for (kind, image) in [
        ("matching", None),
        ("diagram_label", Some("/media/questions/u3-01.svg")),
    ] {
        let env = AdminEnv::new().await;
        let token = env.super_token().await;
        let cell = |left: &str, right: &str| json!([left, right]).to_string();
        let cells = |first: String| {
            json!([
                first,
                cell("two", "4"),
                cell("three", "1"),
                cell("four", "3")
            ])
        };
        let mut row = json!({
            "class_level":"B4","subject":"Mathematics","topic":"Whole Numbers",
            "difficulty":"Easy","question":"Match the numbers.",
            "question_type":kind,"options":cells(cell("one","2")),"answer_index":3142,
            "image_url":"https://example.com/remote.svg"
        });
        let path = "/admin/questions";
        assert_eq!(
            env.call("POST", path, Some(&token), Some(&row)).await.0,
            400
        );
        row["image_url"] = json!(image);
        let (status, _, created) = env.call("POST", path, Some(&token), Some(&row)).await;
        assert_eq!(status, 200, "{created}");
        assert_eq!(created["answer_index"], 3142);
        assert_eq!(created["options"], row["options"]);
        let target = format!("{path}/{}", created["id"]);
        for update in [
            json!({"options":cells(cell(" TWO ","2"))}),
            json!({"options":cells(cell("one"," 3 "))}),
            json!({"options":cells(cell(" ","2"))}),
            json!({"options":cells("one".to_string())}),
            json!({"answer_index":3141}),
            json!({"image_url":"/media/questions/u3-19.svg"}),
            json!({"image_url":if image.is_some() { "" } else { "/media/questions/u3-02.svg" }}),
        ] {
            assert_eq!(
                env.call("PUT", &target, Some(&token), Some(&update))
                    .await
                    .0,
                400,
                "{update}"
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
        assert_eq!(saved["image_url"], json!(image));
        assert_eq!(saved["options"], row["options"]);
    }
}

#[tokio::test]
async fn linked_questions_require_review_but_can_be_withdrawn() {
    let env = AdminEnv::new().await;
    let token = env.super_token().await;
    let path = "/admin/questions";
    for (kind, subject, batch, id) in [
        ("reading", "English", "2026-12-27-reading-90", -1132741),
        ("listening", "English", "2026-12-28-listening-120", -1134201),
        ("dictation", "English", "2026-12-28-listening-120", -1134211),
        (
            "calculation",
            "Mathematics",
            "2026-12-28-calculations-120",
            -1133801,
        ),
    ] {
        let row = json!({
            "class_level":"B4","subject":subject,"topic":"Practice","difficulty":"Medium",
            "question":"How many arrived first?","question_type":kind,
            "options":["1","2","3","4"],"answer_index":0
        });
        assert_eq!(
            env.call("POST", path, Some(&token), Some(&row)).await.0,
            400
        );
        sqlx::query(include_str!("../src/install_reviewed_authored.sql"))
            .bind(include_str!("../src/reviewed_questions.json"))
            .bind(batch)
            .execute(&env.pool)
            .await
            .unwrap();
        let target = format!("{path}/{id}");
        let update = json!({"question_type":"mcq"});
        assert_eq!(env.call("DELETE", &target, Some(&token), None).await.0, 400);
        assert_eq!(
            env.call("PUT", &target, Some(&token), Some(&update))
                .await
                .0,
            400
        );
        assert_eq!(
            env.call(
                "POST",
                &format!("{target}/active"),
                Some(&token),
                Some(&json!({"is_active":false}))
            )
            .await
            .0,
            200
        );
    }
}

#[tokio::test]
async fn duel_reports_provide_only_moderator_counts() {
    let env = AdminEnv::new().await;
    sqlx::query("INSERT INTO duel_chat_blocks(blocker_id,blocked_id,reported_at) VALUES(1,2,555),(2,1,NULL),(2,6,333)")
        .execute(&env.pool).await.unwrap();
    let url = "/admin/chat-reports";
    let other = env.qmanager_token().await;
    assert_eq!(env.call("GET", url, Some(&other), None).await.0, 403);
    let moderator = env.moderator_token().await;
    let (status, _, body) = env.call("GET", url, Some(&moderator), None).await;
    assert_eq!(status, 200);
    assert_eq!(
        body,
        json!([{"player":2,"reports":1,"latest":555,"guest":false},{"player":6,"reports":1,"latest":333,"guest":true}])
    );
}
