//! UTC date/time helpers used by the quiz engine and the progress builder.

/// Howard Hinnant's civil-from-days algorithm.
pub fn civil_from_days(z: i64) -> (i32, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64; // [0, 146096]
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365; // [0, 399]
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32; // [1, 31]
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = if m <= 2 { y + 1 } else { y } as i32;
    (y, m, d)
}

/// Days since 1970-01-01 for a civil date.
pub fn days_from_civil(y: i32, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y } as i64;
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400; // [0, 399]
    let mp = if m > 2 { m as i64 - 3 } else { m as i64 + 9 };
    let doy = (153 * mp + 2) / 5 + d as i64 - 1; // [0, 365]
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub fn now_unix() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

fn utc_string_with_micros(unix_secs: i64, micros: u32) -> String {
    let days = unix_secs.div_euclid(86_400);
    let rem = unix_secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!(
        "{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}.{micros:06}",
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60,
    )
}

/// Current UTC timestamp with microsecond precision, matching the ORM
/// timestamps and the least-recently-seen tie-break granularity.
pub fn utc_now_string() -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    utc_string_with_micros(duration.as_secs() as i64, duration.subsec_micros())
}

/// UTC timestamp `days` days ago, keeping the current microsecond offset.
/// Used for the progress activity window (56 days), matching Python's
/// `utcnow() - timedelta(days=56)` cutoff.
pub fn utc_ago_string(days: i64) -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let secs = duration.as_secs() as i64 - days * 86_400;
    utc_string_with_micros(secs, duration.subsec_micros())
}

pub fn utc_now_date() -> (i32, u32, u32) {
    let days = now_unix().div_euclid(86_400);
    civil_from_days(days)
}

pub fn parse_date(value: &str) -> Option<(i32, u32, u32)> {
    let y = value.get(0..4)?.parse().ok()?;
    let m = value.get(5..7)?.parse().ok()?;
    let d = value.get(8..10)?.parse().ok()?;
    Some((y, m, d))
}

pub fn days_between(start: (i32, u32, u32), end: (i32, u32, u32)) -> i64 {
    days_from_civil(end.0, end.1, end.2) - days_from_civil(start.0, start.1, start.2)
}

/// ISO-8601 week number (Monday-based weeks, Thursday-based year).
pub fn iso_week(y: i32, m: u32, d: u32) -> (i32, u32) {
    let ordinal = days_from_civil(y, m, d);
    let weekday_sunday = (ordinal + 4).rem_euclid(7); // 1970-01-01 was a Thursday
    let monday = (weekday_sunday + 6) % 7; // 0 = Monday
    let thursday_ordinal = ordinal + 3 - monday;
    let iso_year = civil_from_days(thursday_ordinal).0;
    let year_start = days_from_civil(iso_year, 1, 1);
    let week = ((thursday_ordinal - year_start) / 7 + 1) as u32;
    (iso_year, week)
}

pub fn week_period() -> String {
    let (y, m, d) = utc_now_date();
    let (iso_year, week) = iso_week(y, m, d);
    format!("{iso_year}-W{week:02}")
}

pub fn month_period() -> String {
    let (y, m, _) = utc_now_date();
    format!("{y}-{m:02}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn iso_week_matches_fixture_period() {
        assert_eq!(iso_week(2026, 12, 10), (2026, 50));
        assert_eq!(iso_week(2024, 1, 1), (2024, 1));
        assert_eq!(iso_week(2020, 3, 8), (2020, 10));
    }

    #[test]
    fn civil_round_trip() {
        for days in [-100_000i64, -1, 0, 1, 19700, 20_000] {
            let (y, m, d) = civil_from_days(days);
            assert_eq!(days_from_civil(y, m, d), days);
        }
    }

    #[test]
    fn utc_strings_are_parseable_and_ordered() {
        let now = utc_now_string();
        assert_eq!(now.len(), 26);
        assert_eq!(&now[4..5], "-");
        assert_eq!(&now[7..8], "-");
        assert_eq!(&now[10..11], " ");
        assert_eq!(&now[13..14], ":");
        assert_eq!(&now[16..17], ":");
        assert_eq!(&now[19..20], ".");
        let micros: u32 = now[20..26].parse().expect("microseconds");
        assert!(micros < 1_000_000);

        let older = utc_ago_string(1);
        assert!(older < now, "utc_ago_string({older}) should precede {now}");
    }
}
