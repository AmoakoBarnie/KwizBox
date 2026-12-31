// A short lesson stays in memory. Only the practice pack supplies new items.
// Keep notebook feedback intact, including media evidence and multi-part keys.
import { substitutionHint } from './practiceVisual.js'
import { linearEquation, splitGroups } from './mathsTutor.js'
import { isPair } from './interactiveAnswers.js'

export const lessonSizes = [3, 6, 12]
export const defaultLesson = { count: 3, allTopics: false }

// Never broaden scope when a topic is missing or when revisiting a mistake.
export function lessonOptions(study) {
  if (study.mistake) return defaultLesson
  const { count, allTopics } = study.options ?? defaultLesson
  return {
    count: lessonSizes.includes(count) ? count : defaultLesson.count,
    allTopics: allTopics === true,
  }
}

const classic = new Set(['mcq', 'true_false', 'image_mcq', 'blank_choice', 'picture_id', 'fill_blank'])
const difficulty = ['Easy', 'Medium', 'Hard']

function inScope(q, focus, allTopics) {
  return q?.class_level === focus.class_level && q.subject === focus.subject && q.subject !== 'Mixed' &&
    typeof q.topic === 'string' && q.topic.trim() && (allTopics || q.topic === focus.topic)
}

export function practiceItems(pack, focus, { allTopics } = defaultLesson) {
  if (!Array.isArray(pack)) return []
  return pack.filter(q => q && inScope(q, focus, allTopics) && Number.isInteger(q.id) &&
    classic.has(q.question_type) && typeof q.question === 'string' && q.question.trim() &&
    Array.isArray(q.options) && q.options.length >= 2 &&
    q.options.every(value => typeof value === 'string' && value.trim()) &&
    Number.isInteger(q.answer_index) && q.answer_index >= 0 && q.answer_index < q.options.length &&
    typeof q.explanation === 'string').map(question => ({
    question, correct_index: question.answer_index, explanation: question.explanation,
  }))
}

// Prefer another example of this skill. After a hint or a miss, favour a
// gentler example. After an independent answer, invite a small stretch.
export function followUps(current, items, supported, { count, allTopics } = defaultLesson) {
  const focus = current.question
  const seenIds = new Set([focus.id])
  const stem = q => q.question.trim().toLowerCase().replace(/\s+/g, ' ')
  const seenStems = new Set([stem(focus)])
  const level = difficulty.indexOf(focus.difficulty)
  const target = Math.max(0, Math.min(2, level + (supported ? -1 : 1)))
  function priority({ question: q }) {
    const related = q.topic === focus.topic && focus.sub_topic && q.sub_topic === focus.sub_topic ? 4 : 0
    const rank = difficulty.indexOf(q.difficulty)
    return related + (rank < 0 || level < 0 ? 0 : 3 - Math.abs(rank - target))
  }
  return items.filter(({ question: q }) => {
    if (!inScope(q, focus, allTopics) || seenIds.has(q.id) || seenStems.has(stem(q))) return false
    seenIds.add(q.id)
    seenStems.add(stem(q))
    return true
  }).sort((a, b) => priority(b) - priority(a)).slice(0, count - 1)
}

// Describe the submitted attempt without displaying the missing choices,
// the key, a passage's evidence or an audio transcript.
export function retryClue(q, choice, expected, correctIndex) {
  if (Array.isArray(choice) && Array.isArray(expected)) {
    const selected = q.question_type === 'multi_select'
    const count = choice.filter((i, pos) => selected ? expected.includes(i) : expected[pos] === i).length
    if (selected) return `${count} of your ${choice.length} choices fit. Read each one as a separate yes or no question.`
    if (isPair(q)) return `${count} of 4 pairs match. Keep the links you trust and recheck the others.`
    return `${count} of 4 positions are right. Check which item has to come before the next.`
  }
  if (q.question_type === 'reading') return 'Find the line that supports your choice. Does it say exactly the same thing?'
  if (q.question_type === 'dictation') return 'Play the clip slowly. Compare one word at a time with what you typed.'
  if (q.question_type === 'listening') return 'Replay the clip. Listen for a detail that would rule out your first choice.'
  if (q.question_type === 'calculation') return 'Keep your working. Check the units and the answer format before changing your numbers.'
  if (q.question_type === 'fill_blank') return 'Put your answer back in the gap. Read the whole line to see if it works.'
  if (q.image_url) return 'Look back at the picture. Which detail would have to change for your first choice to fit?'
  if (q.subject === 'Mathematics') {
    const check = substitutionHint(q, choice, { is_correct: false, correct_index: correctIndex })
    if (check) return check
    const product = /(?:^|\s)(\d{1,3})\s*×\s*(\d{1,3})\s*\?$/u.exec(q.question)
    if (product) {
      const [, groups, size] = product
      const chosen = Number(q.options[choice])
      if (chosen === Number(groups) + Number(size)) return 'That is the sum. For multiplication, use equal groups instead.'
      return `Draw ${groups} groups of ${size}. Count one group at a time to check the total.`
    }
    if (/value of the digit/i.test(q.question)) return 'Write each digit in its own box. Label the boxes from the right, starting with ones.'
  }
  return null
}

// Only expand self-contained arithmetic stems. Never evaluate arbitrary
// question text, infer units or override the reviewed answer or explanation.
export function workedSteps(q, correctIndex) {
  if (q.subject !== 'Mathematics' || q.question_type !== 'mcq') return []
  const key = q.options[correctIndex]
  const equation = linearEquation(q.question)
  if (equation) {
    const { term, factor, amount, sign, total, undo, expression, result } = equation
    const answer = /^(?:x = )?(-?\d{1,5})$/.exec(key)?.[1]
    if (answer == null || factor * Number(answer) !== result) return []
    const substitute = factor > 1 ? `${factor} × (${answer})` : answer
    return [
      `${undo} both sides to leave ${term} on its own.`,
      factor > 1 ? `${term} = ${expression} = ${result}. Divide both sides by ${factor} to get x = ${answer}.`
        : `x = ${expression} = ${answer}.`,
      `Check by putting ${answer} back. ${substitute} ${sign} ${amount} = ${total}.`,
    ]
  }
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(key)) return []
  const value = Number(key.replaceAll(',', ''))
  const product = /^What is (?:the correct answer\? What is )?(\d{1,3}) × (\d{1,3})\?$/i.exec(q.question)
  if (product) {
    const [, a, b] = product.map(Number)
    if (a < 2 || b < 1 || a * b !== value) return []
    const split = splitGroups(a)
    const rest = a - split
    return [
      `Split the ${a} groups into ${split} and ${rest}.`,
      `Work out each part. ${split} × ${b} = ${split * b} and ${rest} × ${b} = ${rest * b}.`,
      `Add the parts. ${split * b} + ${rest * b} = ${value}.`,
    ]
  }
  const division = /^What is (\d{1,4}) ÷ (\d{1,3})\?$/i.exec(q.question)
  if (division) {
    const [, total, size] = division.map(Number)
    if (!size || total / size !== value || !Number.isInteger(value) || value < 2) return []
    const first = value > 10 ? 10 : value > 5 ? 5 : 1
    return [
      `Make groups of ${size}. Start with ${first} × ${size} = ${first * size}.`,
      `That leaves ${total} − ${first * size} = ${total - first * size}. This makes ${value - first} more ${value - first === 1 ? 'group' : 'groups'}.`,
      `Count the groups. ${first} + ${value - first} = ${value}.`,
    ]
  }
  const percent = /^What is (\d{1,3})% of (\d{1,4})\?$/i.exec(q.question)
  if (percent) {
    const [, rate, whole] = percent.map(Number)
    if (!whole || rate * whole / 100 !== value) return []
    return [
      `Write ${rate}% as ${rate}/100.`,
      `Multiply ${whole} by ${rate} to get ${whole * rate}.`,
      `Divide by 100. ${whole * rate} ÷ 100 = ${value}.`,
    ]
  }
  return []
}
