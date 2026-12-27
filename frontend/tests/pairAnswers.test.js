import test from 'node:test'
import assert from 'node:assert/strict'
import {
  answerText, connectPair, isInteractive, isPair, practiceCorrect, validPairColumns, validSelection,
} from '../src/interactiveAnswers.js'
import { buildRevisionItems, eligibleRevisionItems, perfectRunProgress } from '../src/quizRules.js'
import { tutorHints } from '../src/learningTutor.js'

const matching = {
  question_id: 1, question_type: 'matching', question: 'Match each number to its double.',
  prompts: ['Two', 'Three', 'Four', 'Five'], options: ['6', '10', '4', '8'],
  correct_indices: [2, 0, 3, 1], selected_indices: [0, 2, 3, 1],
  is_correct: false, matched_count: 2,
}
const diagram = {
  ...matching, question_id: 2, question_type: 'diagram_label', image_url: '/media/shapes.svg',
  question: 'Label each polygon with its number of sides.',
  prompts: ['Square', 'Hexagon', 'Octagon', 'Decagon'],
}

test('pair connections use original indices and allow replacement, undo and correction', () => {
  const initial = [null, null, null, null]
  let links = connectPair(initial, 3, 3)
  links = connectPair(links, 0, 2)
  links = connectPair(links, 2, 3)
  assert.deepEqual(links, [2, null, 3, null])
  links = connectPair(links, 3, 0)
  links = connectPair(links, 3, 1)
  links = connectPair(links, 1, 0)
  assert.deepEqual(links, matching.correct_indices)
  assert.deepEqual(connectPair(links, 2, 3), [2, 0, null, 1])
  assert.deepEqual(initial, [null, null, null, null])
})

function permutations(items) {
  if (!items.length) return [[]]
  return items.flatMap(item => permutations(items.filter(i => i !== item)).map(rest => [item, ...rest]))
}

for (const q of [matching, diagram]) {
  test(q.question_type + ' practice accepts only the exact map across all permutations', () => {
    assert.ok(isPair(q) && isInteractive(q) && validPairColumns(q))
    const choices = permutations([0, 1, 2, 3])
    assert.equal(choices.length, 24)
    assert.ok(choices.every(indices => validSelection(q, indices)))
    assert.deepEqual(choices.filter(indices => practiceCorrect(q, indices, q)), [q.correct_indices])
    for (const invalid of [null, [0, 1], [0, 1, 1, 2], [0, 1, 2, null], [4, 3, 2, 1], [0, 1, 2, '3']]) {
      assert.equal(validSelection(q, invalid), false)
      assert.equal(practiceCorrect(q, invalid, q), false)
    }
  })

  test(q.question_type + ' revision retains the authoritative map, prompts and diagram', () => {
    const result = { feedback: [q] }
    const revisionItems = buildRevisionItems(result.feedback)
    assert.equal(revisionItems.length, 1)
    revisionItems[0] = { ...revisionItems[0], correct_indices: q.selected_indices, prompts: [] }
    const [item] = eligibleRevisionItems({ result, revisionItems })
    assert.deepEqual(item.prompts, q.prompts)
    assert.ok(practiceCorrect(item, q.correct_indices, item))
    assert.equal(item.image_url, q.image_url || null)
    assert.deepEqual(eligibleRevisionItems({ result, revisionItems, fromStorage: true }), [])
    for (const broken of [{ prompts: null }, { prompts: ['a', 'b', 'c', 'A '] }, { options: ['a', 'b', 'c', ' '] }]) {
      assert.deepEqual(buildRevisionItems([{ ...q, ...broken }]), [])
    }
    assert.equal(perfectRunProgress([q], 12).correct, 0)
  })
}

test('tutoring and feedback distinguish text prompts from numbered markers', () => {
  assert.match(tutorHints(matching)[0], /pair/)
  assert.match(tutorHints(diagram)[0], /marker/)
  assert.equal(answerText(matching, matching), 'Two → 4 · Three → 6 · Four → 8 · Five → 10')
  assert.equal(answerText(diagram, diagram, 'selected'), '1 → 6 · 2 → 4 · 3 → 8 · 4 → 10')
})
