// Submit reports a fraction, compare a percentage. Use the authoritative
// counts for both paths, and never infer ownership from a rank or nickname.
export function duelReceipt(row, expectedTotal) {
  if (!Number.isSafeInteger(row?.session_id) || row.session_id <= 0
      || !Number.isInteger(row.total) || row.total <= 0
      || (expectedTotal != null && row.total !== expectedTotal)
      || !Number.isInteger(row.score) || row.score < 0
      || !Number.isInteger(row.correct) || row.correct < 0 || row.correct > row.total) {
    throw new Error('Could not verify this duel result.')
  }
  return {
    session_id: row.session_id, score: row.score, correct: row.correct,
    total: row.total, accuracy: Math.round(10000 * row.correct / row.total) / 10000,
    streak: row.max_streak,
  }
}

export function savedDuelResult(board, code, player, expectedTotal) {
  if (board?.code !== code || !Array.isArray(board.leaderboard) || player == null) {
    throw new Error('Could not verify the duel leaderboard.')
  }
  const mine = board.leaderboard.filter(row => row.user_id === player)
  if (mine.length > 1) throw new Error('Could not verify this player’s score.')
  return mine.length ? duelReceipt(mine[0], expectedTotal) : null
}
