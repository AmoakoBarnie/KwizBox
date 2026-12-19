import test from 'node:test'
import assert from 'node:assert/strict'
import { baseQuestionPoints, questionBadge, questionPoints, resolveCurriculumSelection } from '../src/quizRules.js'

test('quiz badges withhold answer clues until feedback, including on incorrect answers', () => {
  const q = { subject: 'Science', difficulty: 'Easy', topic: 'Water cycle', sub_topic: 'Evaporation of water' }
  assert.equal(questionBadge(q, null), 'Science · Easy')
  for (const is_correct of [true, false]) {
    assert.equal(questionBadge(q, { is_correct }), 'Science · Easy · Water cycle › Evaporation of water')
  }
  for (const sub_topic of [null, 'General', q.topic]) {
    assert.equal(questionBadge({ ...q, sub_topic }, { is_correct: true }), 'Science · Easy · Water cycle')
  }
})

const vectors = [
  [
    "Easy",
    null,
    1,
    10
  ],
  [
    "Easy",
    5,
    1,
    15
  ],
  [
    "Medium",
    5,
    1,
    20
  ],
  [
    "Hard",
    5,
    1,
    30
  ],
  [
    "Easy",
    5,
    2,
    16
  ],
  [
    "Easy",
    5,
    3,
    19
  ],
  [
    "Easy",
    5,
    4,
    22
  ],
  [
    "Easy",
    5,
    5,
    30
  ],
  [
    "Easy",
    5,
    50,
    30
  ],
  [
    "Hard",
    36,
    2,
    28
  ],
  [
    "Medium",
    60,
    5,
    30
  ],
  [
    "Easy",
    24,
    1,
    12
  ],
  [
    "Easy",
    0,
    1,
    10
  ],
  [
    "Hard",
    12,
    4,
    45
  ]
]
test('quiz presentation and offline scoring match Rust rounding and streak vectors', () => {
  for (const [difficulty, seconds, streak, expected] of vectors) {
    assert.equal(questionPoints(difficulty, seconds, streak), expected, JSON.stringify([difficulty, seconds, streak]))
  }
})
test('challenge points exclude speed and streak bonuses', () => {
  assert.deepEqual(['Easy', 'Medium', 'Hard'].map(baseQuestionPoints), [10, 15, 25])
})
test('valid deep-link selections survive curriculum load, invalid ones fall back', () => {
  const curriculum = {"Numbers":["Addition","Fractions"],"Geometry":["Angles","Shapes"]}
  for (const [topic, subTopic, expectedTopic, expectedSubTopic] of [["Numbers","Fractions","Numbers","Fractions"],["Numbers","invalid","Numbers","Addition"],["invalid","invalid","Geometry","Angles"],["","","Geometry","Angles"]]) {
    const selection = resolveCurriculumSelection(curriculum, topic, subTopic)
    assert.equal(selection.topic, expectedTopic)
    assert.equal(selection.subTopic, expectedSubTopic)
  }
  assert.deepEqual(resolveCurriculumSelection({}, 'X', 'Y'), { topics: [], topic: '', subTopics: [], subTopic: '' })
})
