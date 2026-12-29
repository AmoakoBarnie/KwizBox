//! Calculation answers are data, never expressions. Grade exact rational
//! values and enforce the requested notation separately from numeric equality.
use super::{AppError, HashMap, PackRequest, QuestionRow};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
enum Format {
    #[serde(rename = "number")]
    Number,
    #[serde(rename = "simplest_fraction")]
    SimplestFraction,
    #[serde(rename = "decimal_1")]
    OnePlace,
    #[serde(rename = "decimal_2")]
    TwoPlaces,
}

#[derive(Clone, Deserialize, PartialEq, Serialize)]
pub(super) struct Calculation {
    unit: String,
    format: Format,
    hints: [String; 2],
}

fn catalogue() -> &'static HashMap<i64, Calculation> {
    #[derive(Deserialize)]
    struct Entry {
        id: i64,
        #[serde(flatten)]
        calculation: Calculation,
    }
    static BANK: OnceLock<HashMap<i64, Calculation>> = OnceLock::new();
    BANK.get_or_init(|| {
        serde_json::from_str::<Vec<Entry>>(include_str!("../../reviewed_calculations.json"))
            .expect("reviewed calculation metadata must be valid")
            .into_iter()
            .map(|entry| (entry.id, entry.calculation))
            .collect()
    })
}

pub(super) fn available(pool: &[i64]) -> usize {
    pool.iter()
        .filter(|id| catalogue().contains_key(id))
        .count()
}

pub(super) fn validate(body: &PackRequest, online: bool) -> Result<(), AppError> {
    if body.calculations
        && (!online
            || body.daily
            || body.reading_passages
            || !body.practice_catalogue
            || body.subject != "Mathematics"
            || !matches!(body.class_level.as_str(), "B4" | "B5" | "B6"))
    {
        return Err(AppError::BadRequestDetail(
            "Choose online BS4–BS6 Mathematics Free Play for calculations.".into(),
        ));
    }
    Ok(())
}

// Only attach to an already screened, active question. The static catalogue
// cannot inject questions into a pack or restore removed notebook entries.
pub(super) fn attach(row: &mut QuestionRow) -> Result<(), AppError> {
    if row.subject != "Mathematics" || row.question_type != "calculation" {
        return Err(AppError::Unavailable);
    }
    let spec = catalogue().get(&row.id).ok_or(AppError::Unavailable)?;
    let options = row.options();
    let key = options
        .get(row.answer_index as usize)
        .and_then(|s| Number::parse(s))
        .ok_or(AppError::Unavailable)?;
    if !key.accepted(spec.format) {
        return Err(AppError::Unavailable);
    }
    row.calculation = Some(spec.clone());
    Ok(())
}

#[derive(Debug)]
struct Number {
    // Always reduced. With at most 12 digits in each input, both components
    // fit u64, even for the denominator of a 12-place decimal.
    ratio: (u64, u64),
    notation: Format,
}

fn digits(s: &str) -> Option<u64> {
    if !(1..=12).contains(&s.len()) || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse().ok()
}

fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

impl Number {
    fn parse(text: &str) -> Option<Self> {
        let s = text.trim();
        if !(1..=32).contains(&s.len()) || !s.is_ascii() {
            return None;
        }
        if let Some((top, bottom)) = s.split_once('/') {
            let (num, den) = (digits(top)?, digits(bottom)?);
            if den == 0 {
                return None;
            }
            let divisor = gcd(num, den);
            return Some(Self {
                ratio: (num / divisor, den / divisor),
                notation: if divisor == 1 {
                    Format::SimplestFraction
                } else {
                    Format::Number
                },
            });
        }

        let (whole, places) = match s.split_once('.') {
            Some((_, "")) => return None,
            Some(pair) => pair,
            None => (s, ""),
        };
        if let Some((first, rest)) = whole.split_once(',') {
            if !(1..=3).contains(&first.len()) || rest.split(',').any(|g| g.len() != 3) {
                return None;
            }
        }
        let num = digits(&(whole.replace(',', "") + places))?;
        let den = 10u64.pow(places.len() as u32);
        let divisor = gcd(num, den);
        Some(Self {
            ratio: (num / divisor, den / divisor),
            notation: match places.len() {
                1 => Format::OnePlace,
                2 => Format::TwoPlaces,
                _ => Format::Number,
            },
        })
    }

    fn accepted(&self, format: Format) -> bool {
        format == Format::Number || self.notation == format
    }
}

impl Calculation {
    pub(super) fn grade(&self, text: Option<&str>, options: &[String]) -> Result<i64, AppError> {
        let answer = text.and_then(Number::parse).ok_or_else(|| {
            AppError::BadRequestDetail("Enter a number, decimal or fraction without units.".into())
        })?;
        if !answer.accepted(self.format) {
            return Ok(-1);
        }
        Ok(options
            .iter()
            .position(|s| Number::parse(s).is_some_and(|v| v.ratio == answer.ratio))
            .map_or(-1, |i| i as i64))
    }

    pub(super) fn format_mismatch(&self, text: Option<&str>) -> bool {
        text.and_then(Number::parse)
            .is_some_and(|number| !number.accepted(self.format))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_rationals_accept_equivalent_forms_and_no_approximations() {
        for group in [
            ["0", "0/1", ".000000000000", "00/1234"],
            [" 6.50 ", "006.500", "13/2", "26/4"],
            ["3/4", ".75", "6/8", "0.75000000000"],
            ["1,250", "1250.000", "1250", "2500/2"],
        ] {
            let expected = Number::parse(group[0]).unwrap().ratio;
            for text in group {
                assert_eq!(Number::parse(text).unwrap().ratio, expected, "{text}");
            }
        }
        assert_ne!(
            Number::parse("1/3").unwrap().ratio,
            Number::parse(".333333333333").unwrap().ratio
        );
        assert_ne!(
            Number::parse("999999999998/999999999999").unwrap().ratio,
            Number::parse("999999999997/999999999998").unwrap().ratio
        );
        assert_eq!(
            Number::parse("999,999,999,999").unwrap().ratio,
            (999_999_999_999, 1)
        );
    }

    #[test]
    fn reject_malformed_and_out_of_bounds_answers() {
        for value in [
            "",
            " ",
            "/",
            ".",
            ",123",
            "1,,000",
            "1,0",
            "12,345,6",
            "12,3.45",
            "1234,567",
            "1/0",
            "2/000",
            "0/0",
            "3/4/5",
            "2 / 3",
            "1,000/5",
            "1/1,000",
            "1.0/2",
            "1.",
            "1..1",
            "+5",
            "-2",
            "6 - 2",
            "2*3",
            "NaN",
            "1e2",
            "1 kg",
            "GH₵2",
            "½",
            "３",
            "9999999999999",
            "0000000000000/1",
            "1/1234567890123",
            ".1000000000000",
            "1234567890.123",
            "123456789012345678901234567890123",
        ] {
            assert!(Number::parse(value).is_none(), "{value}");
        }
    }

    #[test]
    fn only_explicit_format_requirements_restrict_equivalent_answers() {
        let options = ["2", "1/2", "3", "4"].map(String::from);
        for (format, expected) in [
            (Format::Number, [1, 1, 1, 1, 1]),
            (Format::SimplestFraction, [1, -1, -1, -1, -1]),
            (Format::OnePlace, [-1, -1, 1, -1, -1]),
            (Format::TwoPlaces, [-1, -1, -1, 1, -1]),
        ] {
            let spec = Calculation {
                unit: String::new(),
                format,
                hints: Default::default(),
            };
            for (answer, index) in ["1/2", "2/4", ".5", "0.50", "0.500"].iter().zip(expected) {
                assert_eq!(spec.grade(Some(answer), &options).unwrap(), index);
                assert_eq!(spec.format_mismatch(Some(answer)), index == -1);
            }
        }
    }
}
