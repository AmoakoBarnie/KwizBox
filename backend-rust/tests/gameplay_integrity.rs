//! Regression tests for BUG-043/044/045 on a disposable SQLite database.
//! These intentionally replace permissive Python parity for unbound/replayed
//! normal submissions and duplicate/incomplete challenge answers.

#[path = "common/parity_harness.rs"]
mod parity_harness;

use axum::{
    body::Body,
    http::{header, Request, StatusCode},
};
use parity_harness::{correct_index, Env};
use serde_json::{json, Value};
use tower::ServiceExt;

async fn attempt(env: &Env, token: Option<&str>, count: usize) -> (String, Option<i64>, Value) {
    let (status, headers, questions) = env
        .pack(
            json!({
                "class_level":"B9", "subject":"Mathematics", "count":count,
            }),
            token,
        )
        .await;
    assert_eq!(status, 200, "{questions}");
    let id = headers["x-quiz-attempt-id"].to_str().unwrap().to_string();
    assert_eq!(id.len(), 64);
    assert!(id.chars().all(|ch| ch.is_ascii_hexdigit()));
    assert!(questions
        .as_array()
        .unwrap()
        .iter()
        .all(|q| q.get("answer_index").is_none() && q.get("explanation").is_none()));
    let session = headers
        .get("x-session-id")
        .map(|value| value.to_str().unwrap().parse().unwrap());
    (id, session, questions)
}

fn submission(id: &str, questions: &Value) -> Value {
    let ids: Vec<i64> = questions
        .as_array()
        .unwrap()
        .iter()
        .map(|q| q["id"].as_i64().unwrap())
        .collect();
    let answers: Vec<Value> = ids
        .iter()
        .map(|id| json!({"question_id":id,"selected_index":correct_index(*id),"seconds_taken":5.0}))
        .collect();
    json!({"attempt_id":id,"class_level":"B9","subject":"Mathematics","question_ids":ids,"answers":answers,"duration_seconds":20,"daily":false})
}

async fn scalar(env: &Env, sql: &'static str) -> i64 {
    sqlx::query_scalar(sql).fetch_one(&env.pool).await.unwrap()
}

#[tokio::test]
async fn guest_retry_returns_stored_result_and_credits_once() {
    let env = Env::new().await;
    let token = env.guest("once-only guest").await;
    let (id, session, questions) = attempt(&env, Some(&token), 4).await;
    let payload = submission(&id, &questions);
    let (status, _, first) = env.submit(payload.clone(), Some(&token)).await;
    assert_eq!(status, 200, "{first}");
    assert_eq!(first["session_id"].as_i64(), session);
    let before = env
        .snapshot_user(env.user_id("once-only guest").await)
        .await;
    let (status, _, retry) = env.submit(payload, Some(&token)).await;
    assert_eq!(status, 200, "{retry}");
    assert_eq!(first, retry);
    assert_eq!(
        before,
        env.snapshot_user(env.user_id("once-only guest").await)
            .await
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_sessions WHERE status='completed'"
        )
        .await,
        1
    );
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        4
    );
    assert_eq!(
        scalar(&env, "SELECT lifetime_score FROM users").await,
        first["score"].as_i64().unwrap()
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT points FROM leaderboard_periods WHERE kind='weekly'"
        )
        .await,
        first["score"].as_i64().unwrap()
    );
}

#[tokio::test]
async fn simultaneous_retries_finalize_once_and_both_return_the_result() {
    let env = Env::new().await;
    let token = env.guest("parallel retry").await;
    let (id, _, questions) = attempt(&env, Some(&token), 4).await;
    let payload = submission(&id, &questions);
    let (a, b) = tokio::join!(
        env.submit(payload.clone(), Some(&token)),
        env.submit(payload, Some(&token))
    );
    assert_eq!(a.0, 200, "{}", a.2);
    assert_eq!(b.0, 200, "{}", b.2);
    assert_eq!(a.2, b.2);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        4
    );
    assert_eq!(scalar(&env, "SELECT total_questions FROM users").await, 4);
}

#[tokio::test]
async fn changed_replay_and_wrong_owner_are_rejected_without_credit() {
    let env = Env::new().await;
    let owner = env.guest("attempt owner").await;
    let stranger = env.guest("different player").await;
    let (id, _, questions) = attempt(&env, Some(&owner), 2).await;
    let payload = submission(&id, &questions);
    assert_eq!(env.submit(payload.clone(), Some(&stranger)).await.0, 404);
    assert_eq!(env.submit(payload.clone(), None).await.0, 404);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        0
    );
    assert_eq!(env.submit(payload.clone(), Some(&owner)).await.0, 200);
    let mut changed = payload;
    changed["answers"][0]["seconds_taken"] = json!(6.0);
    assert_eq!(env.submit(changed, Some(&owner)).await.0, 409);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        2
    );
}

#[tokio::test]
async fn unbound_and_tampered_submissions_fail_before_writes() {
    let env = Env::new().await;
    let (id, _, questions) = attempt(&env, None, 2).await;
    let payload = submission(&id, &questions);
    let mut legacy = payload.clone();
    legacy.as_object_mut().unwrap().remove("attempt_id");
    let (status, _, error) = env.submit(legacy, None).await;
    assert_eq!(status, 400);
    assert_eq!(
        error["detail"],
        "This quiz cannot be saved. Reload the page and start a new quiz."
    );
    let mut changed = payload.clone();
    changed["subject"] = json!("Science");
    assert_eq!(env.submit(changed, None).await.0, 400);
    let mut changed = payload.clone();
    changed["question_ids"][0] = json!(99999);
    changed["answers"][0]["question_id"] = json!(99999);
    assert_eq!(env.submit(changed, None).await.0, 400);
    let mut changed = payload.clone();
    changed["question_ids"].as_array_mut().unwrap().reverse();
    changed["answers"].as_array_mut().unwrap().reverse();
    assert_eq!(env.submit(changed, None).await.0, 400);
    let mut changed = payload.clone();
    changed["answers"][0]["selected_index"] = json!(99);
    assert_eq!(env.submit(changed, None).await.0, 400);
    let mut changed = payload;
    changed["answers"][0]["seconds_taken"] = json!(-1);
    assert_eq!(env.submit(changed, None).await.0, 400);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        0
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_attempts WHERE completed_at IS NOT NULL"
        )
        .await,
        0
    );
}

#[tokio::test]
async fn anonymous_practice_has_bound_retries_without_account_points() {
    let env = Env::new().await;
    let (id, session, questions) = attempt(&env, None, 3).await;
    assert!(session.is_none());
    let payload = submission(&id, &questions);
    let first = env.submit(payload.clone(), None).await;
    let second = env.submit(payload, None).await;
    assert_eq!(first.0, 200);
    assert_eq!(second.0, 200);
    assert_eq!(first.2, second.2);
    assert_eq!(first.2["session_id"], 0);
    assert_eq!(first.2["lifetime_score"], 0);
    assert_eq!(scalar(&env, "SELECT COUNT(*) FROM users").await, 0);
    assert_eq!(scalar(&env, "SELECT COUNT(*) FROM quiz_sessions").await, 0);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        3
    );
}

#[tokio::test]
async fn expiry_blocks_first_submission_but_keeps_completed_retry_readable() {
    let env = Env::new().await;
    let (id, _, questions) = attempt(&env, None, 1).await;
    sqlx::query("UPDATE quiz_attempts SET expires_at=0 WHERE attempt_id=?1")
        .bind(&id)
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.submit(submission(&id, &questions), None).await.0, 410);
    let (id, _, questions) = attempt(&env, None, 1).await;
    let payload = submission(&id, &questions);
    let first = env.submit(payload.clone(), None).await;
    sqlx::query("UPDATE quiz_attempts SET expires_at=0 WHERE attempt_id=?1")
        .bind(&id)
        .execute(&env.pool)
        .await
        .unwrap();
    let replay = env.submit(payload, None).await;
    assert_eq!(replay.0, 200);
    assert_eq!(first.2, replay.2);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        1
    );
}

#[tokio::test]
async fn two_open_tabs_complete_their_own_sessions() {
    let env = Env::new().await;
    let token = env.guest("two tabs").await;
    let (a, sa, qa) = attempt(&env, Some(&token), 1).await;
    let (b, sb, qb) = attempt(&env, Some(&token), 2).await;
    assert_ne!(a, b);
    assert_ne!(sa, sb);
    let ra = env.submit(submission(&a, &qa), Some(&token)).await;
    assert_eq!(ra.0, 200);
    assert_eq!(ra.2["session_id"].as_i64(), sa);
    let status: String = sqlx::query_scalar("SELECT status FROM quiz_sessions WHERE id=?1")
        .bind(sb)
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(status, "active");
    let rb = env.submit(submission(&b, &qb), Some(&token)).await;
    assert_eq!(rb.0, 200);
    assert_eq!(rb.2["session_id"].as_i64(), sb);
    assert_eq!(scalar(&env, "SELECT total_questions FROM users").await, 3);
}

#[tokio::test]
async fn grading_and_feedback_use_the_pack_snapshot_after_question_edits() {
    let env = Env::new().await;
    let token = env.guest("frozen question").await;
    let (_, headers, questions) = env
        .pack(
            json!({"class_level":"B9","subject":"Mathematics","count":1,"exclude_ids":[5,6,7,8,9]}),
            Some(&token),
        )
        .await;
    assert_eq!(questions[0]["id"], 4);
    let id = headers["x-quiz-attempt-id"].to_str().unwrap();
    let payload = submission(id, &questions);
    sqlx::query("UPDATE questions SET answer_index=3,difficulty='Hard',question='Edited question',option_a='Edited option',topic='Edited topic' WHERE id=4")
        .execute(&env.pool).await.unwrap();
    let check = env
        .check(
            json!({"attempt_id":id,"question_id":4,"selected_index":correct_index(4)}),
            Some(&token),
        )
        .await;
    assert_eq!(check.0, 200);
    assert_eq!(check.2["is_correct"], true);
    let result = env.submit(payload, Some(&token)).await;
    assert_eq!(result.0, 200);
    assert_eq!(result.2["score"], 15);
    assert_eq!(
        result.2["feedback"][0]["question"],
        questions[0]["question"]
    );
    assert_eq!(result.2["feedback"][0]["options"], questions[0]["options"]);
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM topic_progress WHERE topic='Edited topic'"
        )
        .await,
        0
    );
}

#[tokio::test]
async fn deleted_question_keeps_frozen_result_without_dangling_seen_row() {
    let env = Env::new().await;
    let token = env.guest("deleted question").await;
    let (id, _, questions) = attempt(&env, Some(&token), 1).await;
    sqlx::query("DELETE FROM questions WHERE id=?1")
        .bind(questions[0]["id"].as_i64().unwrap())
        .execute(&env.pool)
        .await
        .unwrap();
    let result = env.submit(submission(&id, &questions), Some(&token)).await;
    assert_eq!(result.0, 200, "{}", result.2);
    assert_eq!(result.2["correct"], 1);
    assert_eq!(result.2["feedback"].as_array().unwrap().len(), 1);
    assert_eq!(
        scalar(&env, "SELECT COUNT(*) FROM user_question_seen").await,
        0
    );
}

#[tokio::test]
async fn deleted_questions_still_grade_and_pay_with_rewards_enabled() {
    // Review finding: with rewards on, a question deleted after its pack
    // was issued used to abort submission through FK violations in the
    // rewards/mission evidence writes. The frozen snapshot must still
    // grade and pay (ledger question_id NULL), the identical retry must
    // replay without double credit, and no evidence row may reference a
    // deleted question — with foreign keys on or off.
    for foreign_keys in [true, false] {
        let env = Env::with_options(true, foreign_keys).await;
        let token = env.register("DeletedQuestionRewards", "password123").await;
        let (id, _, questions) = attempt(&env, Some(&token), 3).await;
        let ids: Vec<i64> = questions
            .as_array()
            .unwrap()
            .iter()
            .map(|q| q["id"].as_i64().unwrap())
            .collect();
        assert_eq!(ids.len(), 3);
        let wrong_index = if correct_index(ids[1]) == 0 { 1 } else { 0 };
        let payload = json!({
            "attempt_id": id,
            "class_level": "B9",
            "subject": "Mathematics",
            "question_ids": ids,
            "answers": [
                {"question_id": ids[0], "selected_index": correct_index(ids[0]), "seconds_taken": 5.0},
                {"question_id": ids[1], "selected_index": wrong_index, "seconds_taken": 5.0},
                {"question_id": ids[2], "selected_index": correct_index(ids[2]), "seconds_taken": 5.0},
            ],
            "duration_seconds": 20,
            "daily": false,
        });
        // Delete the correctly answered first question and the incorrectly
        // answered second question after the pack was issued.
        for deleted in [ids[0], ids[1]] {
            sqlx::query("DELETE FROM questions WHERE id = ?1")
                .bind(deleted)
                .execute(&env.pool)
                .await
                .unwrap();
        }

        let (status, _, result) = env.submit(payload.clone(), Some(&token)).await;
        assert_eq!(
            status, 200,
            "deleted-question submit failed (FK on={foreign_keys}): {result}"
        );
        assert_eq!(result["correct"], 2);
        assert_eq!(result["total"], 3);
        assert_eq!(result["feedback"].as_array().unwrap().len(), 3);
        let coins = result["rewards"]["coins_earned"].as_i64().unwrap();
        assert!(
            coins >= 2,
            "both correct first answers pay, including the deleted one: {result}"
        );

        for table in [
            "user_question_correct",
            "user_question_missed",
            "mission_question_progress",
            "user_question_seen",
        ] {
            for deleted in [ids[0], ids[1]] {
                let mut qb = sqlx::QueryBuilder::new("SELECT COUNT(*) FROM ");
                qb.push(table);
                qb.push(" WHERE question_id = ");
                qb.push_bind(deleted);
                let n: i64 = qb.build_query_scalar().fetch_one(&env.pool).await.unwrap();
                assert_eq!(
                    n, 0,
                    "{table} must not reference deleted question {deleted} (FK on={foreign_keys})"
                );
            }
        }
        let ledger_null: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM reward_transactions \
             WHERE kind = 'first_correct' AND question_id IS NULL",
        )
        .fetch_one(&env.pool)
        .await
        .unwrap();
        assert_eq!(
            ledger_null, 1,
            "deleted-but-correct answer keeps its ledger credit (FK on={foreign_keys})"
        );

        // Identical retry replays the stored result without paying again.
        let user_id = env.user_id("DeletedQuestionRewards").await;
        let before: i64 = sqlx::query_scalar(
            "SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1",
        )
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .unwrap();
        let (status, _, retry) = env.submit(payload, Some(&token)).await;
        assert_eq!(
            status, 200,
            "identical retry failed (FK on={foreign_keys}): {retry}"
        );
        assert_eq!(retry["rewards"]["coins_earned"].as_i64().unwrap(), coins);
        let after: i64 = sqlx::query_scalar(
            "SELECT COALESCE(SUM(amount), 0) FROM reward_transactions WHERE user_id = ?1",
        )
        .bind(user_id)
        .fetch_one(&env.pool)
        .await
        .unwrap();
        assert_eq!(after, before, "retry must not double-pay");
    }
}

#[tokio::test]
async fn failed_credit_rolls_back_all_mutations_and_can_be_retried() {
    let env = Env::new().await;
    let token = env.guest("transaction rollback").await;
    let (id, _, questions) = attempt(&env, Some(&token), 2).await;
    let payload = submission(&id, &questions);
    sqlx::raw_sql("CREATE TRIGGER synthetic_credit_failure BEFORE UPDATE ON users BEGIN SELECT RAISE(ABORT,'synthetic credit failure'); END;")
        .execute(&env.pool).await.unwrap();
    let request = Request::builder()
        .method("POST")
        .uri("/quiz/submit")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::AUTHORIZATION, format!("Bearer {token}"))
        .body(Body::from(payload.to_string()))
        .unwrap();
    let response = env.router().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        0
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_sessions WHERE status='completed'"
        )
        .await,
        0
    );
    assert_eq!(
        scalar(&env, "SELECT COUNT(*) FROM subject_progress").await,
        0
    );
    assert_eq!(
        scalar(&env, "SELECT COUNT(*) FROM leaderboard_periods").await,
        0
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_attempts WHERE completed_at IS NOT NULL"
        )
        .await,
        0
    );
    sqlx::query("DROP TRIGGER synthetic_credit_failure")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(env.submit(payload, Some(&token)).await.0, 200);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        2
    );
}

#[tokio::test]
async fn daily_pool_ignores_every_browser_exclusion_but_free_play_does_not() {
    let env = Env::new().await;
    let body = json!({"class_level":"B9","subject":"Mathematics","count":4,"daily":true});
    let first = env.pack(body.clone(), None).await;
    let mut excluded = body;
    excluded["exclude_ids"] = json!([4, 5, 6, 7, 8, 9]);
    let next = env.pack(excluded.clone(), None).await;
    assert_eq!(first.0, 200);
    assert_eq!(next.0, 200);
    assert_eq!(first.2, next.2);
    excluded["daily"] = json!(false);
    assert_eq!(env.pack(excluded, None).await.0, 404);
}

async fn challenge(env: &Env, token: &str) -> (String, Vec<Value>) {
    for id in 100..112 {
        sqlx::query("INSERT INTO questions(id,class_level,subject,topic,strand,difficulty,question,option_a,option_b,option_c,option_d,answer_index,explanation,is_active,question_type) VALUES(?1,'B9','Integrity','Synthetic','Synthetic','Hard','Synthetic question','A','B','C','D',0,'Synthetic explanation',1,'mcq')")
            .bind(id).execute(&env.pool).await.unwrap();
    }
    let created = env
        .call(
            "POST",
            "/quiz/challenge/create",
            Some(token),
            Some(&json!({"class_level":"B9","subject":"Integrity"})),
        )
        .await;
    assert_eq!(created.0, 200, "{}", created.2);
    let code = created.2["code"].as_str().unwrap().to_string();
    let joined = env
        .get(&format!("/quiz/challenge/{code}/questions"), Some(token))
        .await;
    assert_eq!(joined.0, 200);
    let answers = joined.2["questions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|q| json!({"question_id":q["id"],"selected_index":0}))
        .collect();
    (code, answers)
}

#[tokio::test]
async fn challenge_rejects_duplicate_missing_empty_extra_and_invalid_options() {
    let env = Env::new().await;
    let token = env.guest("challenge guards").await;
    let (code, answers) = challenge(&env, &token).await;
    let uri = format!("/quiz/challenge/{code}/submit");
    let mut extra = answers.clone();
    extra.push(json!({"question_id":9999,"selected_index":0}));
    let mut invalid_option = answers.clone();
    invalid_option[0]["selected_index"] = json!(4);
    for bad in [
        vec![answers[0].clone(); 12],
        answers[..11].to_vec(),
        vec![],
        extra,
        invalid_option,
    ] {
        let result = env
            .call("POST", &uri, Some(&token), Some(&json!(bad)))
            .await;
        assert_eq!(result.0, 400, "{}", result.2);
        assert_eq!(scalar(&env, "SELECT COUNT(*) FROM quiz_sessions").await, 0);
        assert_eq!(
            scalar(
                &env,
                "SELECT COUNT(*) FROM challenge_sessions WHERE status='completed'"
            )
            .await,
            0
        );
    }
    let good = env
        .call("POST", &uri, Some(&token), Some(&json!(answers)))
        .await;
    assert_eq!(good.0, 200, "{}", good.2);
    assert_eq!(good.2["score"], 300);
    assert_eq!(good.2["total"], 12);
}

#[tokio::test]
async fn challenge_parallel_submit_writes_only_one_scored_session() {
    let env = Env::new().await;
    let token = env.guest("challenge parallel").await;
    let (code, answers) = challenge(&env, &token).await;
    let uri = format!("/quiz/challenge/{code}/submit");
    let body = json!(answers);
    let (a, b) = tokio::join!(
        env.call("POST", &uri, Some(&token), Some(&body)),
        env.call("POST", &uri, Some(&token), Some(&body))
    );
    let mut statuses = vec![a.0.as_u16(), b.0.as_u16()];
    statuses.sort_unstable();
    assert_eq!(statuses, vec![200, 409]);
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_sessions WHERE status='completed'"
        )
        .await,
        1
    );
}

#[tokio::test]
async fn free_play_revisits_a_miss_only_when_due_and_in_scope() {
    let env = Env::new().await;
    let token = env.guest("learner").await;
    let other = env.guest("classmate").await;
    let one =
        json!({"class_level":"B9","subject":"Mathematics","count":1,"practice_catalogue":true});
    let (_, headers, questions) = env.pack(one.clone(), Some(&token)).await;
    let id = questions[0]["id"].as_i64().unwrap();
    let mut payload = submission(headers["x-quiz-attempt-id"].to_str().unwrap(), &questions);
    payload["answers"][0]["selected_index"] = json!(if correct_index(id) == 0 { 1 } else { 0 });
    let (status, _, result) = env.submit(payload, Some(&token)).await;
    assert_eq!(status, 200, "{result}");
    assert_eq!(result["correct"], 0);

    let (_, _, fresh) = env.pack(one.clone(), Some(&token)).await;
    assert_ne!(fresh[0]["id"], id);
    sqlx::query(
        "UPDATE quiz_attempts SET completed_at=completed_at-601 WHERE completed_at IS NOT NULL",
    )
    .execute(&env.pool)
    .await
    .unwrap();
    let (_, _, review) = env.pack(one.clone(), Some(&token)).await;
    assert_eq!(review[0]["id"], id, "{review}");
    assert!(review[0].get("answer_index").is_none());
    let mut excluded = one.clone();
    excluded["exclude_ids"] = json!([id]);
    let (_, _, filtered) = env.pack(excluded, Some(&token)).await;
    assert!(filtered[0]["id"].is_number() && filtered[0]["id"] != id);

    // The same seen ID in another player's history has no recorded mistake.
    env.seed_seen(env.user_id("classmate").await, &[id]).await;
    let (_, _, unrelated) = env.pack(one.clone(), Some(&other)).await;
    assert!(unrelated[0]["id"].is_number() && unrelated[0]["id"] != id);
    let mut daily = one;
    daily["daily"] = json!(true);
    assert_eq!(
        env.pack(daily.clone(), Some(&other)).await.2,
        env.pack(daily, Some(&token)).await.2
    );
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        1
    );
}

#[tokio::test]
async fn offline_menus_and_packs_share_the_classic_and_text_only_filters() {
    let env = Env::new().await;
    for (id, topic, kind, image, active) in [
        (78001, "Networks", "mcq", None, true),
        (
            78002,
            "Diagram",
            "image_mcq",
            Some("/media/questions/diagram.svg"),
            true,
        ),
        (
            78003,
            "Technology in the Community",
            "blank_choice",
            None,
            true,
        ),
        (78004, "Withdrawn", "mcq", None, false),
    ] {
        sqlx::query("INSERT INTO questions (id,class_level,subject,topic,sub_topic,strand,difficulty,question,option_a,option_b,option_c,option_d,answer_index,explanation,is_active,question_type,image_url)
        VALUES (?,'B8','Computing','Digital',?,'Digital','Easy','Fixture?','A','B','C','D',0,'Fixture',?,?,?)")
            .bind(id).bind(topic).bind(active).bind(kind).bind(image).execute(&env.pool).await.unwrap();
    }
    let path = "/curriculum/topics?class_level=B8&subject=Computing";
    let practice = env
        .get(&format!("{path}&practice_catalogue=true"), None)
        .await
        .2;
    assert_eq!(
        practice["Computing"]["B8"]["Digital"],
        json!(["Diagram", "Networks", "Technology in the Community"])
    );
    for text_only in [false, true] {
        let (status, _, menu) = env
            .get(&format!("{path}&text_only={text_only}"), None)
            .await;
        assert_eq!(status, 200);
        let topics = menu["Computing"]["B8"]["Digital"].as_array().unwrap();
        assert_eq!(topics.len(), if text_only { 1 } else { 2 });
        for name in [
            "Networks",
            "Diagram",
            "Technology in the Community",
            "Withdrawn",
        ] {
            let body = json!({"class_level":"B8", "subject":"Computing", "topic":"Digital",
                "sub_topic":name,"count":12,"practice_catalogue":true,"text_only":text_only});
            let (code, _, pack) = env
                .call("POST", "/quiz/offline-pack", None, Some(&body))
                .await;
            if topics.contains(&json!(name)) {
                assert_eq!(code, 200, "{pack}");
                assert_eq!(
                    pack[0]["id"],
                    if name == "Networks" { 78001 } else { 78002 }
                );
                assert!(!text_only || pack[0]["image_url"].is_null());
            } else {
                assert_eq!(code, 404, "{name}");
            }
        }
    }
}

#[tokio::test]
async fn reports_use_completed_owned_questions_and_preserve_the_first_decision() {
    let env = Env::new().await;
    let owner = env.guest("Reporter").await;
    let other = env.guest("Other").await;
    let (id, _, items) = attempt(&env, Some(&owner), 2).await;
    let url = "/quiz/question-reports";
    let queue = "/admin/question-reports?status=open";
    let question = &items[0];
    let report = json!({"attempt_id":id,"question_id":question["id"],"reason":"answer"});
    let send = |data: Value| {
        let owner = &owner;
        let env = &env;
        async move { env.call("POST", url, Some(owner), Some(&data)).await }
    };
    assert_eq!(env.call("POST", url, None, Some(&report)).await.0, 401);
    assert_eq!(send(report.clone()).await.0, 404);
    let submission = submission(&id, &items);
    let (status, _, result) = env.submit(submission.clone(), Some(&owner)).await;
    assert_eq!(status, 200);
    let (_, _, foreign) = env.call("POST", url, Some(&other), Some(&report)).await;
    assert_eq!(foreign, json!({"detail":"Not Found"}));
    for (field, value, expected) in [
        ("reason", json!("arbitrary"), 422),
        ("note", json!("private"), 422),
        ("question_id", json!(99999999), 404),
        ("attempt_id", json!("unknown"), 404),
    ] {
        let mut invalid = report.clone();
        invalid[field] = value;
        assert_eq!(send(invalid).await.0, expected);
    }
    sqlx::query("UPDATE questions SET question='Changed after play' WHERE id=?")
        .bind(question["id"].as_i64().unwrap())
        .execute(&env.pool)
        .await
        .unwrap();
    let (first, retry) = tokio::join!(send(report.clone()), send(report.clone()));
    for (status, _, received) in [first, retry] {
        assert_eq!(status, 200);
        assert_eq!(received, json!({"received":true}));
    }
    assert_eq!(
        scalar(&env, "SELECT count(*) FROM question_reports").await,
        1
    );
    assert_eq!(env.get(queue, Some(&owner)).await.0, 401);
    sqlx::query(
        "INSERT INTO admin_users(id,username,password_hash,role,is_active) VALUES
         (1,'teacher','unused','question_manager',1),(2,'helper','unused','moderator',1)",
    )
    .execute(&env.pool)
    .await
    .unwrap();
    let staff = |id| kwizbox_backend::auth::create_admin_token("parity-secret", id, 3600).unwrap();
    let teacher = staff(1);
    let helper = staff(2);
    assert_eq!(env.get(queue, Some(&helper)).await.0, 403);
    let (status, headers, page) = env.get(queue, Some(&teacher)).await;
    assert_eq!(status, 200);
    assert_eq!(headers["cache-control"], "no-store");
    let case = &page["cases"][0];
    assert_eq!(case["id"], 1);
    assert_eq!(case["question"]["question"], question["question"]);
    assert_eq!(case["question"]["options"], question["options"]);
    let key = &result["feedback"][0]["correct_index"];
    assert_eq!(&case["question"]["correct_index"], key);
    for private in ["selected_index", "user_id", "attempt_id", "Reporter", &id] {
        assert!(!page.to_string().contains(private));
    }
    let path = "/admin/question-reports/1";
    let fix = json!({"status":"needs_fix","checked":true,"revision":0});
    let decide = |data: Value| {
        let teacher = &teacher;
        let env = &env;
        async move { env.call("POST", path, Some(teacher), Some(&data)).await.0 }
    };
    let denied = env.call("POST", path, Some(&helper), Some(&fix)).await;
    assert_eq!(denied.0, 403);
    let unchecked = json!({"status":"verified","checked":false,"revision":0});
    assert_eq!(decide(unchecked).await, 400);
    assert_eq!(decide(fix.clone()).await, 200);
    assert_eq!(decide(fix).await, 409);
    assert_eq!(send(report.clone()).await.0, 200);
    let mut retest = json!({"status":"retested","checked":true,"revision":1});
    assert_eq!(decide(retest.clone()).await, 400);
    retest["correction_pr"] = json!(123);
    assert_eq!(decide(retest).await, 200);
    assert_eq!(send(report).await.0, 200);
    let closed = "/admin/question-reports?status=retested";
    let page = env.get(closed, Some(&teacher)).await.2;
    assert_eq!(page["cases"][0]["correction_pr"], 123);
    assert_eq!(page["cases"][0]["reviewed_by"], "teacher");
    assert_eq!(page["cases"][0]["revision"], 2);
    let history = "SELECT count(*) FROM audit_logs WHERE action='question.review'";
    assert_eq!(scalar(&env, history).await, 2);
    assert_eq!(env.submit(submission, Some(&owner)).await.2, result);
}

#[tokio::test]
async fn duel_resumes_each_player_and_binds_final_score_to_saved_choices() {
    let env = Env::new().await;
    let owner = env.guest("Duel owner").await;
    let rival = env.guest("Duel rival").await;
    let other = env.guest("Replacement guest").await;
    let (code, mut answers) = challenge(&env, &owner).await;
    let play = format!("/quiz/challenge/{code}/play");
    let submit = format!("/quiz/challenge/{code}/submit");
    let resume = json!({"action":"resume"});
    let choice = |a: &Value| json!({"action":"answer", "question_id":a["question_id"], "selected_index":a["selected_index"]});
    assert_eq!(env.call("POST", &play, None, Some(&resume)).await.0, 401);
    let request = Request::builder()
        .uri(format!("/quiz/challenge/{code}/questions"))
        .header(header::AUTHORIZATION, format!("Bearer {other}"))
        .header("x-duel-player", env.user_id("Duel rival").await)
        .body(Body::empty())
        .unwrap();
    assert_eq!(
        env.router().oneshot(request).await.unwrap().status(),
        StatusCode::CONFLICT
    );
    for token in [&owner, &rival] {
        let start = env.call("POST", &play, Some(token), Some(&resume)).await;
        assert_eq!(start.1["cache-control"], "private, no-store");
        assert_eq!(start.0, 200, "{}", start.2);
        assert_eq!(start.2["answers"], json!([]));
        assert!(start.2["questions"][0].get("answer_index").is_none());
    }
    // Neither a new guest nor a stale tab carrying another account's cookie can play for the rival.
    let all_correct = json!(answers);
    for (url, body) in [(&play, &resume), (&submit, &all_correct)] {
        assert_eq!(env.call("POST", url, Some(&other), Some(body)).await.0, 409);
        let req = Request::builder()
            .method("POST")
            .uri(url.as_str())
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::AUTHORIZATION, format!("Bearer {rival}"))
            .header("x-duel-player", env.user_id("Duel owner").await)
            .body(Body::from(body.to_string()))
            .unwrap();
        assert_eq!(
            env.router().oneshot(req).await.unwrap().status(),
            StatusCode::CONFLICT
        );
    }
    let player = env.user_id("Duel owner").await.to_string();
    let compare = format!("/quiz/challenge/{code}/compare");
    let check = |token: Option<&str>| {
        let mut request = Request::builder()
            .uri(&compare)
            .header("x-duel-player", &player);
        if let Some(token) = token {
            request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        env.router().oneshot(request.body(Body::empty()).unwrap())
    };
    for wrong in [None, Some(rival.as_str())] {
        assert_eq!(check(wrong).await.unwrap().status(), 409);
    }
    let lookup = || async {
        let response = check(Some(&owner)).await.unwrap();
        assert_eq!(response.status(), 200);
        assert_eq!(response.headers()["cache-control"], "private, no-store");
        let body = axum::body::to_bytes(response.into_body(), 32768)
            .await
            .unwrap();
        serde_json::from_slice::<Value>(&body).unwrap()
    };
    assert_eq!(lookup().await["retry_available"], false);
    assert!(env
        .get(&compare, None)
        .await
        .2
        .get("retry_available")
        .is_none());
    let second = choice(&answers[1]);
    assert_eq!(
        env.call("POST", &play, Some(&owner), Some(&second)).await.0,
        409
    );
    let mut invalid = choice(&answers[0]);
    invalid["selected_index"] = json!(4);
    assert_eq!(
        env.call("POST", &play, Some(&owner), Some(&invalid))
            .await
            .0,
        400
    );
    answers[0]["selected_index"] = json!(1);
    for answer in &answers[..10] {
        let result = env
            .call("POST", &play, Some(&owner), Some(&choice(answer)))
            .await;
        assert_eq!(result.0, 200, "{}", result.2);
        assert_eq!(result.2["is_correct"], answer["selected_index"] == 0);
    }
    // Simulate a reconnect 17 seconds later. Re-run startup against the populated database.
    sqlx::query(
        "UPDATE duel_progress SET question_started_ms=question_started_ms-17000
                 WHERE session_id=(SELECT id FROM challenge_sessions WHERE player_id=?)",
    )
    .bind(env.user_id("Duel owner").await)
    .execute(&env.pool)
    .await
    .unwrap();
    kwizbox_backend::schema::ensure_schema(&env.pool)
        .await
        .unwrap();
    let restored = env.call("POST", &play, Some(&owner), Some(&resume)).await.2;
    assert_eq!(restored["answers"].as_array().unwrap().len(), 10);
    assert_eq!(restored["answers"][0]["is_correct"], false);
    assert!(restored["elapsed_ms"].as_i64().unwrap() >= 17000);
    let retry = env
        .call("POST", &play, Some(&owner), Some(&choice(&answers[9])))
        .await;
    assert_eq!(retry.0, 200);
    assert!(retry.2["next_elapsed_ms"].as_i64().unwrap() >= 17000);
    let separate = env.call("POST", &play, Some(&rival), Some(&resume)).await.2;
    assert_eq!(separate["answers"], json!([]));
    assert_eq!(
        env.call("POST", &submit, Some(&owner), Some(&all_correct))
            .await
            .0,
        409
    );
    for answer in &answers[10..] {
        assert_eq!(
            env.call("POST", &play, Some(&owner), Some(&choice(answer)))
                .await
                .0,
            200
        );
    }
    assert_eq!(
        env.call("POST", &submit, Some(&owner), Some(&all_correct))
            .await
            .0,
        409
    );
    assert_eq!(lookup().await["retry_available"], true);
    // The request order is not a way to change the best answer streak.
    answers.swap(0, 6);
    let result = env
        .call("POST", &submit, Some(&owner), Some(&json!(answers)))
        .await;
    assert_eq!(result.0, 200, "{}", result.2);
    assert_eq!(result.2["score"], 275);
    assert_eq!(result.2["max_streak"], 11);
    let board = lookup().await;
    assert_eq!(board["retry_available"], false);
    assert_eq!(board["leaderboard"][0]["max_streak"], 11);
    assert_eq!(
        board["leaderboard"][0]["session_id"],
        result.2["session_id"]
    );
    assert_eq!(
        env.call("POST", &play, Some(&owner), Some(&resume)).await.0,
        409
    );
    assert_eq!(scalar(&env, "SELECT count(*) FROM duel_progress").await, 1);
    assert_eq!(scalar(&env, "SELECT count(*) FROM quiz_sessions").await, 1);
    sqlx::query("UPDATE challenges SET expires_at='2020-01-01 00:00:00'")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(lookup().await["leaderboard"], board["leaderboard"]);
}

#[tokio::test]
async fn duel_concurrent_choices_lock_once_and_expiry_stops_play() {
    let env = Env::with_foreign_keys_enabled(false).await;
    let token = env.guest("Race player").await;
    let (code, answers) = challenge(&env, &token).await;
    let play = format!("/quiz/challenge/{code}/play");
    let resume = json!({"action":"resume"});
    assert_eq!(
        env.call("POST", &play, Some(&token), Some(&resume)).await.0,
        200
    );
    let first =
        json!({"action":"answer","question_id":answers[0]["question_id"],"selected_index":0});
    let mut second = first.clone();
    second["selected_index"] = json!(1);
    let (a, b) = tokio::join!(
        env.call("POST", &play, Some(&token), Some(&first)),
        env.call("POST", &play, Some(&token), Some(&second))
    );
    assert!((a.0 == 200 && b.0 == 409) || (a.0 == 409 && b.0 == 200));
    let winner = if a.0 == 200 { first } else { second };
    let result = env.call("POST", &play, Some(&token), Some(&resume)).await.2;
    assert_eq!(result["answers"].as_array().unwrap().len(), 1);
    assert_eq!(
        result["answers"][0]["selected_index"],
        winner["selected_index"]
    );
    sqlx::query("UPDATE challenges SET expires_at='2020-01-01 00:00:00'")
        .execute(&env.pool)
        .await
        .unwrap();
    for action in [&resume, &winner] {
        assert_eq!(
            env.call("POST", &play, Some(&token), Some(action)).await.0,
            410
        );
    }
    sqlx::query("DELETE FROM challenge_sessions")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(scalar(&env, "SELECT count(*) FROM duel_progress").await, 0);
}

#[tokio::test]
async fn issuance_checks_the_displayed_player_before_creating_any_rows() {
    let env = Env::new().await;
    let a = env.register("First learner", "first-pass-123").await;
    let b = env.register("Other learner", "second-pass-123").await;
    let guest = env.guest("Guest learner").await;
    let first = env.user_id("First learner").await.to_string();
    let visitor = env.user_id("Guest learner").await.to_string();
    let pack = |path: &str, token: Option<&str>, expected: &str| {
        let mut req = Request::builder()
            .method("POST")
            .uri(path)
            .header("x-quiz-player", expected)
            .header(header::CONTENT_TYPE, "application/json");
        if let Some(token) = token {
            req = req.header(header::COOKIE, format!("kwizbox_access={token}"));
        }
        env.router().oneshot(
            req.body(Body::from(
                r#"{"class_level":"B9","subject":"Mathematics","count":3}"#,
            ))
            .unwrap(),
        )
    };
    for (token, expected) in [
        (Some(&b[..]), &first[..]),
        (None, &first),
        (Some(&guest), &first),
        (Some(&a), &visitor),
        (Some(&a), "anonymous"),
        (Some(&b), ""),
    ] {
        for path in ["/quiz/pack", "/api/quiz/pack"] {
            let response = pack(path, token, expected).await.unwrap();
            assert_eq!(response.status(), 409);
            assert!(!response.headers().contains_key("x-quiz-attempt-id"));
        }
    }
    assert_eq!(scalar(&env, "SELECT COUNT(*) FROM quiz_attempts").await, 0);
    assert_eq!(scalar(&env, "SELECT COUNT(*) FROM quiz_sessions").await, 0);
    for (token, expected) in [
        (Some(&a[..]), &first[..]),
        (None, "anonymous"),
        (Some(&guest), &visitor),
    ] {
        let response = pack("/quiz/pack", token, expected).await.unwrap();
        assert_eq!(response.status(), 200);
        assert_eq!(response.headers()["x-quiz-player"], expected);
        assert!(response.headers()["access-control-expose-headers"]
            .to_str()
            .unwrap()
            .contains("x-quiz-player"));
        assert_eq!(
            response.headers().contains_key("x-session-id"),
            token.is_some()
        );
    }
}

async fn daily_attempt(env: &Env, token: &str, subject: &str, count: i64) -> (Value, bool) {
    let cfg = json!({"class_level":"B9", "subject":subject, "count":count, "daily":true});
    let (status, headers, questions) = env.pack(cfg, Some(token)).await;
    assert_eq!(status, 200, "{questions}");
    let mut payload = submission(headers["x-quiz-attempt-id"].to_str().unwrap(), &questions);
    payload["daily"] = json!(true);
    payload["subject"] = json!(subject);
    (
        payload,
        headers
            .get("x-daily-practice")
            .is_some_and(|value| value == "true"),
    )
}

#[tokio::test]
async fn daily_parallel_completions_credit_one_result_and_replay_both_receipts() {
    let env = Env::with_rewards_enabled(true).await;
    let token = env.register("Daily learner", "daily-pass-123").await;
    let (a, practice_a) = daily_attempt(&env, &token, "Mathematics", 6).await;
    let (b, practice_b) = daily_attempt(&env, &token, "Mathematics", 6).await;
    assert!(!practice_a && !practice_b);
    assert_ne!(a["attempt_id"], b["attempt_id"]);
    assert_eq!(a["question_ids"], b["question_ids"]);
    let (one, two) = tokio::join!(
        env.submit(a.clone(), Some(&token)),
        env.submit(b.clone(), Some(&token))
    );
    assert_eq!((one.0, two.0), (StatusCode::OK, StatusCode::OK));
    let (credited, practice) = if one.2["daily_practice"] == true {
        (&two.2, &one.2)
    } else {
        (&one.2, &two.2)
    };
    assert_eq!(practice["daily_practice"], true);
    assert_eq!(credited["daily_practice"], false);
    assert_eq!(practice["score"], 0);
    assert_eq!(practice["correct"], credited["correct"]);
    assert_eq!(practice["feedback"].as_array().unwrap().len(), 6);
    assert!(practice["feedback"]
        .as_array()
        .unwrap()
        .iter()
        .all(|f| f["points"] == 0));
    assert!(practice.get("rewards").is_none());
    assert!(credited.get("rewards").is_some());
    let points = credited["score"].as_i64().unwrap();
    assert!(points > 0);
    assert_eq!(env.submit(a, Some(&token)).await.2, one.2);
    assert_eq!(env.submit(b, Some(&token)).await.2, two.2);
    let (again, hinted) = daily_attempt(&env, &token, "Mathematics", 5).await;
    assert!(hinted, "changing length cannot open another scoring slot");
    let replay = env.submit(again, Some(&token)).await.2;
    assert_eq!(replay["daily_practice"], true);
    assert_eq!(replay["lifetime_score"], points);
    for sql in [
        "SELECT lifetime_score FROM users",
        "SELECT points FROM leaderboard_periods WHERE kind='weekly'",
        "SELECT points FROM leaderboard_periods WHERE kind='monthly'",
        "SELECT SUM(score) FROM quiz_sessions",
    ] {
        assert_eq!(scalar(&env, sql).await, points, "{sql}");
    }
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_sessions WHERE status='completed'"
        )
        .await,
        1
    );
    assert_eq!(
        scalar(
            &env,
            "SELECT COUNT(*) FROM quiz_sessions WHERE status='practice'"
        )
        .await,
        2
    );
    assert_eq!(scalar(&env, "SELECT total_questions FROM users").await, 6);
    assert_eq!(
        scalar(&env, "SELECT SUM(times_answered) FROM questions").await,
        6
    );
    assert_eq!(scalar(&env, "SELECT current_streak FROM users").await, 1);
}

#[tokio::test]
async fn daily_slots_follow_issued_utc_date_learner_and_selection_even_for_a_zero_score() {
    let env = Env::new().await;
    let owner = env.guest("Original learner").await;
    let guest = env.guest("Another learner").await;
    let (mut first, _) = daily_attempt(&env, &owner, "Mathematics", 4).await;
    let (late, _) = daily_attempt(&env, &owner, "Mathematics", 4).await;
    for answer in first["answers"].as_array_mut().unwrap() {
        answer["selected_index"] = json!((answer["selected_index"].as_i64().unwrap() + 1) % 4);
    }
    let result = env.submit(first.clone(), Some(&owner)).await.2;
    assert_eq!(result["score"], 0);
    assert_eq!(result["daily_practice"], false);
    assert!(daily_attempt(&env, &owner, "Mathematics", 4).await.1);
    // Move issued rounds across UTC midnight in this disposable DB. Finish
    // yesterday's second tab today, without taking today's scored slot.
    sqlx::query("UPDATE quiz_attempts SET created_at = created_at - 86400")
        .execute(&env.pool)
        .await
        .unwrap();
    assert_eq!(
        env.submit(late, Some(&owner)).await.2["daily_practice"],
        true
    );
    for (player, subject) in [
        (&owner, "Mathematics"),
        (&owner, "Mixed"),
        (&guest, "Mathematics"),
    ] {
        let (payload, hinted) = daily_attempt(&env, player, subject, 4).await;
        assert!(!hinted);
        let scored = env.submit(payload, Some(player)).await;
        assert_eq!(scored.0, 200, "{}", scored.2);
        assert_eq!(scored.2["daily_practice"], false);
        assert!(scored.2["score"].as_i64().unwrap() > 0);
    }
    assert_eq!(env.submit(first, Some(&owner)).await.2, result);
}
