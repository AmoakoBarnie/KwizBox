import { subjectLabel } from '../subjects.js'
import { classLabel } from '../classLevels.js'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import './DuelLeaderboard.css'
import './LeaderboardSpotlight.css'
import { playSound } from '../sound.js'

// The Rust API serializes the SQLite UTC timestamp without a zone suffix.
// An open room can age out without a status change in the database.
function expired(board) {
  if (!board || board.status === 'completed') return false
  const end = board.expires_at
  if (board.status === 'expired') return true
  if (!end) return false
  const utc = /[+-]\d{2}:?\d{2}$|Z$/i.test(end) ? end : end + 'Z'
  return Date.parse(utc) <= Date.now()
}

// Only compare returns the saved scores. WebSocket progress and the locally
// graded fallback must never decide the winner or supply a missing row.
export default function DuelLeaderboard({ code }) {
  const { user } = useAuth()
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const previousBoard = useRef(null)

  useEffect(() => {
    let timer
    let active = true
    let pending = false
    const controller = new AbortController()
    async function load() {
      if (!active || pending || document.hidden) return
      clearTimeout(timer)
      if (navigator.onLine === false) {
        setBusy(false)
        setError('Reconnect to update the scores.')
        return
      }
      pending = true
      setBusy(true)
      try {
        const result = await api.challenge.compare(code, controller.signal)
        if (!active) return
        if (result?.code !== code || !Array.isArray(result.leaderboard)) throw new Error()
        const previous = previousBoard.current
        previousBoard.current = { code, status: result.status }
        // Announce a newly completed duel, never an archived board or a
        // display-only WebSocket score. Duplicate polls remain silent.
        if (previous?.code === code && previous.status !== 'completed' && result.status === 'completed'
            && result.leaderboard.length >= 2 && result.leaderboard.some(row => row.user_id === user?.id)) {
          const [first, second] = result.leaderboard
          playSound(first.user_id === user?.id && first.score > second.score ? 'perfect' : 'complete', {
            key: `duel-result:${code}`,
          })
        }
        setBoard(result)
        setError('')
        if (result.status !== 'completed' && !expired(result)) {
          timer = setTimeout(load, 6000)
        }
      } catch (err) {
        if (!active) return
        if (err.status === 404) setError('Duel not found. Check the code.')
        else if (err.status === 429) setError('Too many requests. Try again in a minute.')
        else {
          setError('Could not update scores. Check your connection and retry.')
          timer = setTimeout(load, 15000)
        }
      } finally {
        pending = false
        if (active) setBusy(false)
      }
    }
    load()
    window.addEventListener('online', load)
    document.addEventListener('visibilitychange', load)
    return () => {
      active = false
      controller.abort()
      clearTimeout(timer)
      window.removeEventListener('online', load)
      document.removeEventListener('visibilitychange', load)
    }
  }, [code, refresh, user?.id])

  const rows = board?.leaderboard || []
  const over = board?.status === 'completed'
  // The API's my_rank describes the creator, including for a guest viewer.
  const mine = entry => user?.id != null && user.id === entry.user_id
  const tied = rows.length > 1 && rows[0].score === rows[1].score
  let headline = 'Waiting for the first score'
  if (over && rows.length >= 2) {
    headline = tied ? 'It’s a tie!' : mine(rows[0]) ? 'You won!' : rows[0].nickname + ' won!'
  } else if (expired(board)) {
    headline = 'Duel closed'
  } else if (rows.length) {
    headline = 'Waiting for the other player to finish'
  }

  return (
    <section className="duel-board" aria-label="Duel leaderboard">
      <div className="duel-board-heading">
        <h3>Duel leaderboard</h3>
        <span>{code}</span>
      </div>
      <div aria-live="polite">
        {board && <strong className="duel-verdict">{headline}</strong>}
        {!board && !error && <p>Loading scores…</p>}
        {error && <p className="err">{error}</p>}
      </div>
      {rows.length > 0 && (
        <ol>
          {rows.map((entry, i) => (
            <li key={entry.session_id} className={mine(entry) ? 'duel-self' : ''}>
              <b className="duel-rank">#{tied ? 1 : i + 1}</b>
              <div>
                <strong>{entry.nickname}{mine(entry) && <span> (You)</span>}</strong>
                <small>{entry.correct}/{entry.total} correct · {entry.accuracy}%</small>
              </div>
              <b className="duel-points">{entry.score} pts</b>
            </li>
          ))}
        </ol>
      )}
      <div className="duel-board-footer">
        <small>{board && `Class ${classLabel(board.class_level)} · ${subjectLabel(board.subject, board.class_level)}`}</small>
        <button className="btn" disabled={busy} onClick={() => setRefresh(n => n + 1)}>
          {busy ? 'Updating…' : error ? 'Retry' : 'Refresh scores'}
        </button>
      </div>
    </section>
  )
}
