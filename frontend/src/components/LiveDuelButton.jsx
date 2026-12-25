import { useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import './LiveDuelButton.css'

function listen(notify) {
  window.addEventListener('online', notify)
  window.addEventListener('offline', notify)
  return () => {
    window.removeEventListener('online', notify)
    window.removeEventListener('offline', notify)
  }
}

export default function LiveDuelButton({ classLevel, subject }) {
  const nav = useNavigate()
  const online = useSyncExternalStore(listen, () => navigator.onLine !== false)
  const state = classLevel ? { duelSelection: { classLevel, subject } } : null
  return (
    <button type="button" className="btn duel-entry" disabled={!online}
      aria-label="Live duel" aria-describedby="duel-description" onClick={() => nav('/challenge', { state })}>
      <span aria-hidden="true" className="duel-symbol">⚔️</span>
      <span>Live duel
        <small id="duel-description">{online ? 'Challenge a friend or join with a code' : 'Connect to the internet to play'}</small>
      </span>
      {online && <span aria-hidden="true" className="duel-chevron">›</span>}
    </button>
  )
}
