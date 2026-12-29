//! Each story is a single unit for selection and three independently graded
//! questions thereafter. The catalogue is embedded alongside reviewed_questions.
//! Keep the text and evidence in the frozen attempt so feedback cannot drift.
use super::{shuffle, AppError, HashMap, HashSet, PackRequest, QuestionRow, Rng};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

const GROUP_SIZE: usize = 3;

#[derive(Deserialize)]
struct Story {
    id: String,
    class_level: String,
    title: String,
    text: String,
    questions: [Reference; GROUP_SIZE],
}

#[derive(Deserialize)]
struct Reference {
    id: i64,
    evidence: String,
}

#[derive(Clone, Serialize, Deserialize, PartialEq)]
pub(super) struct Passage {
    id: String,
    title: String,
    text: String,
    position: usize,
}

#[derive(Clone, Serialize, Deserialize, PartialEq)]
pub(super) struct Reading {
    pub passage: Passage,
    pub evidence: String,
}

fn catalogue() -> &'static [Story] {
    static STORIES: OnceLock<Vec<Story>> = OnceLock::new();
    STORIES.get_or_init(|| {
        serde_json::from_str(include_str!("../../reviewed_passages.json"))
            .expect("reviewed passages must be valid JSON")
    })
}

pub(super) fn validate(body: &PackRequest, online: bool) -> Result<(), AppError> {
    if body.reading_passages
        && (!online
            || body.daily
            || !body.practice_catalogue
            || body.subject != "English"
            || !matches!(
                body.class_level.as_str(),
                "B4" | "B5" | "B6" | "B7" | "B8" | "B9"
            )
            || body.count % GROUP_SIZE as i64 != 0)
    {
        return Err(AppError::BadRequestDetail(
            "Choose online BS4–BS6 or JHS 1–3 English Free Play with three questions per passage."
                .into(),
        ));
    }
    Ok(())
}

fn eligible(class: &str, pool: &HashSet<i64>) -> Vec<&'static Story> {
    catalogue()
        .iter()
        .filter(|s| s.class_level == class && s.questions.iter().all(|q| pool.contains(&q.id)))
        .collect()
}

pub(super) fn available(class: &str, pool: &[i64]) -> usize {
    eligible(class, &pool.iter().copied().collect()).len() * GROUP_SIZE
}

pub(super) fn select(body: &PackRequest, pool: &[i64], seen: &[i64]) -> Vec<i64> {
    let mut groups = eligible(&body.class_level, &pool.iter().copied().collect());
    let mut rng = Rng::new();
    shuffle(&mut rng, &mut groups);
    // History is already ordered from oldest to newest. Prefer unread
    // passages, then recycle the one whose most recent answer is oldest.
    let recency: HashMap<_, _> = seen.iter().enumerate().map(|(i, id)| (*id, i)).collect();
    groups.sort_by_key(|s| s.questions.iter().filter_map(|q| recency.get(&q.id)).max());
    groups.truncate(body.count as usize / GROUP_SIZE);
    shuffle(&mut rng, &mut groups);
    groups
        .into_iter()
        .flat_map(|s| s.questions.each_ref().map(|q| q.id))
        .collect()
}

// Only complete, still-active stories appear in new packs or the notebook.
// Never use the static catalogue alone as proof of live eligibility.
pub(super) fn attach(class: &str, bank: &mut HashMap<i64, QuestionRow>) {
    let ids = bank
        .values()
        .filter(|q| {
            q.question_type == "reading" && q.class_level == class && q.subject == "English"
        })
        .map(|q| q.id)
        .collect();
    for story in eligible(class, &ids) {
        for (index, item) in story.questions.iter().enumerate() {
            let q = bank.get_mut(&item.id).expect("eligible passage row");
            q.reading = Some(Reading {
                passage: Passage {
                    id: story.id.clone(),
                    title: story.title.clone(),
                    text: story.text.clone(),
                    position: index + 1,
                },
                evidence: item.evidence.clone(),
            });
        }
    }
}
