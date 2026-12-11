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

/// UTC timestamp with microsecond precision, matching the ORM
/// timestamps and the least-recently-seen tie-break granularity.
pub fn utc_now_string() -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    utc_string_with_micros(duration.as_secs() as i64, duration.subsec_micros())
}

/// UTC timestamp `secs` seconds from now in the same SQLite text format.
pub fn utc_now_plus_secs(secs: i64) -> String {
    let duration = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let total = duration.as_secs() as i64 + secs;
    utc_string_with_micros(total, duration.subsec_micros())
}

/// Split a SQLite/SQLAlchemy timestamp into date-time parts, accepting both
/// the stored "YYYY-MM-DD HH:MM:SS.ffffff" form and an ISO "T" separator.
fn timestamp_parts(value: &str) -> Option<(i32, u32, u32, u32, u32, u32, u32)> {
    let separator = value.find(['T', ' '])?;
    let (date, time) = value.split_at(separator);
    let time = &time[1..];

    let mut date_parts = date.split('-');
    let year: i32 = date_parts.next()?.parse().ok()?;
    let month: u32 = date_parts.next()?.parse().ok()?;
    let day: u32 = date_parts.next()?.parse().ok()?;

    let mut time_parts = time.split(':');
    let hour: u32 = time_parts.next()?.parse().ok()?;
    let minute: u32 = time_parts.next()?.parse().ok()?;
    let second_part = time_parts.next()?;
    let (second, fraction) = match second_part.split_once('.') {
        Some((seconds, fraction)) => (seconds.parse().ok()?, fraction.parse().ok()?),
        None => (second_part.parse().ok()?, 0),
    };
    // Python emits six fractional digits; be forgiving about shorter input.
    let fraction = if fraction >= 1_000_000 {
        fraction / 1_000
    } else if fraction > 0 {
        let mut padded = fraction.to_string();
        while padded.len() < 6 {
            padded.push('0');
        }
        padded.parse().ok()?
    } else {
        0
    };

    Some((year, month, day, hour, minute, second, fraction))
}

/// Parse a stored SQLite UTC timestamp into (unix seconds, microseconds).
pub fn parse_sqlite_timestamp(value: &str) -> Option<(i64, u32)> {
    let (year, month, day, hour, minute, second, micros) = timestamp_parts(value)?;
    let days = days_from_civil(year, month, day);
    Some((
        days * 86_400 + hour as i64 * 3_600 + minute as i64 * 60 + second as i64,
        micros,
    ))
}

/// Format a stored SQLite timestamp as naive ISO-8601 with a "T" separator,
/// matching Python's `datetime.isoformat()` (fraction omitted when zero).
pub fn sqlite_timestamp_to_iso(value: &str) -> String {
    let Some((year, month, day, hour, minute, second, micros)) = timestamp_parts(value) else {
        return value.to_string();
    };
    let base = format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}");
    if micros == 0 {
        base
    } else {
        format!("{base}.{micros:06}")
    }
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
