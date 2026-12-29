import { isListening, listeningParams, supportsListening } from './listening.js'
import { calculationParams, isCalculation, supportsCalculations } from './calculations.js'
import { isReading, readingParams, supportsReading } from './reading.js'

// A server UTC date anchors every decision, including on devices in other zones.
const dayMs = 86400000
const dateAt = (day, offset) => new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10)
export const topicKey = item => JSON.stringify([item.subject, item.topic])
export const percentage = (correct, total) => total ? Math.round(100 * correct / total) + '%' : '—'

// The learning API groups questions by topic and omits individual formats.
// Listening-only topics cannot supply offline examples for guided practice.
export function listeningTopic(row) {
  return row.subject === 'English' && (row.listening_only || row.topic === 'Listening practice')
}

export function practiceUrl(classLevel, row) {
  const { subject, topic } = row
  const cfg = { class_level: classLevel, subject }
  if ((isListening(row) || listeningTopic(row)) && supportsListening(cfg)) return '/quiz?' + listeningParams(cfg)
  if (isCalculation(row) && supportsCalculations(cfg)) return '/quiz?' + calculationParams(cfg)
  if (isReading(row) && supportsReading(cfg)) return '/quiz?' + readingParams(cfg)
  return '/quiz?' + new URLSearchParams({ class_level: classLevel, subject, topic, practice: 'short' })
}

export function weeklyReport(today, activity) {
  const byDay = new Map(activity.map(row => [row.day, row]))
  function week(end) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = dateAt(today, end + i - 6)
      return byDay.get(day) || { day, sessions: 0, total: 0, correct: 0 }
    })
    const sum = field => days.reduce((n, row) => n + row[field], 0)
    const total = sum('total')
    const correct = sum('correct')
    return {
      days, total, correct, sessions: sum('sessions'),
      active: days.filter(day => day.sessions > 0).length,
      accuracy: total ? correct / total : null,
    }
  }
  const current = week(0)
  const previous = week(-7)
  const change = current.accuracy === null || previous.accuracy === null
    ? null : Math.round(100 * (current.accuracy - previous.accuracy))
  return { current, previous, change }
}

// A small sample should have less influence than a consistent pattern.
// Equivalent to starting each topic with one success and one miss.
function need(row) {
  return (row.questions_answered - row.correct + 1) / (row.questions_answered + 2)
}

export function revisionTopics(topics, mistakes) {
  const counts = new Map()
  for (const { question } of mistakes) {
    const key = topicKey(question)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return topics.map(row => ({ ...row, misses: counts.get(topicKey(row)) || 0 }))
    .filter(row => row.misses || (row.questions_answered && row.correct / row.questions_answered < 0.8))
    .sort((a, b) => need(b) - need(a) || b.misses - a.misses || a.mastery_score - b.mastery_score)
}

export function learningPath(topics, subject) {
  const rows = topics.filter(row => row.subject === subject)
  const done = rows.filter(row => row.mastered)
  const open = rows.filter(row => !row.mastered)
    .sort((a, b) => Number(!!b.questions_answered) - Number(!!a.questions_answered) || need(b) - need(a))
  return [...done, ...open].map(row => ({
    ...row, status: row.mastered ? 'Completed' : row === open[0] ? 'Current'
      : row.questions_answered ? 'In progress' : 'Upcoming',
  }))
}

// Reconstruct the start of the day so finishing a step cannot move the goal.
// A completed online round counts towards every plan topic it covered.
export function dailyPlan({ topics, today }) {
  const baseline = topics.map(row => ({
    ...row,
    questions_answered: Math.max(0, row.questions_answered - row.today),
    correct: Math.max(0, row.correct - row.today_correct),
  }))
  function rotate(pool) {
    const offset = Math.floor(Date.parse(today) / dayMs) % (pool.length || 1)
    return [...pool.slice(offset), ...pool.slice(0, offset)]
  }
  const weak = row => row.questions_answered > 0 && row.correct / row.questions_answered < 0.8
  const revise = rotate(baseline.filter(weak)).sort((a, b) => need(b) - need(a))
  const reinforce = rotate(baseline.filter(row => row.questions_answered && !weak(row)))
  const started = [...revise, ...reinforce]
  const explore = rotate(baseline.filter(row => !row.questions_answered))
  const picks = []
  function pick(pool) {
    const options = pool.filter(row => !picks.includes(row))
    const next = options.find(row => !picks.some(prev => prev.subject === row.subject)) || options[0]
    if (next) picks.push(next)
  }
  pick(started)
  pick(explore)
  while (picks.length < Math.min(3, baseline.length)) pick([...started, ...explore])
  return picks.map(row => ({
    ...row, done: row.today > 0,
    goal: !row.questions_answered ? 'Explore' : weak(row) ? 'Revise' : 'Practise',
  }))
}

export function masteryMap({ subjects, topics }) {
  const progress = new Map(subjects.map(row => [row.subject, row]))
  const names = new Set([...topics.map(row => row.subject), ...progress.keys()])
  return [...names].map(subject => {
    const { correct = 0, questions_answered: total = 0 } = progress.get(subject) || {}
    const rows = topics.filter(row => row.subject === subject)
    const mastered = rows.filter(row => row.mastered).length
    const label = total === 0 ? 'New' : total < 5 ? 'Getting started'
      : correct / total >= 0.8 ? 'Strength' : correct / total < 0.6 ? 'Revise' : 'Building'
    return { subject, correct, total, label, mastered, available: rows.length }
  }).sort((a, b) => b.total - a.total)
}
