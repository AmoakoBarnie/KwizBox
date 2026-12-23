import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { useDuelRoom } from '../duel.js'
import Mascot from '../components/Mascot.jsx'

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.06 * i, duration: 0.4, ease: 'easeOut' } }),
}

const pop = {
  hidden: { opacity: 0, scale: 0.85 },
  show: (i = 0) => ({ opacity: 1, scale: 1, transition: { delay: 0.04 * i, type: 'spring', stiffness: 280, damping: 16 } }),
}

function CopyButton({ text, label = 'Copy code' }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      className="btn primary copy-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {}
      }}
    >
      {copied ? '✓ Copied!' : `📋 ${label}`}
    </button>
  )
}

/** Leaderboard row for challenge compare */
function LBRow({ entry, i, isYou }) {
  const medal = i === 1 ? '🥇' : i === 2 ? '🥈' : i === 3 ? '🥉' : `#${i}`
  const grade = entry.accuracy >= 90 ? '🌟' : entry.accuracy >= 75 ? '👍' : entry.accuracy >= 60 ? '📚' : entry.accuracy >= 45 ? '📖' : '💪'
  return (
    <motion.div
      key={entry.session_id || i}
      className={`lb-row ${isYou ? 'you' : ''}`}
      variants={pop} custom={i} initial="hidden" animate="show"
    >
      <span className="lb-rank">{isYou ? '🫵' : medal}</span>
      <span className="lb-name">{entry.nickname}</span>
      <span className="lb-score">{entry.score} pts</span>
      <span className="lb-correct">{entry.correct}/{entry.total}</span>
      <span className="lb-acc">{entry.accuracy}% {grade}</span>
      {entry.class_level && <span className="lb-class">{entry.class_level}</span>}
    </motion.div>
  )
}

const CLASSES = ['B4', 'B5', 'B6', 'B7', 'B8', 'B9']
const SUBJECTS = ['Mathematics', 'Science', 'Computing', 'English', 'Social Studies',
  'French', 'Ghanaian Language', 'History', 'Our World and Our People',
  'Creative Arts', 'Physical Education', 'Religious and Moral Education',
  'Career Technology', 'Arabic', 'Mixed']

function CodeDisplay({ code }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="code-display">
      <span className="code-big">{code}</span>
      <button
        className="btn primary copy-btn"
        onClick={async () => {
          try { await navigator.clipboard.writeText(code); setCopied(true) }
          catch {}
          setTimeout(() => setCopied(false), 2000)
        }}
      >
        {copied ? '✓ Copied!' : '📋 Copy code'}
      </button>
    </div>
  )
}

function DuelLobby({ duel, others }) {
  const live = duel.status === 'open'
  return (
    <div className={`duel-lobby ${duel.status}`}>
      <span className={`duel-dot ${duel.status}`} aria-hidden="true" />
      <div className="duel-lobby-text">
        <strong>{live ? '🟢 Live duel room' : duel.status === 'connecting' ? 'Connecting to duel room…' : 'Duel room offline'}</strong>
        <p className="hint" style={{ margin: '2px 0 0' }}>
          {!live
            ? 'Retrying automatically — your quiz still works either way.'
            : others.length
              ? `${others.join(', ')} ${others.length === 1 ? 'is' : 'are'} here. Start together for a live race!`
              : 'Waiting for your friend to enter the code…'}
        </p>
      </div>
      {live && duel.players.length > 0 && (
        <div className="duel-avatars" aria-label={`${duel.players.length} players in the room`}>
          {duel.players.slice(0, 4).map((name, i) => (
            <span key={`${name}-${i}`} className={`duel-avatar${name === others[0] ? ' rival' : ''}`} title={name}>
              {name.charAt(0).toUpperCase()}
            </span>
          ))}
          {duel.players.length > 4 && <span className="duel-more">+{duel.players.length - 4}</span>}
        </div>
      )}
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
      <div className="card center">
        <h2 className="kente-title">Live duel</h2>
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
  const nav = useNavigate()
  const { user, token, isGuest } = useAuth()
  const [mode, setMode] = useState(isGuest ? 'join' : 'create') // 'create' | 'join' | 'play' | 'compare' | 'awaiting'
  const [classLevel, setClassLevel] = useState('B4')
  const [subject, setSubject] = useState('Science')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [myChallenge, setMyChallenge] = useState(null)
  const [questions, setQuestions] = useState([])
  const [compare, setCompare] = useState(null)

  // Live duel room keyed by the challenge code. Connecting here lets the
  // creator see the friend arrive before either starts, and lets the joiner
  // see they are in the right room. Display-only — scoring never goes via WS.
  const duel = useDuelRoom(myChallenge?.code, user?.nickname)
  const others = duel.players.filter((name) => name !== user?.nickname)

  function switchMode(next) {
    setError('')
    setMyChallenge(null)
    setQuestions([])
    setCompare(null)
    setMode(next)
  }

  async function createChallenge() {
    if (isGuest) { setError('Sign in to create a challenge'); return }
    setLoading(true); setError('')
    try {
      const res = await api.challenge.create({ class_level: classLevel, subject }, token)
      setMyChallenge(res)
      setMode('awaiting')
    } catch (e) {
      setError(e.message || 'Failed to create challenge')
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
    } catch (e) {
      setError(e.message || 'Invalid or expired challenge code')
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
    } catch (e) {
      setError(e.message || 'Could not load questions')
    } finally {
      setLoading(false)
    }
  }

  async function compareScores() {
    if (!myChallenge) return
    setLoading(true)
    try {
      const res = await api.challenge.compare(myChallenge.code)
      setCompare(res)
      setMode('compare')
    } catch (e) {
      setError(e.message || 'Could not load leaderboard')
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
      <motion.div className="card" variants={fadeUp} custom={0} initial="hidden" animate="show">
        <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-display)', fontSize: 26, fontWeight: 800 }}>
          Live duel
        </h2>
        <p className="hint" style={{ margin: '0 0 16px' }}>
          Answer the same 12 questions and follow your friend’s progress live.
        </p>

        <div className="tabs" style={{ marginBottom: 16 }}>
          <button className={`tab ${mode === 'create' ? 'active' : ''}`} disabled={loading} onClick={() => switchMode('create')}>
            Create challenge
          </button>
          <button className={`tab ${mode === 'join' ? 'active' : ''}`} disabled={loading} onClick={() => switchMode('join')}>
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
                    disabled={loading || isGuest}>
                    {CLASSES.map(c => <option key={c} value={c}>Class {c}</option>)}
                  </select>
                </label>
                <label>
                  Subject
                  <select value={subject} onChange={e => setSubject(e.target.value)}
                    disabled={loading || isGuest}>
                    {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              </div>
            </div>
            <button className="btn primary" onClick={createChallenge} disabled={loading || isGuest}
              whileTap={{ scale: 0.97 }}>
              {loading ? 'Creating...' : '🎯 Create challenge'}
            </button>
            {isGuest && (
              <p className="hint" style={{ marginTop: 8, color: 'var(--red)' }}>
                <button className="link" onClick={() => nav('/login', { state: { duel: true } })}>Sign in to create a challenge</button>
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
                  onChange={e => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A1B2C3"
                  maxLength={6}
                  style={{ fontFamily: 'var(--font-display)', fontWeight: 800, letterSpacing: 4, fontSize: 22 }}
                  disabled={loading}
                  autoFocus
                />
              </label>
            </div>
            <button className="btn primary" onClick={joinChallenge} disabled={loading || !code.trim()}
              whileTap={{ scale: 0.97 }}>
              {loading ? 'Joining...' : '🎮 Join challenge'}
            </button>
          </motion.div>
        )}

        {/* ERROR */}
        {error && (
          <motion.p className="err" variants={fadeUp} custom={2} initial="hidden" animate="show">
            ❌ {error}
          </motion.p>
        )}

        {/* CREATED CHALLENGE — share code */}
        {myChallenge && mode === 'awaiting' && (
          <motion.div variants={fadeUp} custom={2} initial="hidden" animate="show">
            <p className="hint" style={{ margin: '0 0 8px' }}>Your challenge is ready! Share this code with your friend:</p>
            <CodeDisplay code={myChallenge.code} />
            <DuelLobby duel={duel} others={others} />
            <div className="challenge-meta">
              <span>🏫 Class {myChallenge.class_level}</span>
              <span>📚 {myChallenge.subject}</span>
              <span>📝 12 questions</span>
              <span>⏰ 24 hours</span>
            </div>
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn primary" onClick={loadQuestions} disabled={loading}
                whileTap={{ scale: 0.97 }}>
                {questions.length > 0 ? `📖 Load my ${questions.length} questions` : '📖 Load my questions'}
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
              You have {questions.length} {myChallenge?.subject} questions for Class {myChallenge?.class_level}.
              Your friend uses the same code to get the exact same questions.
            </p>
            <DuelLobby duel={duel} others={others} />
            <div className="row">
              <button className="btn primary" onClick={startQuiz} whileTap={{ scale: 0.97 }}>
                ▶ Start my quiz
              </button>
              <button className="btn" onClick={compareScores} disabled={loading} whileTap={{ scale: 0.97 }}>
                {loading ? 'Loading...' : '🏅 Check leaderboard'}
              </button>
              <button className="btn" disabled={loading} onClick={() => switchMode('create')} whileTap={{ scale: 0.97 }}>
                New challenge
              </button>
            </div>
          </motion.div>
        )}

        {/* COMPARE LEADERBOARD + HEAD-TO-HEAD CARD (Upgrade 9) */}
        {compare && mode === 'compare' && (
          <motion.div variants={fadeUp} custom={2} initial="hidden" animate="show">
            {/* --- Head-to-head card --- */}
            {compare.leaderboard.length >= 2 && (
              <div className="hh-card">
                <h3 style={{ margin: "16px 0 8px", fontSize: 18, fontFamily: 'var(--font-display)', fontWeight: 800 }}>
                  🥊 You vs Friend
                </h3>
                {(() => {
                  const sorted = [...compare.leaderboard].sort((a, b) => b.score - a.score)
                  const me = sorted.find(e => e.is_creator)
                  const friend = sorted.find(e => !e.is_creator)
                  if (!me || !friend) return null
                  const meWon = me.score > friend.score
                  const friendWon = friend.score > me.score
                  const emoji = meWon ? '🏆' : friendWon ? '😅' : '🤝'
                  const title = meWon ? 'You won!' : friendWon ? `${friend.nickname} won!` : 'It\'s a tie!'
                  const streakBadge = e => e.max_streak ? `🔥 best streak ${e.max_streak}` : ''
                  return (
                    <div className="hh-cols">
                      <div className={`hh-col${meWon ? ' winner' : ''}`}>
                        <div className="hh-you-badge">
                          <span className="hh-you-label">You</span>
                          <span className="hh-you-nick">{me.nickname}</span>
                        </div>
                        <div className="hh-score-big">{me.score}<span className="hh-score-unit">pts</span></div>
                        <div className="hh-stats">
                          <span>{me.correct}/{me.total} correct</span>
                          <span>{me.accuracy}%</span>
                          {streakBadge(me) && <span>{streakBadge(me)}</span>}
                        </div>
                      </div>
                      <div className="hh-vs">
                        <span className="hh-vs-emoji">{emoji}</span>
                        <span className="hh-vs-title">{title}</span>
                      </div>
                      <div className={`hh-col${friendWon ? ' winner' : ''}`}>
                        <div className="hh-friend-badge">
                          <span className="hh-friend-label">Friend</span>
                          <span className="hh-friend-nick">{friend.nickname}</span>
                        </div>
                        <div className="hh-score-big">{friend.score}<span className="hh-score-unit">pts</span></div>
                        <div className="hh-stats">
                          <span>{friend.correct}/{friend.total} correct</span>
                          <span>{friend.accuracy}%</span>
                          {streakBadge(friend) && <span>{streakBadge(friend)}</span>}
                        </div>
                      </div>
                    </div>
                  )
                })()}
              </div>
            )}

            <div className="compare-header">
              <span className="code-tag">{compare.code}</span>
              <h3>Class {compare.class_level} · {compare.subject}</h3>
              <p className="hint">{compare.leaderboard?.length || 0} player{(compare.leaderboard?.length || 0) !== 1 ? 's' : ''} played · {compare.status === 'completed' ? '✅ Finished' : '⏳ In progress'}</p>
            </div>

            {(!compare.leaderboard || compare.leaderboard.length === 0) ? (
              <p className="hint" style={{ textAlign: 'center', marginTop: 16 }}>
                No scores yet. Play a quiz and come back!
              </p>
            ) : (
              <div className="lb-list">
                {compare.leaderboard.map((entry, i) => (
                  <LBRow key={entry.session_id || i} entry={entry} i={i} isYou={entry.is_creator} />
                ))}

              </div>
            )}

            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn primary" onClick={() => setMode('awaiting')} whileTap={{ scale: 0.97 }}>
                Back to code
              </button>
              <button className="btn" disabled={loading} onClick={() => switchMode('create')} whileTap={{ scale: 0.97 }}>
                New challenge
              </button>
            </div>
          </motion.div>
        )}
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
