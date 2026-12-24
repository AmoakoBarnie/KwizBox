import { classLabel } from './classLevels.js'
/** Keep every result presentation on the same answer-streak contract. */
export function bestAnswerStreak(result) {
  return result?.best_streak ?? result?.streak ?? 0
}

/** Native builds can share the public web app rather than their local origin. */
export function publicAppUrl(configured = import.meta.env?.VITE_PUBLIC_APP_URL) {
  try {
    const url = new URL(configured || 'https://kwizbox-gh.fly.dev/')
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {}
  return 'https://kwizbox-gh.fly.dev/'
}

export function buildShareText(result, cfg, user) {
  const { total, correct, accuracy, score } = result
  const pct = Math.round(accuracy * 100)
  const grade = pct >= 90 ? '🌟 A' : pct >= 75 ? '👍 B' : pct >= 60 ? '📚 C' : pct >= 45 ? '📖 D' : '💪 F'
  const now = new Date().toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
  const name = user?.nickname || 'A player'
  const meta = [classLabel(cfg?.class_level), cfg?.subject].filter(Boolean).join(' · ')
  const header = meta ? meta + '  ' : ''
  return (
    '━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
    '🏆 ' + header + 'KwizBox\n' +
    '━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
    '👤 ' + name + '\n' +
    '📅 ' + now + '\n' +
    '━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
    'SCORE: ' + score + ' pts\n' +
    'ACCURACY: ' + pct + '%  ' + grade + '\n' +
    'CORRECT: ' + correct + '/' + total + '\n' +
    'BEST STREAK: ' + bestAnswerStreak(result) + '🔥\n' +
    '━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
    '🎓 KwizBox\n' +
    'Play now: ' + publicAppUrl() + '\n' +
    '━━━━━━━━━━━━━━━━━━━━━━━━━━'
  )
}
