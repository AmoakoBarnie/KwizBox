//! Freeze the recording and its transcript with the answer key. Only an
//! explicitly assisted pack or feedback may reveal the transcript.
use super::{shuffle, AppError, HashMap, HashSet, PackRequest, QuestionRow, Rng};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Clone, Deserialize, Serialize, PartialEq)]
pub(super) struct Audio {
    url: String,
    category: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub transcript: Option<String>,
}

fn catalogue() -> &'static HashMap<i64, Audio> {
    #[derive(Deserialize)]
    struct Entry {
        ids: [i64; 2],
        #[serde(flatten)]
        audio: Audio,
    }
    static BANK: OnceLock<HashMap<i64, Audio>> = OnceLock::new();
    BANK.get_or_init(|| {
        serde_json::from_str::<Vec<Entry>>(include_str!("../../reviewed_listening.json"))
            .expect("reviewed listening metadata must be valid")
            .into_iter()
            .flat_map(|entry| entry.ids.map(|id| (id, entry.audio.clone())))
            .collect()
    })
}

pub(super) fn supported(kind: &str) -> bool {
    matches!(kind, "listening" | "dictation")
}

pub(super) fn validate(body: &PackRequest, online: bool) -> Result<(), AppError> {
    if (body.transcript_assist && !body.listening)
        || (body.listening
            && (!online
                || body.daily
                || body.reading_passages
                || body.calculations
                || !body.practice_catalogue
                || body.subject != "English"
                || !matches!(body.class_level.as_str(), "B4" | "B5" | "B6")))
    {
        return Err(AppError::BadRequestDetail(
            "Choose online BS4–BS6 English Free Play for listening.".into(),
        ));
    }
    Ok(())
}

pub(super) fn available(pool: &[i64]) -> usize {
    let bank = catalogue();
    pool.iter()
        .filter_map(|id| bank.get(id).map(|clip| &clip.url))
        .collect::<HashSet<_>>()
        .len()
}

pub(super) fn select(body: &PackRequest, pool: &[i64], seen: &[i64]) -> Vec<i64> {
    let bank = catalogue();
    // Use only the active, filtered pool. Break ties between unanswered
    // questions by preferring recordings the learner has not yet heard.
    let mut recent = HashMap::new();
    let mut heard = HashMap::new();
    for (position, id) in seen.iter().enumerate() {
        if let Some(audio) = bank.get(id) {
            recent.insert(*id, position);
            heard.insert(&audio.url, position);
        }
    }
    let mut candidates: Vec<_> = pool
        .iter()
        .copied()
        .filter(|id| bank.contains_key(id))
        .collect();
    let mut rng = Rng::new();
    shuffle(&mut rng, &mut candidates);
    candidates.sort_by_key(|id| (recent.get(id), heard.get(&bank[id].url)));
    // One per recording. A transcript revealed after one answer could
    // otherwise give away a subsequent answer in the same round.
    let mut recordings = HashSet::new();
    candidates.retain(|id| recordings.insert(&bank[id].url));
    candidates.truncate(body.count as usize);
    shuffle(&mut rng, &mut candidates);
    candidates
}

pub(super) fn attach(q: &mut QuestionRow) -> Result<(), AppError> {
    let audio = catalogue().get(&q.id).ok_or(AppError::Unavailable)?;
    if !supported(&q.question_type)
        || q.subject != "English"
        || !matches!(q.class_level.as_str(), "B4" | "B5" | "B6")
        || !(0..4).contains(&q.answer_index)
        || audio
            .transcript
            .as_ref()
            .is_none_or(|s| s.trim().is_empty())
    {
        return Err(AppError::Unavailable);
    }
    q.audio = Some(audio.clone());
    Ok(())
}

// Preserve internal punctuation and word order. Learners are not tested on
// sentence case, the keyboard's apostrophe style or a final sentence stop.
fn normalized(value: &str) -> String {
    let value = value.trim();
    value
        .strip_suffix(['.', '?', '!'])
        .unwrap_or(value)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .replace(['‘', '’'], "'")
        .to_lowercase()
}

pub(super) fn grade(index: i64, text: Option<&str>, options: &[String]) -> Result<i64, AppError> {
    let text = text.unwrap_or_default();
    if index != -1 || text.chars().count() > 128 || !text.bytes().any(|b| b.is_ascii_alphabetic()) {
        return Err(AppError::BadRequestDetail(
            "Type the word or short sentence you heard.".into(),
        ));
    }
    let answer = normalized(text);
    Ok(options
        .iter()
        .position(|o| normalized(o) == answer)
        .map_or(-1, |i| i as i64))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dictation_requires_words_and_preserves_spelling() {
        let choices = ["Don't rush.".to_owned(), "Please, wait!".to_owned()];
        assert_eq!(grade(-1, Some("  DON’T  rush ? "), &choices).unwrap(), 0);
        assert_eq!(grade(-1, Some("please,\twait"), &choices).unwrap(), 1);
        for miss in ["dont rush", "don't rush..", "Please wait", "rush don't"] {
            assert_eq!(grade(-1, Some(miss), &choices).unwrap(), -1);
        }
        for bad in ["", " ", "!?", "123", &"a".repeat(129)] {
            assert!(grade(-1, Some(bad), &choices).is_err());
        }
        assert!(grade(0, Some("Don't rush."), &choices).is_err());
        assert!(grade(-1, None, &choices).is_err());
    }
}
