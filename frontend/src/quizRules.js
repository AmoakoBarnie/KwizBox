import { subjectLabel } from './subjects.js'
import { isListening, listeningParams, supportsListening, validAudio } from './listening.js'
import { calculationParams, isCalculation, supportsCalculations, validCalculation } from './calculations.js'
import { isReading, readingParams, supportsReading, validPassage } from './reading.js'
import { isInteractive, isPair, validPairColumns, validSelection } from './interactiveAnswers.js'

// Shared presentation/practice rules. Rust scoring remains authoritative.
// Keep the vectors in tests/quizRules.test.js in sync with backend-rust/src/scoring.rs.
function roundHalfEven(value) {
  const floor = Math.floor(value)
  const fraction = value - floor
  if (fraction > 0.5) return floor + 1
  if (fraction < 0.5) return floor
  return floor % 2 === 0 ? floor : floor + 1
}

export function baseQuestionPoints(difficulty) {
  return difficulty === 'Easy' ? 10 : difficulty === 'Medium' ? 15 : difficulty === 'Hard' ? 25 : 0
}

export function streakMultiplier(streak) {
  return streak >= 5 ? 2 : ({ 2: 1.1, 3: 1.25, 4: 1.5 }[streak] || 1)
}

export function questionPoints(difficulty, secondsTaken, streak) {
  const bonus = secondsTaken > 0
    ? roundHalfEven(5 * Math.max(0, Math.min(1, (36 - secondsTaken) / 24)))
    : 0
  return roundHalfEven((baseQuestionPoints(difficulty) + bonus) * streakMultiplier(streak))
}

// Detailed curriculum labels can name the answer. Reveal them with feedback.
export function questionBadge({ class_level, subject, difficulty, topic, sub_topic }, answered) {
  const basic = [subjectLabel(subject, class_level), difficulty].filter(Boolean).join(' · ')
  if (!answered) return basic
  const detail = sub_topic && sub_topic !== 'General' && sub_topic !== topic
  return basic + (topic ? ` · ${topic}` : '') + (detail ? ` › ${sub_topic}` : '')
}

export function resolveCurriculumSelection(byTopic, requestedTopic, requestedSubTopic, preserveExplicit = false) {
  const topics = Object.keys(byTopic).sort()
  // A subject or topic selection should include every available child by default.
  const topic = (preserveExplicit || topics.includes(requestedTopic)) ? requestedTopic : ''
  const subTopics = topic && Array.isArray(byTopic[topic]) ? byTopic[topic].slice().sort() : []
  const subTopic = (preserveExplicit || subTopics.includes(requestedSubTopic)) ? requestedSubTopic : ''
  return { topics, topic, subTopics, subTopic }
}

// The grading rule stays fixed even if the available pool shrinks.
export const PERFECT_RUN_TARGET = 12

// A missing preview from an older release is different from an empty pool.
export function roundCapacity(sizes, subject, topic, subTopic) {
  if (!sizes) return null
  const pool = sizes[subject]
  if (!topic) return pool?.total ?? 0
  const scope = pool?.topics?.[topic]
  return (subTopic ? scope?.sub_topics?.[subTopic] : scope?.total) ?? 0
}

// Only replay the selection. Attempt IDs, answers and other modes stay out.
export function perfectRunParams(cfg) {
  const reading = cfg.reading_passages && supportsReading(cfg)
  const calculations = cfg.calculations && supportsCalculations(cfg)
  const listening = cfg.listening && supportsListening(cfg)
  const params = listening ? listeningParams(cfg) : reading ? readingParams(cfg) : calculations ? calculationParams(cfg) : new URLSearchParams()
  if (!reading && !calculations && !listening) {
    for (const field of ['class_level', 'subject', 'topic', 'sub_topic']) {
      if (cfg[field]) params.set(field, cfg[field])
    }
  }
  params.set('perfect_run', 'true')
  return params.toString()
}

function revisionFormat(entry) {
  if (isListening(entry)) return { question_type: entry.question_type, audio: entry.audio }
  if (isCalculation(entry)) return {
    question_type: 'calculation', calculation: entry.calculation,
  }
  if (isReading(entry)) return {
    question_type: 'reading', passage: entry.passage, evidence: entry.evidence,
  }
  if (isInteractive(entry)) return {
    question_type: entry.question_type,
    correct_indices: entry.correct_indices,
    selected_indices: entry.selected_indices,
    ...(isPair(entry) && { prompts: entry.prompts }),
  }
  return entry.question_type === 'fill_blank' ? { question_type: 'fill_blank' } : {}
}

function hasUsableRevisionContent(item) {
  return Boolean(
    item
    && item.question_id != null
    && typeof item.question === 'string'
    && item.question.trim()
    && Array.isArray(item.options)
    && item.options.length > 0
    && (!isListening(item) || validAudio(item.audio))
    && (!isCalculation(item) || validCalculation(item.calculation))
    && (!isReading(item) || validPassage(item.passage))
    && (!isPair(item) || validPairColumns(item))
    && (isInteractive(item) ? validSelection(item, item.correct_indices)
      : Number.isInteger(item.correct_index) && item.correct_index >= 0 && item.correct_index < item.options.length),
  )
}

/**
 * Count original graded answers once for the Perfect Run banner. Inline
 * recall retries are deliberately not passed in by Quiz.jsx, so they can
 * never turn an 11/12 first attempt into 12/12. Duplicate outcome records
 * for the same question are also collapsed defensively.
 */
export function perfectRunProgress(outcomes, totalQuestions) {
  const byId = new Map()
  for (const outcome of outcomes || []) {
    if (!outcome || outcome.question_id == null) continue
    const key = String(outcome.question_id)
    if (!byId.has(key)) byId.set(key, outcome)
  }

  const values = [...byId.values()]
  const total = Math.max(0, Number(totalQuestions) || 0)
  const correct = values.filter((outcome) => outcome.is_correct === true).length
  const incorrect = values.filter((outcome) => outcome.is_correct === false).length
  const remaining = Math.max(total - values.length, 0)

  return {
    target: PERFECT_RUN_TARGET,
    totalQuestions: total,
    answered: values.length,
    correct,
    incorrect,
    remaining,
    complete: correct >= PERFECT_RUN_TARGET,
    stillPossible: total >= PERFECT_RUN_TARGET && correct + remaining >= PERFECT_RUN_TARGET,
    percent: Math.min(100, (correct / PERFECT_RUN_TARGET) * 100),
  }
}

/**
 * Build current-session revision items from the incorrect entries in a
 * completed round's server feedback. Older formats use the issued pack's
 * media reference when the feedback does not contain one.
 */
export function buildRevisionItems(feedback, mediaByQuestionId = {}) {
  const seen = new Set()
  const items = []
  for (const entry of feedback || []) {
    if (!entry || entry.is_correct !== false || entry.question_id == null) continue
    const key = String(entry.question_id)
    if (seen.has(key)) continue
    seen.add(key)
    const item = {
      question_id: entry.question_id,
      ...revisionFormat(entry),
      question: entry.question,
      options: Array.isArray(entry.options) ? [...entry.options] : [],
      correct_index: entry.correct_index,
      selected_index: entry.selected_index,
      explanation: entry.explanation || '',
      image_url: entry.image_url || mediaByQuestionId?.[entry.question_id] || null,
    }
    if (hasUsableRevisionContent(item)) items.push(item)
  }
  return items
}

/**
 * Revision is intentionally narrower than the summary review: only a
 * completed, current-session Free Play round passed through navigation
 * state may supply items. Stored/refresh results, offline rounds, daily
 * rounds, duels and unofficial results never expose the button.
 */
export function eligibleRevisionItems({ result, cfg, revisionItems, fromStorage = false } = {}) {
  if (
    !result
    || fromStorage
    || result.offline
    || result.unofficial
    || result.challenge?.code
    || cfg?.daily
    || cfg?.offline
  ) return []

  const mistakesById = new Map()
  for (const entry of result.feedback || []) {
    if (!entry || entry.is_correct !== false || entry.question_id == null) continue
    const key = String(entry.question_id)
    if (!mistakesById.has(key)) mistakesById.set(key, entry)
  }
  if (!mistakesById.size) return []

  const items = []
  const seen = new Set()
  for (const supplied of revisionItems || []) {
    if (!supplied || supplied.question_id == null) continue
    const key = String(supplied.question_id)
    const feedback = mistakesById.get(key)
    if (!feedback || seen.has(key)) continue
    seen.add(key)

    // Server feedback is authoritative for the question and answer key; the
    // navigation-supplied item only contributes the retained image reference.
    const item = {
      question_id: feedback.question_id,
      ...revisionFormat(feedback),
      question: feedback.question ?? supplied.question,
      options: Array.isArray(feedback.options) && feedback.options.length
        ? [...feedback.options]
        : supplied.options,
      correct_index: Number.isInteger(feedback.correct_index)
        ? feedback.correct_index
        : supplied.correct_index,
      selected_index: Number.isInteger(feedback.selected_index)
        ? feedback.selected_index
        : supplied.selected_index,
      explanation: feedback.explanation ?? supplied.explanation ?? '',
      image_url: feedback.image_url || supplied.image_url || null,
    }
    if (hasUsableRevisionContent(item)) items.push(item)
  }
  return items
}
