use super::*;
use crate::timeutil::days_from_civil;
use serde_json::json;
use std::collections::BTreeMap;

const START: Date = (2026, 12, 27);

fn request(class: &str, subject: &str, count: usize) -> PackRequest {
    serde_json::from_value(json!({
        "class_level": class, "subject": subject, "count": count, "daily": true
    }))
    .unwrap()
}

fn available(pool: &[i64], body: &PackRequest, date: Date) -> Vec<i64> {
    daily_eligible_pool(
        pool,
        reviewed_daily_start_dates(),
        date,
        &body.class_level,
        &body.subject,
        reviewed_daily_named_launches(),
    )
}

fn day(delta: i64) -> Date {
    civil_from_days(days_from_civil(START.0, START.1, START.2) + delta)
}

fn pools() -> BTreeMap<(String, String), Vec<i64>> {
    #[derive(Deserialize)]
    struct Item {
        id: i64,
        question_type: String,
    }
    let bank: Vec<Item> =
        serde_json::from_str(include_str!("../../../reviewed_questions.json")).unwrap();
    let mut groups = BTreeMap::<_, Vec<_>>::new();
    for q in bank {
        let Some(path) = labels().get(&q.id) else {
            continue;
        };
        // Match the classic_questions view used before Daily selection.
        if matches!(
            q.question_type.as_str(),
            "fill_blank"
                | "blank_choice"
                | "picture_id"
                | "multi_select"
                | "ordering"
                | "matching"
                | "diagram_label"
                | "reading"
                | "calculation"
                | "listening"
                | "dictation"
        ) {
            continue;
        }
        for scope in [path.subject.clone(), "Mixed".into()] {
            groups
                .entry((path.class_level.clone(), scope))
                .or_default()
                .push(q.id);
        }
    }
    for ids in groups.values_mut() {
        ids.sort_unstable();
    }
    groups
}

#[test]
fn strict_utc_epoch_and_legacy_compatibility() {
    assert_eq!(valid_start("2028-02-29"), Some((2028, 2, 29)));
    for bad in ["2027-02-29", "2026/12/27", "2026-12-27Z", "2026-00-01", ""] {
        assert_eq!(valid_start(bad), None);
    }
    let body = request("B6", "Mixed", 12);
    let groups = pools();
    let pool = &groups[&("B6".into(), "Mixed".into())];
    let before = available(pool, &body, day(-1));
    let legacy = daily_pack_ids(&before, 12, day(-1));
    assert_eq!(select(&before, &body, day(-1), Some(START)), legacy);
    assert_eq!(select(&before, &body, day(-1), None), legacy);
    let after = available(pool, &body, START);
    let opening = select(&after, &body, START, Some(START));
    assert!(opening.iter().all(|id| !legacy.contains(id)));
    assert_eq!(
        select(&after, &body, START, None),
        daily_pack_ids(&after, 12, START)
    );
}

#[test]
fn rotation_is_shared_and_respects_withdrawals_and_later_releases() {
    let mut body = request("B6", "Mixed", 12);
    let groups = pools();
    let pool = &groups[&("B6".into(), "Mixed".into())];
    let date = day(-1);
    let start = Some(day(-2));
    let mut old = available(pool, &body, date);
    let first = select(&old, &body, date, start);
    assert!(!first.is_empty());
    old.reverse();
    body.exclude_ids = Some(first.clone());
    body.practice_catalogue = true;
    assert_eq!(first, select(&old, &body, date, start));
    let without_future: Vec<_> = pool.iter().copied().filter(|id| old.contains(id)).collect();
    assert_eq!(
        first,
        select(&available(&without_future, &body, date), &body, date, start)
    );
    old.retain(|id| *id != first[0]);
    old.push(i64::MAX);
    let next = select(&old, &body, date, start);
    assert_eq!(next.len(), 12);
    assert!(!next.contains(&first[0]) && !next.contains(&i64::MAX));
}

#[test]
fn short_pools_never_pad_or_duplicate() {
    let body = request("B4", "Mathematics", 12);
    let mut ids = pools()[&("B4".into(), "Mathematics".into())].clone();
    ids.truncate(12);
    for n in 0..=12 {
        let mut input = ids[..n].to_vec();
        input.extend_from_slice(&ids[..n]);
        input.push(i64::MAX);
        assert_eq!(
            select(&input, &body, START, Some(START)),
            daily_pack_ids(&ids[..n], 12, START)
        );
    }
}

#[test]
fn stable_windows_attain_overlap_floor_and_use_the_whole_pool() {
    let groups = pools();
    let ids = &groups[&("B4".into(), "Mathematics".into())];
    for k in [1usize, 5, 12, 20] {
        for n in [k + 1, 2 * k - 1, 2 * k, 2 * k + 1, 3 * k + 5] {
            let body = request("B4", "Mathematics", k);
            let mut seen = HashSet::new();
            let mut last = daily_pack_ids(&available(&ids[..n], &body, day(-1)), k, day(-1));
            for d in 0..n.div_ceil(k) + 2 {
                let pack = select(&ids[..n], &body, day(d as i64), Some(START));
                assert_eq!(pack.len(), k);
                assert_eq!(pack.iter().collect::<HashSet<_>>().len(), k);
                assert!(pack.iter().all(|id| ids[..n].contains(id)));
                assert_eq!(
                    pack.iter().filter(|id| last.contains(id)).count(),
                    (k + last.len()).saturating_sub(n)
                );
                seen.extend(pack.iter().copied());
                assert_eq!(seen.len(), n.min((d + 1) * k));
                last = pack;
            }
        }
    }
}

// Export ordered IDs only. Run explicitly with --ignored --nocapture.
// Two lead-in days cover both scheduled batches and the v1/v2 boundary.
#[test]
#[ignore = "30-day catalogue comparison with two lead-in days"]
fn simulate_daily_rotation() {
    check_daily_rotation(-2..30, true);
}

#[test]
fn every_daily_group_crosses_the_year_end_launches() {
    // Cover the old selector, the rotation boundary and all scheduled
    // launches through 3 January without exporting individual IDs in CI.
    check_daily_rotation(-2..8, false);
}

fn check_daily_rotation(days: std::ops::Range<i64>, export: bool) {
    for ((class, subject), pool) in pools() {
        let body = request(&class, &subject, 12);
        let mut previous: Vec<i64> = Vec::new();
        let mut previous_ids = Vec::new();
        for d in days.clone() {
            let date = day(d);
            let ids = available(&pool, &body, date);
            let v1 = daily_pack_ids(&ids, 12, date);
            let v2 = select(&ids, &body, date, Some(START));
            assert_eq!(v2.len(), ids.len().min(12));
            assert_eq!(v2.iter().collect::<HashSet<_>>().len(), v2.len());
            assert!(v2.iter().all(|id| ids.contains(id)));
            if d < 0 {
                assert_eq!(v2, v1);
            } else {
                // A scheduled expansion rebuilds the deck. The overlap guarantee
                // applies to consecutive windows of the same deck. Still export
                // the actual selections on both sides of every launch.
                if d > 0 && ids != previous_ids {
                    assert!(ids.len() > previous_ids.len());
                    assert!(previous_ids.iter().all(|id| ids.contains(id)));
                    let launch =
                        i64::from(date.0) * 10_000 + i64::from(date.1) * 100 + i64::from(date.2);
                    for id in ids.iter().filter(|id| !previous_ids.contains(id)) {
                        assert_eq!(reviewed_daily_start_dates().get(id), Some(&launch));
                    }
                    previous = select(&ids, &body, day(d - 1), Some(START));
                }
                let fresh = ids.iter().filter(|id| !previous.contains(id)).count();
                assert_eq!(
                    v2.iter().filter(|id| previous.contains(id)).count(),
                    v2.len().saturating_sub(fresh)
                );
            }
            if export {
                println!(
                    "DAILY\t{}",
                    json!([date, class, subject, ids.len(), v1, v2])
                );
            }
            previous_ids = ids;
            previous = v2;
        }
    }
}

#[test]
fn balanced_topics_and_difficulties_survive_multiple_passes() {
    let bank = labels();
    let groups = pools();
    let all = &groups[&("B4".into(), "Mathematics".into())];
    let mut ids = Vec::new();
    for topic in ["Number", "Geometry and Measurement"] {
        for difficulty in ["Easy", "Medium"] {
            let matches = all
                .iter()
                .copied()
                .filter(|id| bank[id].topic == topic && bank[id].difficulty == difficulty);
            ids.extend(matches.take(6));
        }
    }
    assert_eq!(ids.len(), 24);
    let ring = deck(&ids, &HashSet::new(), 6);
    for d in 0..32 {
        let chunk = window(&ring, 6, d, START);
        assert_eq!(
            chunk
                .iter()
                .filter(|id| bank[id].difficulty == "Easy")
                .count(),
            3
        );
        if d < 4 {
            assert_eq!(
                chunk.iter().filter(|id| bank[id].topic == "Number").count(),
                3
            );
        }
    }
}

#[test]
fn later_passes_are_reproducible_across_input_orders() {
    let mut ids = pools()[&("B4".into(), "Science".into())].clone();
    let body = request("B4", "Science", 12);
    let mut sets = HashSet::new();
    for d in 0..30 {
        let mut pack = select(&ids, &body, day(d), Some(START));
        ids.reverse();
        assert_eq!(pack, select(&ids, &body, day(d), Some(START)));
        pack.sort_unstable();
        sets.insert(pack);
    }
    assert!(sets.len() > ids.len().div_ceil(12));
}

#[test]
fn b9_english_additions_respect_daily_gate_and_existing_rotation() {
    let groups = pools();
    let added = [-1133031, -1133032, -1133033, -1133034, -1133035];
    let launch = (2026, 12, 29);
    for subject in ["English", "Mixed"] {
        let body = request("B9", subject, 12);
        let current = &groups[&("B9".into(), subject.into())];
        assert!(added.iter().all(|id| current.contains(id)));
        let old: Vec<_> = current
            .iter()
            .copied()
            .filter(|id| !added.contains(id))
            .collect();
        for date in [(2026, 12, 27), (2026, 12, 28)] {
            let before = available(&old, &body, date);
            let after = available(current, &body, date);
            assert_eq!(before, after);
            assert_eq!(
                select(&before, &body, date, Some(START)),
                select(&after, &body, date, Some(START))
            );
        }
        let eligible = available(current, &body, launch);
        assert!(added.iter().all(|id| eligible.contains(id)));
        if subject == "English" {
            assert_eq!(eligible.len(), 17);
        }
        let pack = select(&eligible, &body, launch, Some(START));
        assert_eq!(pack.len(), 12);
        assert!(pack.iter().all(|id| eligible.contains(id)));
    }
}

#[test]
fn b7_b8_english_additions_respect_daily_gate_and_existing_rotation() {
    let groups = pools();
    let launch = (2026, 12, 29);
    for (grade, added) in [
        ("B7", [-1133041, -1133042, -1133043, -1133044, -1133045]),
        ("B8", [-1133046, -1133047, -1133048, -1133049, -1133050]),
    ] {
        for subject in ["English", "Mixed"] {
            let body = request(grade, subject, 12);
            let current = &groups[&(grade.into(), subject.into())];
            assert!(added.iter().all(|id| current.contains(id)));
            let old: Vec<_> = current
                .iter()
                .copied()
                .filter(|id| !added.contains(id))
                .collect();
            for date in [(2026, 12, 27), (2026, 12, 28)] {
                let before = available(&old, &body, date);
                let after = available(current, &body, date);
                assert_eq!(before, after);
                assert_eq!(
                    select(&before, &body, date, Some(START)),
                    select(&after, &body, date, Some(START))
                );
            }
            let eligible = available(current, &body, launch);
            assert!(added.iter().all(|id| eligible.contains(id)));
            if subject == "English" {
                assert_eq!(eligible.len(), 17);
            }
            let pack = select(&eligible, &body, launch, Some(START));
            assert_eq!(pack.len(), 12);
            assert!(pack.iter().all(|id| eligible.contains(id)));
        }
    }
}

#[test]
fn b7_french_additions_preserve_existing_daily_rotation() {
    let groups = pools();
    let launch = (2026, 12, 29);
    let added = [
        -1133061, -1133062, -1133063, -1133064, -1133065, -1133066, -1133067, -1133068, -1133069,
        -1133070,
    ];
    for subject in ["French", "Mixed"] {
        let body = request("B7", subject, 12);
        let current = &groups[&("B7".into(), subject.into())];
        assert!(added.iter().all(|id| current.contains(id)));
        let old: Vec<_> = current
            .iter()
            .copied()
            .filter(|id| !added.contains(id))
            .collect();
        for date in [(2026, 12, 27), (2026, 12, 28)] {
            let before = available(&old, &body, date);
            let after = available(current, &body, date);
            assert_eq!(before, after);
            assert_eq!(
                select(&before, &body, date, Some(START)),
                select(&after, &body, date, Some(START))
            );
        }
        let eligible = available(current, &body, launch);
        assert!(added.iter().all(|id| eligible.contains(id)));
        if subject == "French" {
            assert_eq!(eligible.len(), 22);
        }
        let pack = select(&eligible, &body, launch, Some(START));
        assert_eq!(pack.len(), 12);
        assert!(pack.iter().all(|id| eligible.contains(id)));
    }
}

#[test]
fn shs_three_reconciled_pools_preserve_daily_gates() {
    let groups = pools();
    let launch = (2026, 12, 29);
    for (grade, named_subject, first, last, expected) in [
        ("S3", "Computing", -1133612, -1133601, 24),
        ("S1", "Agricultural Science", -1133624, -1133613, 26),
        ("S1", "Geography", -1133636, -1133625, 29),
        ("S2", "Geography", -1133631, -1133631, 28),
    ] {
        // Map enlargement moved to S2. Its original release date still applies.
        let added: Vec<_> = (first..=last)
            .filter(|id| *id != -1133631 || grade == "S2")
            .collect();
        for subject in [named_subject, "Mixed"] {
            let body = request(grade, subject, 12);
            let current: Vec<_> = groups[&(grade.into(), subject.into())]
                .iter()
                .copied()
                .filter(|id| !(-1133755..=-1133701).contains(id))
                .collect();
            assert!(added.iter().all(|id| current.contains(id)));
            let old: Vec<_> = current
                .iter()
                .copied()
                .filter(|id| !added.contains(id))
                .collect();
            for date in [(2026, 12, 27), (2026, 12, 28)] {
                let before = available(&old, &body, date);
                let after = available(&current, &body, date);
                assert_eq!(before, after);
                assert_eq!(
                    select(&before, &body, date, Some(START)),
                    select(&after, &body, date, Some(START))
                );
            }
            let eligible = available(&current, &body, launch);
            assert!(added.iter().all(|id| eligible.contains(id)));
            if subject == named_subject {
                assert_eq!(eligible.len(), expected);
            }
            assert_eq!(select(&eligible, &body, launch, Some(START)).len(), 12);
        }
    }
}

#[test]
fn reconciled_shs_computing_and_elective_math_daily_gate() {
    let groups = pools();
    let launch = (2026, 12, 29);
    for (grade, subject, expected) in [
        ("S1", "Computing", 16),
        ("S1", "Elective Mathematics", 15),
        ("S2", "Computing", 16),
        ("S3", "Computing", 33),
    ] {
        let current = &groups[&(grade.into(), subject.into())];
        let body = request(grade, subject, 12);
        let old: Vec<_> = current
            .iter()
            .copied()
            .filter(|id| !(-1133755..=-1133701).contains(id))
            .collect();
        for date in [(2026, 12, 27), (2026, 12, 28)] {
            let before = available(&old, &body, date);
            let after = available(current, &body, date);
            assert_eq!(before, after);
            assert_eq!(
                select(&before, &body, date, Some(START)),
                select(&after, &body, date, Some(START))
            );
        }
        let eligible = available(current, &body, launch);
        assert_eq!(eligible.len(), expected);
        let pack = select(&eligible, &body, launch, Some(START));
        assert_eq!(pack.len(), 12);
        assert!(pack.iter().all(|id| eligible.contains(id)));
    }
    for grade in ["S1", "S2", "S3"] {
        let body = request(grade, "Mixed", 12);
        let current = &groups[&(grade.into(), "Mixed".into())];
        let old: Vec<_> = current
            .iter()
            .copied()
            .filter(|id| !(-1133755..=-1133701).contains(id))
            .collect();
        let date = (2026, 12, 28);
        assert_eq!(
            available(&old, &body, date),
            available(current, &body, date)
        );
    }
}

#[test]
fn primary_expansion_preserves_daily_and_fills_two_rounds() {
    let groups = pools();
    let launch = (2026, 12, 30);
    for (grade, name) in [
        ("B4", "French"),
        ("B4", "History"),
        ("B4", "Physical Education"),
        ("B5", "French"),
        ("B5", "Physical Education"),
        ("B6", "Physical Education"),
    ] {
        for subject in [name, "Mixed"] {
            let body = request(grade, subject, 12);
            let current = &groups[&(grade.into(), subject.into())];
            let old: Vec<_> = current
                .iter()
                .copied()
                .filter(|id| !(-1134172..=-1134101).contains(id))
                .collect();
            for date in [(2026, 12, 28), (2026, 12, 29)] {
                let before = available(&old, &body, date);
                let after = available(current, &body, date);
                assert_eq!(before, after);
                assert_eq!(
                    select(&before, &body, date, Some(START)),
                    select(&after, &body, date, Some(START))
                );
            }
            let eligible = available(current, &body, launch);
            let added = current.len() - old.len();
            assert_eq!(eligible.len(), available(&old, &body, launch).len() + added);
            if subject == name {
                assert_eq!((added, eligible.len()), (12, 24));
                let first = select(&eligible, &body, launch, Some(START));
                let second = select(&eligible, &body, (2026, 12, 31), Some(START));
                assert_eq!((first.len(), second.len()), (12, 12));
                let seen: HashSet<_> = first.into_iter().chain(second).collect();
                assert_eq!(seen, eligible.into_iter().collect());
            }
        }
    }
}

#[test]
fn coverage_additions_are_invisible_until_their_daily_start() {
    let mut new_pools = 0;
    let mut additions = 0;
    let all = pools();
    assert_eq!(all.len(), 123 + 9);
    for ((class, subject), mut pool) in all {
        // Reconstruct the January 1 catalogue for this historical assertion.
        pool.retain(|id| {
            !SECOND_ROUNDS.contains(id)
                && !JHS_432.contains(id)
                && !GENERAL_SCIENCE_36.contains(id)
                && !SHS1_ACCOUNTING_12.contains(id)
                && !SHS1_CORE_MATHS_60.contains(id)
        });
        let body = request(&class, &subject, 12);
        let prior: Vec<_> = pool
            .iter()
            .copied()
            .filter(|id| !(-1140605..=-1140001).contains(id))
            .collect();
        if subject != "Mixed" {
            additions += pool.len() - prior.len();
        }
        for date in [(2026, 12, 29), (2026, 12, 30), (2026, 12, 31)] {
            let before = available(&prior, &body, date);
            let after = available(&pool, &body, date);
            assert_eq!(before, after);
            assert_eq!(
                select(&before, &body, date, Some(START)),
                select(&after, &body, date, Some(START))
            );
        }
        let launch = (2027, 1, 1);
        let eligible = available(&pool, &body, launch);
        assert_eq!(eligible.len(), pool.len());
        if prior.is_empty() {
            new_pools += 1;
            assert_eq!(pool.len(), 12);
            let mut selected = select(&eligible, &body, launch, Some(START));
            selected.sort_unstable();
            assert_eq!(selected, pool);
        }
    }
    assert_eq!((new_pools, additions), (47, 605));
}

const SECOND_ROUNDS: std::ops::RangeInclusive<i64> = -1141084..=-1141001;

#[test]
fn second_rounds_preserve_prior_daily_draws_and_unlock_seven_groups() {
    let mut named = 0;
    let mut mixed = 0;
    for ((class, subject), mut pool) in pools() {
        // Reconstruct the January 2 catalogue including the second day's forecast.
        pool.retain(|id| {
            !JHS_432.contains(id)
                && !GENERAL_SCIENCE_36.contains(id)
                && !SHS1_ACCOUNTING_12.contains(id)
                && !SHS1_CORE_MATHS_60.contains(id)
        });
        let prior: Vec<_> = pool
            .iter()
            .copied()
            .filter(|id| !SECOND_ROUNDS.contains(id))
            .collect();
        let added = pool.len() - prior.len();
        if added == 0 {
            continue;
        }
        let body = request(&class, &subject, 12);
        for date in [(2026, 12, 30), (2026, 12, 31), (2027, 1, 1)] {
            let before = available(&prior, &body, date);
            let after = available(&pool, &body, date);
            assert_eq!(before, after);
            for start in [None, Some(START)] {
                assert_eq!(
                    select(&before, &body, date, start),
                    select(&after, &body, date, start)
                );
            }
        }
        let launch = (2027, 1, 2);
        let eligible = available(&pool, &body, launch);
        assert_eq!(eligible, pool);
        if subject == "Mixed" {
            mixed += added;
            continue;
        }
        named += 1;
        assert_eq!((prior.len(), added), (12, 12));
        let first = select(&eligible, &body, launch, Some(START));
        let second = select(&eligible, &body, (2027, 1, 3), Some(START));
        assert_eq!((first.len(), second.len()), (12, 12));
        let seen: HashSet<_> = first.into_iter().chain(second).collect();
        assert_eq!(seen, eligible.into_iter().collect());
    }
    assert_eq!((named, mixed), (7, 84));
}

#[test]
fn shs1_biology_respects_daily_start_in_named_and_mixed_rounds() {
    check_daily_release(
        "S1",
        "Biology",
        -1134976..=-1134901,
        [(2026, 12, 29), (2026, 12, 30)],
        [(2026, 12, 31), (2027, 1, 1)],
    );
}

#[test]
fn shs3_biology_respects_daily_start_in_named_and_mixed_rounds() {
    check_daily_release(
        "S3",
        "Biology",
        -1140760..=-1140701,
        [(2026, 12, 30), (2026, 12, 31)],
        [(2027, 1, 1), (2027, 1, 2)],
    );
}

#[test]
fn shs_chemistry_respects_daily_start_in_named_and_mixed_rounds() {
    for (class, ids) in [
        ("S1", -1140860..=-1140801),
        ("S2", -1140908..=-1140861),
        ("S3", -1140928..=-1140909),
    ] {
        check_daily_release(
            class,
            "Chemistry",
            ids,
            [(2026, 12, 30), (2026, 12, 31)],
            [(2027, 1, 1), (2027, 1, 2)],
        );
    }
}

const GENERAL_SCIENCE_36: std::ops::RangeInclusive<i64> = -1144036..=-1144001;

#[test]
fn general_science_respects_daily_start_in_named_and_mixed_rounds() {
    for (class, ids) in [
        ("S1", -1144012..=-1144001),
        ("S2", -1144024..=-1144013),
        ("S3", -1144036..=-1144025),
    ] {
        check_daily_release(
            class,
            "General Science",
            ids,
            [(2027, 1, 1), (2027, 1, 2)],
            [(2027, 1, 3), (2027, 1, 4)],
        );
    }
}

const SHS1_ACCOUNTING_12: std::ops::RangeInclusive<i64> = -1145012..=-1145001;

#[test]
fn shs1_accounting_preserves_prior_draws_and_unlocks_a_second_round() {
    check_daily_release(
        "S1",
        "Accounting",
        SHS1_ACCOUNTING_12,
        [(2027, 1, 2), (2027, 1, 3)],
        [(2027, 1, 4), (2027, 1, 5)],
    );
    let groups = pools();
    let pool = &groups[&("S1".into(), "Accounting".into())];
    let body = request("S1", "Accounting", 12);
    let mut played = HashSet::new();
    for day in [4, 5] {
        let date = (2027, 1, day);
        let eligible = available(pool, &body, date);
        let ids = select(&eligible, &body, date, Some(START));
        assert_eq!(ids.len(), 12);
        assert!(ids.into_iter().all(|id| played.insert(id)));
    }
}

fn check_daily_release(
    class: &str,
    named_subject: &str,
    added: std::ops::RangeInclusive<i64>,
    before_dates: [Date; 2],
    eligible_dates: [Date; 2],
) {
    let groups = pools();
    let count = added.clone().count();
    for subject in [named_subject, "Mixed"] {
        let body = request(class, subject, 12);
        let pool = &groups[&(class.into(), subject.into())];
        let prior: Vec<_> = pool
            .iter()
            .copied()
            .filter(|id| !added.contains(id))
            .collect();
        for date in before_dates {
            let before = available(&prior, &body, date);
            let after = available(pool, &body, date);
            assert_eq!(before, after);
            for start in [None, Some(START)] {
                assert_eq!(
                    select(&before, &body, date, start),
                    select(&after, &body, date, start)
                );
            }
        }
        for date in eligible_dates {
            let ids = available(pool, &body, date);
            assert!(added.clone().all(|id| ids.contains(&id)));
            assert_eq!(ids.len(), available(&prior, &body, date).len() + count);
            for start in [None, Some(START)] {
                let pack = select(&ids, &body, date, start);
                assert_eq!(pack.len(), 12);
                assert_eq!(pack.iter().collect::<HashSet<_>>().len(), 12);
                assert!(pack.iter().all(|id| ids.contains(id)));
            }
        }
    }
}

const JHS_432: std::ops::RangeInclusive<i64> = -1142432..=-1142001;

#[test]
fn jhs_expansion_preserves_daily_until_its_start_in_every_subject_and_mixed() {
    let mut checked = 0;
    for ((class, subject), pool) in pools() {
        if !matches!(class.as_str(), "B7" | "B8" | "B9") {
            assert!(!pool.iter().any(|id| JHS_432.contains(id)));
            continue;
        }
        checked += 1;
        let body = request(&class, &subject, 12);
        let prior: Vec<_> = pool
            .iter()
            .copied()
            .filter(|id| !JHS_432.contains(id))
            .collect();
        let added = if subject == "Mixed" { 144 } else { 12 };
        assert_eq!(pool.len() - prior.len(), added);
        for date in [(2026, 12, 30), (2026, 12, 31), (2027, 1, 1), (2027, 1, 2)] {
            let before = available(&prior, &body, date);
            let after = available(&pool, &body, date);
            assert_eq!(before, after);
            for start in [None, Some(START)] {
                assert_eq!(
                    select(&before, &body, date, start),
                    select(&after, &body, date, start)
                );
            }
        }
        let launch = (2027, 1, 3);
        let eligible = available(&pool, &body, launch);
        assert_eq!(eligible.len(), pool.len());
        let pack = select(&eligible, &body, launch, Some(START));
        assert_eq!(pack.iter().collect::<HashSet<_>>().len(), 12);
    }
    assert_eq!(checked, 3 * 13);
}

const SHS1_CORE_MATHS_60: std::ops::RangeInclusive<i64> = -1146060..=-1146001;

#[test]
fn held_core_maths_preserves_named_and_mixed_draws() {
    let groups = pools();
    for subject in ["Mathematics", "Mixed"] {
        let pool = &groups[&("S1".into(), subject.into())];
        let body = request("S1", subject, 12);
        let prior: Vec<_> = pool
            .iter()
            .copied()
            .filter(|id| !SHS1_CORE_MATHS_60.contains(id))
            .collect();
        assert_eq!(pool.len() - prior.len(), 60);
        for date in [(2026, 12, 31), (2027, 1, 1), (2027, 1, 4), (2027, 1, 31)] {
            let before = available(&prior, &body, date);
            let after = available(pool, &body, date);
            assert_eq!(before, after);
            for start in [None, Some(START)] {
                assert_eq!(
                    select(&before, &body, date, start),
                    select(&after, &body, date, start)
                );
            }
        }
    }
}
