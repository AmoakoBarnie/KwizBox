//! BUG-054: real Rust HTTP routes over a disposable SQLite fixture.
//! Expected scopes/fields follow the Python source in routes/quiz.py; this is
//! not a production probe or a claim that a new Python oracle was executed.

#[path = "common/parity_harness.rs"]
mod parity_harness;

use parity_harness::Env;
use serde_json::{json, Value};

async fn fixture() -> Env {
    let env = Env::new().await;
    sqlx::raw_sql(
        "INSERT INTO users(id,nickname,class_level,school_code,is_guest,is_active,lifetime_score,total_questions,total_correct) VALUES
         (1,'alice','B4','GH-A',0,1,500,3,2),
         (2,'bob','B5','GH-A',0,1,300,0,0),
         (3,'guest','B4','GH-A',1,1,9000,100,100),
         (4,'disabled','B4','GH-B',0,0,400,4,1),
         (5,'no_score','B4','GH-B',0,1,0,NULL,NULL),
         (6,'no_school',NULL,NULL,0,1,200,4,3),
         (7,'blank_school','B5','',0,1,100,10,9),
         (8,'unknown_guest','B4','GH-A',NULL,1,10000,10,10),
         (9,'orphan_school','B4','GH-X',0,1,150,10,7),
         (10,'negative','B6','GH-B',0,1,-5,1,0),
         (11,'tie_player','B4','GH-B',0,1,500,1,1),
         (12,'null_score','B7','GH-Z',0,1,NULL,NULL,NULL);
         UPDATE users SET full_name='Synthetic private name',email='private@example.invalid',phone='000000',password_hash='synthetic-private-hash',age=12,gender='other',last_ip='192.0.2.1';
         INSERT INTO school_codes(code,name,is_active) VALUES('GH-A','Ada School',1),('GH-B','',0);",
    )
    .execute(&env.pool)
    .await
    .unwrap();
    for (kind, period, entries) in [
        (
            "weekly",
            kwizbox_backend::timeutil::week_period(),
            vec![
                (1, 60),
                (2, 50),
                (3, 9000),
                (4, 70),
                (5, 0),
                (6, 40),
                (7, 30),
                (8, 7000),
                (9, 20),
                (10, -10),
                (11, 80),
            ],
        ),
        (
            "monthly",
            kwizbox_backend::timeutil::month_period(),
            vec![
                (1, 100),
                (2, 100),
                (3, 9000),
                (4, 8000),
                (5, 0),
                (6, 600),
                (7, 500),
                (8, 7000),
                (9, 70),
                (10, -10),
                (11, 200),
            ],
        ),
    ] {
        for (user_id, points) in entries {
            sqlx::query(
                "INSERT INTO leaderboard_periods(user_id,kind,period,points) VALUES(?1,?2,?3,?4)",
            )
            .bind(user_id)
            .bind(kind)
            .bind(&period)
            .bind(points)
            .execute(&env.pool)
            .await
            .unwrap();
        }
    }
    sqlx::raw_sql(
        "INSERT INTO leaderboard_periods(user_id,kind,period,points) VALUES
         (1,'weekly','1999-W01',99999),(1,'weekly','2999-W01',99999),
         (1,'monthly','1999-01',99999),(1,'monthly','2999-01',99999);",
    )
    .execute(&env.pool)
    .await
    .unwrap();
    env
}

// Only the schools view requires a family grant on the Android branch.
fn board_token(env: &Env, uri: &str) -> Option<String> {
    uri.contains("/schools").then(|| env.token_for(1, false))
}

#[tokio::test]
async fn school_totals_require_a_session() {
    let env = fixture().await;
    let (status, _, _) = env
        .call("GET", "/quiz/leaderboard/schools", None, None)
        .await;
    assert_eq!(status, 401);
}

async fn get(env: &Env, uri: &str) -> Value {
    let (status, _, body) = env
        .call("GET", uri, board_token(env, uri).as_deref(), None)
        .await;
    assert_eq!(status, 200, "{uri}: {body}");
    body
}

fn names(rows: &Value) -> Vec<&str> {
    rows.as_array()
        .unwrap()
        .iter()
        .map(|row| row["nickname"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn player_board_is_public_ranked_and_limited_to_the_python_public_fields() {
    let env = fixture().await;
    let rows = get(&env, "/quiz/leaderboard").await;
    assert_eq!(
        names(&rows),
        vec![
            "alice",
            "tie_player",
            "disabled",
            "bob",
            "no_school",
            "orphan_school",
            "blank_school"
        ]
    );
    assert_eq!(
        rows[0],
        json!({"rank":1,"nickname":"alice","class_level":"B4","lifetime_score":500,"total_questions":3,"accuracy":0.6667,"is_guest":false})
    );
    assert_eq!(rows[3]["accuracy"], 0.0);
    assert_eq!(rows[4]["class_level"], Value::Null);
    for (index, row) in rows.as_array().unwrap().iter().enumerate() {
        assert_eq!(row["rank"], index + 1);
        assert_eq!(row["is_guest"], false);
        let mut keys: Vec<_> = row
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        keys.sort_unstable();
        assert_eq!(
            keys,
            vec![
                "accuracy",
                "class_level",
                "is_guest",
                "lifetime_score",
                "nickname",
                "rank",
                "total_questions"
            ]
        );
    }
    let serialized = rows.to_string();
    for private in [
        "Synthetic private name",
        "private@example.invalid",
        "synthetic-private-hash",
        "192.0.2.1",
    ] {
        assert!(!serialized.contains(private));
    }
    // Individual Python boards intentionally retain inactive registered rows.
    assert!(names(&rows).contains(&"disabled"));
}

#[tokio::test]
async fn lifetime_scopes_apply_only_their_named_filters() {
    let env = fixture().await;
    let class = get(
        &env,
        "/quiz/leaderboard?scope=class&class_level=B4&school_code=GH-A",
    )
    .await;
    assert_eq!(
        names(&class),
        vec!["alice", "tie_player", "disabled", "orphan_school"]
    );
    let school = get(
        &env,
        "/quiz/leaderboard?scope=school&school_code=GH-A&class_level=B4",
    )
    .await;
    assert_eq!(names(&school), vec!["alice", "bob"]);
    let global = get(&env, "/quiz/leaderboard").await;
    for suffix in [
        "?scope=global&class_level=B4&school_code=GH-A",
        "?scope=unrecognized&class_level=B4",
        "?scope=class&class_level=",
        "?scope=school&school_code=",
    ] {
        assert_eq!(
            get(&env, &format!("/quiz/leaderboard{suffix}")).await,
            global
        );
    }
    assert_eq!(
        get(
            &env,
            "/quiz/leaderboard?scope=school&school_code=GH-A%27%20OR%201%3D1--"
        )
        .await,
        json!([])
    );
}

#[tokio::test]
async fn period_boards_use_current_buckets_keep_history_and_ignore_school_filter() {
    let env = fixture().await;
    let before: Vec<(String, String, i64)> =
        sqlx::query_as("SELECT kind,period,points FROM leaderboard_periods ORDER BY id")
            .fetch_all(&env.pool)
            .await
            .unwrap();
    let weekly = get(&env, "/quiz/leaderboard?scope=weekly&school_code=GH-A").await;
    assert_eq!(
        names(&weekly),
        vec![
            "tie_player",
            "disabled",
            "alice",
            "bob",
            "no_school",
            "blank_school",
            "orphan_school",
            "no_score",
            "negative"
        ]
    );
    assert_eq!(weekly[0]["lifetime_score"], 80);
    assert_eq!(
        weekly[2]["accuracy"], 0.6667,
        "accuracy stays lifetime-based"
    );
    assert_eq!(weekly[7]["lifetime_score"], 0);
    assert_eq!(weekly[8]["lifetime_score"], -10);
    let class = get(&env, "/quiz/leaderboard?scope=weekly&class_level=B4").await;
    assert_eq!(
        names(&class),
        vec![
            "tie_player",
            "disabled",
            "alice",
            "orphan_school",
            "no_score"
        ]
    );
    let monthly = get(
        &env,
        "/quiz/leaderboard?scope=monthly&class_level=B5&school_code=GH-A",
    )
    .await;
    assert_eq!(names(&monthly), vec!["blank_school", "bob"]);
    assert_eq!(monthly[0]["lifetime_score"], 500);
    assert_eq!(monthly[1]["lifetime_score"], 100);
    let after: Vec<(String, String, i64)> =
        sqlx::query_as("SELECT kind,period,points FROM leaderboard_periods ORDER BY id")
            .fetch_all(&env.pool)
            .await
            .unwrap();
    assert_eq!(before, after, "reading a new bucket must not reset history");
    let attempts: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quiz_attempts")
        .fetch_one(&env.pool)
        .await
        .unwrap();
    assert_eq!(attempts, 0);
}

#[tokio::test]
async fn school_board_uses_positive_active_registered_monthly_totals_and_public_top_player() {
    let env = fixture().await;
    let rows = get(&env, "/quiz/leaderboard/schools").await;
    let period = kwizbox_backend::timeutil::month_period();
    assert_eq!(
        rows,
        json!([
            {"rank":1,"school_code":"GH-A","school_name":"Ada School","points":200,"players":2,"top_player":{"nickname":"alice","points":100},"period":period},
            {"rank":2,"school_code":"GH-B","school_name":"GH-B","points":200,"players":1,"top_player":{"nickname":"tie_player","points":200},"period":period},
            {"rank":3,"school_code":"GH-X","school_name":"GH-X","points":70,"players":1,"top_player":{"nickname":"orphan_school","points":70},"period":period}
        ])
    );
    // GH-B's code record is inactive, matching Python's player-active policy;
    // its disabled player, zero/negative contributors and guests are excluded.
    assert!(!rows.to_string().contains("disabled"));
    assert!(!rows.to_string().contains("private"));
}

#[tokio::test]
async fn defaults_and_explicit_limits_preserve_python_sqlite_behavior() {
    let env = fixture().await;
    let period = kwizbox_backend::timeutil::month_period();
    for id in 100..160 {
        sqlx::query("INSERT INTO users(id,nickname,school_code,is_guest,is_active,lifetime_score) VALUES(?1,?2,?3,0,1,1)")
            .bind(id).bind(format!("additional{id}")).bind(format!("SCHOOL-{id}"))
            .execute(&env.pool).await.unwrap();
        sqlx::query(
            "INSERT INTO leaderboard_periods(user_id,kind,period,points) VALUES(?1,'monthly',?2,1)",
        )
        .bind(id)
        .bind(&period)
        .execute(&env.pool)
        .await
        .unwrap();
    }
    assert_eq!(
        get(&env, "/quiz/leaderboard")
            .await
            .as_array()
            .unwrap()
            .len(),
        50
    );
    assert_eq!(
        get(&env, "/quiz/leaderboard/schools")
            .await
            .as_array()
            .unwrap()
            .len(),
        20
    );
    for path in ["/quiz/leaderboard", "/quiz/leaderboard/schools"] {
        assert_eq!(get(&env, &format!("{path}?limit=0")).await, json!([]));
        let two = get(&env, &format!("{path}?limit=2")).await;
        assert_eq!(two.as_array().unwrap().len(), 2);
        assert_eq!(two[0]["rank"], 1);
        assert_eq!(two[1]["rank"], 2);
    }
    assert_eq!(
        get(&env, "/quiz/leaderboard?limit=-1")
            .await
            .as_array()
            .unwrap()
            .len(),
        67
    );
    assert_eq!(
        get(&env, "/quiz/leaderboard/schools?limit=-1")
            .await
            .as_array()
            .unwrap()
            .len(),
        63
    );
}

#[tokio::test]
async fn both_mounts_have_the_same_public_contract_and_reject_invalid_limits() {
    let env = fixture().await;
    for suffix in [
        "/leaderboard",
        "/leaderboard?scope=weekly",
        "/leaderboard?scope=class&class_level=B4",
        "/leaderboard/schools",
    ] {
        assert_eq!(
            get(&env, &format!("/quiz{suffix}")).await,
            get(&env, &format!("/api/quiz{suffix}")).await
        );
    }
    for uri in [
        "/quiz/leaderboard?limit=abc",
        "/api/quiz/leaderboard?limit=1.5",
        "/quiz/leaderboard/schools?limit=abc",
        "/api/quiz/leaderboard/schools?limit=9223372036854775808",
    ] {
        let (status, _, body) = env
            .call("GET", uri, board_token(&env, uri).as_deref(), None)
            .await;
        assert_eq!(status, 422, "{uri}: {body}");
        assert_eq!(body["detail"], "Invalid leaderboard query");
    }
}

#[tokio::test]
async fn public_routes_keep_separate_twenty_per_minute_limits_shared_with_aliases() {
    let env = fixture().await;
    for suffix in ["/leaderboard", "/leaderboard/schools"] {
        for index in 0..20 {
            let prefix = if index % 2 == 0 { "/quiz" } else { "/api/quiz" };
            get(&env, &format!("{prefix}{suffix}")).await;
        }
        let (status, headers, body) = env
            .call(
                "GET",
                &format!("/api/quiz{suffix}"),
                board_token(&env, suffix).as_deref(),
                None,
            )
            .await;
        assert_eq!(status, 429, "{body}");
        assert!(!headers.contains_key("retry-after"));
        assert_eq!(body["error"], "Rate limit exceeded: 20 per 1 minute");
    }
}
