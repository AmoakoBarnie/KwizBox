//! Golden parity tests for Phase 5: scoring, mastery, XP levels and leagues.
//!
//! Every expectation comes from the Python oracle
//! (`backend/src/scoring.py`, `mastery.py`, `xp.py`) via
//! `tests/fixtures/generate_golden.py`. The fixtures deliberately include
//! half-way values (16.5, 22.5, 37.5) where Rust's `f64::round` would
//! diverge from Python's half-even `round()`.

use kwizbox_backend::{
    scoring::{calculate_mastery, is_mastered, question_points},
    xp::{league_info, level_info},
};
use serde_json::Value;
use std::fs;

fn golden() -> Value {
    let path = format!(
        "{}/tests/fixtures/scoring_xp/golden.json",
        env!("CARGO_MANIFEST_DIR")
    );
    let raw = fs::read_to_string(path).expect("read scoring/XP golden fixture");
    serde_json::from_str(&raw).expect("parse scoring/XP golden fixture")
}

fn close(actual: f64, expected: f64) -> bool {
    (actual - expected).abs() <= 1e-12
}

#[test]
fn scoring_matches_python_oracle() {
    let fixture = golden();
    let cases = fixture["scoring"].as_array().expect("scoring cases");
    for case in cases {
        let name = case["case"].as_str().expect("case name");
        let difficulty = case["difficulty"].as_str().expect("difficulty");
        let seconds = case["seconds_taken"].as_f64();
        let streak = case["streak"].as_i64().expect("streak");
        let expected = case["expected"].as_i64().expect("expected points");
        assert_eq!(
            question_points(difficulty, seconds, streak),
            expected,
            "scoring case {name} ({difficulty}, {seconds:?}s, streak {streak})"
        );
    }
}

#[test]
fn mastery_matches_python_oracle() {
    let fixture = golden();
    let cases = fixture["mastery"].as_array().expect("mastery cases");
    for case in cases {
        let name = case["case"].as_str().expect("case name");
        let accuracy = case["accuracy"].as_f64().expect("accuracy");
        let attempts = case["attempts"].as_i64().expect("attempts");
        let expected_mastery = case["expected_mastery"].as_f64().expect("expected mastery");
        let expected_mastered = case["expected_mastered"]
            .as_bool()
            .expect("expected_mastered");

        assert!(
            close(calculate_mastery(accuracy, attempts), expected_mastery),
            "mastery case {name}: accuracy {accuracy}, attempts {attempts}"
        );
        assert_eq!(
            is_mastered(accuracy, attempts),
            expected_mastered,
            "mastered case {name}: accuracy {accuracy}, attempts {attempts}"
        );
    }
}

#[test]
fn xp_levels_match_python_oracle() {
    let fixture = golden();
    let cases = fixture["xp"].as_array().expect("xp cases");
    for case in cases {
        let points = case["points"].as_i64().expect("points");
        let expected = &case["expected"];
        let info = level_info(points);

        assert_eq!(
            info.level,
            expected["level"].as_i64().expect("level") as i32,
            "points {points}"
        );
        assert_eq!(
            info.name,
            expected["name"].as_str().expect("name"),
            "points {points}"
        );
        assert_eq!(
            info.icon,
            expected["icon"].as_str().expect("icon"),
            "points {points}"
        );
        assert_eq!(info.points, points.max(0), "points {points}");
        assert_eq!(
            info.threshold,
            expected["threshold"].as_i64().expect("threshold"),
            "points {points}"
        );
        assert_eq!(
            info.next_threshold,
            expected["next_threshold"].as_i64(),
            "points {points}"
        );
        assert_eq!(
            info.points_to_next,
            expected["points_to_next"].as_i64().expect("points_to_next"),
            "points {points}"
        );
        assert!(
            close(
                info.progress,
                expected["progress"].as_f64().expect("progress")
            ),
            "progress for {points}: got {}, expected {}",
            info.progress,
            expected["progress"].as_f64().unwrap()
        );
        assert_eq!(
            info.max_level,
            expected["max_level"].as_i64().expect("max_level") as i32,
            "points {points}"
        );
    }
}

#[test]
fn leagues_match_python_oracle() {
    let fixture = golden();
    let cases = fixture["league"].as_array().expect("league cases");
    for case in cases {
        let weekly_points = case["weekly_points"].as_i64().expect("weekly_points");
        let expected = &case["expected"];
        let league = league_info(weekly_points);

        assert_eq!(
            league.name,
            expected["name"].as_str().expect("name"),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.icon,
            expected["icon"].as_str().expect("icon"),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.weekly_points,
            weekly_points.max(0),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.threshold,
            expected["threshold"].as_i64().expect("threshold"),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.next_name,
            expected["next_name"].as_str(),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.next_threshold,
            expected["next_threshold"].as_i64(),
            "weekly points {weekly_points}"
        );
        assert_eq!(
            league.points_to_next,
            expected["points_to_next"].as_i64().expect("points_to_next"),
            "weekly points {weekly_points}"
        );
    }
}

#[test]
fn phase5_threshold_boundaries_are_exact() {
    // XP levels: cumulative thresholds 0/100/300/600/1000/1500/2100/2800/3600/4500.
    let thresholds = [0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500];
    for (index, threshold) in thresholds.iter().enumerate() {
        let level = level_info(*threshold);
        assert_eq!(level.level, index as i32 + 1, "threshold {threshold}");
        assert_eq!(level.threshold, *threshold, "threshold {threshold}");
        assert_eq!(level.points, *threshold);
    }
    assert_eq!(level_info(99).level, 1);
    assert_eq!(level_info(101).level, 2);
    assert_eq!(level_info(4499).level, 9);
    assert_eq!(level_info(4500).level, 10);
    assert_eq!(level_info(4500).next_threshold, None);
    assert_eq!(level_info(4500).points_to_next, 0);
    assert_eq!(level_info(4500).progress, 1.0);
    assert_eq!(level_info(-1).points, 0);
    assert_eq!(level_info(-1).level, 1);

    // Leagues: Bronze/Silver/Gold/Platinum/Diamond at 0/100/300/700/1500.
    let leagues = [
        ("Bronze", 0),
        ("Silver", 100),
        ("Gold", 300),
        ("Platinum", 700),
        ("Diamond", 1500),
    ];
    for (index, (name, threshold)) in leagues.iter().enumerate() {
        let league = league_info(*threshold);
        assert_eq!(league.name, *name, "league threshold {threshold}");
        assert_eq!(league.threshold, *threshold);
        assert_eq!(league.weekly_points, *threshold);
        if index + 1 < leagues.len() {
            assert_eq!(league.next_name, Some(leagues[index + 1].0));
            assert_eq!(league.next_threshold, Some(leagues[index + 1].1));
        } else {
            assert_eq!(league.next_name, None);
            assert_eq!(league.next_threshold, None);
            assert_eq!(league.points_to_next, 0);
        }
    }
    assert_eq!(league_info(99).name, "Bronze");
    assert_eq!(league_info(100).name, "Silver");
    assert_eq!(league_info(299).name, "Silver");
    assert_eq!(league_info(300).name, "Gold");
    assert_eq!(league_info(699).name, "Gold");
    assert_eq!(league_info(700).name, "Platinum");
    assert_eq!(league_info(1499).name, "Platinum");
    assert_eq!(league_info(1500).name, "Diamond");
    assert_eq!(league_info(-1).weekly_points, 0);
}

#[test]
fn half_even_rounding_is_not_rusts_default_round() {
    // These exact values are the reason scoring.rs uses round_half_even:
    // Rust's f64::round would return 17/23/38 here, Python returns 16/22/38.
    assert_eq!(16.5_f64.round(), 17.0);
    assert_eq!(22.5_f64.round(), 23.0);
    assert_eq!(37.5_f64.round(), 38.0);

    assert_eq!(question_points("Easy", Some(5.0), 2), 16); // 15 * 1.1 = 16.5
    assert_eq!(question_points("Easy", Some(5.0), 4), 22); // 15 * 1.5 = 22.5
    assert_eq!(question_points("Hard", Some(5.0), 3), 38); // 30 * 1.25 = 37.5
}
