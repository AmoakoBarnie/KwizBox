import test from 'node:test'
import assert from 'node:assert/strict'
import { baseQuestionPoints, questionBadge, questionPoints, resolveCurriculumSelection, roundCapacity } from '../src/quizRules.js'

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
test('valid links survive loading and broader choices include all sub-topics', () => {
  const curriculum = {"Numbers":["Addition","Fractions"],"Geometry":["Angles","Shapes"]}
  for (const [topic, subTopic, expectedTopic, expectedSubTopic] of [
    ['Numbers', 'Fractions', 'Numbers', 'Fractions'],
    ['Numbers', 'invalid', 'Numbers', ''],
    ['Numbers', '', 'Numbers', ''],
    ['Geometry', 'Fractions', 'Geometry', ''],
    ['invalid', 'invalid', '', ''],
    ['', 'Angles', '', ''],
    ['', '', '', ''],
  ]) {
    const selection = resolveCurriculumSelection(curriculum, topic, subTopic)
    assert.equal(selection.topic, expectedTopic)
    assert.equal(selection.subTopic, expectedSubTopic)
  }
  assert.deepEqual(resolveCurriculumSelection({ Numbers: null }, 'Numbers', 'X').subTopics, [])
  assert.deepEqual(resolveCurriculumSelection({}, 'constructor', 'X').subTopics, [])
  assert.deepEqual(resolveCurriculumSelection({}, 'X', 'Y'), { topics: [], topic: '', subTopics: [], subTopic: '' })
})

test('question badge reveals detailed curriculum labels only after feedback', () => {
  const torch = { subject: 'Science', difficulty: 'Easy', topic: 'Electric Circuits', sub_topic: 'Recognising the switch in a torch' }
  assert.equal(questionBadge(torch, false), 'Science · Easy')
  assert.equal(questionBadge(torch, true), 'Science · Easy · Electric Circuits › Recognising the switch in a torch')
  for (const sub_topic of [undefined, 'General', torch.topic]) {
    assert.equal(questionBadge({ ...torch, sub_topic }, true), 'Science · Easy · Electric Circuits')
  }
  assert.equal(questionBadge({ subject: 'Science', difficulty: 'Easy' }, true), 'Science · Easy')
})

test('Daily deep links retain explicit legacy or unavailable scope instead of widening', () => {
  const old = {'THE HUMAN BODY SYSTEM': ['General'], 'The Human Body System': ['Organs']}
  assert.equal(resolveCurriculumSelection(old, 'THE HUMAN BODY SYSTEM', '', true).topic, 'THE HUMAN BODY SYSTEM')
  const missing = resolveCurriculumSelection(old, 'Systems', 'Human Body Systems', true)
  assert.equal(missing.topic, 'Systems')
  assert.equal(missing.subTopic, 'Human Body Systems')
})

test('round capacity distinguishes missing previews from empty and narrow scopes', () => {
  const sizes = { Science: { total: 15, topics: { Energy: { total: 12, sub_topics: { Heat: 11 } } } } }
  assert.equal(roundCapacity(null, 'Science'), null)
  assert.equal(roundCapacity(sizes, 'Science'), 15)
  assert.equal(roundCapacity(sizes, 'Science', 'Energy'), 12)
  assert.equal(roundCapacity(sizes, 'Science', 'Energy', 'Heat'), 11)
  assert.equal(roundCapacity(sizes, 'Science', 'Energy', 'Sound'), 0)
  assert.equal(roundCapacity(sizes, 'History'), 0)
})
