// Read-only menu counts must follow the same constraints as issued rounds.
#[path = "common/parity_harness.rs"]
mod parity_harness;
use parity_harness::Env;
use serde_json::json;

const SIZES: &str = "/curriculum/topics?availability=true&class_level=B4&practice_catalogue=true&activity_subjects=true&interactive_formats=true&pair_formats=true";

#[tokio::test]
async fn preview_counts_only_complete_stories_and_distinct_eligible_audio() {
    let env = Env::new().await;
    for batch in [
        "2026-12-27-reading-90",
        "2026-12-28-listening-120",
        "2026-12-28-calculations-120",
    ] {
        sqlx::query(include_str!("../src/install_reviewed_authored.sql"))
            .bind(include_str!("../src/reviewed_questions.json"))
            .bind(batch)
            .execute(&env.pool)
            .await
            .unwrap();
    }
    let (status, _, original) = env.get(SIZES, None).await;
    assert_eq!(status, 200);
    assert_eq!(
        original["activities"],
        json!({"reading":30,"listening":20,"assisted":16,"calculations":40})
    );
    sqlx::query("UPDATE questions SET is_active=0 WHERE question_type='reading' AND id NOT IN (-1132741,-1132742,-1132743)")
        .execute(&env.pool).await.unwrap();
    let menu = env.get(SIZES, None).await.2;
    assert_eq!(menu["activities"]["reading"], 3);
    let body = json!({"class_level":"B4","subject":"English","reading_passages":true,"practice_catalogue":true,"count":12});
    let issued = env.pack(body, None).await;
    assert_eq!(issued.0, 200);
    assert_eq!(issued.2.as_array().unwrap().len(), 3);
    sqlx::query("UPDATE questions SET is_active=0 WHERE id=-1132741 OR question_type IN ('listening','calculation')")
        .execute(&env.pool).await.unwrap();
    let after = env.get(SIZES, None).await.2;
    assert_eq!(after["activities"]["reading"], 0);
    assert_eq!(after["activities"]["assisted"], 0);
    assert_eq!(after["activities"]["calculations"], 0);
    assert!(after["activities"]["listening"].as_u64().unwrap() > 0);
}

#[tokio::test]
async fn class_preview_counts_scope_and_mixed_without_creating_attempts() {
    let env = Env::new().await;
    for id in 1..=13 {
        sqlx::query("INSERT INTO questions(id,class_level,subject,topic,sub_topic,strand,difficulty,question,option_a,option_b,option_c,option_d,answer_index,explanation,is_active,question_type)
            VALUES(?,'B4',?,'Time',?,'Measures','Easy','Fixture','A','B','C','D',0,'Fixture',1,'mcq')")
            .bind(71000+id).bind(if id==13 {"Science"} else {"Mathematics"}).bind(if id==12 {"Hours"} else {"Minutes"})
            .execute(&env.pool).await.unwrap();
    }
    let plain = env
        .get("/curriculum/topics?class_level=B4&daily=true", None)
        .await
        .2;
    let menu = env
        .get(
            "/curriculum/topics?class_level=B4&daily=true&availability=true",
            None,
        )
        .await
        .2;
    assert_eq!(menu["topics"], plain);
    assert!((1..=86400).contains(&menu["refresh_in"].as_i64().unwrap()));
    let sizes = &menu["sizes"];
    assert_eq!(sizes["Mathematics"]["total"], 12);
    assert_eq!(
        sizes["Mathematics"]["topics"]["Time"]["sub_topics"]["Minutes"],
        11
    );
    assert_eq!(sizes["Mixed"]["total"], 13);
    assert_eq!(
        env.get("/curriculum/topics?availability=true", None)
            .await
            .0,
        400
    );
    let attempts: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quiz_attempts")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 0);
}
