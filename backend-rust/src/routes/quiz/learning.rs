//! A private, read-only view of one learner's playable practice topics.
//! Leave the historical progress contract and all grading writes unchanged.
use super::{
    calculate_mastery, is_mastered, now_unix, round_to, QuestionRow, SubmitRequest, VALID_CLASSES,
};
use crate::{auth::AuthUser, error::AppError, state::AppState, timeutil::civil_from_days};
use axum::{
    extract::{Query, State},
    http::header,
    response::{IntoResponse, Response},
    Json,
};
use futures_util::TryStreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::SqliteConnection;
use std::collections::{BTreeMap, HashMap};

#[derive(Deserialize)]
pub(super) struct Selection {
    class_level: String,
    #[serde(default)]
    interactive_formats: bool,
    #[serde(default)]
    pair_formats: bool,
    #[serde(default)]
    reading_passages: bool,
    #[serde(default)]
    calculations: bool,
    #[serde(default)]
    listening: bool,
}

#[derive(Default)]
struct Topic {
    available: i64,
    audio_count: i64,
    answered: i64,
    correct: i64,
    today: i64,
    today_correct: i64,
}

impl Topic {
    fn summary(&self, topic: &str, subject: &str) -> Value {
        let answered = self.answered.max(0);
        let correct = self.correct.clamp(0, answered);
        let accuracy = correct as f64 / answered.max(1) as f64;
        json!({
            "listening_only": self.available > 0 && self.audio_count == self.available,
            "topic": topic, "subject": subject, "available": self.available,
            "questions_answered": answered, "correct": correct,
            "mastery_score": round_to(calculate_mastery(accuracy, answered), 4),
            "mastered": is_mastered(accuracy, answered),
            "today": self.today, "today_correct": self.today_correct,
        })
    }
}

type Topics = BTreeMap<(String, String), Topic>;

fn key(q: &QuestionRow) -> (String, String) {
    (q.subject.clone(), q.topic.clone())
}

struct LastAnswer {
    order: (i64, i64, i64),
    selected: i64,
}

// A deleted, replaced or re-keyed question must never reappear from a frozen
// historical snapshot. Only current practice rows can supply display content.
fn same_question(old: &QuestionRow, live: &QuestionRow) -> bool {
    old.class_level == live.class_level
        && old.subject == live.subject
        && old.question == live.question
        && old.answer_index == live.answer_index
        && old.image_url == live.image_url
        && old.question_type == live.question_type
        && old.reading == live.reading
        && old.calculation == live.calculation
        && old.audio == live.audio
        && old.options() == live.options()
}

async fn notebook(
    conn: &mut SqliteConnection,
    user: i64,
    selection: &Selection,
    today: i64,
    topics: &mut Topics,
) -> Result<Vec<Value>, AppError> {
    let questions = sqlx::query_as::<_, QuestionRow>(
        "SELECT * FROM practice_questions \
         WHERE is_active = 1 AND class_level = ?1 AND topic <> ''",
    )
    .bind(&selection.class_level)
    .fetch_all(&mut *conn)
    .await?;
    let mut bank = HashMap::new();
    for mut q in questions {
        if (q.interactive() && !selection.interactive_formats)
            || (super::interactive::paired(&q.question_type) && !selection.pair_formats)
            || (q.question_type == "reading" && !selection.reading_passages)
        {
            continue;
        }
        if q.question_type == "calculation"
            && (!selection.calculations || super::calculation::attach(&mut q).is_err())
        {
            continue;
        }
        if super::listening::supported(&q.question_type)
            && (!selection.listening || super::listening::attach(&mut q).is_err())
        {
            continue;
        }
        bank.insert(q.id, q);
    }
    if selection.reading_passages {
        super::reading::attach(&selection.class_level, &mut bank);
        bank.retain(|_, q| q.question_type != "reading" || q.reading.is_some());
    }
    for q in bank.values() {
        let row = topics.entry(key(q)).or_default();
        row.available += 1;
        row.audio_count += i64::from(super::listening::supported(&q.question_type));
    }

    // Stream this owner's completed attempts. There is no recency cut-off:
    // leaving a question unanswered for weeks must not erase a mistake.
    let mut rows = sqlx::query_as::<_, (i64, i64, i64, String, String)>(
        "SELECT COALESCE(unixepoch(substr(s.ended_at, 1, 19)), a.completed_at), \
                COALESCE(CAST(substr(s.ended_at, 21, 6) AS INTEGER), 0), \
                s.id, a.questions_json, a.request_json \
         FROM quiz_attempts a JOIN quiz_sessions s ON s.id = a.session_id \
         WHERE a.user_id = ?1 AND s.user_id = ?1 AND s.class_level = ?2 \
           AND a.completed_at IS NOT NULL AND s.status = 'completed'",
    )
    .bind(user)
    .bind(&selection.class_level)
    .fetch(&mut *conn);
    let mut latest = HashMap::<i64, LastAnswer>::new();
    while let Some((time, micros, session, frozen, request)) = rows.try_next().await? {
        let (Ok(snapshot), Ok(submission)) = (
            serde_json::from_str::<Vec<QuestionRow>>(&frozen),
            serde_json::from_str::<SubmitRequest>(&request),
        ) else {
            continue;
        };
        for (old, answer) in snapshot.iter().zip(submission.answers) {
            let Some(live) = bank.get(&old.id) else {
                continue;
            };
            if answer.question_id != old.id || !same_question(old, live) {
                continue;
            }
            let correct = i64::from(answer.selected_index == old.answer_index);
            // Daily and older clients used different labels. Move only the
            // known contribution, preserving pre-attempt progress exactly once.
            if old.topic != live.topic {
                let source = topics.entry(key(old)).or_default();
                source.answered -= 1;
                source.correct -= correct;
                let destination = topics.entry(key(live)).or_default();
                destination.answered += 1;
                destination.correct += correct;
            }
            if time.div_euclid(86400) == today {
                let row = topics.entry(key(live)).or_default();
                row.today += 1;
                row.today_correct += correct;
            }
            // ended_at has six fractional digits. Tabs can finish in the
            // opposite order from session creation within one second.
            let order = (time, micros, session);
            if latest.get(&old.id).is_none_or(|last| order > last.order) {
                latest.insert(
                    old.id,
                    LastAnswer {
                        order,
                        selected: answer.selected_index,
                    },
                );
            }
        }
    }
    let mut misses: Vec<_> = latest
        .into_iter()
        .filter(|(id, last)| last.selected != bank[id].answer_index)
        .collect();
    misses.sort_unstable_by_key(|(id, last)| (std::cmp::Reverse(last.order), *id));
    misses
        .into_iter()
        .map(|(id, last)| {
            let q = &bank[&id];
            let mut feedback = json!({
                "question": q.out()?, "correct_index": q.answer_index,
                "selected_index": last.selected, "explanation": q.explanation,
                "missed_at": last.order.0,
            });
            if let Some(reading) = &q.reading {
                feedback["evidence"] = json!(reading.evidence);
            }
            q.add_interactive_feedback(&mut feedback, last.selected);
            Ok(feedback)
        })
        .collect()
}

// Session totals include short packs and completed duels. Count answers,
// never an average of per-session percentages or an assumed round size.
async fn activity(
    conn: &mut SqliteConnection,
    user: i64,
    class: &str,
    today: i64,
) -> Result<Vec<Value>, AppError> {
    let rows: Vec<(String, i64, i64, i64)> = sqlx::query_as(
        "SELECT date(substr(COALESCE(ended_at, created_at), 1, 10)) AS day, COUNT(*), \
            COALESCE(SUM(total), 0), COALESCE(SUM(correct), 0) \
         FROM quiz_sessions WHERE user_id = ?1 AND class_level = ?2 AND status = 'completed' \
           AND day BETWEEN date(?3, 'unixepoch', '-13 days') AND date(?3, 'unixepoch') \
         GROUP BY day ORDER BY day",
    )
    .bind(user)
    .bind(class)
    .bind(today * 86400)
    .fetch_all(conn)
    .await?;
    Ok(rows.into_iter().map(|(day, sessions, total, correct)| {
        json!({"day": day, "sessions": sessions, "total": total, "correct": correct})
    }).collect())
}

pub(super) async fn get_learning(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(selection): Query<Selection>,
) -> Result<Response, AppError> {
    let class_level = &selection.class_level;
    if !VALID_CLASSES.contains(&class_level.as_str()) {
        return Err(AppError::BadRequestDetail("Invalid class level".into()));
    }
    let user = auth.user.id;
    let today = now_unix().div_euclid(86400);
    let (year, month, day) = civil_from_days(today);
    // Keep aggregates and the attempts used to reconcile them in one snapshot.
    let mut tx = state.pool.begin().await?;
    let mut topics = Topics::new();
    let progress: Vec<(String, String, i64, i64)> = sqlx::query_as(
        "SELECT subject, topic, COALESCE(questions_answered, 0), COALESCE(correct, 0) \
         FROM topic_progress WHERE user_id = ?1 AND class_level = ?2",
    )
    .bind(user)
    .bind(class_level)
    .fetch_all(&mut *tx)
    .await?;
    for (subject, topic, answered, correct) in progress {
        topics.insert(
            (subject, topic),
            Topic {
                answered,
                correct,
                ..Default::default()
            },
        );
    }
    let subjects: Vec<(String, i64, i64)> = sqlx::query_as(
        "SELECT subject, COALESCE(questions_answered, 0), COALESCE(correct, 0) \
         FROM subject_progress WHERE user_id = ?1 AND class_level = ?2 ORDER BY subject",
    )
    .bind(user)
    .bind(class_level)
    .fetch_all(&mut *tx)
    .await?;
    let mistakes = notebook(&mut tx, user, &selection, today, &mut topics).await?;
    let activity = activity(&mut tx, user, class_level, today).await?;
    tx.commit().await?;
    let topics: Vec<_> = topics
        .iter()
        .filter(|(_, row)| row.available > 0)
        .map(|((subject, topic), row)| row.summary(topic, subject))
        .collect();
    let subjects: Vec<_> = subjects.into_iter().map(|(subject, answered, correct)| {
        json!({"subject": subject, "questions_answered": answered, "correct": correct})
    }).collect();
    Ok((
        [(header::CACHE_CONTROL, "private, no-store")],
        Json(json!({
            "learner_id": user, "class_level": class_level, "today": format!("{year:04}-{month:02}-{day:02}"),
            "topics": topics, "subjects": subjects, "activity": activity, "mistakes": mistakes,
            "reviewed": crate::database::reviewed_only()
        })),
    )
        .into_response())
}
