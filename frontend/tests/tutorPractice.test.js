import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { tutorCheck } from '../src/learningTutor.js'
import { followUps, lessonOptions, practiceItems, retryClue, workedSteps } from '../src/tutorPractice.js'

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
  const equation = { ...sample, question: 'Solve for x: 2x + 5 = 35.', options: ['x = 20', 'x = 15'] }
  assert.match(retryClue(equation, 0, undefined, 1), /10 above 35/)
  assert.equal(retryClue(equation, 1, undefined, 0), null)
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
    ['Solve for x: 2x + 5 = 35.', 'x = 15', /2 × \(15\) \+ 5 = 35/],
    ['Solve: 5x - 3 = 17.', '4', /5 × \(4\) - 3 = 17/],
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

test('tutor lengths are bounded and notebook retries stay local and focused', () => {
  for (const count of [3, 6, 12]) {
    const options = { count, allTopics: true }
    assert.deepEqual(lessonOptions({ options }), options)
    assert.deepEqual(lessonOptions({ options, mistake: first }), { count: 3, allTopics: false })
  }
  for (const count of [null, -1, 0, 36, '12']) {
    assert.deepEqual(lessonOptions({ options: { count, allTopics: 'false' } }), { count: 3, allTopics: false })
  }
})

test('long tutor sessions keep unique prompts and never mix classes or subjects', () => {
  const options = { count: 12, allTopics: true }
  const varied = Array.from({ length: 15 }, (_, i) => ({
    ...sample, id: 100 + i, topic: 'Geometry', question: 'Find the angle ' + i,
  }))
  const invalid = [{ subject: 'Computing' }, { class_level: 'B9' }, { topic: '' }, { topic: null }]
    .map((change, i) => ({ ...sample, ...change, id: i, question: 'Wrong scope ' + i }))
  const pool = practiceItems([...invalid, ...varied], focus, options)
  assert.equal(pool.length, 15)
  assert.deepEqual(practiceItems(varied, focus), [])
  assert.deepEqual(followUps(first, pool, false), [])
  const duplicate = [{ question: { ...sample, id: 99 } }, { question: { ...sample, question: 'Repeated ID' } }]
  const ranked = followUps(first, [...duplicate, ...pool], false, options)
  assert.equal(ranked.length, 11)
  assert.ok(ranked.every(item => item.question.id >= 100))
  assert.equal(followUps(first, pool, false, { ...options, count: 6 }).length, 5)
})

test('all 36 new JHS rounds work end to end through the tutor selection functions', () => {
  const options = { count: 12, allTopics: true }
  const bank = JSON.parse(readFileSync(new URL('../../backend-rust/src/reviewed_questions.json', import.meta.url)))
  const fresh = bank.filter(q => q.authored_batch === '2026-12-30-jhs-432').map(q => ({
    ...q, options: [q.option_a, q.option_b, q.option_c, q.option_d],
  }))
  const sets = Object.groupBy(fresh, q => q.class_level + '/' + q.subject)
  assert.equal(Object.keys(sets).length, 36)
  for (const pack of Object.values(sets)) {
    let [current, ...rest] = practiceItems(pack, pack[0], options)
    const seen = new Set()
    while (current) {
      assert.ok(!seen.has(current.question.id))
      seen.add(current.question.id)
      const ranked = followUps(current, rest, seen.size % 2 === 0, options)
      current = ranked.shift()
      rest = ranked
    }
    assert.equal(seen.size, 12)
  }
})
