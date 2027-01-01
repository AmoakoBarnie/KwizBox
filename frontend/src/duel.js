/**
 * Live duel client.
 *
 * A duel is just a friend challenge with a display-only WebSocket room keyed by
 * the 6-character challenge code. The socket relays who is in the room and how
 * far they have got; it never carries answers and never decides the result —
 * `/quiz/challenge/{code}/submit` remains the server-authoritative score.
 *
 * The hook owns the connection and reconnects with capped exponential backoff
 * (phones lose signal; a duel should not need a page reload to recover).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { playSound } from './sound.js'
import { api } from './api.js'
import { duelReceipt } from './duelResult.js'

const RETRY_BASE_MS = 1000
const RETRY_MAX_MS = 15000

export function duelSocketUrl(code, nickname) {
  const raw = import.meta.env.VITE_API_URL
  let origin = ''
  if (raw) {
    try {
      const url = new URL(raw, window.location.origin)
      origin = `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${url.host}`
    } catch (_) { /* fall back to the current origin */ }
  }
  if (!origin) {
    origin = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`
  }
  return `${origin}/ws/duel/${encodeURIComponent(String(code).toUpperCase())}` +
    `?nickname=${encodeURIComponent(nickname || 'Player')}`
}

/**
 * Join the room for `code` as `nickname`.
 *
 * Returns:
 *   status   'idle' | 'connecting' | 'open' | 'closed'
 *   players  nicknames currently connected (including you)
 *   opponent the first other player's latest display state, or null
 *   sendProgress / sendFinished — safe no-ops while disconnected
 *   scoreRevision — check the official board on join or a server save
 */
export function useDuelRoom(code, nickname) {
  const [status, setStatus] = useState('idle')
  const [chatRevision, setChatRevision] = useState(0)
  const [scoreRevision, setScoreRevision] = useState(0)
  const [players, setPlayers] = useState([])
  const [opponent, setOpponent] = useState(null)
  const wsRef = useRef(null)
  const retryRef = useRef(0)
  const aliveRef = useRef(false)
  const nicknameRef = useRef(nickname)
  nicknameRef.current = nickname

  useEffect(() => {
    if (!code || !nickname) {
      setStatus('idle')
      setPlayers([])
      setOpponent(null)
      return undefined
    }

    setPlayers([])
    setOpponent(null)
    aliveRef.current = true
    let retryTimer = null
    let hasConnected = false
    let knownPlayers = new Set()

    const connect = () => {
      if (!aliveRef.current) return
      // A newly opened connection still needs a fresh presence snapshot.
      setPlayers([])
      setStatus('connecting')
      let ws
      try {
        ws = new WebSocket(duelSocketUrl(code, nicknameRef.current))
      } catch (_) {
        setStatus('closed')
        return
      }
      wsRef.current = ws
      let wasOpen = false

      ws.onopen = () => {
        if (wsRef.current !== ws) { ws.close(); return }
        wasOpen = true
        if (hasConnected) playSound('connected')
        hasConnected = true
        retryRef.current = 0
        setStatus('open')
      }

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return
        let data
        try { data = JSON.parse(event.data) } catch (_) { return }
        if (!data || typeof data !== 'object') return

        if (['joined', 'presence', 'chat_changed'].includes(data.type)) {
          setChatRevision(value => value + 1)
        }
        if (data.type === 'joined' || data.type === 'score_saved') {
          setScoreRevision(value => value + 1)
        }
        if (data.type === 'joined') {
          // The initial snapshot is history, including after reconnecting.
          // Only a later presence change announces a friend's arrival.
          knownPlayers = new Set(Array.isArray(data.players) ? data.players : [])
          setPlayers(Array.isArray(data.players) ? data.players : [])
          const peer = (data.peers || []).find((p) => p?.nickname !== nicknameRef.current)
          setOpponent(peer ? { nickname: peer.nickname, ...(peer.progress || {}) } : null)
        } else if (data.type === 'presence') {
          const next = Array.isArray(data.players) ? data.players : []
          if (next.some(name => name !== nicknameRef.current && !knownPlayers.has(name))) playSound('joined')
          knownPlayers = new Set(next)
          setPlayers(next)
        } else if (data.type === 'progress') {
          if (data.nickname === nicknameRef.current) return
          setOpponent(data)
        } else if (data.type === 'left') {
          setOpponent(prev => prev?.nickname === data.nickname ? null : prev)
        }
      }

      ws.onclose = () => {
        if (wsRef.current !== ws) return
        wsRef.current = null
        if (!aliveRef.current) return
        setStatus('closed')
        if (wasOpen) playSound('disconnected')
        const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** retryRef.current)
        retryRef.current = Math.min(retryRef.current + 1, 5)
        retryTimer = setTimeout(connect, delay)
      }

      ws.onerror = () => { try { ws.close() } catch (_) {} }
    }

    connect()
    return () => {
      aliveRef.current = false
      if (retryTimer) clearTimeout(retryTimer)
      const ws = wsRef.current
      wsRef.current = null
      if (ws) { try { ws.close() } catch (_) {} }
    }
  }, [code, nickname])

  const send = useCallback((payload) => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    try {
      ws.send(JSON.stringify(payload))
      return true
    } catch (_) {
      return false
    }
  }, [])

  const sendProgress = useCallback((progress) => send({ type: 'progress', ...progress }), [send])

  // Keep already-open older rivals informed after a verified receipt.
  const sendFinished = useCallback(result => send({ type: 'finished', ...result }), [send])
  return { status, players, opponent, chatRevision, scoreRevision, send, sendProgress, sendFinished }
}

// Client progress is display-only. Neither a final answer nor an older
// client's "finished" frame is proof that the other player has a score.
export function useRivalResult(code, player, revision, total) {
  const [saved, setSaved] = useState(null)
  useEffect(() => {
    if (!code || !total || !revision || saved) return
    const controller = new AbortController()
    let retry
    async function read() {
      try {
        const board = await api.challenge.compare(code, controller.signal)
        if (controller.signal.aborted || board?.code !== code) return
        const row = board.leaderboard.find(entry => Number.isSafeInteger(entry.user_id) && entry.user_id !== player)
        if (row) {
          setSaved({ ...duelReceipt(row, total), nickname: row.nickname })
          if (revision > 1) playSound('confirm', { key: 'confirmed-rival:' + code })
        }
      } catch (error) {
        if (!controller.signal.aborted && error.status !== 404) {
          retry = setTimeout(read, error.status === 429 ? 60000 : 15000)
        }
      }
    }
    read()
    return () => {
      controller.abort()
      clearTimeout(retry)
    }
  }, [code, player, revision, total, saved])
  return saved
}
