// Listening is an explicit online activity. Old servers may silently ignore
// new pack flags, so check the entire set before starting a scored round.
export function supportsListening({ class_level, subject, daily, offline }) {
  return !daily && !offline && subject === 'English' && ['B4', 'B5', 'B6'].includes(class_level)
}

export function listeningParams({ class_level, subject, transcript_assist }) {
  const params = new URLSearchParams({ class_level, subject, listening: 'true' })
  if (transcript_assist === true) params.set('transcript_assist', 'true')
  return params
}

export function isListening(q) {
  return q?.question_type === 'listening' || isDictation(q)
}

export function isDictation(q) {
  return q?.question_type === 'dictation'
}

// These are public, bundled clips. Never turn an arbitrary stored string into
// an audio request, including when reopening a locally cached summary.
export function validAudio(audio, withTranscript = true) {
  return typeof audio?.url === 'string' && /^\/listening\/u6-(?:0[1-9]|[1-5]\d|60)\.mp3$/.test(audio.url)
    && typeof audio.category === 'string' && !!audio.category.trim()
    && (withTranscript
      ? typeof audio.transcript === 'string' && !!audio.transcript.trim()
      : audio.transcript == null)
}

export function validListeningSet(questions, cfg) {
  if (!Array.isArray(questions) || !questions.length || !supportsListening(cfg)) return false
  const clips = new Set()
  const ids = new Set()
  return questions.every(q => {
    if (!isListening(q) || !Number.isInteger(q.id) || (cfg.transcript_assist && isDictation(q))
      || q.class_level !== cfg.class_level || q.subject !== cfg.subject
      || !validAudio(q.audio, cfg.transcript_assist === true) || clips.has(q.audio.url) || ids.has(q.id)
      || !Array.isArray(q.options) || q.options.length !== (isDictation(q) ? 0 : 4)) return false
    clips.add(q.audio.url)
    ids.add(q.id)
    return true
  })
}

// Local, unscored retries only. Graded dictation always goes to the server.
function normalise(text) {
  return text.trim().replace(/\s+/g, ' ').replace(/[‘’]/g, "'").replace(/[.!?]$/, '').trim().toLowerCase()
}

export function dictationIndex(text, options) {
  const value = normalise(text)
  return options.findIndex(option => normalise(option) === value)
}
