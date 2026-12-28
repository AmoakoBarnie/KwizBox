import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dictationIndex, listeningParams, supportsListening, validAudio, validListeningSet,
} from '../src/listening.js'
import { practiceUrl } from '../src/learning.js'
import { buildRevisionItems, eligibleRevisionItems, perfectRunParams } from '../src/quizRules.js'
import { endNarration, startNarration } from '../src/sound.js'

const cfg = { class_level: 'B5', subject: 'English', listening: true }
const audio = { url: '/listening/u6-01.mp3', category: 'Listening comprehension' }
const spoken = { ...audio, transcript: 'The basket is green.' }
const question = {
  ...cfg, id: -1, audio, question_type: 'listening', question: 'What colour is the basket?',
  options: ['Pink', 'Blue', 'Green', 'Red'],
}
const dictation = {
  ...cfg, id: -2, audio: { url: '/listening/u6-60.mp3', category: 'Dictation' },
  question_type: 'dictation', question: 'Write the sentence.', options: [],
}

test('only BS4–BS6 English Free Play exposes listening, replay preserves assistance', () => {
  for (const class_level of ['B4', 'B5', 'B6']) {
    const active = { ...cfg, class_level, transcript_assist: true, topic: 'Other', attempt_id: 'private' }
    const query = 'class_level=' + class_level + '&subject=English&listening=true'
    assert.ok(supportsListening(active))
    assert.equal(practiceUrl(class_level, { subject: 'English', topic: 'Listening practice' }), '/quiz?' + query)
    assert.equal(practiceUrl(class_level, question), '/quiz?' + query)
    assert.equal(practiceUrl(class_level, dictation), '/quiz?' + query)
    assert.equal(listeningParams(active).toString(), query + '&transcript_assist=true')
    assert.equal(perfectRunParams(active), query + '&transcript_assist=true&perfect_run=true')
  }
  for (const change of [{ class_level: 'B7' }, { subject: 'Science' }, { daily: true }, { offline: true }]) {
    assert.equal(supportsListening({ ...cfg, ...change }), false)
    assert.doesNotMatch(perfectRunParams({ ...cfg, ...change }), /listening/)
  }
})

test('reject media outside the reviewed collection, early transcripts and duplicate clips', () => {
  for (const url of ['https://foo.test/clip.mp3', '//host/u6-01.mp3', '/listening/u6-00.mp3',
    '/listening/u6-61.mp3', '/listening/u6-01.mp3?q', '/listening/../u6-01.mp3']) {
    assert.equal(validAudio({ ...spoken, url }), false)
  }
  assert.ok(validListeningSet([question, dictation], cfg))
  assert.ok(!validListeningSet([], cfg))
  assert.ok(!validListeningSet([question, { ...dictation, audio }], cfg))
  assert.ok(!validListeningSet([question, { ...dictation, id: question.id }], cfg))
  for (const change of [{ audio: spoken }, { audio: null }, { options: [] }, { question_type: 'mcq' },
    { class_level: 'B4' }, { subject: 'Science' }]) {
    assert.ok(!validListeningSet([{ ...question, ...change }], cfg))
  }
  assert.ok(!validListeningSet([{ ...dictation, options: question.options }], cfg))
  const assisted = { ...cfg, transcript_assist: true }
  assert.ok(!validListeningSet([question], assisted))
  assert.ok(!validListeningSet([{ ...dictation, audio: spoken }], assisted))
  assert.ok(validListeningSet([{ ...question, audio: spoken }], assisted))
})

test('unscored spelling retries match case, spaces, apostrophe variants and one final stop', () => {
  const choices = ["Don't wait.", 'I can swim', 'Slowly', 'Tell me, please']
  assert.equal(dictationIndex(' DON’T  wait ? ', choices), 0)
  assert.equal(dictationIndex('I CAN\tswim!', choices), 1)
  assert.equal(dictationIndex('slowly.', choices), 2)
  for (const answer of ['Dont wait', 'Slowly!!', 'tell me please', 'I swim can']) {
    assert.equal(dictationIndex(answer, choices), -1)
  }
})

test('only verified feedback can supply transcripts to revision', () => {
  const feedback = [{ ...question, audio: spoken, question_id: question.id,
    is_correct: false, correct_index: 2, selected_index: 0 }]
  const revisionItems = buildRevisionItems(feedback)
  assert.equal(revisionItems.length, 1)
  const result = { feedback }
  revisionItems[0].audio = { ...spoken, transcript: 'Changed' }
  assert.deepEqual(eligibleRevisionItems({ result, revisionItems })[0].audio, spoken)
  assert.deepEqual(buildRevisionItems([{ ...feedback[0], audio }]), [])
  assert.deepEqual(eligibleRevisionItems({ result, revisionItems, fromStorage: true }), [])
})

test('starting a new clip pauses its predecessor and delayed pause events cannot release it', () => {
  const stopped = []
  const first = { pause() { stopped.push(1) } }
  const next = { pause() { stopped.push(2) } }
  startNarration(first)
  startNarration(first)
  startNarration(next)
  endNarration(first)
  startNarration(first)
  endNarration(first)
  assert.deepEqual(stopped, [1, 2])
})
