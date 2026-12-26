// KwizCoins presentation helpers (Reward System Stages 1-2).
//
// Every value here comes from a server response: the `rewards` block on a
// quiz-submit result, or the wallet block on the progress payload. The
// client never computes, stores or trusts a balance of its own — these
// helpers only sanitize and label what the server sent.

function nonNegativeInt(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function coinsLabel(count) {
  const n = nonNegativeInt(count)
  return n === 1 ? '1 KwizCoin' : `${n} KwizCoins`
}

/** Coins earned by one submitted quiz, from its server `rewards` block. */
export function earnedCoins(rewards) {
  return rewards ? nonNegativeInt(rewards.coins_earned) : 0
}

/** Wallet balance from a server wallet/`rewards` block, or null if absent. */
export function walletBalance(rewards) {
  if (!rewards || !Number.isFinite(Number(rewards.balance))) return null
  return Math.max(0, Math.floor(Number(rewards.balance)))
}

/** Mission-completion coins from one submit's server `rewards` block. */
export function missionCoins(rewards) {
  return rewards ? nonNegativeInt(rewards.mission_coins) : 0
}

/**
 * Total coins earned by one submitted quiz (first-correct + missions).
 * Falls back to plain `coins_earned` for Stage 1-shaped payloads that
 * predate the merged block.
 */
export function totalEarnedCoins(rewards) {
  if (!rewards) return 0
  const total = rewards.total_coins_earned
  if (total != null) return nonNegativeInt(total)
  return earnedCoins(rewards) + missionCoins(rewards)
}

/**
 * Sanitize the server-sent mission list (progress payload / missions
 * endpoint) into render-safe rows. Anything malformed is dropped; the
 * client never derives progress, targets or rewards itself.
 */
export function sanitizeMissions(rewards) {
  const list = rewards?.missions
  if (!Array.isArray(list)) return []
  const out = []
  for (const m of list) {
    if (!m || typeof m !== 'object') continue
    const target = nonNegativeInt(m.target)
    if (target === 0) continue
    const rawProgress = nonNegativeInt(m.progress)
    out.push({
      id: Number.isFinite(Number(m.id)) ? Math.floor(Number(m.id)) : null,
      period_kind: m.period_kind === 'weekly' ? 'weekly' : 'daily',
      mission_kind: typeof m.mission_kind === 'string' ? m.mission_kind : '',
      title: typeof m.title === 'string' && m.title ? m.title : 'Mission',
      description: typeof m.description === 'string' ? m.description : '',
      subject: typeof m.subject === 'string' && m.subject ? m.subject : null,
      target,
      progress: Math.min(rawProgress, target),
      status: m.status === 'completed' ? 'completed' : 'active',
      reward_coins: nonNegativeInt(m.reward_coins),
    })
  }
  return out
}

/** Fraction 0..1 of a sanitized mission, for progress bars. */
export function missionFraction(mission) {
  if (!mission || !(mission.target > 0)) return 0
  return Math.min(1, Math.max(0, mission.progress / mission.target))
}

/**
 * Server-earned trophy ids from a progress `rewards` block, or null when
 * the server sent no achievements list (rewards disabled / guest). When
 * present this is the source of truth; the localStorage badge list is
 * legacy/display-only and must not override it.
 */
export function serverBadgeIds(rewards) {
  const list = rewards?.achievements
  if (!Array.isArray(list)) return null
  const out = []
  for (const entry of list) {
    if (entry && typeof entry.badge_id === 'string' && entry.badge_id) out.push(entry.badge_id)
  }
  return out
}

/** Sanitize the server-sent subject-rank list; [] when absent. */
export function subjectRanksList(rewards) {
  const list = rewards?.subject_ranks
  if (!Array.isArray(list)) return []
  const out = []
  for (const r of list) {
    if (!r || typeof r !== 'object') continue
    out.push({
      class_level: typeof r.class_level === 'string' ? r.class_level : '',
      subject: typeof r.subject === 'string' ? r.subject : '',
      rank: typeof r.rank === 'string' && r.rank ? r.rank : null,
      distinct_correct: nonNegativeInt(r.distinct_correct),
      distinct_seen: nonNegativeInt(r.distinct_seen),
      adjusted_accuracy_percent: nonNegativeInt(r.adjusted_accuracy_percent),
      mastered_topics: nonNegativeInt(r.mastered_topics),
    })
  }
  return out
}

/** Rank name for one class/subject entry, or null when below the gate. */
export function rankForSubject(rewards, classLevel, subject) {
  const found = subjectRanksList(rewards).find(
    (r) => r.class_level === classLevel && r.subject === subject,
  )
  return found ? found.rank : null
}

/** Personal records from a progress `rewards` block, or null if absent. */
export function personalRecordsOf(rewards) {
  const records = rewards?.personal_records
  if (!records || typeof records !== 'object') return null
  return {
    sessions_completed: nonNegativeInt(records.sessions_completed),
    best_score: nonNegativeInt(records.best_score),
    best_accuracy_percent: Number.isFinite(Number(records.best_accuracy_percent))
      ? Math.max(0, Number(records.best_accuracy_percent))
      : 0,
    perfect_runs: nonNegativeInt(records.perfect_runs),
    longest_quiz_streak: nonNegativeInt(records.longest_quiz_streak),
    best_day_score: nonNegativeInt(records.best_day_score),
  }
}

/** Today's first-correct progress against the daily cap, or null if absent. */
export function firstCorrectProgress(rewards) {
  if (!rewards) return null
  const cap = nonNegativeInt(rewards.first_correct_daily_cap)
  if (cap === 0) return null
  return {
    today: Math.min(nonNegativeInt(rewards.first_correct_today), cap),
    cap,
  }
}
