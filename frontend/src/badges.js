/**
 * Code-config badge catalog (v1 — stored in code, DB later per PHASE2).
 * Each badge has a unique id, display info, and the rule to earn it.
 */
export const BADGES = [
  { id: 'first_quiz',    name: 'First Quiz',    desc: 'Complete your first quiz',           icon: 'target' },
  { id: 'streak_3',      name: 'On Fire',        desc: 'Get a 3-question streak',            icon: 'flame' },
  { id: 'streak_5',      name: 'Blazing',        desc: 'Get a 5-question streak',            icon: 'star' },
  { id: 'perfect_12',    name: 'Perfect Run',    desc: 'Get 100% on a 12-question quiz',     icon: 'gem' },
  { id: 'score_500',     name: 'Scholar',        desc: 'Earn 500 lifetime points',           icon: 'books' },
  { id: 'score_1000',    name: 'Master',         desc: 'Earn 1000 lifetime points',          icon: 'crown' },
  { id: 'subject_math',  name: 'Mathlete',       desc: 'Answer 20 Math questions correctly', icon: 'math' },
  { id: 'subject_sci',   name: 'Scientist',      desc: 'Answer 20 Science questions correctly', icon: 'science' },
  { id: 'subject_comp',  name: 'Coder',          desc: 'Answer 20 Computing questions correctly', icon: 'laptop' },
  { id: 'subject_eng',   name: 'Wordsmith',      desc: 'Answer 20 English questions correctly', icon: 'books' },
  { id: 'subject_sst',   name: 'Citizen',        desc: 'Answer 20 Social Studies questions correctly', icon: 'globe' },
  { id: 'subject_fr',    name: 'Linguist',       desc: 'Answer 20 French questions correctly', icon: 'france' },
  { id: 'subject_gl',    name: 'Heritage Keeper',desc: 'Answer 20 Ghanaian Language questions correctly', icon: 'chat' },
  { id: 'subject_hist',  name: 'Historian',      desc: 'Answer 20 History questions correctly', icon: 'school' },
  { id: 'subject_owwop', name: 'Community Helper',desc: 'Answer 20 Our World and Our People questions correctly', icon: 'people' },
  { id: 'subject_ca',    name: 'Creator',        desc: 'Answer 20 Creative Arts questions correctly', icon: 'palette' },
  { id: 'subject_pe',    name: 'Athlete',        desc: 'Answer 20 Physical Education questions correctly', icon: 'ball' },
  { id: 'subject_rme',   name: 'Moral Compass',  desc: 'Answer 20 Religious and Moral Education questions correctly', icon: 'compass' },
  { id: 'subject_ct',    name: 'Technologist',   desc: 'Answer 20 Career Technology questions correctly', icon: 'tools' },
  { id: 'subject_ar',    name: 'Arabic Explorer',desc: 'Answer 20 Arabic questions correctly', icon: 'pen' },
  { id: 'accuracy_90',   name: 'Sharp Mind',     desc: 'Reach 90% overall accuracy',         icon: 'bulb' },
  { id: 'class_b4',      name: 'Rising Star',    desc: 'Complete a quiz at class B4',        icon: 'plant' },
  { id: 'class_b9',      name: 'JHS Veteran',    desc: 'Complete a quiz at class B9',        icon: 'cap' },
  // ---- Engagement badges (streaks / daily play / XP levels) ----
  { id: 'streak_8',      name: 'Unstoppable',    desc: 'Get an 8-question streak',           icon: 'bolt' },
  { id: 'day_streak_3',  name: 'Consistent',     desc: 'Play 3 days in a row',               icon: 'sun' },
  { id: 'day_streak_7',  name: 'Week Warrior',   desc: 'Play 7 days in a row',               icon: 'calendar' },
  { id: 'day_streak_14', name: 'Fortnight Fire', desc: 'Play 14 days in a row',              icon: 'month' },
  { id: 'day_streak_30', name: 'Month Master',   desc: 'Play 30 days in a row',               icon: 'trophy' },
  { id: 'daily_player',  name: 'Daily Devotee',  desc: 'Complete a Daily Challenge',         icon: 'sun' },
  { id: 'level_5',       name: 'Whiz Kid',       desc: 'Reach level 5 (1000 lifetime pts)',  icon: 'bulb' },
  { id: 'level_10',      name: 'Kwiz Master',    desc: 'Reach level 10 (4500 lifetime pts)', icon: 'crown' },
  // Server-evaluated only (Stage 5): local evaluation has no session history.
  { id: 'welcome_back',  name: 'Welcome Back',   desc: 'Finish a quiz after a break of 21+ days', icon: 'star' },
]

const BADGE_KEY = 'kwizbox_badges'

/** Load earned badge IDs from localStorage (survives sessions). */
export function loadBadges(userId) {
  try {
    if (userId == null || localStorage.getItem('kwizbox_badges_owner') !== String(userId)) return []
    const saved = JSON.parse(localStorage.getItem(BADGE_KEY) || '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** Save earned badge IDs to localStorage. */
export function saveBadges(earned, userId) {
  if (userId == null) return
  try {
    // Invalidate the old owner before a write which may fail on quota.
    localStorage.removeItem('kwizbox_badges_owner')
    localStorage.setItem(BADGE_KEY, JSON.stringify(earned))
    localStorage.setItem('kwizbox_badges_owner', String(userId))
  } catch {}
}

/**
 * Evaluate which new badges should be awarded based on a quiz result.
 * Progress comes from /auth/me after a successful submit. Never add feedback
 * counts locally: replaying a saved result must not duplicate achievements.
 * Returns { newBadges, newlyAwarded }, both arrays of badge IDs.
 */
export function evaluateBadges(result, cfg, earned, progress) {
  const { total = 0, accuracy = 0, score = 0, streak = 0 } = result || {}
  const pct = Math.round(accuracy * 100)
  // Engagement fields (backend QuizResultResponse): best_streak = best
  // in-quiz answer streak, daily_streak = consecutive days played AFTER this
  // session, lifetime_score = total points after this session. `streak` is the
  // day streak, so the in-quiz streak badges must read best_streak (falling
  // back to `streak` for client-graded challenge results where it holds the
  // client-tracked best streak).
  const bestInQuiz = result?.best_streak ?? streak
  const dayStreak = result?.daily_streak ?? progress?.overall?.current_streak ?? 0
  const lifetime = result?.lifetime_score ?? progress?.overall?.lifetime_score ?? score
  const newEarned = [...earned]

  if (result?.offline || result?.daily_practice || result?.unofficial) return { newBadges: newEarned, newlyAwarded: [] }

  function grant(id) {
    if (!newEarned.includes(id)) {
      newEarned.push(id)
    }
  }

  if (total >= 1 || progress?.overall?.questions_answered >= 1) grant('first_quiz')
  if (bestInQuiz >= 3) grant('streak_3')
  if (bestInQuiz >= 5) grant('streak_5')
  if (bestInQuiz >= 8) grant('streak_8')
  if (pct === 100 && total >= 12) grant('perfect_12')
  if (lifetime >= 500) grant('score_500')
  if (lifetime >= 1000) grant('score_1000')
  if (Math.round((progress?.overall?.accuracy ?? accuracy) * 100) >= 90) grant('accuracy_90')
  if (total >= 1 && cfg?.class_level === 'B4') grant('class_b4')
  if (total >= 1 && cfg?.class_level === 'B9') grant('class_b9')

  // Streak calendar: consecutive days played (server-computed on submit)
  if (dayStreak >= 3) grant('day_streak_3')
  if (dayStreak >= 7) grant('day_streak_7')
  if (dayStreak >= 14) grant('day_streak_14')
  if (dayStreak >= 30) grant('day_streak_30')
  // Daily challenge participation
  if (total >= 1 && cfg?.daily) grant('daily_player')
  // XP levels (thresholds mirror backend/src/xp.py: lvl 5 = 1000, lvl 10 = 4500)
  if (lifetime >= 1000) grant('level_5')
  if (lifetime >= 4500) grant('level_10')

  // Subject achievements accumulate across classes in authoritative progress.
  const subjectBadgeMap = {
    mathematics: 'subject_math',
    science: 'subject_sci',
    computing: 'subject_comp',
    english: 'subject_eng',
    'social studies': 'subject_sst',
    french: 'subject_fr',
    'ghanaian language': 'subject_gl',
    history: 'subject_hist',
    'our world and our people': 'subject_owwop',
    'creative arts': 'subject_ca',
    'physical education': 'subject_pe',
    'religious and moral education': 'subject_rme',
    'career technology': 'subject_ct',
    arabic: 'subject_ar',
  }
  const subjectCounts = {}
  ;(progress?.subjects || []).forEach((entry) => {
    const subject = String(entry.subject || '').trim().toLowerCase()
    const correct = Number(entry.correct)
    if (subject && Number.isFinite(correct) && correct > 0) {
      subjectCounts[subject] = (subjectCounts[subject] || 0) + correct
    }
  })
  Object.entries(subjectBadgeMap).forEach(([subj, badgeId]) => {
    if ((subjectCounts[subj] || 0) >= 20) grant(badgeId)
  })

  return { newBadges: newEarned, newlyAwarded: newEarned.filter((id) => !earned.includes(id)) }
}
