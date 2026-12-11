//! Scoring and mastery rules, mirroring `backend/src/scoring.py` and
//! `backend/src/mastery.py` exactly.
//!
//! Rounding is the important part: Python's `round()` is half-even, while
//! Rust's `f64::round()` is half-away-from-zero. Scores such as
//! `15 * 1.1 = 16.5` (Python 16, Rust 17) must stay on the Python side, so
//! [`round_half_even`] implements the Python behaviour and every rounding in
//! the scoring/progress paths goes through [`round_to`].

/// Base points per correct answer, scaled by difficulty.
pub const DIFFICULTY_BASE: EasyMediumHard = EasyMediumHard {
    easy: 10.0,
    medium: 15.0,
    hard: 25.0,
};

/// Speed bonus ceiling and the average seconds per question that earns it.
pub const SPEED_BONUS_MAX: f64 = 5.0;
pub const SPEED_THRESHOLD_SECS: f64 = 12.0;

/// Mastery thresholds (see `backend/src/mastery.py`).
pub const MIN_ATTEMPTS: i64 = 5;
pub const REQUIRED_ATTEMPTS: i64 = 10;
pub const MASTERY_THRESHOLD: f64 = 0.80;

#[derive(Debug, Clone, Copy)]
pub struct EasyMediumHard {
    pub easy: f64,
    pub medium: f64,
    pub hard: f64,
}

impl EasyMediumHard {
    fn get(self, difficulty: &str) -> f64 {
        match difficulty {
            "Easy" => self.easy,
            "Medium" => self.medium,
            "Hard" => self.hard,
            _ => 0.0,
        }
    }
}

/// Howard Hinnant's civil-from-days algorithm is not needed here, but this
/// helper keeps the rounding logic in one place for the progress builder.
fn round_half_even(value: f64) -> f64 {
    if !value.is_finite() {
        return value;
    }
    let floor = value.floor();
    let fraction = value - floor;
    if fraction > 0.5 {
        floor + 1.0
    } else if fraction < 0.5 {
        floor
    } else if (floor as i64).rem_euclid(2) != 0 {
        floor + 1.0
    } else {
        floor
    }
}

/// Round `value` to `decimals` places using Python's `round()` semantics.
///
/// Python's `round(x, n)` is correctly rounded on the exact binary double with
/// ties-to-even. Scaling by `10^n` first would double-round: `0.00125` scaled
/// is exactly `12.5` and would round to `0.0012`, while Python returns `0.0013`
/// because the double is slightly above the tie. Formatting with the target
/// precision and parsing back matches CPython's correctly rounded behaviour
/// (verified against the golden fixtures), so use that for n > 0.
pub fn round_to(value: f64, decimals: usize) -> f64 {
    if !value.is_finite() {
        return value;
    }
    if decimals == 0 {
        return round_half_even(value);
    }
    format!("{value:.decimals$}")
        .parse::<f64>()
        .unwrap_or(value)
}

fn streak_multiplier(streak: i64) -> f64 {
    if streak <= 0 {
        1.0
    } else if streak >= 5 {
        2.0
    } else {
        match streak {
            2 => 1.1,
            3 => 1.25,
            4 => 1.5,
            _ => 1.0,
        }
    }
}

/// Points for a single correct answer, mirroring `scoring.question_points`.
///
/// `streak` is the consecutive-correct count including this answer (0 = first
/// question or broken). Wrong answers are handled by the caller and award 0.
pub fn question_points(difficulty: &str, seconds_taken: Option<f64>, streak: i64) -> i64 {
    let base = DIFFICULTY_BASE.get(difficulty);

    let mut bonus = 0.0;
    if let Some(seconds) = seconds_taken {
        if seconds > 0.0 {
            let ratio = ((SPEED_THRESHOLD_SECS * 3.0 - seconds) / (SPEED_THRESHOLD_SECS * 2.0))
                .clamp(0.0, 1.0);
            bonus = round_half_even(SPEED_BONUS_MAX * ratio);
        }
    }

    round_to((base + bonus) * streak_multiplier(streak), 0) as i64
}

/// Mastery in [0, 1], mirroring `mastery.calculate_mastery`.
pub fn calculate_mastery(accuracy: f64, attempts: i64) -> f64 {
    if attempts < MIN_ATTEMPTS {
        return 0.0;
    }
    let confidence = (attempts as f64 / REQUIRED_ATTEMPTS as f64).min(1.0);
    accuracy * confidence
}

/// Whether a topic counts as mastered, mirroring `mastery.is_mastered`.
pub fn is_mastered(accuracy: f64, attempts: i64) -> bool {
    attempts >= MIN_ATTEMPTS && calculate_mastery(accuracy, attempts) >= MASTERY_THRESHOLD
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn python_round_half_even_matches_examples() {
        assert_eq!(round_half_even(16.5), 16.0);
        assert_eq!(round_half_even(27.5), 28.0);
        assert_eq!(round_half_even(12.5), 12.0);
        assert_eq!(round_half_even(37.5), 38.0);
        assert_eq!(round_half_even(16.4), 16.0);
        assert_eq!(round_half_even(16.6), 17.0);
        assert_eq!(round_to(16.5, 0), 16.0);
        assert_eq!(round_to(27.5, 0), 28.0);
    }

    #[test]
    fn round_to_matches_python_round_for_decimal_places() {
        // True binary ties: half-even, not half-away.
        assert_eq!(round_to(0.125, 2), 0.12);
        assert_eq!(round_to(0.375, 2), 0.38);
        // Double-rounding trap: 0.00125 * 10000 == 12.5 exactly.
        assert_eq!(round_to(0.00125, 4), 0.0013);
        // Python round(2.675, 2) == 2.67 because the double is below the tie.
        assert_eq!(round_to(2.675, 2), 2.67);
        assert_eq!(round_to(16.5, 0), 16.0);
        assert_eq!(round_to(22.5, 0), 22.0);
        assert_eq!(round_to(37.5, 0), 38.0);
    }

    #[test]
    fn scoring_matches_python_bonus_and_streaks() {
        assert_eq!(question_points("Easy", None, 1), 10);
        assert_eq!(question_points("Easy", Some(5.0), 1), 15);
        assert_eq!(question_points("Medium", Some(5.0), 1), 20);
        assert_eq!(question_points("Hard", Some(5.0), 1), 30);
        assert_eq!(question_points("Easy", Some(5.0), 2), 16); // 15 * 1.1 -> 16.5 -> 16
        assert_eq!(question_points("Easy", Some(5.0), 3), 19); // 15 * 1.25 = 18.75 -> 19
        assert_eq!(question_points("Easy", Some(5.0), 4), 22); // 15 * 1.5 = 22.5 -> 22
        assert_eq!(question_points("Easy", Some(5.0), 5), 30);
        assert_eq!(question_points("Easy", Some(5.0), 50), 30);
    }

    #[test]
    fn mastery_requires_minimum_attempts_and_threshold() {
        assert_eq!(calculate_mastery(1.0, 4), 0.0);
        assert_eq!(calculate_mastery(1.0, 5), 0.5);
        assert_eq!(calculate_mastery(1.0, 10), 1.0);
        assert_eq!(calculate_mastery(1.0, 25), 1.0);
        assert!(!is_mastered(0.8, 9));
        assert!(is_mastered(0.8, 10));
        assert!(!is_mastered(0.79, 100));
    }
}
