#[path = "common/parity_harness.rs"]
mod parity_harness;
use parity_harness::Env;
use serde_json::json;

#[tokio::test]
async fn chat_checks_seats_identity_limits_and_expiration() {
    let env = Env::new().await;
    let url = "/quiz/challenge/ABC234/chat";
    for (id, name) in [(1, "Host"), (2, "Guest"), (3, "Another")] {
        sqlx::query(
            "INSERT INTO users(id,nickname,class_level,is_guest,is_active) VALUES(?,?,'B4',?,1)",
        )
        .bind(id)
        .bind(name)
        .bind(id != 1)
        .execute(&env.pool)
        .await
        .unwrap();
    }
    for code in ["ABC234", "SECOND"] {
        sqlx::query("INSERT INTO challenges(code,creator_id,class_level,subject,question_ids,created_at,expires_at,status)
            VALUES(?,1,'B4','Science','[]',datetime('now'),datetime('now','+1 hour'),'open')")
            .bind(code).execute(&env.pool).await.unwrap();
    }
    let host = env.token_for(1, false);
    let guest = env.token_for(2, true);
    let other = env.token_for(3, true);
    assert_eq!(env.get(url, None).await.0, 401);
    assert_eq!(env.get(url, Some(&guest)).await.0, 403);
    let say = json!({"text":"Ready?"});
    let fake = json!({"text":"Hi","name":"Guest"});
    assert_eq!(env.call("POST", url, Some(&host), Some(&fake)).await.0, 422);
    for _ in 0..15 {
        let (status, _, body) = env.call("POST", url, Some(&host), Some(&say)).await;
        assert_eq!(status, 200);
        assert_eq!(body["messages"][0]["name"], "Host");
        assert_eq!(body["messages"][0]["mine"], true);
    }
    assert_eq!(env.call("POST", url, Some(&host), Some(&say)).await.0, 429);
    assert_eq!(
        env.get("/quiz/challenge/SECOND/chat", Some(&host)).await.2["messages"],
        json!([])
    );
    for id in [2, 3] {
        sqlx::query("INSERT INTO challenge_sessions(challenge_code,player_id,score,correct,wrong,total,accuracy,status)
            VALUES('ABC234',?,0,0,0,0,0,'pending')").bind(id).execute(&env.pool).await.unwrap();
    }
    assert_eq!(
        env.get(url, Some(&guest)).await.2["messages"][0]["mine"],
        false
    );
    assert_eq!(env.get(url, Some(&other)).await.0, 403);
    assert_eq!(env.call("POST", url, Some(&other), Some(&say)).await.0, 403);
    assert_eq!(env.call("POST", url, Some(&guest), Some(&say)).await.0, 200);
    sqlx::query("UPDATE challenges SET status='completed' WHERE code='ABC234'")
        .execute(&env.pool)
        .await
        .unwrap();
    sqlx::query("UPDATE challenge_sessions SET completed_at=datetime('now','-6 minutes')")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.get(url, Some(&guest)).await.0, 410);
    assert_eq!(env.call("POST", url, Some(&host), Some(&say)).await.0, 410);
    sqlx::query("UPDATE challenges SET expires_at=datetime('now','-1 minute') WHERE code='SECOND'")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(
        env.get("/quiz/challenge/SECOND/chat", Some(&host)).await.0,
        410
    );
}
