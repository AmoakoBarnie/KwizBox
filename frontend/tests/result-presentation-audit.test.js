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
    assert.match(shared, new RegExp(`BEST STREAK: ${expected}🔥`))
    assert.match(shared, /Play now: https:\/\/kwizbox-gh\.fly\.dev\//)
    assert.equal(shared.includes('ghana-stem-trivia.app'), false)
  }
  assert.equal(bestAnswerStreak({ best_streak: 0, streak: 30 }), 0)
})

test('canonical sharing URL accepts a configured web URL and rejects unsafe schemes', () => {
  assert.equal(publicAppUrl('https://example.test/play'), 'https://example.test/play')
  assert.equal(publicAppUrl('javascript:alert(1)'), 'https://kwizbox-gh.fly.dev/')
  assert.equal(publicAppUrl('not a URL'), 'https://kwizbox-gh.fly.dev/')
})
