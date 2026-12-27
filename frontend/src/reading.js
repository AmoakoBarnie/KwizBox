// A reading set is an explicit Free Play choice. Topic filters from a
// previously selected quiz must never narrow the three-question groups.
export function supportsReading({ class_level, subject, daily, offline }) {
  return !daily && !offline && subject === 'English' && ['B4', 'B5', 'B6', 'B7', 'B8', 'B9'].includes(class_level)
}

export function readingParams({ class_level, subject }) {
  return new URLSearchParams({ class_level, subject, reading_passages: 'true' })
}

export function isReading(q) {
  return q?.question_type === 'reading'
}

export function validPassage(passage) {
  return ['id', 'title', 'text'].every(k => typeof passage?.[k] === 'string' && passage[k].trim())
    && [1, 2, 3].includes(passage.position)
}

// Fail closed if an older server ignored the reading flag or a group is
// incomplete. This prevents offering a prompt without its source text.
export function validReadingSet(questions) {
  if (!Array.isArray(questions) || !questions.length || questions.length % 3) return false
  const seen = new Set()
  return questions.every((q, i) => {
    const first = questions[i - i % 3]?.passage
    const passage = q?.passage
    if (!isReading(q) || !validPassage(passage) || passage.position !== i % 3 + 1) return false
    if (i % 3 === 0) {
      if (seen.has(passage.id)) return false
      seen.add(passage.id)
    }
    return ['id', 'title', 'text'].every(k => passage[k] === first[k])
  })
}

export function evidenceParts(text, evidence) {
  const at = typeof evidence === 'string' && evidence.trim() ? text.indexOf(evidence) : -1
  if (at === -1) return null
  return [text.slice(0, at), evidence, text.slice(at + evidence.length)]
}

// Use the accumulated answer time, including fractions of a second, so
// opening the passage repeatedly never restarts the speed bonus.
export function answerClock(now, paused = false) {
  let since = paused ? null : now
  let spent = 0
  const seconds = time => (spent + (since === null ? 0 : Math.max(0, time - since))) / 1000
  return {
    seconds,
    setPaused(next, time) {
      spent = seconds(time) * 1000
      since = next ? null : time
    },
  }
}
