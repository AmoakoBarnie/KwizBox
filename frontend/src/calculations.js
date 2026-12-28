// The server grades attempts. These helpers validate numeric syntax before a
// check and compare already-revealed answers in unscored practice only.
export function supportsCalculations({ class_level, subject, daily, offline }) {
  return !daily && !offline && subject === 'Mathematics' && ['B4', 'B5', 'B6'].includes(class_level)
}

export function calculationParams({ class_level, subject }) {
  return new URLSearchParams({ class_level, subject, calculations: 'true' })
}

export function isCalculation(q) {
  return q?.question_type === 'calculation'
}

export const formatInstructions = {
  number: 'Use a whole number, decimal or fraction.',
  decimal_1: 'Use exactly one decimal place.',
  decimal_2: 'Use exactly two decimal places.',
  simplest_fraction: 'Give a fraction in simplest form using /.',
}

export function validCalculation(spec) {
  return typeof spec?.unit === 'string' && Object.hasOwn(formatInstructions, spec.format)
    && Array.isArray(spec.hints) && spec.hints.length === 2
    && spec.hints.every(hint => typeof hint === 'string' && hint.trim())
}

export function validCalculationSet(questions, classLevel) {
  return Array.isArray(questions) && questions.length > 0
    && new Set(questions.map(q => q?.id)).size === questions.length
    && questions.every(q => isCalculation(q) && Number.isInteger(q.id)
      && q.subject === 'Mathematics' && q.class_level === classLevel
      && validCalculation(q.calculation) && Array.isArray(q.options) && q.options.length === 0)
}

export function withUnit(value, unit) {
  if (!unit) return value
  return unit === 'GH₵' ? unit + value : value + ' ' + unit
}

// Avoid floating point rounding, even for long decimals and products of
// 12-digit numerators and denominators. Retain the typed decimal scale.
export function parseNumber(text) {
  if (typeof text !== 'string') return null
  const s = text.trim()
  if (!s || s.length > 32) return null
  const fraction = /^(\d{1,12})\/(\d{1,12})$/.exec(s)
  if (fraction) {
    const denominator = BigInt(fraction[2])
    if (!denominator) return null
    return { numerator: BigInt(fraction[1]), denominator, fraction: true }
  }
  if (!/^(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)$/.test(s)) return null
  const [whole, decimal = ''] = s.replaceAll(',', '').split('.')
  if (whole.length + decimal.length > 12) return null
  return {
    numerator: BigInt(whole + decimal),
    denominator: BigInt('1' + '0'.repeat(decimal.length)),
    places: decimal.length,
  }
}

export function matchesFormat(parsed, format) {
  if (!parsed) return false
  if (format === 'number') return true
  if (format === 'decimal_1' || format === 'decimal_2') return parsed.places === Number(format.at(-1))
  if (format !== 'simplest_fraction' || !parsed.fraction) return false
  let a = parsed.numerator
  let b = parsed.denominator
  while (b) [a, b] = [b, a % b]
  return a === BigInt(1)
}

export function calculationIndex(text, question) {
  const value = parseNumber(text)
  if (!matchesFormat(value, question.calculation?.format)) return -1
  return question.options.findIndex(option => {
    const expected = parseNumber(option)
    return expected && value.numerator * expected.denominator === expected.numerator * value.denominator
  })
}
