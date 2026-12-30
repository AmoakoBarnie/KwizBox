// An illustration supplements a checked explanation. The topic label alone
// cannot tell us what was asked, and may describe an incorrect distractor.
export function practiceVisual(question, answer, explanation) {
  if (!explanation || question.image_url || typeof answer !== 'string') return null
  const term = answer.trim()
  if (question.subject === 'Mathematics') {
    const match = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(term)
    if (!match) return null
    const parts = Number(match[1]), total = Number(match[2])
    if (parts < 1 || parts >= total || total > 12) return null
    return { kind: 'fraction', parts, total, title: 'Equal parts' }
  }
  if (!['Physics', 'Science', 'General Science', 'Geography'].includes(question.subject)) return null
  if (/^gravity(?: pulls .*)?[.]?$/i.test(term) && /\bgravity pulls\b/i.test(explanation)
      && /\b(earth|down|falls?)\b/i.test(explanation)) {
    return { kind: 'gravity', title: 'Why it falls' }
  }
  if (!/\b(water|ice)\b/i.test(question.question + ' ' + explanation)) return null
  switch (term.toLowerCase()) {
    case 'evaporation': return { kind: 'water', from: 'Liquid', to: 'Gas', title: 'Evaporation' }
    case 'condensation': return { kind: 'water', from: 'Gas', to: 'Liquid', title: 'Condensation' }
    case 'melting': return { kind: 'water', from: 'Solid', to: 'Liquid', title: 'Melting' }
    case 'freezing': return { kind: 'water', from: 'Liquid', to: 'Solid', title: 'Freezing' }
    default: return null
  }
}

// Substitute a selected integer only after feedback confirms the exact form
// and key. A different equation or an old incompatible pack gets no hint.
export function substitutionHint(question, choice, feedback) {
  if (question.subject !== 'Mathematics' || feedback?.is_correct !== false ||
      !Number.isInteger(choice) || !Number.isInteger(feedback.correct_index)) return null
  const equation = /^Solve for x: 2x \+ (\d{1,5}) = (\d{1,5})\.$/.exec(question.question)
  const read = index => /^x = (-?\d{1,5})$/.exec(question.options?.[index])?.[1]
  const chosen = read(choice)
  const correct = read(feedback.correct_index)
  if (!equation || chosen == null || correct == null) return null
  const add = Number(equation[1]), target = Number(equation[2])
  const result = 2 * Number(chosen) + add
  if (2 * Number(correct) + add !== target || result === target) return null
  return `Try your value. 2 × (${chosen}) + ${add} = ${result}. That is ${Math.abs(result - target)} ${result < target ? 'below' : 'above'} ${target}.`
}
