//! Exercise the actual catalogue views, topic discovery and pack routes on
//! a temporary installation. No socket, live database or learner is involved.
use super::{connect_with_options, options_for};
use crate::{config::Config, rate_limit::RateLimiter, routes, schema, state::AppState};
use axum::{body::Body, http::Request, Router};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    path::Path,
    sync::Arc,
};
use tower::ServiceExt;

async fn request(router: &Router, path: &str, data: Option<&Value>) -> Value {
    let builder = Request::builder()
        .uri(path)
        .header("Content-Type", "application/json");
    let req = match data {
        Some(value) => builder.method("POST").body(Body::from(value.to_string())),
        None => builder.method("GET").body(Body::empty()),
    }
    .unwrap();
    let response = router.clone().oneshot(req).await.unwrap();
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 2_000_000)
        .await
        .unwrap();
    let output: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(status, 200, "{path} {data:?}: {output}");
    output
}

fn selection(class: &str, subject: &str, mode: &str) -> Value {
    json!({
        "class_level":class, "subject":subject, "count":12,
        "practice_catalogue":true, "text_only":mode=="low-data",
        "mixed_formats":mode=="free", "interactive_formats":mode=="free",
        "pair_formats":mode=="free"
    })
}

async fn verify(router: &Router, body: &Value, capacity: &Value, offline: bool) -> HashSet<i64> {
    let count = capacity.as_u64().expect("menu must report a count");
    assert!(count > 0, "empty choice: {body}");
    let path = if offline {
        "/quiz/offline-pack"
    } else {
        "/quiz/pack"
    };
    let response = request(router, path, Some(body)).await;
    let pack = response.as_array().unwrap();
    assert_eq!(pack.len(), count.min(12) as usize, "{body}");
    let mut seen = HashSet::new();
    for q in pack {
        assert!(
            seen.insert(q["id"].as_i64().unwrap()),
            "repeated question: {body}"
        );
        for field in ["class_level", "subject", "topic", "sub_topic"] {
            if body[field].is_null() || (field == "subject" && body[field] == "Mixed") {
                continue;
            }
            assert_eq!(q[field], body[field], "{body}");
        }
        assert_eq!(q.get("answer_index").is_some(), offline);
        if offline || body["mixed_formats"] == false {
            assert!(matches!(
                q["question_type"].as_str(),
                Some("mcq" | "image_mcq" | "true_false")
            ));
            if body["text_only"] == true {
                assert!(q["image_url"].as_str().is_none_or(str::is_empty));
            }
        }
    }
    seen
}

// Count only ordinary, mapped questions. An activity such as a listening
// passage cannot supply the second half of a pair of classic rounds.
#[tokio::test]
async fn every_two_round_classic_pool_supports_disjoint_packs() {
    let (_dir, _pool, router) = installed_catalogue().await;
    let catalogue = Catalogue::load();
    let mut sizes = HashMap::new();
    for path in &catalogue.paths {
        let count = path
            .ids
            .iter()
            .filter(|id| {
                matches!(
                    catalogue.questions[id]["question_type"].as_str(),
                    Some("mcq" | "image_mcq" | "true_false")
                )
            })
            .count();
        *sizes
            .entry((path.class_level.as_str(), path.subject.as_str()))
            .or_insert(0) += count;
    }
    // Every JHS subject must enter the disjoint pack checks below.
    for class in ["B7", "B8", "B9"] {
        let mut subjects = 0;
        for (&(grade, subject), &size) in &sizes {
            if grade == class {
                subjects += 1;
                assert!(size >= 24, "lost second round for {class} {subject}");
            }
        }
        assert_eq!(subjects, 12, "missing JHS subject for {class}");
    }
    // These expanded groups should still offer two rounds even if the
    // runtime map later moves items between subjects or teaching years.
    for scope in [
        ("B4", "French"),
        ("B4", "History"),
        ("B4", "Physical Education"),
        ("B5", "French"),
        ("B5", "Physical Education"),
        ("B6", "Physical Education"),
        ("S1", "Computing"),
        ("S1", "Elective Mathematics"),
        ("B6", "French"),
        ("B8", "French"),
        ("B9", "French"),
        ("B7", "Career Technology"),
        ("B8", "Career Technology"),
        ("B8", "Ghanaian Language"),
        ("B9", "Ghanaian Language"),
    ] {
        assert!(sizes[&scope] >= 24, "lost second round for {scope:?}");
    }
    let mut checked = 0;
    for ((class, subject), count) in sizes {
        if count < 24 {
            continue;
        }
        for offline in [false, true] {
            let mut body = selection(class, subject, "classic");
            let first = verify(&router, &body, &json!(count), offline).await;
            body["exclude_ids"] = json!(first);
            let second = verify(&router, &body, &json!(count - first.len()), offline).await;
            assert!(first.is_disjoint(&second), "repeated ID for {body}");
        }
        checked += 1;
    }
    println!("{checked} classic pools supplied disjoint rounds in Free Play and Offline Practice");
}

#[derive(serde::Deserialize)]
struct Placement {
    class_level: String,
    subject: String,
    topic: String,
    sub_topic: String,
    ids: Vec<i64>,
}

// Derive coverage from the teaching map independently of SQLite grouping.
// Missing choices must fail even if both endpoints omit them together.
struct Catalogue {
    paths: Vec<Placement>,
    questions: HashMap<i64, Value>,
}

impl Catalogue {
    fn load() -> Self {
        let rows: Vec<Value> =
            serde_json::from_str(include_str!("../reviewed_questions.json")).unwrap();
        let mut questions = HashMap::new();
        for row in rows {
            if let Some(image) = row["image_url"].as_str().filter(|s| !s.is_empty()) {
                let name = image
                    .strip_prefix("/media/questions/")
                    .expect("local image");
                let file = Path::new(env!("CARGO_MANIFEST_DIR"))
                    .join("../backend/static/questions")
                    .join(name);
                assert!(file.is_file(), "missing {image}");
            }
            questions.insert(row["id"].as_i64().unwrap(), row);
        }
        Self {
            paths: serde_json::from_str(include_str!("../reviewed_curriculum.json")).unwrap(),
            questions,
        }
    }

    fn check(&self, class: &str, mode: &str, preview: &Value) {
        let mut expected = 0;
        for path in self.paths.iter().filter(|p| p.class_level == class) {
            let count = path
                .ids
                .iter()
                .filter(|id| {
                    let row = &self.questions[id];
                    let kind = row["question_type"].as_str().unwrap();
                    if mode == "free" {
                        !matches!(kind, "reading" | "dictation" | "listening" | "calculation")
                    } else {
                        matches!(kind, "mcq" | "true_false" | "image_mcq")
                            && (mode != "low-data"
                                || row["image_url"].as_str().is_none_or(str::is_empty))
                    }
                })
                .count();
            let shown = preview["topics"][&path.subject][class][&path.topic]
                .as_array()
                .is_some_and(|names| names.iter().any(|name| name == &path.sub_topic));
            let size = &preview["sizes"][&path.subject]["topics"][&path.topic]["sub_topics"]
                [&path.sub_topic];
            assert_eq!(
                shown,
                count != 0,
                "{mode} {class} {} {}",
                path.subject,
                path.sub_topic
            );
            assert_eq!(size.as_u64().unwrap_or_default(), count as u64);
            expected += count;
        }
        assert_eq!(preview["sizes"]["Mixed"]["total"], expected);
    }
}

async fn check_class(router: &Router, class: &str, mode: &str, catalogue: &Catalogue) -> usize {
    let flags = match mode {
        "free" => "&practice_catalogue=true&interactive_formats=true&pair_formats=true&activity_subjects=true",
        "low-data" => "&text_only=true",
        _ => "",
    };
    let url = format!("/curriculum/topics?class_level={class}{flags}");
    let plain = request(router, &url, None).await;
    let preview = request(router, &format!("{url}&availability=true"), None).await;
    assert_eq!(preview["topics"], plain);
    catalogue.check(class, mode, &preview);
    let sizes = &preview["sizes"];
    let offline = mode != "free";
    let mut checked = 0;
    for (subject, levels) in plain.as_object().unwrap() {
        let topics = levels[class].as_object().unwrap();
        if topics.is_empty() {
            assert!(!offline);
            continue;
        }
        let base = selection(class, subject, mode);
        let size = &sizes[subject];
        verify(router, &base, &size["total"], offline).await;
        checked += 1;
        for (topic, subs) in topics {
            let mut body = base.clone();
            body["topic"] = json!(topic);
            let scope = &size["topics"][topic];
            verify(router, &body, &scope["total"], offline).await;
            checked += 1;
            for sub in subs.as_array().unwrap() {
                body["sub_topic"] = sub.clone();
                verify(
                    router,
                    &body,
                    &scope["sub_topics"][sub.as_str().unwrap()],
                    offline,
                )
                .await;
                checked += 1;
            }
        }
    }
    if plain.as_object().unwrap().len() > 1 {
        verify(
            router,
            &selection(class, "Mixed", mode),
            &sizes["Mixed"]["total"],
            offline,
        )
        .await;
        checked += 1;
    }
    if !offline {
        for (kind, subject, flag) in [
            ("reading", "English", "reading_passages"),
            ("listening", "English", "listening"),
            ("assisted", "English", "listening"),
            ("calculations", "Mathematics", "calculations"),
        ] {
            let count = &preview["activities"][kind];
            if count.as_u64().unwrap() > 0 {
                assert!(plain.get(subject).is_some());
                let mut body = selection(class, subject, mode);
                body[flag] = json!(true);
                body["transcript_assist"] = json!(kind == "assisted");
                verify(router, &body, count, false).await;
                checked += 1;
            }
        }
    }
    assert!(checked > 0, "no selections for {class} {mode}");
    checked
}

async fn installed_catalogue() -> (tempfile::TempDir, sqlx::SqlitePool, Router) {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("catalogue.db");
    let pool = connect_with_options(options_for(&path, true), true)
        .await
        .unwrap();
    schema::ensure_schema(&pool).await.unwrap();
    // Mirror a full active installation. The teaching map still withholds
    // unplaced questions and applies grade and subject transfers.
    sqlx::query("INSERT INTO questions (id,class_level,subject,topic,sub_topic,strand,difficulty,question,
           option_a,option_b,option_c,option_d,answer_index,explanation,question_type,image_url,is_active)
        SELECT id,class_level,subject,topic,sub_topic,strand,difficulty,question,
           option_a,option_b,option_c,option_d,answer_index,explanation,question_type,image_url,1
        FROM reviewed_questions").execute(&pool).await.unwrap();
    let config = Config {
        bind_addr: "127.0.0.1:0".parse().unwrap(),
        database_url: format!("sqlite://{}", path.display()),
        jwt_secret: "local-fixture".into(),
        allowed_origins: vec![],
        request_timeout_secs: 10,
        max_body_bytes: 65536,
        enforce_foreign_keys: true,
        rewards_enabled: false,
        rewards_test_user_ids: HashSet::new(),
        access_token_ttl_secs: 3600,
        admin_token_ttl_secs: 3600,
        frontend_dist: String::new(),
        static_questions: String::new(),
    };
    let router = Router::new()
        .nest("/curriculum", routes::curriculum::router())
        .nest("/quiz", routes::quiz::router())
        .with_state(AppState {
            config: Arc::new(config),
            pool: pool.clone(),
            rate_limiter: RateLimiter::new(),
        });
    (dir, pool, router)
}

#[tokio::test]
async fn every_reviewed_menu_choice_yields_a_playable_pack() {
    let (_dir, pool, router) = installed_catalogue().await;
    let catalogue = Catalogue::load();
    for mode in ["offline", "low-data", "free"] {
        let mut choices = 0;
        for class in ["B4", "B5", "B6", "B7", "B8", "B9", "S1", "S2", "S3"] {
            choices += check_class(&router, class, mode, &catalogue).await;
        }
        if mode != "free" {
            let attempts: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM quiz_attempts")
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(attempts, 0);
        }
        println!("{mode}: {choices} menu selections verified");
    }
}

#[tokio::test]
async fn general_maths_preserves_length_exclusions_and_focused_drills() {
    let (_dir, _pool, router) = installed_catalogue().await;
    let catalogue = Catalogue::load();
    let mut ids = Vec::new();
    let mut drills = HashSet::new();
    for path in &catalogue.paths {
        if path.class_level != "S1" || path.subject != "Mathematics" {
            continue;
        }
        for &id in &path.ids {
            ids.push(id);
            if catalogue.questions[&id]["question"]
                .as_str()
                .unwrap()
                .starts_with("Solve for x: 2x + ")
            {
                drills.insert(id);
            }
        }
    }
    assert_eq!(drills.len(), 199);
    for offline in [false, true] {
        let mut body = selection(
            "S1",
            "Mathematics",
            if offline { "low-data" } else { "free" },
        );
        let first = verify(&router, &body, &json!(12), offline).await;
        assert!(first.intersection(&drills).count() <= 2);
        body["exclude_ids"] = json!(first);
        let second = verify(&router, &body, &json!(12), offline).await;
        assert!(first.is_disjoint(&second));
        assert!(second.intersection(&drills).count() <= 2);
        body["exclude_ids"] = json!(ids
            .iter()
            .filter(|id| !drills.contains(id))
            .collect::<Vec<_>>());
        assert!(verify(&router, &body, &json!(12), offline)
            .await
            .is_subset(&drills));
        body["topic"] = json!("Algebraic Reasoning");
        body["sub_topic"] = json!("Applications of Expressions, Equations and Inequalities");
        assert!(verify(&router, &body, &json!(12), offline)
            .await
            .is_subset(&drills));
    }
}
