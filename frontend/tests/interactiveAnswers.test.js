import test from 'node:test'
import assert from 'node:assert/strict'
import { answerText, moveOption, practiceCorrect, shuffledIndices, validSelection } from '../src/interactiveAnswers.js'
import { buildRevisionItems, eligibleRevisionItems } from '../src/quizRules.js'
import { tutorHints } from '../src/learningTutor.js'

const base = {
  question_id: 91, question: 'Question', options: ['A', 'B', 'C', 'D'],
  subject: 'Mathematics', class_level: 'B4', is_correct: false,
}
const multi = {
  ...base, question_type: 'multi_select', required_count: 2,
  selected_index: 9, correct_index: 10, correct_indices: [1, 3], selected_indices: [0, 3],
}
const order = {
  ...base, question_id: 92, question_type: 'ordering',
  selected_index: 1342, correct_index: 3142, correct_indices: [2, 0, 3, 1], selected_indices: [0, 2, 3, 1],
}

test('selection practice accepts exactly the key in any order', () => {
  assert.ok(practiceCorrect(multi, [3, 1], multi))
  assert.ok(practiceCorrect({ ...multi, required_count: 3 }, [2, 3, 1], { correct_indices: [1, 2, 3] }))
  for (const bad of [null, [1], [1, 3, 0], [3, 3], [0, 3], ['1', 3], [-1, 3], [1, 4]]) {
    assert.equal(practiceCorrect(multi, bad, multi), false)
  }
})

test('order practice requires four distinct indices in the exact order', () => {
  assert.ok(practiceCorrect(order, [2, 0, 3, 1], order))
  for (const bad of [[2, 0, 3], [2, 0, 1, 3], [2, 0, 3, 2], 3142, null]) {
    assert.equal(practiceCorrect(order, bad, order), false)
  }
  const initial = shuffledIndices(order.options)
  assert.ok(validSelection(order, initial))
  const changed = moveOption(initial, 3, 0)
  assert.deepEqual(changed, [initial[3], ...initial.slice(0, 3)])
  assert.deepEqual(moveOption(changed, 0, 3), initial)
  assert.equal(moveOption(initial, 0, -1), initial)
  assert.equal(moveOption(initial, 3, 4), initial)
})

test('revision uses feedback arrays, never encoded numbers as option positions', () => {
  const feedback = [multi, order, { ...order, question_id: 93, correct_indices: [0, 0, 2, 3] }]
  const revisionItems = buildRevisionItems(feedback)
  assert.equal(revisionItems.length, 2)
  const [a, b] = eligibleRevisionItems({
    result: { feedback }, revisionItems: revisionItems.map(item => ({ ...item, correct_indices: [0, 1] })),
  })
  assert.equal(answerText(a, a), 'B · D')
  assert.equal(answerText(a, a, 'selected'), 'A · D')
  assert.equal(answerText(b, b), 'C → A → D → B')
  assert.equal(answerText(b, b, 'selected'), 'A → C → D → B')
  assert.ok(practiceCorrect(a, [1, 3], a))
  assert.ok(practiceCorrect(b, [2, 0, 3, 1], b))
})

test('study hints use a different strategy for a set and a sequence', () => {
  assert.match(tutorHints(multi)[0], /each choice/)
  assert.match(tutorHints(order)[0], /first and last/)
})
