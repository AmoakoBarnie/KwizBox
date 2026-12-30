//! Choose a subset before issuing the frozen Free Play attempt. Never change
//! the question order after issue or use unsubmitted checks as evidence.
use super::{now_unix, AppError, HashMap, PackRequest, SqlitePool};
use serde::Deserialize;

#[derive(Deserialize)]
struct ResultSummary {
    feedback: Vec<Outcome>,
}

#[derive(Deserialize)]
struct Outcome {
    question_id: i64,
    is_correct: bool,
}

#[derive(sqlx::FromRow)]
struct Skill {
    id: i64,
    subject: String,
    topic: String,
    sub_topic: Option<String>,
    difficulty: String,
}

#[derive(Default)]
struct Memory {
    last: i64,
    consecutive: usize,
}

impl Memory {
    fn due(&self) -> i64 {
        // A miss resets the interval. Successive correct recalls space it out.
        let minutes = [10, 1440, 4320, 10080, 20160];
        self.last
            .saturating_add(minutes[self.consecutive.min(minutes.len() - 1)] * 60)
    }
}

pub(super) async fn priorities(
    pool: &SqlitePool,
    user_id: i64,
    body: &PackRequest,
    unseen: &[i64],
    seen: &[i64],
) -> Result<Vec<i64>, AppError> {
    // Only this player's last 32 completed, non-daily attempts in scope.
    // Deserialize only the marks. No new learner records or answer logs.
    let rows: Vec<(i64, String)> = sqlx::query_as(
        "SELECT a.completed_at, a.response_json FROM quiz_attempts a \
         JOIN quiz_sessions s ON s.id = a.session_id \
         WHERE a.user_id = ?1 AND a.completed_at IS NOT NULL \
         AND s.class_level = ?2 AND (?3 = 'Mixed' OR s.subject IN (?3, 'Mixed')) \
         AND CASE WHEN json_valid(a.config_json) THEN json_extract(a.config_json, '$.daily') = 0 ELSE 0 END \
         ORDER BY a.completed_at DESC, a.session_id DESC LIMIT 32",
    )
    .bind(user_id)
    .bind(&body.class_level)
    .bind(&body.subject)
    .fetch_all(pool)
    .await?;
    let mut history = HashMap::<i64, Memory>::new();
    for (time, raw) in rows.into_iter().rev() {
        let Ok(result) = serde_json::from_str::<ResultSummary>(&raw) else {
            continue;
        };
        for mark in result.feedback {
            let item = history.entry(mark.question_id).or_default();
            item.last = time;
            item.consecutive = if mark.is_correct {
                item.consecutive + 1
            } else {
                0
            };
        }
    }
    if history.is_empty() {
        return Ok(Vec::new());
    }
    // Include previously answered questions for topic matching, even if the
    // browser excluded them. Only the filtered pool below can supply IDs.
    let skills: Vec<Skill> = sqlx::query_as(
        "SELECT id, subject, topic, sub_topic, difficulty FROM practice_questions \
         WHERE class_level = ?1 AND is_active = 1 AND (?2 = 'Mixed' OR subject = ?2)",
    )
    .bind(&body.class_level)
    .bind(&body.subject)
    .fetch_all(pool)
    .await?;
    Ok(plan(
        body.count as usize,
        unseen,
        seen,
        &skills,
        &history,
        now_unix(),
    ))
}

fn plan(
    count: usize,
    unseen: &[i64],
    seen: &[i64],
    skills: &[Skill],
    history: &HashMap<i64, Memory>,
    now: i64,
) -> Vec<i64> {
    let mut due: Vec<_> = seen
        .iter()
        .filter_map(|&id| {
            let item = history.get(&id)?;
            (item.due() <= now).then_some((item.consecutive > 0, item.due(), id))
        })
        .collect();
    due.sort_unstable();
    // At most three scheduled repeats in a normal 12-question pack.
    let mut picks: Vec<_> = due
        .iter()
        .take(count.div_ceil(4))
        .map(|row| row.2)
        .collect();

    let by_id: HashMap<_, _> = skills.iter().map(|q| (q.id, q)).collect();
    let mut missed: Vec<_> = skills
        .iter()
        .filter_map(|q| {
            let item = history.get(&q.id)?;
            (item.consecutive == 0).then_some((item.last, q))
        })
        .collect();
    missed.sort_by_key(|(time, q)| (std::cmp::Reverse(*time), q.id));
    // Prefer new applications of the same skill, one per missed item. The
    // unseen list is already shuffled, so equivalent candidates rotate.
    let target = count.min(picks.len() + count.div_ceil(3));
    for (_, missed) in missed {
        if picks.len() == target {
            break;
        }
        let next = unseen
            .iter()
            .filter(|id| !picks.contains(id))
            .filter_map(|id| by_id.get(id))
            .filter(|q| q.subject == missed.subject && q.topic == missed.topic)
            .min_by_key(|q| {
                let step = match missed.difficulty.as_str() {
                    "Hard" => "Medium",
                    _ => "Easy",
                };
                (
                    q.sub_topic != missed.sub_topic,
                    q.difficulty != step,
                    q.difficulty != missed.difficulty,
                )
            });
        if let Some(q) = next {
            picks.push(q.id);
        }
    }
    picks
}

// The reviewed IDs below are one exercise with different numbers.
// A catalogue test verifies membership against the actual question text.
fn repeated_equation(id: i64) -> bool {
    matches!(id, 36944163 | 36945277..=36945474)
}

pub(super) fn general_maths(body: &PackRequest) -> bool {
    body.practice_catalogue
        && !body.daily
        && body.class_level == "S1"
        && matches!(body.subject.as_str(), "Mathematics" | "Mixed")
        && body.topic.is_none()
        && body.sub_topic.is_none()
}

// Keep due reviews first. Prefer a different task after two of the same
// drill per twelve questions. Exhaust fresh choices before recycling old ones.
pub(super) fn varied_pack(preferred: &[i64], older: &[i64], count: usize) -> Vec<i64> {
    let mut picked = Vec::new();
    let mut remaining = count.div_ceil(6);
    let mut visited = std::collections::HashSet::new();
    for tier in [preferred, older] {
        let mut reserve = Vec::new();
        for &id in tier {
            if picked.len() == count {
                return picked;
            }
            if !visited.insert(id) {
                continue;
            }
            if repeated_equation(id) {
                if remaining == 0 {
                    reserve.push(id);
                    continue;
                }
                remaining -= 1;
            }
            picked.push(id);
        }
        picked.extend(reserve.into_iter().take(count - picked.len()));
    }
    picked
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn broad_maths_respects_priorities_and_short_pools() {
        let drill = 36945277;
        let order = [drill, 41, drill + 1, drill, drill + 2, 42, 43, 44, 45];
        assert_eq!(varied_pack(&order, &[], 6), [drill, 41, 42, 43, 44, 45]);
        assert_eq!(
            varied_pack(&order, &[], 12),
            [drill, 41, drill + 1, 42, 43, 44, 45, drill + 2]
        );
        let ranked: Vec<_> = (drill..drill + 15).chain(1..=12).collect();
        let pack = varied_pack(&ranked, &[], 12);
        assert_eq!(&pack[..2], &[drill, drill + 1]);
        assert_eq!(&pack[2..], &(1..=10).collect::<Vec<_>>());
        let fresh: Vec<_> = (drill..drill + 12).collect();
        let older: Vec<_> = (41..51).collect();
        assert_eq!(varied_pack(&fresh, &older, 12), fresh);
        assert_eq!(
            varied_pack(&fresh[..2], &[drill, drill + 2, 41, 42], 4),
            [drill, drill + 1, 41, 42]
        );
    }

    #[test]
    fn reserve_only_for_broad_modern_practice() {
        let mut body: PackRequest = serde_json::from_value(serde_json::json!({
            "class_level":"S1", "subject":"Mathematics", "practice_catalogue":true
        }))
        .unwrap();
        assert!(general_maths(&body));
        body.subject = "Mixed".into();
        assert!(general_maths(&body));
        body.topic = Some("Algebraic Reasoning".into());
        assert!(!general_maths(&body));
        body.topic = None;
        body.sub_topic = Some("Equations".into());
        assert!(!general_maths(&body));
        body.sub_topic = None;
        body.daily = true;
        assert!(!general_maths(&body));
        body.daily = false;
        body.practice_catalogue = false;
        assert!(!general_maths(&body));
        body.practice_catalogue = true;
        body.class_level = "S2".into();
        assert!(!general_maths(&body));
        body.class_level = "S1".into();
        body.subject = "Elective Mathematics".into();
        assert!(!general_maths(&body));
    }

    #[test]
    fn reviewed_drill_family_matches_the_wording() {
        let rows: Vec<serde_json::Value> =
            serde_json::from_str(include_str!("../../reviewed_questions.json")).unwrap();
        let mut count = 0;
        for row in rows {
            let id = row["id"].as_i64().unwrap();
            let drill = row["class_level"] == "S1"
                && row["subject"] == "Mathematics"
                && row["question"]
                    .as_str()
                    .unwrap()
                    .starts_with("Solve for x: 2x + ");
            assert_eq!(drill, repeated_equation(id), "{id}");
            count += usize::from(drill);
        }
        assert_eq!(count, 199);
    }

    fn skill(id: i64, sub: &str, level: &str) -> Skill {
        Skill {
            id,
            subject: "Maths".into(),
            topic: "Fractions".into(),
            sub_topic: Some(sub.into()),
            difficulty: level.into(),
        }
    }

    #[test]
    fn review_intervals_and_reset() {
        for (n, minutes) in [
            (0, 10),
            (1, 1440),
            (2, 4320),
            (3, 10080),
            (4, 20160),
            (20, 20160),
        ] {
            let mem = Memory {
                last: 123,
                consecutive: n,
            };
            assert_eq!(mem.due(), 123 + minutes * 60);
        }
    }

    #[test]
    fn new_examples_use_the_right_subject_skill_and_difficulty() {
        let mut skills = vec![
            skill(1, "Units", "Hard"),
            skill(2, "Units", "Medium"),
            skill(3, "Adding", "Medium"),
            skill(4, "Units", "Hard"),
            skill(5, "Units", "Medium"),
        ];
        skills[1].subject = "Science".into();
        let history = HashMap::from([(1, Memory::default())]);
        assert_eq!(plan(12, &[2, 3, 4, 5], &[], &skills, &history, 1000), [5]);
        assert_eq!(plan(12, &[2, 3, 4], &[], &skills, &history, 1000), [4]);
        assert_eq!(
            plan(12, &[2], &[], &skills, &history, 1000),
            Vec::<i64>::new()
        );
        assert_eq!(plan(12, &[3], &[1], &skills, &history, 599), [3]);
        assert_eq!(plan(12, &[3], &[1], &skills, &history, 600), [1, 3]);
    }

    #[test]
    fn due_reviews_are_capped_and_mistakes_come_first() {
        let history = HashMap::from([
            (
                1,
                Memory {
                    last: 0,
                    consecutive: 1,
                },
            ),
            (
                2,
                Memory {
                    last: 90000,
                    consecutive: 0,
                },
            ),
            (3, Memory::default()),
            (4, Memory::default()),
            (5, Memory::default()),
        ]);
        assert_eq!(
            plan(12, &[], &[1, 2, 3, 4], &[], &history, 100000),
            [3, 4, 2]
        );
        assert_eq!(plan(1, &[], &[1, 2, 3, 4], &[], &history, 100000), [3]);
        assert_eq!(plan(12, &[], &[1], &[], &history, 86399), Vec::<i64>::new());
        assert_eq!(plan(12, &[], &[1], &[], &history, 86400), [1]);
    }
}
