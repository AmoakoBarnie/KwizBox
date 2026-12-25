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

#[cfg(test)]
mod tests {
    use super::*;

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
