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
export function questionBadge({ subject, difficulty, topic, sub_topic }, answered) {
  const basic = `${subject} · ${difficulty}`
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
