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
        assert!(body["messages"][0].get("name").is_none());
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

#[tokio::test]
async fn controls_apply_to_the_pair_across_duels_and_end_on_deletion() {
    let env = Env::new().await;
    for id in 1..=3 {
        sqlx::query("INSERT INTO users(id,nickname,is_guest,is_active) VALUES(?,?,?,1)")
            .bind(id)
            .bind(format!("Learner {id}"))
            .bind(id != 1)
            .execute(&env.pool)
            .await
            .unwrap();
    }
    let host = env.token_for(1, false);
    let guest = env.token_for(2, true);
    let third = env.token_for(3, true);
    let url = "/quiz/challenge/FIRST1/chat";
    let other = "/quiz/challenge/NEXT22/chat";
    let block = json!({"action":"block", "seat":""});
    for code in ["FIRST1", "NEXT22"] {
        sqlx::query("INSERT INTO challenges(code,creator_id,class_level,subject,question_ids,created_at,expires_at,status)
            VALUES(?,1,'B4','Science','[]',datetime('now'),datetime('now','+1 hour'),'open')")
            .bind(code).execute(&env.pool).await.unwrap();
        if code == "FIRST1" {
            assert_eq!(
                env.call("POST", url, Some(&host), Some(&block)).await.0,
                400
            );
        }
        sqlx::query("INSERT INTO challenge_sessions(challenge_code,player_id,score,correct,wrong,total,accuracy,status)
            VALUES(?,2,0,0,0,0,0,'pending')").bind(code).execute(&env.pool).await.unwrap();
    }
    let seat = env.get(url, Some(&guest)).await.2["seat"].clone();
    let block = json!({"action":"block", "seat":seat});
    let report = json!({"action":"report", "seat":seat});
    assert_eq!(
        env.call("POST", url, Some(&third), Some(&report)).await.0,
        403
    );
    for text in ["hello", "Ready? call me", "Ready? "] {
        assert_eq!(
            env.call("POST", url, Some(&host), Some(&json!({"text":text})))
                .await
                .0,
            400
        );
    }
    let say = json!({"text":"Ready?"});
    assert_eq!(env.call("POST", url, Some(&guest), Some(&say)).await.0, 200);
    assert_eq!(
        env.call("POST", url, Some(&guest), Some(&block)).await.0,
        200
    );
    for seat in [&host, &guest] {
        assert_eq!(env.get(url, Some(seat)).await.0, 410);
        assert_eq!(env.call("POST", other, Some(seat), Some(&say)).await.0, 410);
    }
    for _ in 0..2 {
        assert_eq!(
            env.call("POST", url, Some(&guest), Some(&report)).await.0,
            200
        );
    }
    let reports: i64=sqlx::query_scalar("SELECT COUNT(*) FROM duel_chat_blocks WHERE blocker_id=2 AND blocked_id=1 AND reported_at IS NOT NULL")
        .fetch_one(&env.pool).await.unwrap();
    assert_eq!(reports, 1);
    let deleted = env
        .call("DELETE", "/auth/me", Some(&guest), Some(&json!({})))
        .await
        .0;
    assert!(deleted.is_success());
    let remaining: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM duel_chat_blocks")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(remaining, 0);
}

#[tokio::test]
async fn pending_controls_never_follow_a_replacement_player_even_without_messages() {
    let env = Env::new().await;
    let url = "/quiz/challenge/SWAP12/chat";
    for id in 1..=3 {
        sqlx::query("INSERT INTO users(id,nickname,is_guest,is_active) VALUES(?,?,0,1)")
            .bind(id)
            .bind(format!("Player {id}"))
            .execute(&env.pool)
            .await
            .unwrap();
    }
    sqlx::query("INSERT INTO challenges(code,creator_id,class_level,subject,question_ids,created_at,expires_at,status)
            VALUES('SWAP12',1,'B4','Science','[]',datetime('now'),datetime('now','+1 hour'),'open')")
        .execute(&env.pool).await.unwrap();
    for id in [2, 3] {
        sqlx::query("INSERT INTO challenge_sessions(challenge_code,player_id,score,correct,wrong,total,accuracy,status)
            VALUES('SWAP12',?,0,0,0,0,0,'pending')").bind(id).execute(&env.pool).await.unwrap();
    }
    let host = env.token_for(1, false);
    let before = env.get(url, Some(&host)).await.2;
    assert!(before["seat"].is_string());
    assert_eq!(before["messages"], json!([]));
    sqlx::query("DELETE FROM challenge_sessions WHERE player_id=2")
        .execute(&env.pool)
        .await
        .unwrap();
    let after = env.get(url, Some(&host)).await.2;
    assert_ne!(before["seat"], after["seat"]);
    for action in ["report", "block"] {
        let pending = json!({"action": action, "seat": before["seat"]});
        assert_eq!(
            env.call("POST", url, Some(&host), Some(&pending)).await.0,
            410
        );
    }
    // SQLite can reuse both numeric IDs after the latest player is deleted.
    let say = json!({"text":"Ready?"});
    assert_eq!(env.call("POST", url, Some(&host), Some(&say)).await.0, 200);
    sqlx::query("DELETE FROM challenge_sessions WHERE player_id=3")
        .execute(&env.pool)
        .await
        .unwrap();
    sqlx::query("INSERT INTO challenge_sessions(id,challenge_code,player_id,score,correct,wrong,total,accuracy,status,started_at)
            VALUES(2,'SWAP12',3,0,0,0,0,0,'pending',datetime('now'))").execute(&env.pool).await.unwrap();
    let stale = json!({"action":"report", "seat": after["seat"]});
    assert_eq!(
        env.call("POST", url, Some(&host), Some(&stale)).await.0,
        410
    );
    assert_eq!(env.get(url, Some(&host)).await.0, 410);
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM duel_chat_blocks")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(count, 0);
}
