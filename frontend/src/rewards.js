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
    const next = r.next_rank && typeof r.next_rank === 'object' ? r.next_rank : null
    out.push({
      class_level: typeof r.class_level === 'string' ? r.class_level : '',
      subject: typeof r.subject === 'string' ? r.subject : '',
      rank: typeof r.rank === 'string' && r.rank ? r.rank : null,
      distinct_correct: nonNegativeInt(r.distinct_correct),
      distinct_seen: nonNegativeInt(r.distinct_seen),
      adjusted_accuracy_percent: nonNegativeInt(r.adjusted_accuracy_percent),
      mastered_topics: nonNegativeInt(r.mastered_topics),
      pool_size: nonNegativeInt(r.pool_size),
      topics_in_pool: nonNegativeInt(r.topics_in_pool),
      next_rank: next
        ? {
            name: typeof next.name === 'string' && next.name ? next.name : null,
            min_distinct_seen: nonNegativeInt(next.min_distinct_seen),
            min_distinct_correct: nonNegativeInt(next.min_distinct_correct),
            min_adjusted_accuracy_percent: nonNegativeInt(next.min_adjusted_accuracy_percent),
            min_mastered_topics: nonNegativeInt(next.min_mastered_topics),
          }
        : null,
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

/** Full rank entry (pool size, next-rank requirements) or null. */
export function rankEntryForSubject(rewards, classLevel, subject) {
  return (
    subjectRanksList(rewards).find(
      (r) => r.class_level === classLevel && r.subject === subject,
    ) ?? null
  )
}

/** Personal records from a progress `rewards` block, or null if absent.
 * `best_accuracy_percent` stays null until a qualifying round exists
 * (the server sends null); `comparable_min_questions` explains the bar. */
export function personalRecordsOf(rewards) {
  const records = rewards?.personal_records
  if (!records || typeof records !== 'object') return null
  const accuracy = records.best_accuracy_percent
  const minQuestions = nonNegativeInt(records.comparable_min_questions)
  return {
    sessions_completed: nonNegativeInt(records.sessions_completed),
    best_score: nonNegativeInt(records.best_score),
    best_accuracy_percent:
      accuracy == null || !Number.isFinite(Number(accuracy))
        ? null
        : Math.max(0, Number(accuracy)),
    comparable_min_questions: minQuestions > 0 ? minQuestions : 10,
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

/** Theme ids sold in the cosmetic shop (mirrors the server catalogue). */
export const KNOWN_THEMES = ['classic', 'mono', 'ocean', 'sunset', 'royal', 'neon']

const SHOP_THEME_KEY = 'kwiz_shop_theme'

export function knownTheme(id) {
  return typeof id === 'string' && KNOWN_THEMES.includes(id) ? id : 'classic'
}

// A preview never changes this value. Only a revalidated account chooses
// the appearance of navigation, gameplay and results.
export function accountTheme(user) {
  return knownTheme(user?.progress?.rewards?.themes?.equipped_theme)
}

/**
 * Shop state from a server wallet/`rewards` block: the sanitized theme
 * catalogue (prices and ownership are server-sent only) plus the equipped
 * theme. Returns null while rewards are disabled or for guests.
 */
export function shopThemes(rewards) {
  const themes = rewards?.themes
  if (!themes || typeof themes !== 'object') return null
  const raw = Array.isArray(themes.themes) ? themes.themes : []
  const catalog = []
  for (const t of raw) {
    if (!t || typeof t !== 'object') continue
    if (typeof t.id !== 'string' || !KNOWN_THEMES.includes(t.id)) continue
    catalog.push({ id: t.id, price: nonNegativeInt(t.price), owned: t.owned === true })
  }
  return {
    catalog,
    equippedTheme: knownTheme(themes.equipped_theme),
  }
}

/** Apply a shop theme to the document (the classic look removes the attr). */
export function applyShopTheme(themeId) {
  const id = knownTheme(themeId)
  try {
    if (typeof document !== 'undefined') {
      if (id === 'classic') {
        document.documentElement.removeAttribute('data-shop-theme')
      } else {
        document.documentElement.setAttribute('data-shop-theme', id)
      }
    }
    if (typeof localStorage !== 'undefined') {
      if (id === 'classic') localStorage.removeItem(SHOP_THEME_KEY)
      else localStorage.setItem(SHOP_THEME_KEY, id)
    }
  } catch { /* private mode / test env: theme is cosmetic only */ }
  return id
}

/** Re-apply the last equipped shop theme stored on this device (boot). */
export function applyStoredShopTheme() {
  try {
    if (typeof localStorage === 'undefined') return 'classic'
    return applyShopTheme(localStorage.getItem(SHOP_THEME_KEY) || 'classic')
  } catch {
    return 'classic'
  }
}

/**
 * Apply the equipped theme carried by a server rewards block, when present.
 * Returns the sanitized shop state (or null) for callers that also render.
 */
export function applyEquippedTheme(rewards) {
  const shop = shopThemes(rewards)
  if (shop) applyShopTheme(shop.equippedTheme)
  return shop
}

/**
 * Sync the device theme to a session identity: the account's equipped
 * theme when the server sent one, otherwise Classic. A paid theme must
 * never follow the device into a guest, rewards-off, or different
 * account's session — callers invoke this at every session change
 * (sign-in, sign-out, account switch, boot revalidation).
 */
export function syncShopThemeForSession(rewards) {
  const shop = shopThemes(rewards)
  applyShopTheme(shop ? shop.equippedTheme : 'classic')
  return shop
}
