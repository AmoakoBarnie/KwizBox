import { isCalculation, withUnit } from './calculations.js'

// The server grades scored rounds. These helpers work with original option
// indices from a pack and the arrays returned after answering.
export function isPair(question) {
  return question.question_type === 'matching' || question.question_type === 'diagram_label'
}

export function validPairColumns(question) {
  return [question.prompts, question.options].every(column =>
    Array.isArray(column) && column.length === 4 &&
    column.every(text => typeof text === 'string' && text.trim()) &&
    new Set(column.map(text => text.trim().toLowerCase())).size === 4)
}

// Map original prompt indices to original choices. Reassigning a choice
// disconnects the old match, so a learner decides how to fill that gap.
export function connectPair(links, prompt, choice) {
  return links.map((value, i) => {
    if (i === prompt) return value === choice ? null : choice
    return value === choice ? null : value
  })
}

export function isInteractive(question) {
  return isPair(question) || question.question_type === 'multi_select' || question.question_type === 'ordering'
}

export function validSelection(question, indices) {
  if (!Array.isArray(indices) || question.options.length !== 4 ||
      indices.some(i => !Number.isInteger(i) || i < 0 || i >= 4) ||
      new Set(indices).size !== indices.length) return false
  if (isPair(question) || question.question_type === 'ordering') return indices.length === 4
  return question.question_type === 'multi_select' && [2, 3].includes(indices.length)
    && (question.required_count == null || indices.length === question.required_count)
}

// Only local, unscored recall and revision use this comparison.
export function practiceCorrect(question, choice, feedback) {
  if (!isInteractive(question)) return choice === feedback.correct_index
  const expected = feedback.correct_indices
  return validSelection(question, choice) && validSelection(question, expected)
    && choice.length === expected.length && choice.every((i, pos) =>
      question.question_type === 'multi_select' ? expected.includes(i) : i === expected[pos])
}

export function answerText(question, feedback, kind = 'correct') {
  const options = feedback.review_options || question.options
  if (isCalculation(question)) {
    const value = options[feedback[kind + '_index']]
    return value == null ? 'Different answer' : withUnit(value, question.calculation?.unit)
  }
  if (!isInteractive(question)) return options[feedback[kind + '_index']] ?? 'Different answer'
  const indices = feedback[kind + '_indices']
  if (!validSelection(question, indices)) return 'Answer unavailable'
  if (isPair(question)) {
    if (!validPairColumns(question)) return 'Answer unavailable'
    return indices.map((choice, i) => {
      const label = question.question_type === 'diagram_label' ? i + 1 : question.prompts[i]
      return label + ' → ' + options[choice]
    }).join(' · ')
  }
  return indices.map(i => options[i]).join(question.question_type === 'ordering' ? ' → ' : ' · ')
}

export function shuffledIndices(options) {
  const order = options.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export function moveOption(order, from, to) {
  if (to < 0 || to >= order.length || from === to) return order
  const result = [...order]
  result.splice(to, 0, ...result.splice(from, 1))
  return result
}
