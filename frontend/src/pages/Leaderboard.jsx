import { useAuth } from '../auth.jsx'
import { accountTheme } from '../rewards.js'
import { ThemeMark } from '../components/ThemeArt.jsx'
import '../components/LeaderboardSpotlight.css'
import CampusHeader from '../components/CampusHeader.jsx'
import { Icon } from '../components/Icon.jsx'
import { CLASSES, classLabel } from '../classLevels.js'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { api } from '../api.js'

const SCOPES = [
  { key: 'global', icon: 'globe', label: 'Global' },
  { key: 'class', icon: 'cap', label: 'By class' },
  { key: 'schools', icon: 'school', label: 'Schools' },
  { key: 'weekly', icon: 'calendar', label: 'This week' },
  { key: 'monthly', icon: 'month', label: 'This month' },
]

function Rank({ rank }) {
  const medal = ['gold', 'silver', 'bronze'][rank - 1]
  return medal ? <Icon name={medal} label={`Rank ${rank}`} /> : rank
}

const rowVar = {
  hidden: { opacity: 0, x: -6 },
  show: (i) => ({ opacity: 1, x: 0, transition: { delay: 0.035 * Math.min(i, 6), duration: 0.3 } }),
}

export default function Leaderboard() {
  const nav = useNavigate()
  const { user, isAuthed } = useAuth()
  const [scope, setScope] = useState('global')
  const [selectedClass, setSelectedClass] = useState(null)
  const classLevel = selectedClass || (CLASSES.includes(user?.class_level) ? user.class_level : 'B4')
  const [rows, setRows] = useState([])
  const [schoolRows, setSchoolRows] = useState([])
  const [loading, setLoading] = useState(true)

  // Public player rows have no IDs. Show the account total separately on
  // comparable boards, never inferring ownership from a nickname or score.
  const total = user?.progress?.overall?.lifetime_score ?? user?.lifetime_score
  const ownTotal = isAuthed && Number.isFinite(total)
    && (scope === 'global' || (scope === 'class' && classLevel === user.class_level))
  const school = isAuthed && typeof user.school_code === 'string' && user.school_code.trim()
    ? user.school_code : null
  const filterClass = scope === 'class' ? classLevel : undefined
  useEffect(() => {
    let active = true
    setLoading(true)
    const query = scope === 'schools'
      ? api.leaderboardSchools(20)
      : api.leaderboard({ scope, limit: 50, ...(filterClass && { class_level: filterClass }) })
    query.then(result => {
      if (!active) return
      if (scope === 'schools') setSchoolRows(result)
      else setRows(result)
    }).catch(() => {
      if (!active) return
      setRows([])
      setSchoolRows([])
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [scope, filterClass])

  return (
    <div className="screen leaderboard">
      <button className="back" onClick={() => nav('/')}>‹ Back</button>
      <CampusHeader title="Leaderboard" icon="trophy" />
      <div className="tabs tabs-5">
        {SCOPES.map((s) => (
          <button key={s.key} aria-pressed={scope === s.key} className={scope === s.key ? 'tab active' : 'tab'} onClick={() => setScope(s.key)}><Icon name={s.icon} /> {s.label}</button>
        ))}
      </div>
      {scope === 'class' && (
        <div className="grid grid-3 class-pick">
          {CLASSES.map((c) => (
            <button key={c} aria-pressed={classLevel === c} className={classLevel === c ? 'chip selected' : 'chip'} onClick={() => setSelectedClass(c)}>{classLabel(c)}</button>
          ))}
        </div>
      )}

      {ownTotal && (
        <button type="button" className="board-account" onClick={() => nav('/profile')}>
          <ThemeMark theme={accountTheme(user)} />
          <span>Your all-time score</span>
          <strong>{total} pts</strong>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.8"
              strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {loading ? <div className="spinner" /> : scope === 'schools' ? (
        <ol className="board">
          {schoolRows.length === 0 && <p className="hint">No school scores yet this month — add your school code when you sign up to join the race!</p>}
          <AnimatePresence>
            {schoolRows.map((r, i) => (
              <motion.li key={r.school_code} className="board-row" data-rank={r.rank}
                data-own-school={!!school && r.school_code === school}
                custom={i} variants={rowVar} initial="hidden" animate="show" exit={{ opacity: 0 }}>
                <motion.span className="rank"
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.035 * Math.min(i, 6) + 0.1, type: 'spring', stiffness: 300, damping: 14 }}>
                  <Rank rank={r.rank} />
                </motion.span>
                <span className="name">
                  {school && r.school_code === school && <strong className="board-school-label">Your school</strong>}
                  {r.school_name}
                  <span className="muted"> · {r.players} player{r.players === 1 ? '' : 's'}{r.top_player ? ` · top: ${r.top_player.nickname}` : ''}</span>
                </span>
                <span className="pts">{r.points} pts</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      ) : (
        <ol className="board">
          {rows.length === 0 && <p className="hint">No scores yet — be the first!</p>}
          <AnimatePresence>
            {rows.map((r, i) => (
              <motion.li key={r.rank} className="board-row" data-rank={r.rank}
                custom={i} variants={rowVar} initial="hidden" animate="show" exit={{ opacity: 0 }}>
                <motion.span className="rank"
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.035 * Math.min(i, 6) + 0.1, type: 'spring', stiffness: 300, damping: 14 }}>
                  <Rank rank={r.rank} />
                </motion.span>
                <span className="name">{r.nickname}{r.class_level ? ` · ${classLabel(r.class_level)}` : ''}</span>
                <span className="pts">{r.lifetime_score} pts</span>
                <span className="acc">{Math.round(r.accuracy * 100)}%</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      )}
      <p className="hint">
        {scope === 'weekly' && 'Resets every Monday automatically — your history is kept.'}
        {scope === 'monthly' && 'Resets on the 1st of each month automatically — your history is kept.'}
        {scope === 'global' && 'All-time points.'}
        {scope === 'class' && 'All-time points within the selected class.'}
        {scope === 'schools' && 'School totals this month — every signed-in player adds their monthly points to their school code.'}
      </p>
      <motion.button className="btn primary" onClick={() => nav('/play')} whileTap={{ scale: 0.96 }}>Play to climb! <Icon name="play" /></motion.button>
    </div>
  )
}
