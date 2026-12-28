import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculationIndex, calculationParams, matchesFormat, parseNumber,
  supportsCalculations, validCalculationSet, withUnit,
} from '../src/calculations.js'
import { answerText, practiceCorrect } from '../src/interactiveAnswers.js'
import { practiceUrl } from '../src/learning.js'
import { tutorHints, tutorReflection } from '../src/learningTutor.js'
import { buildRevisionItems, eligibleRevisionItems, perfectRunParams, questionPoints } from '../src/quizRules.js'

const cfg = { class_level: 'B5', subject: 'Mathematics', calculations: true }
const calculation = { unit: 'GH₵', format: 'number', hints: ['Find the total.', 'Subtract the total.'] }
const question = {
  ...cfg, id: 20, question_type: 'calculation', question: 'How much change?', options: [], calculation,
}
const feedback = {
  ...question, question_id: 20, options: ['1', '0.5', '6.50', '10'], correct_index: 2,
  explanation: 'Find the total.\nSubtract from the amount paid.', selected_index: -1, is_correct: false,
}

test('only online BS4–BS6 Mathematics Free Play supports calculations and replays', () => {
  for (const class_level of ['B4', 'B5', 'B6']) assert.ok(supportsCalculations({ ...cfg, class_level }))
  for (const override of [{ class_level: 'B7' }, { class_level: 'S1' }, { subject: 'Mixed' },
    { subject: 'English' }, { daily: true }, { offline: true }]) {
    assert.equal(supportsCalculations({ ...cfg, ...override }), false)
    assert.doesNotMatch(perfectRunParams({ ...cfg, ...override }), /calculations/)
  }
  const params = 'class_level=B5&subject=Mathematics&calculations=true'
  const selection = { ...cfg, topic: 'Number', sub_topic: 'Money', attempt_id: 'private' }
  assert.equal(calculationParams(selection).toString(), params)
  assert.equal(perfectRunParams(selection), params + '&perfect_run=true')
  assert.equal(practiceUrl('B5', question), '/quiz?' + params)
  assert.equal(questionPoints('Medium', null, 1), 15)
})

test('incomplete, mixed, duplicated or already revealed calculation packs are rejected', () => {
  assert.ok(validCalculationSet([question, { ...question, id: 21 }], 'B5'))
  assert.equal(validCalculationSet([question], 'B4'), false)
  for (const pack of [[], null, [null], [question, question], [feedback],
    [{ ...question, question_type: 'mcq' }], [{ ...question, subject: 'English' }],
    [{ ...question, calculation: undefined }],
    [{ ...question, calculation: { ...calculation, format: 'money' } }],
    [{ ...question, calculation: { ...calculation, hints: ['one'] } }]]) {
    assert.equal(validCalculationSet(pack, 'B5'), false)
  }
})

test('numeric entry validates lengths, denominators, decimal places and comma grouping', () => {
  for (const s of ['0', '0000', ' 0.00 ', '.75', '000.025', '9,999.99', '1,000,000', '1/2', '2/04',
    '999999999999/999999999999', '999,999,999,999', '.000000000001']) assert.ok(parseNumber(s), s)
  for (const s of ['', null, undefined, 2, ' ', '1e2', '²', '٣', '1 + 2', '-1', '+1', '1/0', '1/00',
    '0/0', '1 /2', '1//2', '1,000/2', '1/2/3', '1.', '.', '1.1.1', '1,', '1,2', ',000', '1,0000',
    '1.00,000', '1,000,00', '0000,000', 'GH₵6', '2kg', '1234567890123', '1/1234567890123',
    '.0000000000001', '0.000000000001', '9'.repeat(200)]) assert.equal(parseNumber(s), null, String(s))
})

test('local practice recognises exact equivalents without rounding nearby fractions', () => {
  for (const value of ['6.5', '06.500', '13/2', ' 26/4 ']) {
    assert.equal(calculationIndex(value, feedback), 2)
    assert.ok(practiceCorrect(feedback, calculationIndex(value, feedback), feedback))
  }
  assert.equal(calculationIndex('.5', feedback), 1)
  assert.equal(calculationIndex('1,250', { ...feedback, options: ['1250'] }), 0)
  assert.equal(calculationIndex('999999999998/999999999999',
    { ...feedback, options: ['999999999997/999999999998'] }), -1)
  assert.equal(calculationIndex('0.33333333333', { ...feedback, options: ['1/3'] }), -1)
  assert.equal(calculationIndex('9.999', feedback), -1)
})

test('exact decimal scale and reduced fractions are enforced only when requested', () => {
  for (const [format, right, wrong] of [
    ['decimal_1', ['0.5', '.5'], ['.50', '1/2']],
    ['decimal_2', ['0.50', '.50'], ['.5', '1/2', '0.500']],
    ['simplest_fraction', ['1/2', '01/02'], ['.5', '2/4', '50/100']],
  ]) {
    const q = { ...feedback, calculation: { ...calculation, format } }
    for (const s of right) assert.equal(calculationIndex(s, q), 1)
    for (const s of wrong) assert.equal(calculationIndex(s, q), -1)
  }
  assert.ok(matchesFormat(parseNumber('0/1'), 'simplest_fraction'))
  assert.equal(matchesFormat(parseNumber('0/2'), 'simplest_fraction'), false)
  assert.equal(matchesFormat(parseNumber('1'), 'simplest_fraction'), false)
})

test('revision and feedback use authorised metadata, units and hints', () => {
  const result = { feedback: [feedback] }
  const revisionItems = buildRevisionItems(result.feedback)
  assert.equal(revisionItems.length, 1)
  revisionItems[0].calculation = { ...calculation, unit: 'kg' }
  const [item] = eligibleRevisionItems({ result, revisionItems, cfg })
  assert.deepEqual(item.calculation, calculation)
  assert.equal(answerText(item, item), 'GH₵6.50')
  assert.equal(answerText(question, { review_options: feedback.options, correct_index: 2 }), 'GH₵6.50')
  assert.equal(answerText(item, item, 'selected'), 'Different answer')
  assert.equal(withUnit('45', 'minutes'), '45 minutes')
  assert.equal(withUnit('5', ''), '5')
  assert.deepEqual(tutorHints(item), calculation.hints)
  assert.match(tutorReflection(item), /another method/)
  assert.deepEqual(buildRevisionItems([{ ...feedback, calculation: null }]), [])
  assert.deepEqual(eligibleRevisionItems({ result, revisionItems, cfg, fromStorage: true }), [])
})
