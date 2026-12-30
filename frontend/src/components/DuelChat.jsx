import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { chatAllowed, watchChatPreference } from '../duelChatPreference.js'
import { playSound } from '../sound.js'
import './DuelChat.css'

const replies = {
  lobby: ['Ready?', 'I’m ready!', 'Good luck!'],
  quiz: ['Nice one!', 'Keep going!', 'So close!'],
  results: ['Good game!', 'Well played!', 'Rematch?'],
}

function preference(key) {
  try { return sessionStorage.getItem(key) } catch { return null }
}
function remember(key, value) {
  try { sessionStorage.setItem(key, value) } catch { /* Private browsing. */ }
}

export default function DuelChat({ code, duel, stage }) {
  const { user } = useAuth()
  const enabled = useSyncExternalStore(watchChatPreference, chatAllowed)
  if (!enabled || !user?.id || !code) return null
  return <Chat key={user.id + ':' + code} room={user.id + ':' + code} code={code} stage={stage}
    revision={duel?.chatRevision} connected={duel?.status === 'open'} />
}

function Chat({ room, code, stage, revision, connected }) {
  const key = 'kwizbox:chat:' + room
  const [muted, setMuted] = useState(() => preference(key) === 'muted')
  const [open, setOpen] = useState(stage === 'lobby' && !muted)
  const [history, setHistory] = useState(null)
  const [control, setControl] = useState(null)
  const [error, setError] = useState('')
  const [offline, setOffline] = useState(false)
  const [closed, setClosed] = useState('')
  const [sending, setSending] = useState(false)
  const [seen, setSeen] = useState(() => preference(key + ':seen'))
  const log = useRef(null)
  const heardMessages = useRef(null)
  const mounted = useRef(false)
  const messages = history?.messages || []
  const last = messages[messages.length - 1]
  const latest = last && last.sent_at + '/' + last.id
  const unread = !muted && !open && latest && latest !== seen && !last.mine
  const active = !muted && !closed && (stage !== 'results' || open)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    // Muting or reconnecting establishes a new silent history baseline.
    heardMessages.current = null
  }, [active, connected])

  function acceptHistory(next) {
    if (!mounted.current) return
    const messages = Array.isArray(next?.messages) ? next.messages : []
    const ids = new Set(messages.map(message => `${message.sent_at}/${message.id}`))
    const fresh = heardMessages.current && messages.some(message => !message.mine
      && !heardMessages.current.has(`${message.sent_at}/${message.id}`))
    heardMessages.current = ids
    setHistory(next)
    if (fresh) playSound('message')
  }

  function failure(err) {
    if ([401, 403, 404, 410].includes(err.status)) {
      setHistory(null)
      setClosed(err.status === 403 ? 'Chat is for the host and the first player to join.' : 'This duel chat is closed.')
      return true
    }
    return false
  }

  // The public socket only signals a change. Fetch the conversation using
  // the signed-in (including guest) session, also after reconnecting.
  useEffect(() => {
    if (!active || sending) return
    let done = false
    let busy = false
    let timer
    const controller = new AbortController()
    async function refresh(event) {
      if (event?.type === 'visibilitychange' || event?.type === 'online') heardMessages.current = null
      if (done || busy || document.hidden) return
      clearTimeout(timer)
      busy = true
      let delay = connected ? 25000 : 4000
      try {
        const next = await api.challenge.chat(code, controller.signal)
        if (done) return
        acceptHistory(next)
        setOffline(false)
        delay = Math.min(delay, Math.max(1000, next.seconds_left * 1000))
      } catch (err) {
        if (done || failure(err)) return
        setOffline(true)
        delay = err.status === 429 ? 60000 : 8000
      } finally {
        busy = false
      }
      if (!done) timer = setTimeout(refresh, delay)
    }
    refresh()
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      done = true
      clearTimeout(timer)
      controller.abort()
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active, code, revision, connected, sending])

  useEffect(() => {
    if (!open || !latest || muted) return
    if (log.current) log.current.scrollTop = log.current.scrollHeight
    remember(key + ':seen', latest)
    setSeen(latest)
  }, [open, latest, muted, key])

  async function send(text) {
    if (!text || sending || !active || offline) return
    setError('')
    setSending(true)
    try {
      const next = await api.challenge.say(code, text)
      if (!mounted.current) return
      acceptHistory(next)
      playSound('sent')
    } catch (err) {
      if (!mounted.current) return
      if (!failure(err)) setError([400, 429].includes(err.status) ? err.message : 'Could not confirm delivery. Check the chat before resending.')
      playSound('error')
    } finally {
      setSending(false)
    }
  }

  async function confirmControl() {
    if (sending || !control) return
    setSending(true)
    setError('')
    try {
      const result = await api.challenge.chatControl(code, control.action, control.seat)
      if (!mounted.current) return
      if (!result.blocked) throw new Error()
      setHistory(null)
      setClosed(result.reported ? 'Report sent. Chat blocked with this player.' : 'Chat blocked with this player.')
      playSound('confirm')
    } catch (err) {
      if (!mounted.current) return
      if (!failure(err)) setError('Could not confirm the block. Please try again.')
      playSound('error')
    } finally { setSending(false) }
  }

  function toggleMute() {
    remember(key, muted ? 'on' : 'muted')
    setMuted(!muted)
    setOpen(muted)
    setHistory(null)
    setError('')
    setControl(null)
  }

  if (closed) return <p className="hint" role="status">{closed}</p>
  const disabled = sending || offline || !history
  return (
    <section className="duel-chat" aria-label="Duel chat">
      <div className="chat-bar">
        <button type="button" className="chat-title" data-sound={open ? 'close' : 'open'} aria-expanded={open} disabled={muted} onClick={() => setOpen(!open)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
            <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-6 4v-4a2 2 0 0 1-2-2V7a3 3 0 0 1 3-3Z" strokeLinejoin="round"/>
            <path d="M7 9h9M7 13h5" strokeLinecap="round"/>
          </svg>
          Duel chat {muted ? '· Muted' : unread ? <span className="chat-new">New</span> : null}
          {!muted && <span aria-hidden="true">{open ? '▴' : '▾'}</span>}
        </button>
        <button type="button" className="chat-mute" data-sound="toggle" disabled={sending} onClick={toggleMute}>{muted ? 'Unmute' : 'Mute'}</button>
      </div>
      {open && !muted && <>
        <p className="chat-info">Only share a duel code with friends you know. Use quick replies and tell a trusted adult if you feel uncomfortable.</p>
        <div className="chat-log" role="log" aria-label="Messages" aria-live="polite" ref={log}>
          {messages.map(m => <div key={m.id} className={m.mine ? 'chat-bubble chat-me' : 'chat-bubble'}>
            <strong>{m.mine ? 'You' : 'Opponent'}</strong>
            <span dir="auto">{m.text}</span>
          </div>)}
          {!messages.length && <span className="chat-info">{!history ? 'Connecting to chat…'
            : history.waiting ? 'Say hello! The first player to join will see your message.' : 'Send a message to your opponent.'}</span>}
        </div>
        <div className="chat-replies">
          {replies[stage].map(text => <button type="button" key={text} disabled={disabled} onClick={() => send(text)}>{text}</button>)}
        </div>
        {history?.seat && !history.waiting && <div className="chat-controls">
          {control ? <>
            <p className="chat-info">Stop chat with this player in all duels. You can still play.
              {control.action === 'report' && ' Staff receive a report without chat messages.'}</p>
            <button type="button" disabled={disabled} onClick={confirmControl}>
              {control.action === 'report' ? 'Confirm report and block' : 'Confirm block'}
            </button>
            <button type="button" disabled={sending} onClick={() => setControl(null)}>Cancel</button>
          </> : <>
            <button type="button" disabled={disabled} onClick={() => setControl({ action: 'block', seat: history.seat })}>Block chat</button>
            <button type="button" disabled={disabled} onClick={() => setControl({ action: 'report', seat: history.seat })}>Report and block</button>
          </>}
        </div>}
        {(error || offline) && <p className="chat-notice" role="alert">{error || 'Chat is offline. Reconnecting…'}</p>}
        <div className="chat-info chat-foot">
          <span>{stage === 'results' ? 'Chat closes 5 minutes after the duel.' : 'Be kind. Keep personal details private.'}</span>
        </div>
      </>}
    </section>
  )
}
