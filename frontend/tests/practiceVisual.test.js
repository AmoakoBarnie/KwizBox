import test from 'node:test'
import assert from 'node:assert/strict'
import { practiceVisual } from '../src/practiceVisual.js'

test('show a teaching diagram only when the checked answer and explanation support it', () => {
  const q = { subject: 'General Science', question: 'What makes the ball fall?' }
  const why = 'Gravity pulls objects towards Earth.'
  assert.equal(practiceVisual(q, 'Gravity', why).kind, 'gravity')
  assert.equal(practiceVisual(q, 'Gravity', ''), null)
  assert.equal(practiceVisual(q, 'Gravity', 'An effect on tides'), null)
  assert.equal(practiceVisual({ ...q, image_url: 'diagram.svg' }, 'Gravity', why), null)
  assert.equal(practiceVisual(q, 'Friction', why), null)
  assert.equal(practiceVisual(q, 'Melting', 'Wax has melted.'), null)
  assert.equal(practiceVisual(q, 'Melting', 'Ice turns to water.').to, 'Liquid')
  assert.equal(practiceVisual(q, 'Condensation', 'Water vapour cools.').from, 'Gas')
})

test('fraction pictures use only the checked proper fraction and fit the screen', () => {
  const q = { subject: 'Mathematics' }
  assert.deepEqual(practiceVisual(q, '3 / 8', 'Three eighths'), {
    kind: 'fraction', parts: 3, total: 8, title: 'Equal parts',
  })
  for (const answer of ['0/1', '5/4', '2/0', '2/16', '1/2 + 1/3', '2/3 kg', null]) {
    assert.equal(practiceVisual(q, answer, 'Explanation'), null)
  }
})
