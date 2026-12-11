//! XP levels and weekly leagues, mirroring `backend/src/xp.py`.
//!
//! Level thresholds are cumulative lifetime points: level n starts at
//! `100 * n * (n-1) / 2` (1 → 0, 2 → 100, 3 → 300, … 10 → 4500). Leagues
//! bucket a player's current-week points. Both functions are pure so the
//! progress payload, the quiz response and badge evaluation share one
//! implementation.

use serde::Serialize;

use crate::scoring::round_to;

const LEVEL_COUNT: i32 = 10;

/// (level, threshold_points, name, icon)
const LEVELS: [(i32, i64, &str, &str); 10] = [
    (1, 0, "Spark", "🌱"),
    (2, 100, "Star", "⭐"),
    (3, 300, "Achiever", "🎯"),
    (4, 600, "Scholar", "📚"),
    (5, 1000, "Whiz Kid", "🧠"),
    (6, 1500, "Mastermind", "🎓"),
    (7, 2100, "Champion", "🏆"),
    (8, 2800, "Legend", "🌟"),
    (9, 3600, "Titan", "🚀"),
    (10, 4500, "Kwiz Master", "👑"),
];

/// (name, threshold_weekly_points, icon)
const LEAGUES: [(&str, i64, &str); 5] = [
    ("Bronze", 0, "🥉"),
    ("Silver", 100, "🥈"),
    ("Gold", 300, "🥇"),
    ("Platinum", 700, "💠"),
    ("Diamond", 1500, "💎"),
];

/// Map a lifetime point total to its level, progress and next threshold.
///
/// Mirrors `xp.level_info`: negatives clamp to 0, the top level reports
/// `progress = 1.0`, `points_to_next = 0` and a `None` next threshold, and
/// `progress` is rounded to 4 decimals with Python's half-even rule.
pub fn level_info(points: i64) -> LevelInfo {
    let pts = points.max(0);
    let mut current = LEVELS[0];
    for entry in LEVELS {
        if pts >= entry.1 {
            current = entry;
        } else {
            break;
        }
    }
    let idx = current.0 - 1;
    let next = LEVELS.get(idx as usize + 1).copied();

    let (next_threshold, points_to_next, progress) = match next {
        Some((_, next_threshold, _, _)) => {
            let span = next_threshold - current.1;
            let progress = if span > 0 {
                round_to((pts - current.1) as f64 / span as f64, 4)
            } else {
                0.0
            };
            (Some(next_threshold), next_threshold - pts, progress)
        }
        None => (None, 0, 1.0),
    };

    LevelInfo {
        level: current.0,
        name: current.2,
        icon: current.3,
        points: pts,
        threshold: current.1,
        next_threshold,
        points_to_next,
        progress,
        max_level: LEVEL_COUNT,
    }
}

/// Map this week's points to a league, with the next promotion target.
///
/// Mirrors `xp.league_info`: negatives clamp to 0 and the top league reports
/// `None` next names/thresholds with `points_to_next = 0`.
pub fn league_info(weekly_points: i64) -> LeagueInfo {
    let pts = weekly_points.max(0);
    let mut current = LEAGUES[0];
    for entry in LEAGUES {
        if pts >= entry.1 {
            current = entry;
        } else {
            break;
        }
    }
    let idx = LEAGUES
        .iter()
        .position(|entry| entry.0 == current.0)
        .expect("league exists");
    let next = LEAGUES.get(idx + 1).copied();

    let (next_name, next_threshold, points_to_next) = match next {
        Some((name, threshold, _)) => (Some(name), Some(threshold), threshold - pts),
        None => (None, None, 0),
    };

    LeagueInfo {
        name: current.0,
        icon: current.2,
        weekly_points: pts,
        threshold: current.1,
        next_name,
        next_threshold,
        points_to_next,
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LevelInfo {
    pub level: i32,
    pub name: &'static str,
    pub icon: &'static str,
    pub points: i64,
    pub threshold: i64,
    pub next_threshold: Option<i64>,
    pub points_to_next: i64,
    pub progress: f64,
    pub max_level: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct LeagueInfo {
    pub name: &'static str,
    pub icon: &'static str,
    pub weekly_points: i64,
    pub threshold: i64,
    pub next_name: Option<&'static str>,
    pub next_threshold: Option<i64>,
    pub points_to_next: i64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn level_thresholds_and_progress() {
        let level = level_info(0);
        assert_eq!(level.level, 1);
        assert_eq!(level.name, "Spark");
        assert_eq!(level.threshold, 0);
        assert_eq!(level.next_threshold, Some(100));
        assert_eq!(level.points_to_next, 100);
        assert_eq!(level.progress, 0.0);

        let level = level_info(100);
        assert_eq!(level.level, 2);
        assert_eq!(level.threshold, 100);
        assert_eq!(level.progress, 0.0);

        let level = level_info(299);
        assert_eq!(level.level, 2);
        assert_eq!(level.points_to_next, 1);
        assert_eq!(level.progress, 0.995);

        let level = level_info(300);
        assert_eq!(level.level, 3);
        assert_eq!(level.threshold, 300);
    }

    #[test]
    fn max_level_clamps_next() {
        let level = level_info(4500);
        assert_eq!(level.level, 10);
        assert_eq!(level.name, "Kwiz Master");
        assert_eq!(level.next_threshold, None);
        assert_eq!(level.points_to_next, 0);
        assert_eq!(level.progress, 1.0);
        assert_eq!(level.max_level, 10);

        let level = level_info(100_000);
        assert_eq!(level.level, 10);
        assert_eq!(level.points, 100_000);
        assert_eq!(level.progress, 1.0);
    }

    #[test]
    fn negative_points_clamp_to_first_level() {
        let level = level_info(-50);
        assert_eq!(level.level, 1);
        assert_eq!(level.points, 0);
        assert_eq!(level.threshold, 0);
        assert_eq!(level.points_to_next, 100);
    }

    #[test]
    fn league_thresholds_and_max() {
        let league = league_info(0);
        assert_eq!(league.name, "Bronze");
        assert_eq!(league.threshold, 0);
        assert_eq!(league.next_name, Some("Silver"));
        assert_eq!(league.points_to_next, 100);

        let league = league_info(99);
        assert_eq!(league.name, "Bronze");
        assert_eq!(league.points_to_next, 1);

        let league = league_info(100);
        assert_eq!(league.name, "Silver");
        assert_eq!(league.threshold, 100);

        let league = league_info(1499);
        assert_eq!(league.name, "Platinum");
        assert_eq!(league.next_name, Some("Diamond"));
        assert_eq!(league.points_to_next, 1);

        let league = league_info(1500);
        assert_eq!(league.name, "Diamond");
        assert_eq!(league.next_name, None);
        assert_eq!(league.next_threshold, None);
        assert_eq!(league.points_to_next, 0);
    }

    #[test]
    fn negative_league_points_clamp_to_bronze() {
        let league = league_info(-1);
        assert_eq!(league.name, "Bronze");
        assert_eq!(league.weekly_points, 0);
        assert_eq!(league.points_to_next, 100);
    }
}
