import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isPair } from '../src/interactiveAnswers.js'
import { tutorHints, tutorReflection } from '../src/learningTutor.js'

const normalise = text => text.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim()
const reviewed = name => JSON.parse(readFileSync(
  new URL(`../../backend-rust/src/reviewed_${name}.json`, import.meta.url), 'utf8',
))
const paths = new Map(reviewed('curriculum').flatMap(path => path.ids.map(id => [id, path])))
const specs = new Map(reviewed('calculations').map(({ id, ...spec }) => [id, spec]))
const questions = new Map(reviewed('questions').map(q => [q.id, { ...q, ...paths.get(q.id), calculation: specs.get(q.id) }]))

test('tutor selects strategies for reviewed prompts and their practice classification', () => {
  for (const [id, strategy] of [
    [1, /ones on the right/], [4, /equal groups/], [5, /sharing equally/],
    [36945352, /both sides/], [36945103, /scale/], [36947895, /curves/],
    [36948156, /weather risk/], [36945269, /detail in the text/],
    [36948771, /circuit/], [-1100151, /forward and reverse/],
  ]) {
    assert.match(tutorHints(questions.get(id))[1], strategy, String(id))
  }
  assert.match(tutorHints(questions.get(19))[0], /picture/)
})

test('age bands change the opening prompt and reflection, never the answer', () => {
  const q = questions.get(4)
  const group = ['B4', 'B8', 'S2'].map(class_level => ({ ...q, class_level }))
  assert.equal(new Set(group.map(x => tutorHints(x)[0])).size, 3)
  assert.equal(new Set(group.map(x => tutorHints(x)[1])).size, 1)
  assert.equal(new Set(group.map(tutorReflection)).size, 3)
})

test('unfamiliar terms fall back safely, including ambiguous subject vocabulary', () => {
  assert.match(tutorHints({ subject: 'toString', question: '÷' })[1], /rule one out/)
  assert.match(tutorHints({ subject: 'Science', sub_topic: 'Farming Systems' })[1], /process/)
  assert.match(tutorHints({ subject: 'Economics', question: 'What is the equilibrium?' })[1], /decision/)
})

test('reviewed questions receive two concise prompts independent of options and keys', () => {
  assert.ok(questions.size)
  for (const [id, q] of questions) {
    const { class_level, subject, topic, sub_topic, question, question_type, calculation } = q
    const hints = tutorHints({ class_level, subject, topic, sub_topic, question, question_type, calculation })
    assert.deepEqual(hints, tutorHints(q), String(id))
    assert.equal(new Set(hints).size, 2)
    for (const text of [...hints, tutorReflection(q)]) {
      assert.ok(text.length > 15 && text.length <= 110, String(id))
    }
    // Check every correct option of a set and every step of a sequence.
    const keys = isPair(q) || q.question_type === 'ordering' ? [0, 1, 2, 3]
      : q.question_type === 'multi_select' ? [0, 1, 2, 3].filter(i => q.answer_index & (1 << i))
      : [q.answer_index]
    const answers = keys.map(i => {
      const option = q['option_' + 'abcd'[i]]
      return normalise(isPair(q) ? JSON.parse(option)[1] : option)
    })
    for (const text of hints) {
      // Check whole words to avoid false positives from digits or substrings.
      for (const answer of answers) {
        if (answer.length >= 4) assert.ok(!` ${normalise(text)} `.includes(` ${answer} `), String(id))
      }
      assert.notEqual(text, q.explanation, String(id))
    }
  }
})
