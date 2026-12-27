//! The integer stored in a frozen attempt depends on the question type.
//! Only the server converts learner arrays into these keys. The four options
//! are addressed by their original zero-based positions, even after shuffling.
use super::{AppError, QuestionRow};
use serde_json::{json, Value};

pub(crate) fn supported(kind: &str) -> bool {
    matches!(kind, "multi_select" | "ordering")
}

// A set uses bits 0..3, so selection order is irrelevant. A sequence uses
// four one-based decimal digits, preserving its exact order and leading item.
fn encode(kind: &str, indices: &[i64]) -> Option<i64> {
    match kind {
        "multi_select" if matches!(indices.len(), 2 | 3) => (),
        "ordering" if indices.len() == 4 => (),
        _ => return None,
    }
    let mut mask = 0;
    let mut order = 0;
    for &i in indices {
        if !(0..4).contains(&i) || mask & (1 << i) != 0 {
            return None;
        }
        mask |= 1 << i;
        order = order * 10 + i + 1;
    }
    Some(if kind == "ordering" { order } else { mask })
}

pub(crate) fn decode(kind: &str, key: i64) -> Option<Vec<i64>> {
    let indices: Vec<i64> = match kind {
        "multi_select" => (0..4).filter(|i| key & (1 << i) != 0).collect(),
        "ordering" => [1000, 100, 10, 1]
            .map(|place| key / place % 10 - 1)
            .to_vec(),
        _ => return None,
    };
    (encode(kind, &indices) == Some(key)).then_some(indices)
}

impl QuestionRow {
    pub(super) fn interactive(&self) -> bool {
        supported(&self.question_type)
    }

    pub(super) fn grade_response(
        &self,
        index: i64,
        text: Option<&str>,
        indices: Option<&[i64]>,
    ) -> Result<i64, AppError> {
        if !self.interactive() && indices.is_none() {
            return self.response_index(index, text);
        }
        let invalid = || AppError::BadRequestDetail("Invalid selection or sequence".into());
        let chosen = indices.ok_or_else(invalid)?;
        let key = decode(&self.question_type, self.answer_index).ok_or_else(invalid)?;
        if index != -1 || text.is_some() || chosen.len() != key.len() {
            return Err(invalid());
        }
        encode(&self.question_type, chosen).ok_or_else(invalid)
    }

    pub(super) fn add_interactive_feedback(&self, feedback: &mut Value, selected: i64) {
        if self.interactive() {
            feedback["question_type"] = json!(self.question_type);
            feedback["correct_indices"] = json!(decode(&self.question_type, self.answer_index));
            feedback["selected_indices"] = json!(decode(&self.question_type, selected));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_ten_sets_and_twenty_four_permutations_are_valid_keys() {
        for (kind, count) in [("multi_select", 10), ("ordering", 24)] {
            let valid = (-1..=9999).filter_map(|n| decode(kind, n)).count();
            assert_eq!(valid, count);
            for invalid in [i64::MIN, i64::MAX] {
                assert!(decode(kind, invalid).is_none());
            }
        }
        assert_eq!(encode("multi_select", &[2, 0]), Some(5));
        assert_eq!(encode("ordering", &[2, 0, 3, 1]), Some(3142));
    }

    #[test]
    fn every_reviewed_interactive_item_accepts_only_its_complete_key() {
        let rows: Vec<QuestionRow> =
            serde_json::from_str(include_str!("../../reviewed_questions.json")).unwrap();
        let mut counts = [0, 0];
        for q in rows.iter().filter(|q| q.interactive()) {
            let is_set = q.question_type == "multi_select";
            counts[usize::from(is_set)] += 1;
            let mut choices = decode(&q.question_type, q.answer_index).unwrap();
            let grade = |v: &[i64]| q.grade_response(-1, None, Some(v));
            assert_eq!(grade(&choices).unwrap(), q.answer_index);
            assert!(grade(&choices[1..]).is_err());
            assert!(q.grade_response(q.answer_index, None, None).is_err());
            assert!(q.grade_response(0, None, Some(&choices)).is_err());
            assert!(q.grade_response(-1, Some("1"), Some(&choices)).is_err());
            choices.reverse();
            assert_eq!(grade(&choices).unwrap() == q.answer_index, is_set);
            for invalid in [choices[1], -1, 4, i64::MAX] {
                choices[0] = invalid;
                assert!(grade(&choices).is_err());
            }
        }
        assert_eq!(counts, [45, 45]);
    }
}
