import { useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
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

export default function PlayModes() {
  const nav = useNavigate()
  const { state } = useLocation()
  const online = useSyncExternalStore(listen, () => navigator.onLine !== false)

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
      <h2 id="play-heading">Choose how to play</h2>
      <div className="mode-grid">
        {modes.map(({ id, title, detail }) => {
          const disabled = !online && id !== 'offline'
          return (
            <button key={id} type="button" className={'mode-tile mode-' + id}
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
