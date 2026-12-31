//! The integer stored in a frozen attempt depends on the question type.
//! Only the server converts learner arrays into these keys. The four options
//! are addressed by their original zero-based positions, even after shuffling.
use super::{AppError, QuestionRow};
use serde_json::{json, Value};

pub(crate) fn supported(kind: &str) -> bool {
    matches!(kind, "multi_select" | "ordering") || paired(kind)
}

pub(crate) fn paired(kind: &str) -> bool {
    matches!(kind, "matching" | "diagram_label")
}

// Keep topic availability in sync with the Free Play pool. Paired formats
// require both capabilities, even if a client sends only the newer flag.
pub(crate) fn restrict_pool(
    builder: &mut sqlx::QueryBuilder<sqlx::Sqlite>,
    interactive_formats: bool,
    pair_formats: bool,
) {
    // Specialist libraries require an explicit Free Play selection.
    builder.push(" AND COALESCE(question_type, 'mcq') NOT IN ('reading','calculation','listening','dictation')");
    if !interactive_formats {
        builder.push(" AND COALESCE(question_type, 'mcq') NOT IN ('multi_select','ordering')");
    }
    if !(interactive_formats && pair_formats) {
        builder.push(" AND COALESCE(question_type, 'mcq') NOT IN ('matching','diagram_label')");
    }
}

// Each stored cell is [prompt, choice]. The two columns are independent:
// the answer permutation alone maps a prompt to its correct choice.
pub(crate) fn pair_columns(cells: &[String]) -> Option<(Vec<String>, Vec<String>)> {
    if cells.len() != 4 {
        return None;
    }
    let mut prompts = Vec::with_capacity(4);
    let mut choices = Vec::with_capacity(4);
    for cell in cells {
        let [prompt, choice] = serde_json::from_str::<[String; 2]>(cell).ok()?;
        if prompt.chars().chain(choice.chars()).any(char::is_control) {
            return None;
        }
        // Adjacent spaces collapse in the browser. Check the labels as shown.
        prompts.push(prompt.split_whitespace().collect::<Vec<_>>().join(" "));
        choices.push(choice.split_whitespace().collect::<Vec<_>>().join(" "));
    }
    for column in [&prompts, &choices] {
        let mut seen = std::collections::HashSet::new();
        for label in column {
            if label.is_empty() || !seen.insert(label.to_lowercase()) {
                return None;
            }
        }
    }
    Some((prompts, choices))
}

pub(crate) fn valid_pair_image(kind: &str, image: Option<&str>) -> bool {
    match kind {
        "matching" => image.is_none_or(str::is_empty),
        "diagram_label" => image.is_some_and(|path| {
            (1..=18).any(|n| path == format!("/media/questions/u3-{n:02}.svg"))
                || (1..=27).any(|n| path == format!("/media/questions/jhs-{n:02}.svg"))
                || (1..=12).any(|n| path == format!("/media/questions/gs-{n:02}.svg"))
                || (1..=48).any(|n| path == format!("/media/questions/shs-{n:02}.svg"))
        }),
        _ => false,
    }
}

// A set uses bits 0..3, so selection order is irrelevant. A sequence uses
// four one-based decimal digits, preserving its exact order and leading item.
fn encode(kind: &str, indices: &[i64]) -> Option<i64> {
    match kind {
        "multi_select" if matches!(indices.len(), 2 | 3) => (),
        "ordering" | "matching" | "diagram_label" if indices.len() == 4 => (),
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
    Some(if kind == "multi_select" { mask } else { order })
}

pub(crate) fn decode(kind: &str, key: i64) -> Option<Vec<i64>> {
    let indices: Vec<i64> = match kind {
        "multi_select" => (0..4).filter(|i| key & (1 << i) != 0).collect(),
        "ordering" | "matching" | "diagram_label" => [1000, 100, 10, 1]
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

    // Count positions for learning feedback only. Official scoring still
    // compares the complete permutation with the frozen key.
    pub(super) fn matched_count(&self, selected: i64) -> Option<usize> {
        if !paired(&self.question_type) {
            return None;
        }
        let expected = decode(&self.question_type, self.answer_index)?;
        let actual = decode(&self.question_type, selected)?;
        Some(expected.iter().zip(&actual).filter(|(a, b)| a == b).count())
    }

    pub(super) fn add_interactive_feedback(&self, feedback: &mut Value, selected: i64) {
        if self.interactive() {
            if let Some(count) = self.matched_count(selected) {
                feedback["matched_count"] = json!(count);
            }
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
        for (kind, count) in [
            ("multi_select", 10),
            ("ordering", 24),
            ("matching", 24),
            ("diagram_label", 24),
        ] {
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
    fn pair_cells_require_exactly_two_distinct_visible_columns() {
        let mut cells = ["A", "B", "C", "D"]
            .map(|letter| json!([letter, format!("item {letter}")]).to_string());
        assert!(pair_columns(&cells).is_some());
        assert!(pair_columns(&cells[..3]).is_none());
        for bad in [
            json!(["A"]),
            json!(["A", "one", "extra"]),
            json!(["A", 1]),
            json!(["A", " "]),
            json!(["A", "ITEM   b"]),
            json!(["a\nb", "one"]),
            json!([" b ", "one"]),
        ] {
            cells[0] = bad.to_string();
            assert!(pair_columns(&cells).is_none(), "{bad}");
        }
        for path in [
            "/media/questions/gs-00.svg",
            "/media/questions/gs-13.svg",
            "/media/questions/gs-1.svg",
            "/media/questions/gs-01.svg?v=1",
            "/media/questions/shs-00.svg",
            "/media/questions/shs-49.svg",
            "/media/questions/shs-1.svg",
            "/media/questions/shs-09.svg?v=1",
            "/media/questions/jhs-00.svg",
            "/media/questions/jhs-28.svg",
            "/media/questions/jhs-1.svg",
            "/media/questions/jhs-09.svg?v=1",
            "/media/questions/u3-00.svg",
            "/media/questions/u3-1.svg",
            "/media/questions/u3-19.svg",
            "/media/questions/u3-01.svg?v=1",
        ] {
            assert!(!valid_pair_image("diagram_label", Some(path)));
        }
    }

    #[test]
    fn every_reviewed_interactive_item_accepts_only_its_complete_key() {
        let rows: Vec<QuestionRow> =
            serde_json::from_str(include_str!("../../reviewed_questions.json")).unwrap();
        let permutations: Vec<_> = (1234..=4321)
            .filter_map(|n| decode("ordering", n))
            .collect();
        assert_eq!(permutations.len(), 24);
        let mut counts = std::collections::BTreeMap::new();
        for q in rows.iter().filter(|q| q.interactive()) {
            let is_set = q.question_type == "multi_select";
            *counts.entry(q.question_type.as_str()).or_insert(0) += 1;
            let out = q.out().unwrap();
            if paired(&q.question_type) {
                assert_eq!(out.prompts.unwrap().len(), 4);
                assert_eq!(out.options.len(), 4);
                assert_eq!(q.matched_count(q.answer_index), Some(4));
            } else {
                assert!(out.prompts.is_none());
                assert_eq!(q.matched_count(q.answer_index), None);
            }
            let mut choices = decode(&q.question_type, q.answer_index).unwrap();
            let grade = |v: &[i64]| q.grade_response(-1, None, Some(v));
            assert_eq!(grade(&choices).unwrap(), q.answer_index);
            if paired(&q.question_type) {
                for mapping in &permutations {
                    let selected = grade(mapping).unwrap();
                    let matches = choices.iter().zip(mapping).filter(|(a, b)| a == b).count();
                    assert_eq!(q.matched_count(selected), Some(matches));
                    assert_eq!(selected == q.answer_index, matches == 4);
                }
            }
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
        assert_eq!(
            counts,
            std::collections::BTreeMap::from([
                ("multi_select", 60),
                ("ordering", 56),
                ("matching", 71),
                ("diagram_label", 117)
            ])
        );
    }
}
