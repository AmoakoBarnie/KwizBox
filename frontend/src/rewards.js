// KwizCoins presentation helpers (Reward System Stage 1).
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
