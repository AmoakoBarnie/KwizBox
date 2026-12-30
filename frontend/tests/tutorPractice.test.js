import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { tutorCheck } from '../src/learningTutor.js'
import { followUps, practiceItems, retryClue, workedSteps } from '../src/tutorPractice.js'

const focus = { class_level: 'B4', subject: 'Mathematics', topic: 'Number' }
const sample = {
  ...focus, sub_topic: 'Number operations', id: 11, difficulty: 'Medium',
  question: 'What is 6 × 7?', question_type: 'mcq', options: ['13', '42', '49', '36'],
  answer_index: 1, explanation: 'Six sevens make 42.',
}
const [first] = practiceItems([sample], focus)

test('the tutor accepts only scoped, usable practice items', () => {
  const invalid = [
    null, {}, { topic: 'Money' }, { subject: 'Science' }, { class_level: 'B5' },
    { answer_index: -1 }, { answer_index: true }, { answer_index: 4 }, { options: [''] },
    { question_type: 'dictation' }, { question_type: 'matching' }, { question: ' ' },
    { id: null }, { explanation: null },
  ].map(changes => changes && Object.keys(changes).length ? { ...sample, ...changes } : changes)
  assert.deepEqual(practiceItems(null, focus), [])
  assert.deepEqual(practiceItems([...invalid, sample], focus), [first])
  assert.equal(first.correct_index, 1)
  assert.equal(first.explanation, sample.explanation)
})

test('next questions prefer the skill, then adjust difficulty without mutating the notebook', () => {
  const more = (id, difficulty, changes) => ({ question: {
    ...sample, id, difficulty, question: 'Question ' + id, ...changes,
  } })
  const easy = more(12, 'Easy')
  const hard = more(13, 'Hard')
  const pool = Object.freeze([first, more(11, 'Hard'), more(90, 'Hard', { class_level: 'B5' }),
    more(14, 'Hard', { question: '  WHAT is 6  × 7? ' }), more(16, 'Hard', { sub_topic: 'Fractions' }),
    easy, hard, more(17, 'Easy', { question: easy.question.question })])
  assert.deepEqual(followUps(first, pool, true), [easy, hard])
  assert.deepEqual(followUps(first, pool, false), [hard, easy])
  assert.deepEqual(followUps(first, [first], true), [])
})

test('retry clues address the attempted method without naming missing options', () => {
  assert.match(retryClue(sample, 0), /sum/)
  assert.match(retryClue(sample, 3), /6 groups of 7/)
  assert.match(retryClue({ question_type: 'multi_select' }, [1, 3], [2, 1]), /1 of your 2/)
  for (const question_type of ['ordering', 'matching', 'diagram_label']) {
    assert.match(retryClue({ question_type }, [2, 0, 3, 1], [2, 1, 3, 0]), /2 of 4/)
  }
  assert.match(retryClue({ question_type: 'reading' }), /line/)
  assert.match(retryClue({ question_type: 'dictation' }), /slowly/)
  assert.match(retryClue({ question_type: 'calculation' }), /format/)
  assert.match(tutorCheck(sample), /Divide/)
})

test('worked examples require an exact question and a matching reviewed key', () => {
  for (const [question, answer, part] of [
    ['What is 6 × 7?', '42', /35 \+ 7 = 42/],
    ['What is 36 ÷ 4?', '9', /5 \+ 4 = 9/],
    ['If x + 5 = 12, what is x?', '7', /7 \+ 5 = 12/],
    ['What is 75% of 50?', '37.5', /3750 ÷ 100 = 37.5/],
  ]) {
    const q = { ...sample, question, options: [answer, '0'] }
    const steps = workedSteps(q, 0)
    assert.equal(steps.length, 3)
    assert.match(steps[2], part)
    assert.deepEqual(workedSteps(q, 1), [])
    assert.deepEqual(workedSteps({ ...q, question: 'Another problem. ' + question }, 0), [])
  }
  assert.deepEqual(workedSteps({ ...sample, question: 'What is 42 ÷ 0?' }, 1), [])
})

test('reviewed self-checks are short and walkthroughs never validate a distractor', () => {
  const bank = JSON.parse(readFileSync(new URL('../../backend-rust/src/reviewed_questions.json', import.meta.url)))
  let expanded = 0
  for (const q of bank) {
    const check = tutorCheck(q)
    assert.ok(check && check.length <= 110, String(q.id))
    if (q.question_type !== 'mcq') continue
    const options = [q.option_a, q.option_b, q.option_c, q.option_d]
    for (const i of options.keys()) {
      if (!workedSteps({ ...q, options }, i).length) continue
      assert.equal(i, q.answer_index, String(q.id))
      expanded++
    }
  }
  assert.ok(expanded >= 100)
})
