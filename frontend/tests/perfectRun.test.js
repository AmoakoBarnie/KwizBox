import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildRevisionItems,
  eligibleRevisionItems,
  perfectRunProgress,
  perfectRunParams,
} from '../src/quizRules.js'

const outcome = (questionId, isCorrect) => ({ question_id: questionId, is_correct: isCorrect })

test('Perfect Run progress counts each original graded answer once', () => {
  const progress = perfectRunProgress([
    outcome(1, true),
    outcome(1, true),
    outcome(2, false),
    outcome(2, true),
  ], 12)

  assert.equal(progress.answered, 2)
  assert.equal(progress.correct, 1)
  assert.equal(progress.incorrect, 1)
  assert.equal(progress.complete, false)
  assert.equal(progress.stillPossible, false)
})

test('Perfect Run needs a full 12-question pack and 12 correct answers', () => {
  const short = perfectRunProgress([outcome(1, true), outcome(2, true)], 2)
  assert.equal(short.stillPossible, false)
  assert.equal(short.correct, 2)

  const complete = perfectRunProgress(
    Array.from({ length: 12 }, (_, index) => outcome(index + 1, true)),
    12,
  )
  assert.equal(complete.complete, true)
  assert.equal(complete.percent, 100)
})

test('revision items come only from incorrect completed-round feedback and retain issued media', () => {
  const feedback = [
    { question_id: 10, selected_index: 0, correct_index: 2, is_correct: true, question: 'Right', options: ['A', 'B', 'C'], explanation: 'Right one' },
    { question_id: 11, selected_index: 1, correct_index: 0, is_correct: false, question: 'Missed', options: ['A', 'B', 'C'], explanation: 'Because A' },
    { question_id: 11, selected_index: 1, correct_index: 0, is_correct: false, question: 'Duplicate', options: ['A', 'B', 'C'], explanation: 'Duplicate' },
  ]
  const items = buildRevisionItems(feedback, { 11: '/media/questions/q11.svg', 10: '/media/questions/q10.svg' })

  assert.equal(items.length, 1)
  assert.deepEqual(items[0], {
    question_id: 11,
    question: 'Missed',
    options: ['A', 'B', 'C'],
    correct_index: 0,
    selected_index: 1,
    explanation: 'Because A',
    image_url: '/media/questions/q11.svg',
  })
})

test('revision eligibility is limited to current-session completed Free Play feedback', () => {
  const result = {
    total: 12,
    correct: 11,
    feedback: [
      { question_id: 99, selected_index: 0, correct_index: 1, is_correct: false, question: 'Missed', options: ['A', 'B'], explanation: 'B' },
    ],
  }
  const supplied = [{
    question_id: 99,
    question: 'Stale supplied copy',
    options: ['A', 'B'],
    correct_index: 1,
    selected_index: 0,
    explanation: 'stale',
    image_url: '/media/questions/q99.svg',
  }]

  const eligible = eligibleRevisionItems({ result, cfg: {}, revisionItems: supplied })
  assert.equal(eligible.length, 1)
  assert.equal(eligible[0].question, 'Missed')
  assert.equal(eligible[0].image_url, '/media/questions/q99.svg')

  assert.deepEqual(eligibleRevisionItems({ result, cfg: {}, revisionItems: supplied, fromStorage: true }), [])
  assert.deepEqual(eligibleRevisionItems({ result: { ...result, offline: true }, cfg: {}, revisionItems: supplied }), [])
  assert.deepEqual(eligibleRevisionItems({ result, cfg: { daily: true }, revisionItems: supplied }), [])
  assert.deepEqual(eligibleRevisionItems({ result: { ...result, challenge: { code: 'ABC123' } }, cfg: {}, revisionItems: supplied }), [])
  assert.deepEqual(eligibleRevisionItems({ result: { ...result, unofficial: true }, cfg: {}, revisionItems: supplied }), [])
  assert.deepEqual(eligibleRevisionItems({
    result: { ...result, feedback: result.feedback.map((entry) => ({ ...entry, is_correct: true })) },
    cfg: {},
    revisionItems: supplied,
  }), [])
})

test('replay keeps only the original curriculum selection and the goal', () => {
  const selection = {
    class_level: 'S1', subject: 'Social Studies',
    topic: 'People & places', sub_topic: 'Trade + travel / transport',
  }
  const params = perfectRunParams({
    ...selection, daily: true, challenge: 'ABC123', attempt_id: 'old', exclude_ids: [1, 2],
  })
  assert.deepEqual(Object.fromEntries(new URLSearchParams(params)), { ...selection, perfect_run: 'true' })
  assert.equal(perfectRunParams({ class_level: 'B4', subject: 'Mixed', topic: '', sub_topic: undefined }),
    'class_level=B4&subject=Mixed&perfect_run=true')
})
