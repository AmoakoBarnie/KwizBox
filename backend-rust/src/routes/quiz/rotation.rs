//! A shared UTC schedule over the active, filtered, Daily-eligible learner IDs.
//! No attempt, leaderboard, user history or mutable scheduler state is consulted.
use super::{
    daily_eligible_pool, daily_pack_ids, reviewed_daily_named_launches, reviewed_daily_start_dates,
    AppError, PackRequest,
};
use crate::timeutil::{civil_from_days, days_between, days_from_civil, parse_date};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

type Date = (i32, u32, u32);

// Set once on every replica BEFORE a future UTC midnight. Leave unset to
// stage the code safely. Keep the epoch fixed across restarts and releases.
pub(super) fn configured_start() -> Result<Option<Date>, AppError> {
    let invalid = || AppError::Schema("KWIZBOX_DAILY_ROTATION_START must be YYYY-MM-DD".into());
    match std::env::var("KWIZBOX_DAILY_ROTATION_START") {
        Err(std::env::VarError::NotPresent) => Ok(None),
        Ok(value) => valid_start(&value).map(Some).ok_or_else(invalid),
        Err(_) => Err(invalid()),
    }
}

fn valid_start(value: &str) -> Option<Date> {
    let (y, m, d) = parse_date(value)?;
    (y >= 1970
        && (1..=12).contains(&m)
        && (1..=31).contains(&d)
        && format!("{y:04}-{m:02}-{d:02}") == value
        && civil_from_days(days_from_civil(y, m, d)) == (y, m, d))
        .then_some((y, m, d))
}

// Project only scheduling labels. The immutable curriculum is used for
// diversity and to exclude withdrawn IDs from the schedule.
#[derive(Deserialize)]
struct Label {
    id: i64,
    difficulty: String,
    class_level: String,
    subject: String,
    topic: String,
}

fn labels() -> &'static HashMap<i64, Label> {
    static LABELS: OnceLock<HashMap<i64, Label>> = OnceLock::new();
    LABELS.get_or_init(|| {
        #[derive(Deserialize)]
        struct Path {
            ids: Vec<i64>,
            class_level: String,
            subject: String,
            topic: String,
        }
        let bank: Vec<Label> = serde_json::from_str(include_str!("../../reviewed_questions.json"))
            .expect("reviewed question labels");
        let paths: Vec<Path> = serde_json::from_str(include_str!("../../reviewed_curriculum.json"))
            .expect("reviewed curriculum paths");
        let mut source: HashMap<_, _> = bank.into_iter().map(|q| (q.id, q)).collect();
        let mut by_id = HashMap::new();
        for path in paths {
            for id in path.ids {
                if let Some(mut q) = source.remove(&id) {
                    q.topic.clone_from(&path.topic);
                    q.class_level.clone_from(&path.class_level);
                    q.subject.clone_from(&path.subject);
                    by_id.insert(id, q);
                }
            }
        }
        by_id
    })
}

#[derive(Default)]
struct Share {
    total: i64,
    taken: i64,
}

// Index each label once so the inner loop compares only integers.
fn group<K: Eq + std::hash::Hash>(
    indexes: &mut HashMap<K, usize>,
    shares: &mut Vec<Share>,
    key: K,
) -> usize {
    let index = *indexes.entry(key).or_insert_with(|| {
        shares.push(Share::default());
        shares.len() - 1
    });
    shares[index].total += 1;
    index
}

fn deck(ranked: &[i64], previous: &HashSet<i64>, count: usize) -> Vec<i64> {
    let bank = labels();
    let mut shares = Vec::new();
    let mut difficulties = HashMap::new();
    let mut subjects = HashMap::new();
    let mut topics = HashMap::new();
    // Equal-label questions have identical deficits. Compare only the
    // best remaining hash rank in each group, regardless of map order.
    let mut buckets = HashMap::<_, Vec<_>>::new();
    for (rank, &id) in ranked.iter().enumerate().rev() {
        let q = &bank[&id];
        let groups = [
            group(&mut difficulties, &mut shares, &q.difficulty),
            group(&mut subjects, &mut shares, &q.subject),
            group(&mut topics, &mut shares, (&q.subject, &q.topic)),
        ];
        buckets
            .entry((groups, previous.contains(&id)))
            .or_default()
            .push((rank, id));
    }
    let mut remaining: Vec<_> = buckets.into_iter().collect();

    // At each prefix, prefer the most underrepresented difficulty, then
    // subject, then subject/topic. Scale deficits by N to avoid float ties.
    // Defer the last v1 pack during the opening window wherever possible.
    let n = ranked.len() as i64;
    let mut result = Vec::with_capacity(ranked.len());
    for slot in 1..=n {
        let opening = result.len() < count;
        let best = (0..remaining.len())
            .max_by_key(|&i| {
                let ((groups, recent), ref items) = remaining[i];
                let rank = items.last().unwrap().0;
                let deficits = groups.map(|g| slot * shares[g].total - n * shares[g].taken);
                (!(opening && recent), deficits, std::cmp::Reverse(rank))
            })
            .unwrap();
        let ((groups, _), ref mut items) = remaining[best];
        let (_, id) = items.pop().unwrap();
        if items.is_empty() {
            remaining.swap_remove(best);
        }
        for g in groups {
            shares[g].taken += 1;
        }
        result.push(id);
    }
    result
}

pub(super) fn select(
    eligible: &[i64],
    body: &PackRequest,
    date: Date,
    start: Option<Date>,
) -> Vec<i64> {
    let count = body.count as usize;
    let Some(epoch) = start.filter(|&day| day <= date) else {
        return daily_pack_ids(eligible, count, date);
    };
    // The learner view is unique by ID. Keep a second allow-list boundary:
    // no unknown IDs, no fallback to the editable bank, even for short packs.
    let bank = labels();
    let mut ids: Vec<_> = eligible
        .iter()
        .copied()
        .filter(|id| bank.contains_key(id))
        .collect();
    ids.sort_unstable();
    ids.dedup();
    if ids.len() <= count {
        return daily_pack_ids(&ids, count, date);
    }

    let eve = civil_from_days(days_from_civil(epoch.0, epoch.1, epoch.2) - 1);
    let old = daily_eligible_pool(
        &ids,
        reviewed_daily_start_dates(),
        eve,
        &body.class_level,
        &body.subject,
        reviewed_daily_named_launches(),
    );
    let previous = daily_pack_ids(&old, count, eve).into_iter().collect();
    let ranked = daily_pack_ids(&ids, ids.len(), epoch);
    let mut ring = deck(&ranked, &previous, count);
    let elapsed = days_between(epoch, date) as usize;
    let window = if ids.len() >= 2 * count {
        window(&ring, count, elapsed, epoch)
    } else {
        // For a small pool, rotate what we OMIT. Disjoint omissions give
        // the minimum 2*count-N overlap. Start with the tail of the deck.
        ring.reverse();
        let omitted = window(&ring, ids.len() - count, elapsed, epoch);
        ids.into_iter().filter(|id| !omitted.contains(id)).collect()
    };
    daily_pack_ids(&window, count, date)
}

// Stream consecutive passes through the deck. In later passes reshuffle
// only inside fixed blocks. A question can move at most N-2k places,
// so its next occurrence is at least 2k slots away, even across a pass
// boundary. Thus consecutive days cannot share an ID in this stream.
fn window(ring: &[i64], k: usize, elapsed: usize, epoch: Date) -> Vec<i64> {
    let n = ring.len();
    let width = (k + 1).min(n - 2 * k + 1);
    let mut cursor = elapsed * k;
    let mut out = Vec::with_capacity(k);
    while out.len() < k {
        let pass = cursor / n;
        let pos = cursor % n;
        // Offset the boundaries so blocks span neighbouring day windows.
        let within = (pos + width / 2) % width;
        let start = pos.saturating_sub(within);
        let end = (pos + width - within).min(n);
        let take = (end - pos).min(k - out.len());
        if pass == 0 || width == 1 {
            out.extend_from_slice(&ring[pos..pos + take]);
        } else {
            let seed = civil_from_days(days_from_civil(epoch.0, epoch.1, epoch.2) + pass as i64);
            // Permute only within the same difficulty to retain the mix.
            let bank = labels();
            let mut by_level = HashMap::<_, Vec<_>>::new();
            for id in daily_pack_ids(&ring[start..end], width, seed) {
                by_level.entry(&bank[&id].difficulty).or_default().push(id);
            }
            for (index, id) in ring[start..pos + take].iter().enumerate() {
                let replacement = by_level
                    .get_mut(&bank[id].difficulty)
                    .unwrap()
                    .pop()
                    .unwrap();
                if index >= pos - start {
                    out.push(replacement);
                }
            }
        }
        cursor += take;
    }
    out
}

#[cfg(test)]
mod tests;
