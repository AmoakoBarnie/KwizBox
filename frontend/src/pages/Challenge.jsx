import { accountTheme } from '../rewards.js'
import { ThemeMark } from '../components/ThemeArt.jsx'
import './DuelArena.css'
import CampusHeader from '../components/CampusHeader.jsx'
import { subjectLabel } from '../subjects.js'
import { Icon } from '../components/Icon.jsx'
import DuelChat from '../components/DuelChat.jsx'
import { CLASSES, classLabel } from '../classLevels.js'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { useDuelRoom } from '../duel.js'
import { getOfflineShellStatus, offlineShellMessages, subscribeOfflineShell } from '../offlineShell.js'
import DuelLeaderboard from '../components/DuelLeaderboard.jsx'
import { playSound } from '../sound.js'

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.06 * i, duration: 0.4, ease: 'easeOut' } }),
}

function CodeDisplay({ code }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="code-display">
      <span className="code-big">{code}</span>
      <button
        className="btn primary copy-btn"
        onClick={async () => {
          try { await navigator.clipboard.writeText(code); setCopied(true); playSound('confirm') }
          catch { playSound('error') }
          setTimeout(() => setCopied(false), 2000)
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} /> {copied ? 'Copied!' : 'Copy code'}
      </button>
    </div>
  )
}

// The crests belong to the viewer's chosen theme. They do not expose a
// friend's account details, avatar or subscription to any shop theme.
function DuelLineup({ local, visitor, present = false }) {
  const { user } = useAuth()
  const theme = accountTheme(user)
  return (
    <div className="duel-lineup">
      <div className="duel-seat">
        <span className="duel-avatar"><ThemeMark theme={theme} /></span>
        <span><strong>You</strong>{local && <small>{local}</small>}</span>
      </div>
      <span className="duel-versus" aria-label="versus">VS</span>
      <div className="duel-seat rival">
        <span><strong>Friend</strong>{visitor && <small>{visitor}</small>}</span>
        <span className="duel-avatar">
          <svg viewBox="0 0 44 44" fill="none" stroke="var(--accent-ink)" strokeWidth="2.4"
            strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path fill="var(--blue)" d="M22 2 40 9v13Q39 35 22 42 6 35 4 22V9Z" />
            <path fill="var(--reward)" d="M22 7 35 12v10q-1 9-13 15Q10 31 9 22V12Z" />
            {present
              ? <path d="m15 21 5 5 9-10" strokeWidth="3.7" />
              : <path fill="var(--accent-ink)" stroke="none" d="m22 12 3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z" />}
          </svg>
        </span>
      </div>
    </div>
  )
}

function DuelLobby({ duel, others, loaded = false }) {
  const live = duel.status === 'open'
  const present = live && others.length > 0
  // The relay reports presence, not the other player's readiness to start.
  const visitor = !live ? 'Unknown' : present ? 'In room' : 'Waiting'
  return (
    <div className={`duel-lobby ${duel.status}`} role="status">
      <DuelLineup local={loaded ? 'Quiz ready' : 'Code ready'} visitor={visitor} present={present} />
      <div className="duel-lobby-text">
        <strong><span className={`duel-dot ${duel.status}`} aria-hidden="true" />
          {live ? 'Live duel room' : duel.status === 'connecting' ? 'Connecting to duel room…' : 'Duel room offline'}
        </strong>
        <p className="hint">
          {!live
            ? 'Reconnecting automatically. You can still play.'
            : present
              ? `${others.join(', ')} ${others.length === 1 ? 'is' : 'are'} here. Start together for a live race!`
              : 'Waiting for your friend to enter the code…'}
        </p>
      </div>
    </div>
  )
}

export default function Challenge() {
  const { user, loading } = useAuth()
  const nav = useNavigate()
  if (loading) return <div className="screen center" role="status">Opening live duel…</div>
  if (user) return <Duel key={user.id} />
  return (
    <div className="screen challenge-screen">
      <button className="back" onClick={() => nav('/')}>‹ Home</button>
      <CampusHeader title="Live duel" icon="duel" />
      <div className="card center">
        <p>Sign in to create a challenge. If a friend sent you a code, you can join as a guest.</p>
        <div className="row">
          <button className="btn primary" onClick={() => nav('/login', { state: { duel: true } })}>Login</button>
          <button className="btn" onClick={() => nav('/', { state: { openTab: 'guest', duel: true } })}>Join as guest</button>
        </div>
        <button className="link" onClick={() => nav('/signup', { state: { duel: true } })}>Create an account</button>
      </div>
    </div>
  )
}

function Duel() {
  const audioActive = useRef(false)
  useEffect(() => {
    audioActive.current = true
    return () => { audioActive.current = false }
  }, [])
  const announce = name => { if (audioActive.current) playSound(name) }
  const nav = useNavigate()
  const { user, token, isGuest } = useAuth()
  const { state } = useLocation()
  const selection = CLASSES.includes(state?.duelSelection?.classLevel) ? state.duelSelection : null
  const accountClass = CLASSES.includes(user?.class_level) ? user.class_level : 'B4'
  const [mode, setMode] = useState(isGuest && !selection?.subject ? 'join' : 'create')
  const [classLevel, setClassLevel] = useState(selection?.classLevel || accountClass)
  const [preferredSubject, setPreferredSubject] = useState(selection?.subject || 'Science')
  const shellStatus = useSyncExternalStore(subscribeOfflineShell, getOfflineShellStatus)
  const [availability, setAvailability] = useState({ status: 'loading', classes: {} })
  const [availabilityRetry, setAvailabilityRetry] = useState(0)
  const subjects = availability.status === 'ready' ? availability.classes[classLevel] || [] : []
  // A practice choice can have fewer than 12 questions. Never start a
  // different subject on the learner's behalf when carrying that choice over.
  const available = subjects.includes(preferredSubject)
  const carriedOver = selection?.classLevel === classLevel && selection.subject === preferredSubject
  const missingSelection = subjects.length > 0 && carriedOver && !available
  const subject = available ? preferredSubject : carriedOver ? '' : subjects[0] || ''

  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [myChallenge, setMyChallenge] = useState(null)
  const [questions, setQuestions] = useState([])
  const [showBoard, setShowBoard] = useState(false)
  const boardCode = myChallenge?.code || code.trim()
  const canCreate = !isGuest && !loading && availability.status === 'ready' && Boolean(subject)

  useEffect(() => {
    // The subject catalogue is public. Only creating a room requires sign-in.
    if (mode !== 'create') return
    const controller = new AbortController()
    setAvailability({ status: 'loading', classes: {} })
    api.challenge.subjects(controller.signal).then(classes => {
      if (!classes || typeof classes !== 'object' || Array.isArray(classes)
          || Object.values(classes).some(list => !Array.isArray(list)
            || list.some(subject => typeof subject !== 'string'))) {
        throw new Error('Invalid subject list')
      }
      if (!controller.signal.aborted) setAvailability({ status: 'ready', classes })
    }).catch(() => {
      if (!controller.signal.aborted) setAvailability({ status: 'error', classes: {} })
    })
    return () => controller.abort()
  }, [mode, availabilityRetry])

  function refreshSubjects() {
    setAvailability({ status: 'loading', classes: {} })
    setAvailabilityRetry(n => n + 1)
  }


  // Live duel room keyed by the challenge code. Connecting here lets the
  // creator see the friend arrive before either starts, and lets the joiner
  // see they are in the right room. Display-only — scoring never goes via WS.
  const duel = useDuelRoom(myChallenge?.code, user?.nickname)
  const others = duel.players.filter((name) => name !== user?.nickname)

  function switchMode(next) {
    setError('')
    setMyChallenge(null)
    setCode('')
    setQuestions([])
    setShowBoard(false)
    if (next === 'create' && mode !== 'create') setAvailability({ status: 'loading', classes: {} })
    setMode(next)
  }

  async function createChallenge() {
    if (isGuest) { setError('Sign in to create a challenge'); return }
    if (!canCreate) return
    setLoading(true); setError('')
    try {
      const res = await api.challenge.create({ class_level: classLevel, subject }, token)
      setMyChallenge(res)
      setMode('awaiting')
      announce('confirm')
    } catch (e) {
      setError(e.message || 'Failed to create challenge')
      announce('error')
      if (e.status === 400) refreshSubjects()
    } finally {
      setLoading(false)
    }
  }

  async function joinChallenge() {
    if (!code.trim()) { setError('Enter a challenge code'); return }
    setLoading(true); setError('')
    try {
      const ccode = code.trim().toUpperCase()
      // Join = fetch this challenge's questions (the pack is deterministic:
      // everyone with the code gets the same questions). The old code POSTed to
      // /quiz/challenge/{code}/join, an endpoint that does not exist — joining
      // always failed with "Invalid or expired challenge code".
      const res = await api.challenge.questions(ccode, token)
      setCode(res.code || ccode)
      setMyChallenge({ code: res.code || ccode, class_level: res.class_level, subject: res.subject })
      setQuestions(res.questions || [])
      setMode('play')
      if (res.questions?.length) announce('joined')
    } catch (e) {
      setError(e.message || 'Invalid or expired challenge code')
      announce('error')
    } finally {
      setLoading(false)
    }
  }

  async function loadQuestions() {
    if (!myChallenge) return
    setLoading(true)
    try {
      const res = await api.challenge.questions(myChallenge.code, token)
      // The response is {code, class_level, subject, questions: [...]} — store
      // the question array itself (previously the whole response object was
      // stored, so `questions.length` was undefined and the play UI never showed).
      setQuestions(res.questions || [])
      setMode('play')
      if (res.questions?.length) announce('confirm')
    } catch (e) {
      setError(e.message || 'Could not load questions')
      announce('error')
    } finally {
      setLoading(false)
    }
  }

  function startQuiz() {
    if (questions.length === 0) return
    // Pass the challenge (code + exact questions) to the quiz screen so both
    // players answer the same questions and the score is submitted to the
    // challenge endpoint — previously Quiz ignored the code entirely and
    // started a fresh default B4/Mathematics pack. The code is mirrored into
    // the URL (?challenge=CODE) so a page refresh can re-fetch the same
    // deterministic pack.
    nav(
      { pathname: '/quiz', search: `?challenge=${encodeURIComponent(myChallenge.code)}` },
      {
        state: {
          challenge: {
            code: myChallenge.code,
            class_level: myChallenge.class_level,
            subject: myChallenge.subject,
            questions,
          },
        },
      }
    )
  }

  return (
    <div className="screen challenge-screen">
      <button className="back" onClick={() => nav('/')}>‹ Home</button>
      <CampusHeader title="Live duel" icon="duel" />
      <motion.div className="card" variants={fadeUp} custom={0} initial="hidden" animate="show">
        {!myChallenge && <>
          <DuelLineup />
          <p className="hint duel-intro">Race through the same 12 questions together.</p>
        </>}

        <div className="tabs" style={{ marginBottom: 16 }}>
          <button aria-pressed={mode === 'create'} className={`tab ${mode === 'create' ? 'active' : ''}`} disabled={loading} onClick={() => switchMode('create')}>
            Create challenge
          </button>
          <button aria-pressed={mode === 'join'} className={`tab ${mode === 'join' ? 'active' : ''}`} disabled={loading} onClick={() => switchMode('join')}>
            Join challenge
          </button>
        </div>

        {/* CREATE MODE */}
        {mode === 'create' && (
          <motion.div variants={fadeUp} custom={1} initial="hidden" animate="show">
            <div className="form">
              <div className="form-row">
                <label>
                  Your class
                  <select value={classLevel} onChange={e => setClassLevel(e.target.value)}
                    disabled={loading}>
                    {CLASSES.map(c => <option key={c} value={c}>{classLabel(c)}</option>)}
                  </select>
                </label>
                <label>
                  Subject
                  <select value={subject} onChange={e => setPreferredSubject(e.target.value)}
                    disabled={loading || !subjects.length}>
                    {!subjects.length && <option value="">{availability.status === 'loading' ? 'Loading subjects…' : 'No available subjects'}</option>}
                    {missingSelection && <option value="" disabled>Choose an available subject</option>}
                    {subjects.map(s => <option key={s} value={s}>{subjectLabel(s, classLevel)}</option>)}
                  </select>
                </label>
              </div>
            </div>
            {availability.status === 'loading' && <p className="hint" role="status">Checking available subjects…</p>}
            {availability.status === 'error' && (
              <p className="hint" role="alert">Couldn't load subjects. <button className="link" onClick={refreshSubjects}>Retry</button></p>
            )}
            {availability.status === 'ready' && subjects.length === 0 && (
              <p className="hint" role="status">This class does not have a subject with 12 available questions yet.</p>
            )}
            {missingSelection && (
              <p className="hint" role="status">Your previous subject is unavailable for this duel. Choose another subject.</p>
            )}
            {subjects.length > 1 && (
              <details className="duel-subjects">
                <summary>View all {subjects.length} subjects for {classLabel(classLevel)}</summary>
                <div>
                  {subjects.map(name => (
                    <button key={name} type="button" className="inline-chip" aria-pressed={name === subject}
                      disabled={loading} onClick={() => setPreferredSubject(name)}>
                      {subjectLabel(name, classLevel)}
                    </button>
                  ))}
                </div>
              </details>
            )}
            {shellStatus === 'waiting' && <p className="hint" role="status">{offlineShellMessages.waiting}</p>}
            <button className="btn primary" onClick={createChallenge} disabled={!canCreate}
              whileTap={{ scale: 0.97 }}>
              {loading ? 'Creating...' : <><Icon name="target" /> Create challenge</>}
            </button>
            {isGuest && (
              <p className="hint">
                <button className="link" onClick={() => nav('/login', {
                  state: { duel: true, duelSelection: { classLevel, subject: subject || (carriedOver ? preferredSubject : '') } },
                })}>Sign in to create a challenge</button>
              </p>
            )}
          </motion.div>
        )}

        {/* JOIN MODE */}
        {mode === 'join' && (
          <motion.div variants={fadeUp} custom={1} initial="hidden" animate="show">
            <div className="form">
              <label>
                Challenge code
                <input
                  type="text"
                  value={code}
                  onChange={e => {
                    setCode(e.target.value.trim().toUpperCase())
                    setShowBoard(false)
                    setError('')
                  }}
                  placeholder="e.g. A1B2C3"
                  maxLength={6}
                  style={{ fontFamily: 'var(--font-display)', fontWeight: 800, letterSpacing: 4, fontSize: 22 }}
                  disabled={loading}
                  autoFocus
                />
              </label>
            </div>
            <button className="btn primary" onClick={joinChallenge} disabled={loading || !/^[A-Z0-9]{6}$/.test(code)}
              whileTap={{ scale: 0.97 }}>
              {loading ? 'Joining...' : <><Icon name="controller" /> Join challenge</>}
            </button>
            <p className="hint">Already played? Enter the code to check the leaderboard.</p>
          </motion.div>
        )}

        {/* ERROR */}
        {error && (
          <motion.p className="err" variants={fadeUp} custom={2} initial="hidden" animate="show">
            <Icon name="wrong" /> {error}
          </motion.p>
        )}

        {/* CREATED CHALLENGE — share code */}
        {myChallenge && mode === 'awaiting' && (
          <motion.div variants={fadeUp} custom={2} initial="hidden" animate="show">
            <p className="hint" style={{ margin: '0 0 8px' }}>Your challenge is ready! Share the code only with your friend. Only the first player to join can exchange quick replies with you.</p>
            <CodeDisplay code={myChallenge.code} />
            <DuelLobby duel={duel} others={others} />
            <div className="challenge-meta">
              <span><Icon name="school" /> Class {classLabel(myChallenge.class_level)}</span>
              <span><Icon name="books" /> {subjectLabel(myChallenge.subject, myChallenge.class_level)}</span>
              <span><Icon name="notes" /> 12 questions</span>
              <span><Icon name="time" /> 24 hours</span>
            </div>
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn primary" onClick={loadQuestions} disabled={loading}
                whileTap={{ scale: 0.97 }}>
                <Icon name="books" /> {questions.length > 0 ? `Load my ${questions.length} questions` : 'Load my questions'}
              </button>
              <button className="btn" disabled={loading} onClick={() => switchMode('create')}
                whileTap={{ scale: 0.97 }}>
                Create another
              </button>
            </div>
          </motion.div>
        )}

        {/* HAVE QUESTIONS — start quiz */}
        {questions.length > 0 && mode === 'play' && (
          <motion.div variants={fadeUp} custom={2} initial="hidden" animate="show">
            <p className="hint" style={{ margin: '0 0 8px' }}>
              You have {questions.length} {subjectLabel(myChallenge?.subject, myChallenge?.class_level)} questions for Class {classLabel(myChallenge?.class_level)}.
              Your friend uses the same code to get the exact same questions.
            </p>
            <DuelLobby duel={duel} others={others} loaded />
            <div className="row">
              <button className="btn primary" onClick={startQuiz} whileTap={{ scale: 0.97 }}>
                <Icon name="play" /> Start my quiz
              </button>
              <button className="btn" disabled={loading} onClick={() => switchMode('create')} whileTap={{ scale: 0.97 }}>
                New challenge
              </button>
            </div>
          </motion.div>
        )}

        {myChallenge?.code && <DuelChat code={myChallenge.code} duel={duel} stage="lobby" />}
        {mode !== 'create' && (
          <button className="btn board-toggle" disabled={loading || !/^[A-Z0-9]{6}$/.test(boardCode)}
            data-sound={showBoard ? 'close' : 'open'}
            aria-expanded={showBoard} onClick={() => setShowBoard(v => !v)}>
            {showBoard ? 'Hide leaderboard' : 'Check leaderboard'}
          </button>
        )}
        {showBoard && <DuelLeaderboard key={boardCode} code={boardCode} />}
      </motion.div>

      {/* How it works */}
      <motion.div className="how-it-works" variants={fadeUp} custom={1} initial="hidden" animate="show">
        <h4 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>
          How it works
        </h4>
        <div className="steps">
          <div className="step">
            <span className="step-num">1</span>
            <div>
              <strong>Create</strong>
              <p className="hint" style={{ margin: 0 }}>Pick your class and subject. Get a 6-character code.</p>
            </div>
          </div>
          <div className="step">
            <span className="step-num">2</span>
            <div>
              <strong>Share</strong>
              <p className="hint" style={{ margin: 0 }}>Send the code to your friend (text, call, etc.)</p>
            </div>
          </div>
          <div className="step">
            <span className="step-num">3</span>
            <div>
              <strong>Both play</strong>
              <p className="hint" style={{ margin: 0 }}>Enter the code, take the same 12 questions.</p>
            </div>
          </div>
          <div className="step">
            <span className="step-num">4</span>
            <div>
              <strong>Compare</strong>
              <p className="hint" style={{ margin: 0 }}>See who scored higher on the leaderboard.</p>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="row">
        <button className="btn" onClick={() => nav('/play')} whileTap={{ scale: 0.96 }}>
          ← Back to play
        </button>
      </div>
    </div>
  )
}
