import test from 'node:test'
import assert from 'node:assert/strict'
import {
  answerClock, evidenceParts, readingParams, supportsReading, validReadingSet,
} from '../src/reading.js'
import { buildRevisionItems, eligibleRevisionItems, perfectRunParams } from '../src/quizRules.js'
import { practiceUrl } from '../src/learning.js'
import { tutorHints, tutorReflection } from '../src/learningTutor.js'

const cfg = { class_level: 'B4', subject: 'English', reading_passages: true }
const passage = { id: 'test', title: 'The Key', text: 'Yaw sat down.\nHe checked his bag.\nThere was no key.', position: 2 }
const question = {
  ...cfg, question_id: 100, question_type: 'reading', passage,
  question: 'Where did Yaw look?', options: ['His cap', 'His shoe', 'His bag', 'His desk'],
  correct_index: 2, selected_index: 0, is_correct: false, evidence: 'He checked his bag.',
}

test('reading is an explicit Free Play selection for BS4–BS6 and JHS 1–3 English', () => {
  for (const class_level of ['B4', 'B5', 'B6', 'B7', 'B8', 'B9']) {
    const active = { ...cfg, class_level }
    assert.ok(supportsReading(active))
    const query = 'class_level=' + class_level + '&subject=English&reading_passages=true'
    assert.equal(practiceUrl(class_level, question), '/quiz?' + query)
    assert.equal(perfectRunParams(active), query + '&perfect_run=true')
    for (const override of [{ subject: 'Science' }, { offline: true }, { daily: true }]) {
      assert.equal(supportsReading({ ...active, ...override }), false)
      assert.doesNotMatch(perfectRunParams({ ...active, ...override }), /reading_passages/)
    }
  }
  for (const override of [{ class_level: 'B3' }, { class_level: 'S1' }]) {
    assert.equal(supportsReading({ ...cfg, ...override }), false)
    assert.doesNotMatch(perfectRunParams({ ...cfg, ...override }), /reading_passages/)
  }
  const params = 'class_level=B4&subject=English&reading_passages=true'
  const selection = { ...cfg, topic: 'Reading', sub_topic: 'Comprehension', attempt_id: 'private' }
  assert.equal(readingParams(selection).toString(), params)
  assert.equal(perfectRunParams(selection), params + '&perfect_run=true')
  assert.equal(practiceUrl('B4', { ...question, topic: 'Reading' }), '/quiz?' + params)
})

test('reading sets contain whole distinct passages with all three positions in order', () => {
  const group = [1, 2, 3].map(position => ({ ...question, passage: { ...passage, position } }))
  const second = group.map(q => ({ ...q, passage: { ...q.passage, id: 'second' } }))
  assert.ok(validReadingSet([...group, ...second]))
  for (const bad of [[], null, group.slice(1), group.toReversed(), [...group, ...group],
    [group[0], second[1], group[2]], [group[0], null, group[2]],
    group.map(q => ({ ...q, question_type: 'mcq' })), group.map(q => ({ ...q, passage: null }))]) {
    assert.equal(validReadingSet(bad), false)
  }
})

test('reading pauses the speed clock without restarting the bonus or rounding away elapsed time', () => {
  const clock = answerClock(0, true)
  assert.equal(clock.seconds(20_000), 0)
  clock.setPaused(false, 22_000)
  assert.equal(clock.seconds(22_750), 0.75)
  clock.setPaused(true, 22_750)
  assert.equal(clock.seconds(30_000), 0.75)
  clock.setPaused(false, 45_000)
  assert.equal(clock.seconds(45_500), 1.25)
  assert.equal(answerClock(300).seconds(12_300), 12)
})

test('revision uses only the graded source passage and evidence, and hints do not quote the key', () => {
  const feedback = [question]
  const [revision] = buildRevisionItems(feedback)
  const [item] = eligibleRevisionItems({
    result: { feedback }, revisionItems: [{ ...revision, passage: null, evidence: 'tampered' }],
  })
  assert.deepEqual(item.passage, passage)
  assert.equal(item.evidence, question.evidence)
  assert.deepEqual(evidenceParts(passage.text, item.evidence),
    ['Yaw sat down.\n', 'He checked his bag.', '\nThere was no key.'])
  for (const invalid of [undefined, '', ' ', 'unrelated']) assert.equal(evidenceParts(passage.text, invalid), null)
  assert.deepEqual(buildRevisionItems([{ ...question, passage: null }]), [])
  assert.ok(tutorHints(question).every(hint => !hint.includes(question.evidence)))
  assert.match(tutorReflection(question), /highlighted/)
})
