import { publicAppUrl } from './publicAppUrl.js'
import { PERFECT_RUN_TARGET } from './quizRules.js'
import { classLabel } from './classLevels.js'
import { subjectLabel } from './subjects.js'

/** Keep every result presentation on the same answer-streak contract. */
export function bestAnswerStreak(result) {
  return result?.best_streak ?? result?.streak ?? 0
}

export { publicAppUrl }

function roundMode(result, cfg) {
  if (result.offline) return 'Offline Practice'
  if (result.challenge) return 'Live Duel'
  if (cfg?.daily) return 'Daily Challenge'
  if (cfg?.listening) return cfg.transcript_assist ? 'Listening · Read along' : 'Listening practice'
  if (cfg?.reading_passages) return 'Reading comprehension'
  if (cfg?.calculations) return 'Mathematical calculations'
  if (cfg?.perfect_run) return result.total < PERFECT_RUN_TARGET ? 'Practice round' : 'Perfect Run attempt'
  return cfg ? 'Free Play' : 'Quiz result'
}

// Allow-list the public fields. Neither the text nor the artwork needs a room
// code, raw feedback, account identifiers, a wallet or a submission error.
export function shareDetails(result, cfg, nickname = '') {
  const source = result.offline && result.offline_config ? result.offline_config : cfg
  const level = classLabel(source?.class_level)
  const subject = subjectLabel(source?.subject, source?.class_level)
  const { correct, total, score } = result
  const pct = Math.round((result.accuracy ?? (total ? correct / total : 0)) * 100)
  const grade = pct >= 90 ? 'A' : pct >= 75 ? 'B' : pct >= 60 ? 'C' : pct >= 45 ? 'D' : 'F'
  // Older cached results have no recorded completion date. Never date them today.
  const played = result._played_at ? new Date(result._played_at) : null
  const date = played && Number.isFinite(played.getTime()) ? played.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Accra',
  }) : ''
  return {
    nickname: nickname.trim().replace(/\s+/g, ' '),
    course: [level, subject].filter(Boolean).join(' · '),
    mode: roundMode(result, cfg),
    status: result.daily_practice ? 'Practice replay · No points added' : result.unofficial ? 'Unofficial result' : result.offline ? 'Device only' : '',
    score, correct, total, pct, grade, streak: bestAnswerStreak(result), date,
    url: publicAppUrl(),
  }
}

export function buildShareText(result, cfg) {
  return formatShareText(shareDetails(result, cfg))
}

export function formatShareText(card) {
  return [
    'KwizBox · ' + card.mode,
    [card.nickname, card.course].filter(Boolean).join(' · '),
    [card.status, card.date].filter(Boolean).join(' · '),
    'SCORE: ' + card.score + ' pts',
    'ACCURACY: ' + card.pct + '%  ·  Quiz grade ' + card.grade,
    'CORRECT: ' + card.correct + '/' + card.total,
    'BEST STREAK: ' + card.streak,
    'Play now: ' + card.url,
  ].filter(Boolean).join('\n')
}
