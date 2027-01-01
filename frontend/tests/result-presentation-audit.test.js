import test from 'node:test'
import assert from 'node:assert/strict'
import { bestAnswerStreak, buildShareText, publicAppUrl } from '../src/resultPresentation.js'

test('normal, challenge and offline results share the answer-streak contract', () => {
  const normal = { total: 12, correct: 12, accuracy: 1, score: 208, streak: 1, best_streak: 12 }
  const challenge = { ...normal, best_streak: undefined, streak: 8 }
  const offline = { ...normal, offline: true, best_streak: undefined, streak: 5 }
  for (const [result, expected] of [[normal, 12], [challenge, 8], [offline, 5]]) {
    assert.equal(bestAnswerStreak(result), expected)
    const shared = buildShareText(result, { class_level: 'B4', subject: 'Mathematics' }, { nickname: 'Learner' })
    assert.match(shared, new RegExp(`BEST STREAK: ${expected}`))
    assert.match(shared, /Play now: https:\/\/kwizbox-gh\.fly\.dev\//)
    assert.doesNotMatch(shared, /ghana-stem-trivia\.app|Learner/)
  }
  assert.equal(bestAnswerStreak({ best_streak: 0, streak: 30 }), 0)
})

test('canonical sharing URL accepts a configured web URL and rejects unsafe schemes', () => {
  assert.equal(publicAppUrl('https://example.test/play'), 'https://example.test/play')
  assert.equal(publicAppUrl('javascript:alert(1)'), 'https://kwizbox-gh.fly.dev/')
  assert.equal(publicAppUrl('https://user@example.test/'), 'https://kwizbox-gh.fly.dev/')
  assert.equal(publicAppUrl('not a URL'), 'https://kwizbox-gh.fly.dev/')
})

test('the result card uses the played date, subject label and no extra account or challenge fields', () => {
  const result = {
    total: 12, correct: 11, accuracy: 11 / 12, score: 334, best_streak: 6, streak: 18,
    _played_at: '2026-12-29T23:55:00Z', challenge: { code: 'ROOM_PRIVATE' }, unofficial: true,
    unofficial_reason: 'PRIVATE_ERROR', feedback: [{ question: 'PRIVATE_QUESTION' }],
    rewards: { balance: 5609 }, _owner_id: 5391,
  }
  const cfg = { class_level: 'S2', subject: 'Elective Mathematics' }
  const text = buildShareText(result, cfg)
  assert.match(text, /Live Duel\nSHS 2 · Additional Mathematics\nUnofficial result · 29 Dec 2026/)
  assert.match(text, /SCORE: 334 pts\nACCURACY: 92% .*Quiz grade A\nCORRECT: 11\/12\nBEST STREAK: 6/)
  assert.doesNotMatch(text, /PRIVATE|5609|5391/)
  const offline = { ...result, offline: true, unofficial: false, offline_config: { class_level: 'B8', subject: 'French' } }
  assert.match(buildShareText(offline, cfg), /Offline Practice\nBS8 · French Language\nDevice only/)
})

test('saved results without a date never acquire the share date, and activities keep their own labels', () => {
  const result = { total: 5, correct: 0, score: 0, best_streak: 0, streak: 5 }
  const rounds = [
    [{ daily: true }, 'Daily Challenge'], [{}, 'Free Play'],
    [{ calculations: true }, 'Mathematical calculations'],
    [{ listening: true, transcript_assist: true }, 'Listening · Read along'],
    [{ reading_passages: true }, 'Reading comprehension'],
    [{ perfect_run: true }, 'Practice round'],
  ]
  for (const [cfg, mode] of rounds) {
    const text = buildShareText(result, { ...cfg, subject: 'Mixed', class_level: 'B4' })
    assert.ok(text.startsWith('KwizBox · ' + mode + '\nBS4 · All subjects\nSCORE: 0 pts'))
    assert.match(text, /ACCURACY: 0%/)
    assert.doesNotMatch(text, /undefined|NaN|Invalid Date/)
  }
})


test('sharing a Daily replay identifies practice and zero credit', () => {
  const text = buildShareText({ total: 12, correct: 12, score: 0, daily_practice: true }, { daily: true })
  assert.match(text, /Daily Challenge/)
  assert.match(text, /Practice replay · No points added/)
  assert.match(text, /SCORE: 0 pts/)
})
