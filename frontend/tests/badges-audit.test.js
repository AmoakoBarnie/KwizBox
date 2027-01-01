import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateBadges } from '../src/badges.js'

const cfg = { class_level: 'B4', subject: 'Mathematics' }
const result = { total: 12, correct: 12, accuracy: 1, score: 208, streak: 1,
  best_streak: 12, daily_streak: 1,
  feedback: Array.from({ length: 12 }, () => ({ is_correct: true })) }
const progress = (correct, lifetime) => ({
  overall: { questions_answered: correct, correct, accuracy: 1, lifetime_score: lifetime },
  subjects: [{ class_level: 'B4', subject: 'Mathematics', correct }],
})

test('lifetime badges cross thresholds across quizzes rather than one result', () => {
  const before = evaluateBadges({ ...result, score: 20, lifetime_score: 499 }, cfg, [], progress(19, 499))
  assert.equal(before.newBadges.includes('score_500'), false)
  const at500 = evaluateBadges({ ...result, score: 1, lifetime_score: 500 }, cfg, before.newBadges, progress(20, 500))
  assert.ok(at500.newlyAwarded.includes('score_500'))
  assert.equal(at500.newBadges.includes('score_1000'), false)
  const at1000 = evaluateBadges({ ...result, score: 15, lifetime_score: 1000 }, cfg, at500.newBadges, progress(40, 1000))
  assert.ok(at1000.newlyAwarded.includes('score_1000'))
  assert.ok(at1000.newlyAwarded.includes('level_5'))
})

test('subject awards accumulate authoritative counts and replay adds no counts', () => {
  const first = evaluateBadges(result, cfg, [], progress(12, 208))
  assert.equal(first.newBadges.includes('subject_math'), false)
  const second = evaluateBadges(result, cfg, first.newBadges, progress(24, 416))
  assert.ok(second.newlyAwarded.includes('subject_math'))
  const replay = evaluateBadges(result, cfg, second.newBadges, progress(24, 416))
  assert.deepEqual(replay.newBadges, second.newBadges)
  assert.deepEqual(replay.newlyAwarded, [])
  const noProgress = evaluateBadges({ ...result, feedback: Array(120).fill({ is_correct: true }) }, cfg, [])
  assert.equal(noProgress.newBadges.includes('subject_math'), false)
})

test('subject totals combine classes without mixing different subjects', () => {
  const authoritative = progress(20, 500)
  authoritative.subjects = [
    { class_level: 'B4', subject: 'Mathematics', correct: 12 },
    { class_level: 'B5', subject: 'Mathematics', correct: 8 },
    { class_level: 'B4', subject: 'Science', correct: 19 },
  ]
  const awarded = evaluateBadges(null, null, [], authoritative)
  assert.ok(awarded.newBadges.includes('subject_math'))
  assert.equal(awarded.newBadges.includes('subject_sci'), false)
  assert.ok(awarded.newBadges.includes('score_500'))
  assert.equal(awarded.newBadges.includes('perfect_12'), false)
})

test('offline, Daily practice and unofficial results cannot award account badges', () => {
  for (const flag of ['offline', 'daily_practice', 'unofficial']) {
    assert.deepEqual(evaluateBadges({ ...result, [flag]: true }, cfg, ['first_quiz'], progress(100, 5000)), {
      newBadges: ['first_quiz'], newlyAwarded: [],
    })
  }
})

test('ordinary day streak does not award answer-streak badges', () => {
  const awarded = evaluateBadges({ ...result, total: 1, accuracy: 0, streak: 30,
    best_streak: 0, daily_streak: 30 }, cfg, [])
  assert.equal(awarded.newBadges.includes('streak_3'), false)
  assert.ok(awarded.newBadges.includes('day_streak_30'))
})
