import { useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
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
  {
    id: 'duel', title: 'Live Duel', detail: 'Play a friend',
    icon: <>
      <path d="M6 5l7 2 23 24-5 5L7 12zM40 5l-7 2L10 31l5 5 23-24z" fill="#fff4df" />
      <path d="M8 40l10-10m20 10L28 30" stroke="#f69a44" strokeWidth="5" />
      <path d="M9 27l11 11m17-11L26 38" stroke="#ffcf59" strokeWidth="4" />
    </>,
  },
  {
    id: 'offline', title: 'Offline Practice', detail: 'Play without data',
    icon: <>
      <path d="M12 35a9 9 0 0 1-1-18 13 13 0 0 1 25-2 10 10 0 0 1-1 20Z" fill="#dff6ff" />
      <path d="M23 16v16m-6-6 6 6 6-6" stroke="#246baf" strokeWidth="3.5" />
      <path d="M13 40h20" stroke="#a9e2ff" strokeWidth="3" />
    </>,
  },
  {
    id: 'daily', title: 'Daily Challenge', detail: 'Today’s questions',
    icon: <>
      <rect x="6" y="8" width="34" height="32" rx="6" fill="#fff6d7" />
      <path d="M6 18v-4a6 6 0 0 1 6-6h22a6 6 0 0 1 6 6v4" fill="#ff9d4d" />
      <path d="M15 5v7m16-7v7" stroke="#663f29" strokeWidth="3.5" />
      <path d="m23 20 2.6 5.1 5.7.9-4.2 4 .9 5.7-5-2.7-5 2.7.9-5.7-4.2-4 5.7-.9Z" fill="#e69b0b" />
    </>,
  },
  {
    id: 'free', title: 'Free Play', detail: 'Pick a topic',
    icon: <>
      <path d="M5 34c-2-1-2-4-1-9l2-8c1-5 5-7 10-6l7 1 7-1c5-1 9 1 10 6l2 8c1 5 1 8-1 9-4 3-8-1-11-5H16c-3 4-7 8-11 5Z" fill="#dbfff1" />
      <path d="M10 20h9m-4.5-4.5v9" stroke="#097653" strokeWidth="3.5" />
      <circle cx="29" cy="22" r="2.6" fill="#ff9966" /><circle cx="34" cy="17" r="2.6" fill="#09ab7c" />
    </>,
  },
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
        {modes.map(({ id, title, detail, icon }) => {
          const disabled = !online && id !== 'offline'
          return (
            <button key={id} type="button" className={'mode-tile mode-' + id}
              aria-label={title} aria-describedby={'mode-info-' + id}
              disabled={disabled} onClick={() => choose(id)}>
              <svg aria-hidden="true" width="44" height="44" viewBox="0 0 46 46"
                fill="none" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
              <strong>{title}</strong>
              <small id={'mode-info-' + id}>{disabled ? 'Internet needed' : detail}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}
