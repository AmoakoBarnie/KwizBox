import { useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { accountTheme, missionFraction, sanitizeMissions } from '../rewards.js'
import { CLASSES } from '../classLevels.js'
import { ThemeMark } from './ThemeArt.jsx'
import ModeIcon from './ModeIcon.jsx'
import './PlayModes.css'

function listen(notify) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

const modes = [
  { id: 'duel', title: 'Live Duel', detail: 'Play a friend' },
  { id: 'offline', title: 'Offline Practice', detail: 'Play without data' },
  { id: 'daily', title: 'Daily Challenge', detail: 'Today’s questions' },
  { id: 'free', title: 'Free Play', detail: 'Pick a topic' },
]

// Use the account snapshot already loaded for Home. The private notebook
// and the full topic catalogue are only needed after the learner opens them.
function TodayMission({ daily, user }) {
  const nav = useNavigate()
  const next = daily.find(mission => mission.status !== 'completed')
  const target = new URLSearchParams({ class_level: user.class_level, view: 'today' })
  if (next?.subject) {
    target.set('view', 'journey')
    target.set('subject', next.subject)
  }
  const fraction = next ? missionFraction(next) : 1
  return (
    <button type="button" className="today-mission" onClick={() => nav('/learning?' + target)}>
      <span className="today-emblem" style={{ '--mission-angle': (360 * fraction) + 'deg' }}>
        <ThemeMark theme={accountTheme(user)} />
      </span>
      <span className="today-copy">
        <small>{next ? 'Today’s mission' : 'Daily missions complete'}
          {next && <span> · {next.progress}/{next.target}</span>}
        </small>
        <strong>{next ? next.description || next.title : 'Explore my learning plan'}</strong>
      </span>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

export default function PlayModes() {
  const nav = useNavigate()
  const { state } = useLocation()
  const online = useSyncExternalStore(listen, () => navigator.onLine !== false)
  const { user, isAuthed } = useAuth()
  const daily = online && isAuthed && CLASSES.includes(user.class_level)
    ? sanitizeMissions(user.progress?.rewards).filter(m => m.period_kind === 'daily') : []

  function choose(id) {
    const selection = state?.quizSelection
    if (id === 'duel') {
      nav('/challenge', { state: selection ? { duelSelection: selection } : null })
      return
    }
    const params = new URLSearchParams()
    if (id !== 'free') params.set(id, 'true')
    if (selection?.classLevel) params.set('class_level', selection.classLevel)
    if (selection?.subject) params.set('subject', selection.subject)
    nav({ pathname: '/choose-quiz', search: params.toString() })
  }

  return (
    <section className="play-modes" aria-labelledby="play-heading">
      <h2 id="play-heading" className={daily.length ? 'mission-heading' : undefined}>Choose how to play</h2>
      {daily.length > 0 && <TodayMission daily={daily} user={user} />}
      <div className="mode-grid">
        {modes.map(({ id, title, detail }) => {
          const disabled = !online && id !== 'offline'
          return (
            <button key={id} type="button" className={'mode-tile mode-' + id}
              data-sound="select"
              aria-label={title} aria-describedby={'mode-info-' + id}
              disabled={disabled} onClick={() => choose(id)}>
              <ModeIcon mode={id} />
              {!disabled && <svg className="mode-arrow" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M6 12h12m-5-5 5 5-5 5" fill="none" stroke="currentColor"
                  strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>}
              <strong>{title}</strong>
              <small id={'mode-info-' + id}>{disabled ? 'Internet needed' : detail}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}
