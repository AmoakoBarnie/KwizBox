import test from 'node:test'
import assert from 'node:assert/strict'
import { duelReceipt, savedDuelResult } from '../src/duelResult.js'

const mine = { user_id: 8, nickname: 'A', session_id: 19, correct: 7, total: 12, score: 70, accuracy: 58.3, max_streak: 4 }
const other = { ...mine, user_id: 3, session_id: 11, correct: 12, score: 120, accuracy: 100 }
const board = { code: 'BOX123', my_rank: 1, leaderboard: [other, mine] }

test('a recovered score uses this player and room even for equal nicknames', () => {
  const recovered = savedDuelResult(board, 'BOX123', 8, 12)
  assert.deepEqual(recovered, { session_id: 19, total: 12, score: 70, correct: 7, accuracy: 0.5833, streak: 4 })
  assert.deepEqual(recovered, duelReceipt({ ...mine, accuracy: 0.5833 }, 12))
  assert.equal(savedDuelResult({ ...board, leaderboard: [other] }, 'BOX123', 8, 12), null)
})

test('a missing, malformed or ambiguous confirmation is never a saved score', () => {
  assert.throws(() => savedDuelResult(board, 'BOX456', 8, 12))
  assert.throws(() => savedDuelResult(board, 'BOX123', null, 12))
  assert.throws(() => savedDuelResult({ ...board, leaderboard: [mine, mine] }, 'BOX123', 8, 12))
  assert.throws(() => duelReceipt(undefined, 12))
  for (const invalid of [{ score: -1 }, { score: null }, { correct: 13 }, { total: 10 }, { session_id: 0 }]) {
    assert.throws(() => duelReceipt({ ...mine, ...invalid }, 12))
  }
})
