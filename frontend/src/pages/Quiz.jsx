import { ThemeMark, ThemeProgress } from '../components/ThemeArt.jsx'
import { accountTheme } from '../rewards.js'
import ListeningPlayer from '../components/ListeningPlayer.jsx'
import { isDictation, isListening, supportsListening, validAudio, validListeningSet } from '../listening.js'
import CalculationAnswer from '../components/CalculationAnswer.jsx'
import { isCalculation, supportsCalculations, validCalculationSet } from '../calculations.js'
import { Icon } from '../components/Icon.jsx'
import ReadingPanel from '../components/ReadingPanel.jsx'
import { answerClock, isReading, supportsReading, validReadingSet } from '../reading.js'
import { diagramAlt } from '../diagramAlt.js'
import InteractiveAnswer from '../components/InteractiveAnswer.jsx'
import { isInteractive, isPair, validPairColumns, validSelection } from '../interactiveAnswers.js'
import BlankAnswer from '../components/BlankAnswer.jsx'
import PracticeFeedback from '../components/PracticeFeedback.jsx'
import DuelChat from '../components/DuelChat.jsx'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api, mediaUrl } from '../api.js'
import { useDuelRoom, useRivalResult } from '../duel.js'
import { duelReceipt, savedDuelResult } from '../duelResult.js'
import Mascot, { useStillMascots } from '../components/Mascot.jsx'
import Campus from '../components/Campus.jsx'
import WalkingMascot from '../components/WalkingMascot.jsx'
import { playSound } from '../sound.js'
import { buildOfflineResult, getOfflinePack, getOfflinePackById, offlineMediaUrls, recordOfflineAttempt } from '../offlinePractice.js'
import {
  baseQuestionPoints,
  buildRevisionItems,
  PERFECT_RUN_TARGET,
  perfectRunProgress,
  questionBadge,
  questionPoints,
  streakMultiplier,
} from '../quizRules.js'

// Let the server schedule reviews once the shortest interval has elapsed.
const sessionSeen = new Map()
let sessionPlayer
function recentIds(player) {
  if (player !== sessionPlayer) sessionSeen.clear()
  sessionPlayer = player
  const cutoff = Date.now() - 10 * 60 * 1000
  for (const [id, time] of sessionSeen) {
    if (time <= cutoff) sessionSeen.delete(id)
  }
  return [...sessionSeen.keys()]
}

const terminalQuizStatuses = new Set([400, 401, 403, 404, 409, 410, 422])

function duelFeedback(q, answer) {
  if (!q || answer?.question_id !== q.id || !Number.isInteger(answer.selected_index)
      || !Number.isInteger(answer.correct_index) || q.options[answer.selected_index] == null
      || q.options[answer.correct_index] == null || !Number.isFinite(answer.elapsed_ms)
      || answer.is_correct !== (answer.selected_index === answer.correct_index)) {
    throw new Error('Could not verify your saved duel answers. Reload to try again.')
  }
  return {
    question_id: q.id, selected_index: answer.selected_index, correct_index: answer.correct_index,
    is_correct: answer.is_correct, explanation: answer.explanation || null,
    question: q.question, options: q.options,
    points: answer.is_correct ? baseQuestionPoints(q.difficulty) : 0,
  }
}

export default function Quiz() {
  const [params] = useSearchParams()
  const { user, loading } = useAuth()
  const nav = useNavigate()
  const roomCode = params.get('offline') === 'true' ? null : params.get('challenge')?.toUpperCase()
  // Keep private answers out of browser history. Revalidate after an account
  // change or an offline restart, without disturbing other quiz modes.
  if (roomCode && !user) {
    if (loading) return <div className="screen center" role="status">Opening duel…</div>
    return (
      <div className="screen center">
        <p>Connect with the same account or guest session to resume your duel.</p>
        <button className="btn" onClick={() => nav(0)}>Retry connection</button>
        <button className="btn" onClick={() => nav('/challenge')}>Duel room</button>
      </div>
    )
  }
  return <QuizRound key={roomCode ? `${roomCode}:${user.id}` : 'quiz'} roomCode={roomCode} />
}

function AccountChanged() {
  const { refreshUser, user } = useAuth()
  const nav = useNavigate()
  const [status, setStatus] = useState('checking')
  useEffect(() => {
    let active = true
    refreshUser().then(() => {
      if (active) setStatus('ready')
    }).catch(error => {
      if (active) setStatus(error.status === 401 ? 'ready' : 'failed')
    })
    return () => { active = false }
  }, [refreshUser])
  return (
    <div className="screen center">
      <p role="alert">Your account changed. This quiz is paused.</p>
      {status === 'checking' && <p role="status">Checking your account…</p>}
      {status === 'ready' && <>
        <p>{user ? `Now playing as ${user.nickname}` : 'You are signed out.'}</p>
        <button className="btn primary" onClick={() => nav(user ? '/play' : '/', { replace: true })}>
          {user ? 'Choose a quiz' : 'Sign in or play as guest'}
        </button>
      </>}
      {status === 'failed' && <button className="btn" onClick={() => window.location.replace('/')}>Reload account</button>}
    </div>
  )
}

function QuizRound({ roomCode }) {
  const still = useStillMascots()
  const { token, user, loading: authLoading, refreshUser } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const offline = params.get('offline') === 'true'
  const [challenge, setChallenge] = useState(null)
  const duelTimer = useRef(null)
  const [offlinePack, setOfflinePack] = useState(null)
  const [offlineMedia, setOfflineMedia] = useState({})
  const [pack, setPack] = useState(null)
  const [idx, setIdx] = useState(0)
  const [selected, setSelected] = useState(null)
  const [reveal, setReveal] = useState(null)
  const [locked, setLocked] = useState(false)
  const [answers, setAnswers] = useState([])
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [submitBlocked, setSubmitBlocked] = useState(false)
  const [duelCheck, setDuelCheck] = useState(false)
  const [misses, setMisses] = useState([])
  const [gradedOutcomes, setGradedOutcomes] = useState([])
  const [recalled, setRecalled] = useState(false)
  const [attempt, setAttempt] = useState(null)
  const attemptId = attempt?.id
  const dailyPractice = attempt?.dailyPractice === true
  const [accountChanged, setAccountChanged] = useState(false)
  const [startedAt, setStartedAt] = useState(null)
  const completedAt = useRef(null)
  const clock = useRef(null)
  const [passageOpen, setPassageOpen] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [mascot, setMascot] = useState('thinking')
  const [streak, setStreak] = useState(0)
  const [combo, setCombo] = useState(1)
  const [popScore, setPopScore] = useState(null)
  const [hasSeenReveal, setHasSeenReveal] = useState(false)
  const [checkError, setCheckError] = useState('')
  const [checkBlocked, setCheckBlocked] = useState(false)
  const pendingAnswer = useRef(null)
  const checking = useRef(false)
  const advancing = useRef(false)
  const submissionInFlight = useRef(false)
  const submissionPayload = useRef(null)
  const mounted = useRef(false)
  const soundedQuestion = useRef(null)
  // Keep the locked feedback for review. Older submit replies can omit
  // the best streak, so retain the maximum observed during the round.
  const [bestStreak, setBestStreak] = useState(0)
  const [review, setReview] = useState([])

  // Duel mode: the same challenge code opens a display-only WebSocket room so
  // each player can see the other's progress. The official score still comes
  // from the challenge submit endpoint — never from this socket.
  const duel = useDuelRoom(roomCode, user?.nickname)
  const savedRival = useRivalResult(roomCode, user?.id, duel.scoreRevision, pack?.length)
  const liveCorrect = review.reduce((n, f) => n + (f.is_correct ? 1 : 0), 0)
  const liveScore = review.reduce((n, f) => n + (f.points || 0), 0)

  const selection = {
    class_level: params.get('class_level') || 'B4', subject: params.get('subject'),
    daily: params.get('daily') === 'true', offline,
  }
  const listening = !challenge && !roomCode && params.get('listening') === 'true'
    && supportsListening(selection)
  const reading = !listening && !challenge && !roomCode && params.get('reading_passages') === 'true'
    && supportsReading(selection)
  const calculations = !challenge && !roomCode && params.get('calculations') === 'true'
    && supportsCalculations(selection)
  const shortPractice = !reading && !calculations && !listening && !offline && !roomCode && !challenge && params.get('practice') === 'short'
    && params.get('daily') !== 'true' && params.get('perfect_run') !== 'true'
  const cfg = offline
    ? {
        class_level: offlinePack?.config?.class_level || 'B4',
        subject: offlinePack?.config?.subject || 'Mixed',
        topic: offlinePack?.config?.topic || undefined,
        sub_topic: offlinePack?.config?.sub_topic || undefined,
        count: offlinePack?.questions?.length || 12,
        daily: false,
      }
    : {
        class_level: challenge ? challenge.class_level : (params.get('class_level') || 'B4'),
        subject: challenge ? challenge.subject : (params.get('subject') || 'Mathematics'),
        ...(listening ? { listening: true, transcript_assist: params.get('transcript_assist') === 'true' }
          : reading ? { reading_passages: true } : calculations ? { calculations: true } : {
          topic: params.get('topic') || undefined,
          sub_topic: params.get('sub_topic') || undefined,
        }),
        count: challenge ? (challenge.questions?.length || 12) : shortPractice ? 5 : 12,
        daily: params.get('daily') === 'true',
      }

  // Presentation only for a normal Free Play round. The server still chooses
  // and grades the pack; daily, offline and duel rounds ignore this flag.
  const perfectRun = !offline && !challenge && !roomCode && !cfg.daily
    && params.get('perfect_run') === 'true'

  async function load(signal) {
    completedAt.current = null
    setLoading(true); setErr('')
    try {
      // Offline mode: use the pack saved in IndexedDB/localStorage. Nothing is
      // fetched from the API, so this works with the network switched off.
      if (offline) {
        const packId = params.get('pack')
        const saved = packId ? await getOfflinePackById(packId) : await getOfflinePack()
        if (signal.aborted) return
        const usable = saved?.questions?.length
          && saved.questions.every((q) => Number.isInteger(q.answer_index))
        if (!usable) {
          throw new Error(packId
            ? 'That saved pack is no longer on this device. Pick another pack from your offline library.'
            : 'No usable offline pack was found on this device. Download one while online first.')
        }
        // Never start the timer or accept answers without a required diagram.
        const media = await offlineMediaUrls(saved.questions)
        const release = () => Object.values(media).forEach(url => URL.revokeObjectURL(url))
        if (signal.aborted) return release()
        if (saved.questions.some(q => q.image_url && !media[q.id])) {
          release()
          throw new Error('This pack needs missing diagrams. Reconnect and choose Restore diagrams in your offline library, or pick another pack.')
        }
        signal.addEventListener('abort', release, { once: true })
        setOfflineMedia(media)
        setOfflinePack(saved)
        setPack(saved.questions)
        setStartedAt(Date.now())
        return
      }
      if (roomCode) {
        const round = await api.challenge.play(roomCode, { action: 'resume' }, user.id, token, signal)
        if (signal.aborted) return
        const { questions, answers: saved } = round
        if (round.code !== roomCode || !Array.isArray(questions) || !questions.length
            || !Array.isArray(saved) || saved.length > questions.length
            || !Number.isFinite(round.elapsed_ms)) {
          throw new Error('Could not restore this duel. Reload to try again.')
        }
        const history = saved.map((answer, index) => duelFeedback(questions[index], answer))
        let run = 0
        let best = 0
        for (const answer of history) {
          run = answer.is_correct ? run + 1 : 0
          best = Math.max(best, run)
        }
        const now = Date.now()
        const complete = saved.length === questions.length
        const last = saved.at(-1)
        duelTimer.current = { start: now - round.elapsed_ms, frozen: complete ? last.elapsed_ms : null }
        setChallenge({ code: roomCode, class_level: round.class_level, subject: round.subject, questions })
        setPack(questions)
        setStartedAt(now)
        setIdx(complete ? questions.length - 1 : saved.length)
        setAnswers(saved)
        setReview(history)
        setStreak(run)
        setBestStreak(best)
        if (complete) {
          // A reload between the final choice and See results cannot replay it.
          setSelected(last.selected_index)
          setLocked(true)
          setReveal(last)
          setHasSeenReveal(true)
        }
        return
      }
      // Browser exclusions could turn an eligible 12-question selection into
      // a short pack. The server still prefers unseen items and grades normally.
      const filters = cfg.daily || perfectRun || reading || calculations || listening ? cfg : { ...cfg, exclude_ids: recentIds(user?.id) }
      let issued
      try {
        issued = await api.packWithAttempt(filters, token, signal, user?.id)
      } catch (e) {
        if (signal.aborted) return
        if (filters.exclude_ids?.length && /No questions found|404/.test(e.message)) {
          sessionSeen.clear()
          issued = await api.packWithAttempt(cfg, token, signal, user?.id)
        } else { throw e }
      }
      if (signal.aborted) return
      // Fail closed if an older server ignored the opt-in, or an ordinary
      // pack contains a calculation without its answer rules.
      if (listening ? !validListeningSet(issued.questions, cfg) : issued.questions.some(isListening)) {
        throw new Error('Could not load the listening questions. Please try again.')
      }
      if (calculations ? !validCalculationSet(issued.questions, cfg.class_level)
        : issued.questions.some(isCalculation)) {
        throw new Error('Could not load the calculation questions. Please try again.')
      }
      if (reading && !validReadingSet(issued.questions)) {
        throw new Error('Could not load a complete reading set. Please try again.')
      }
      if (issued.questions.some(item => isPair(item) && !validPairColumns(item))) {
        throw new Error('Could not load all four pairs. Please try another round.')
      }
      if (reading) setPassageOpen(true)
      if (!cfg.daily && !reading && !calculations && !listening) issued.questions.forEach((q) => sessionSeen.set(q.id, Date.now()))
      setAttempt({ id: issued.attemptId, ownerId: issued.ownerId, dailyPractice: issued.dailyPractice })
      setPack(issued.questions); setStartedAt(Date.now())
    } catch (e) {
      if (!signal.aborted) {
        if (roomCode && [409, 410].includes(e.status)) {
          // A restart may have happened after commit but before the receipt.
          // Pending choices are removed on commit. Never invent a review.
          try {
            const board = await api.challenge.compare(roomCode, signal, user.id)
            const saved = savedDuelResult(board, roomCode, user.id)
            if (signal.aborted) return
            if (saved) {
              nav('/summary', { replace: true, state: {
                result: { ...saved, _owner_id: user.id, challenge: { code: roomCode }, feedback: [], recovered: true },
                cfg: { class_level: board.class_level, subject: board.subject },
              } })
              return
            }
          } catch (lookupError) {
            if (signal.aborted) return
            setErr(lookupError.status === 409 ? lookupError.message : 'Could not check your result. Reconnect and retry.')
            return
          }
        }
        if (!offline && !roomCode && e.status === 409) {
          setAccountChanged(true)
          return
        }
        setErr(e.message)
        playSound('error')
      }
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const canLoad = offline || !authLoading
  useEffect(() => {
    if (!canLoad) return
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [canLoad])

  useEffect(() => {
    if (!pack?.[idx] || !startedAt) return
    const key = `question:${startedAt}:${idx}`
    if (soundedQuestion.current === key) return
    soundedQuestion.current = key
    playSound(idx === 0 ? 'start' : 'next', { key })
  }, [pack, idx, startedAt])

  useEffect(() => {
    if (!pack) return
    // A long sequence or its explanation can leave the next prompt above
    // the viewport. Keep the start of the question in reach on phones.
    if (idx) window.scrollTo(0, 0)
    const start = duelTimer.current?.start ?? Date.now()
    if (duelTimer.current?.frozen != null) {
      setElapsed(Math.floor(duelTimer.current.frozen / 1000))
      return
    }
    pendingAnswer.current = null
    checking.current = false
    advancing.current = false
    if (isCalculation(pack[idx]) || isListening(pack[idx])) {
      clock.current = null
      return
    }
    clock.current = answerClock(start, pack[idx]?.passage?.position === 1)
    setElapsed(Math.floor(clock.current.seconds(Date.now())))
    const t = setInterval(() => {
      if (!pendingAnswer.current) setElapsed(Math.floor(clock.current.seconds(Date.now())))
    }, 1000)
    return () => clearInterval(t)
  }, [idx, pack])

  // Broadcast display progress after every answer / question change.
  useEffect(() => {
    if (!roomCode || !pack || duel.status !== 'open') return
    duel.sendProgress({
      index: review.length,
      total: pack.length,
      correct: liveCorrect,
      score: liveScore,
    })
  }, [roomCode, pack, review.length, liveCorrect, liveScore, duel.status, duel.sendProgress])

  // A reconnect can also refresh the identity during an issued round.
  // Never silently acquire a second attempt on behalf of that learner.
  if (attempt && !user && attempt.ownerId != null && navigator.onLine === false) {
    return <div className="screen center" role="status">Reconnect to continue this quiz with the same account.</div>
  }
  if (accountChanged || (attempt && attempt.ownerId !== (user?.id ?? null))) {
    return <AccountChanged />
  }
  if (loading) return <div className="screen center"><div className="spinner" /> <p>Loading questions…</p></div>
  if (err) return (
    <div className="screen center">
      <p className="err">{err}</p>
      {roomCode && <button className="btn" onClick={() => nav(0)}>Retry duel</button>}
      <button className="btn" onClick={() => nav(roomCode ? '/challenge' : offline ? '/choose-quiz?offline=true' : '/play')}>
        Back to selection
      </button>
    </div>
  )
  if (!pack) return null

  const q = pack[idx]
  const practice = !challenge && !roomCode && !cfg.daily
  // Offer only one earlier miss after two intervening answers. Keep its
  // feedback on screen until Next, even when the player retries it.
  const recall = misses[0]?.index <= idx - 2 ? misses[0] : null
  const isLast = idx === pack.length - 1
  const answered = answers.length > idx
  const isTF = q.question_type === 'true_false' || q.options.length === 2
  const perfectProgress = perfectRunProgress(gradedOutcomes, pack.length)
  const perfectRunShortPack = perfectRun && pack.length < PERFECT_RUN_TARGET
  const perfectRunMessage = perfectRunShortPack
    ? `This practice round has ${pack.length} question${pack.length === 1 ? '' : 's'}. A Perfect Run needs ${PERFECT_RUN_TARGET} out of ${PERFECT_RUN_TARGET}.`
    : perfectProgress.complete
      ? 'All 12 right! Finish the round to see your result.'
      : perfectProgress.stillPossible
        ? `${perfectProgress.correct} correct so far. Keep going — every remaining answer counts.`
        : 'Try for 12/12 next round. Every answer still counts, and you can practice missed questions at the end.'

  const readingOnly = passageOpen && !reveal
  function togglePassage(open) {
    if (!reveal) clock.current?.setPaused(open, Date.now())
    setPassageOpen(open)
  }

  const interactive = isInteractive(q)
  const typed = q.question_type === 'fill_blank' || isCalculation(q) || isDictation(q)
  const formatLabel = {
    calculation: 'Mathematical calculation',
    matching: 'Match the pairs',
    diagram_label: 'Label the diagram',
    multi_select: 'Multiple correct answers',
    ordering: 'Arrange in order',
    fill_blank: 'Fill in the blank',
    blank_choice: 'Choose the missing answer',
    picture_id: 'Picture identification',
  }[q.question_type]

  async function choose(i, retry = false) {
    if (readingOnly || checking.current || advancing.current || answered || reveal || checkBlocked) return
    if (retry) {
      if (!pendingAnswer.current || pendingAnswer.current.index !== i) return
    } else {
      if (locked || pendingAnswer.current) return
      const seconds = clock.current?.seconds(Date.now()) ?? null
      pendingAnswer.current = { index: i, seconds }
      setSelected(i)
      if (seconds !== null) setElapsed(Math.floor(seconds))
    }

    checking.current = true
    setLocked(true)
    setCheckError('')
    const response = interactive ? { selected_index: -1, selected_indices: i }
      : typed ? { selected_index: -1, answer_text: i } : { selected_index: i }
    const seconds_taken = pendingAnswer.current.seconds
    let checked, duelReview
    try {
      checked = offline
        ? { is_correct: i === q.answer_index, correct_index: q.answer_index, explanation: q.explanation }
        : challenge
          ? await api.challenge.play(roomCode, { action: 'answer', question_id: q.id, selected_index: i }, user.id, token)
          : await api.check({ question_id: q.id, ...response, ...(attemptId ? { attempt_id: attemptId } : {}) }, token)
      if (!mounted.current) return
      if (challenge) {
        duelReview = duelFeedback(q, checked)
        if (checked.selected_index !== i || !Number.isFinite(checked.next_elapsed_ms)) {
          throw new Error('Could not verify the saved answer.')
        }
        duelTimer.current = { start: Date.now() - checked.next_elapsed_ms }
        setElapsed(Math.floor(checked.elapsed_ms / 1000))
      }
      if (typeof checked?.is_correct !== 'boolean' || !Number.isInteger(checked.correct_index)
          || (isListening(q) && (!validAudio(checked.audio) || q.audio.url !== checked.audio.url))
          || (interactive && !validSelection(q, checked.correct_indices))
          || (typed && !checked.review_options?.[checked.correct_index])) {
        throw new Error('Invalid answer feedback')
      }
    } catch (error) {
      if (!mounted.current) return
      // Keep the exact selection and original answer time. Neither advance nor
      // append an answer until the server confirms it.
      const terminal = terminalQuizStatuses.has(error.status)
      setCheckBlocked(terminal)
      setCheckError(terminal
        ? (error.message || 'This quiz is no longer available. Start a new quiz to continue.')
        : 'Could not check your answer. Check your connection and retry.')
      playSound('error')
      checking.current = false
      return
    }

    const { is_correct, correct_index, explanation } = checked
    const newStreak = is_correct ? streak + 1 : 0
    const newCombo = challenge || dailyPractice ? 1 : streakMultiplier(newStreak)
    const pts = is_correct && !dailyPractice
      ? (challenge ? baseQuestionPoints(q.difficulty) : questionPoints(q.difficulty, seconds_taken, newStreak))
      : 0
    setStreak(newStreak)
    setCombo(newCombo)
    setReveal(checked)
    if (practice && !is_correct) {
      setMisses(prev => [...prev, {
        index: idx, question: {
          ...q, ...(typed && { options: checked.review_options }),
          ...(isListening(q) && { audio: checked.audio }),
        },
        correct_index, correct_indices: checked.correct_indices, explanation, evidence: checked.evidence,
      }])
    }
    if (practice && !offline) {
      // Record the first graded outcome once. A later recall retry does not
      // append or replace this outcome, so it cannot alter the goal count.
      setGradedOutcomes(prev => (
        prev.some((outcome) => String(outcome.question_id) === String(q.id))
          ? prev
          : [...prev, { question_id: q.id, is_correct }]
      ))
    }
    if (is_correct) {
      setBestStreak((b) => Math.max(b, newStreak))
      setMascot('celebrate')
      // One outcome cue per answer. A milestone replaces the ordinary
      // correct tone instead of stacking three celebrations on every answer.
      playSound([3, 5, 8, 12].includes(newStreak) ? 'streak'
        : newCombo > combo ? 'combo' : 'correct')
      if (pts > 0) { setPopScore({ pts, combo: newCombo }); setTimeout(() => setPopScore(null), 900) }
    } else {
      setMascot('encourage')
      playSound('wrong')
    }
    if (duelReview) setReview(prev => [...prev, duelReview])
    setAnswers((prev) => [...prev, { question_id: q.id, ...response, seconds_taken }])
    setHasSeenReveal(true)
    checking.current = false
  }

  async function submit(finalAnswers) {
    if (submissionInFlight.current) return
    submissionInFlight.current = true
    setSubmitError(''); setSubmitBlocked(false)
    // History can survive a full reload. Only the document that completed
    // this round may announce it; revisiting a saved result stays quiet.
    const audioState = { audioTimeOrigin: performance.timeOrigin, audioEventId: `result:${startedAt}` }
    completedAt.current ??= new Date().toISOString()
    if (offline) {
      setSubmitting(true); setErr('')
      try {
        const result = buildOfflineResult(pack, finalAnswers, {
          pack_id: offlinePack?.id,
          config: offlinePack?.config,
        })
        result._owner_id = user?.id ?? null
        result._played_at = completedAt.current
        try { await recordOfflineAttempt(offlinePack?.id, result) } catch {}
        try { localStorage.setItem('kwizbox_last_result', JSON.stringify(result)) } catch {}
        try { localStorage.setItem('kwizbox_last_cfg', JSON.stringify(cfg)) } catch {}
        nav('/summary', { state: { result, cfg, ...audioState } })
      } catch (e) {
        setErr(e.message)
        playSound('error')
        setSubmitting(false)
      } finally {
        submissionInFlight.current = false
      }
      return
    }
    setSubmitting(true); setErr('')
    const duration_seconds = startedAt ? Math.round((Date.now() - startedAt) / 1000) : undefined
    // Best in-quiz streak: `streak` only holds the current run (0 after a wrong
    // answer), so use the tracked maximum — `answers` has no per-answer streak.
    const max_streak = Math.max(bestStreak, streak)
    if (challenge) {
      try {
        let receipt
        if (!duelCheck) {
          // Every retry submits the same locked array. A failed POST leaves
          // the outcome unknown until a player-bound lookup succeeds.
          submissionPayload.current ??= {
            code: challenge.code, player: user.id,
            answers: finalAnswers.map(({ question_id, selected_index }) => ({ question_id, selected_index })),
          }
          try {
            const res = await api.challenge.submit(submissionPayload.current, token)
            receipt = duelReceipt(res, finalAnswers.length)
          } catch {
            if (!mounted.current) return
            setDuelCheck(true)
          }
        }
        if (!receipt) {
          const board = await api.challenge.compare(challenge.code, undefined, user.id)
          if (!mounted.current) return
          receipt = savedDuelResult(board, challenge.code, user.id, finalAnswers.length)
          if (!receipt) {
            const retry = board.retry_available === true
            setDuelCheck(false)
            setSubmitBlocked(!retry)
            setSubmitError(retry
              ? 'Your score has not been saved. Your answers are locked. Retry to save them.'
              : 'No score was saved and this duel can no longer accept these answers.')
            return
          }
        }
        if (!mounted.current) return
        duel.sendFinished({
          index: receipt.total, total: receipt.total, correct: receipt.correct, score: receipt.score,
        })
        const result = {
          ...receipt, streak: receipt.streak ?? max_streak,
          _owner_id: user.id, _played_at: completedAt.current,
          feedback: review, challenge: { code: challenge.code },
        }
        refreshUser().catch(() => {})
        try { localStorage.setItem('kwizbox_last_result', JSON.stringify(result)) } catch {}
        try { localStorage.setItem('kwizbox_last_cfg', JSON.stringify(cfg)) } catch {}
        nav('/summary', { state: { result, cfg, ...audioState } })
      } catch (error) {
        if (!mounted.current) return
        const blocked = terminalQuizStatuses.has(error.status)
        setDuelCheck(!blocked)
        setSubmitBlocked(blocked)
        setSubmitError(blocked ? error.message : 'Could not check your result. Reconnect and check again.')
      } finally {
        submissionInFlight.current = false
        advancing.current = false
        if (mounted.current) setSubmitting(false)
      }
      return
    }
    try {
      if (!submissionPayload.current) {
        submissionPayload.current = {
          ...cfg, attempt_id: attemptId,
          question_ids: finalAnswers.map(a => a.question_id),
          answers: finalAnswers.map(a => ({ ...a, max_streak })),
          duration_seconds, max_streak,
        }
      }
      const res = await api.submit(submissionPayload.current, token)
      if (!mounted.current) return
      if (attempt.ownerId != null) refreshUser().catch(() => {})
      const summaryCfg = { ...cfg, perfect_run: perfectRun }
      const mediaByQuestionId = Object.fromEntries(
        (pack || [])
          .filter((question) => question?.id != null)
          .map((question) => [question.id, question.image_url || null]),
      )
      const revisionItems = !cfg.daily && !roomCode
        ? buildRevisionItems(res.feedback, mediaByQuestionId)
        : []
      // Tag the result with its owner and keep wallet details out of the
      // shared localStorage cache: another learner signing in on this
      // device must never see this account's balance from a cached result.
      const ownedResult = { ...res, _owner_id: attempt.ownerId, _played_at: completedAt.current }
      const { rewards: _storedRewards, ...storedResult } = ownedResult
      try { localStorage.setItem('kwizbox_last_result', JSON.stringify(storedResult)) } catch (e) {}
      try { localStorage.setItem('kwizbox_last_cfg', JSON.stringify(summaryCfg)) } catch (e) {}
      nav('/summary', {
        state: {
          result: ownedResult, cfg: summaryCfg, revisionItems, revisionTimeOrigin: performance.timeOrigin,
          ...(attempt.ownerId != null && res.session_id > 0 && { reportAttempt: attemptId }), ...audioState,
        },
      })
    } catch (e) {
      if (mounted.current) {
        setSubmitError(e.message || 'Could not save your result. Check your connection and retry.')
        setSubmitBlocked(terminalQuizStatuses.has(e.status))
        playSound('error')
        setHasSeenReveal(true)
        advancing.current = false
      }
    } finally {
      submissionInFlight.current = false
      if (mounted.current) setSubmitting(false)
    }
  }

  const choices = !readingOnly && !interactive && !typed && (
    <div className={`options${isTF ? ' tf' : ''}`}>
      {q.options.map((opt, i) => {
        const isPicked = selected === i
        const correctIdx = reveal?.correct_index
        const showCorrect = reveal && reveal.is_correct && isPicked
        const showWrong = reveal && !reveal.is_correct && isPicked
        const showCorrectAnswer = reveal && !reveal.is_correct && i === correctIdx && i !== selected
        const tfClass = isTF ? (i === 0 ? ' tf-true' : ' tf-false') : ''
        return (
          <motion.button
            key={i}
            className={`option${tfClass}${isPicked ? ' picked' : ''}${showCorrect ? ' correct' : ''}${showWrong ? ' wrong' : ''}${showCorrectAnswer ? ' correct' : ''}`}
            data-sound="none"
            onClick={() => choose(i)}
            disabled={locked || answered || !!reveal}
            initial={still ? false : { opacity: 0.8, x: -4, scale: 1 }}
            animate={showCorrect
              ? { opacity: 1, x: 0, scale: [1, 1.05, 1] }
              : showWrong
              ? { opacity: 1, x: [0, -8, 8, -5, 0], scale: 1 }
              : showCorrectAnswer
              ? { opacity: 1, x: 0, scale: [1, 1.02, 1] }
              : { opacity: 1, x: 0, scale: 1 }}
            transition={{
              duration: still ? 0 : showCorrect || showWrong ? 0.22 : 0.14,
              delay: still || reveal ? 0 : 0.018 * i,
              ease: 'easeOut'
            }}
            whileTap={{ scale: 0.96 }}
          >
            {!isTF && <span className="opt-key">{String.fromCharCode(65 + i)}</span>}
            <span className="opt-text">
              {opt}
              {showCorrect && <span className="opt-mark good"> ✓</span>}
              {showWrong && <span className="opt-mark bad"> ✗</span>}
              {showCorrectAnswer && <span className="opt-mark good"> ✓</span>}
            </span>
          </motion.button>
        )
      })}
    </div>
  )
  // Keep the passage, audio player and specialised answer controls with their feedback.
  const compare = practice && !!reveal && !!choices && !isReading(q) && !isListening(q)

  const theme = accountTheme(user)
  const rival = savedRival || duel.opponent
  const oppTotal = rival?.total || pack.length || 1
  const oppDone = savedRival ? oppTotal : Math.min(rival?.index ?? 0, oppTotal)
  const oppPct = Math.max(0, Math.min(100, Math.round((oppDone / oppTotal) * 100)))

  return (
    <div className="screen quiz" data-answers={theme} data-comparing={compare || undefined}>
      {/* Top: back, progress, counter, timer */}
      <div className="quiz-top">
        <button className="back" onClick={() => nav(challenge ? '/challenge' : offline ? '/choose-quiz?offline=true' : '/play')}>‹ Back</button>
        <ThemeProgress theme={theme} value={idx + 1} total={pack.length} />
        <span className="qcount">{idx + 1}/{pack.length}</span>
        {isCalculation(q) || isListening(q) ? <span className="q-timer" title="Take your time. No speed bonus.">Untimed</span>
          : readingOnly ? <span className="q-timer" role="status">Timer paused</span>
          : <span className={`q-timer${!challenge && !dailyPractice && elapsed <= 12 ? ' fast' : ''}`} title={dailyPractice ? 'Time on this question' : challenge ? (idx ? 'Time since the previous answer was saved' : 'Time since you started') : 'Answer fast for a speed bonus!'}>
          <Icon name="time" /> {elapsed}s{!challenge && !dailyPractice && elapsed <= 12 && <Icon name="bolt" label="Speed bonus" />}
        </span>}
      </div>

      {offline && (
        <div className="offline-practice-banner" role="status">
          <Icon name="offline" /> Offline practice · answers are checked on this device. Nothing is sent to your account.
        </div>
      )}

      {dailyPractice && (
        <p className="offline-practice-banner" role="status">
          Daily practice · You already scored this selection today. You can review every answer without adding points.
        </p>
      )}

      {perfectRun && (
        <section className="perfect-run-banner" aria-label="Perfect Run progress">
          <div className="perfect-run-head">
            <strong>{perfectRunShortPack ? 'Practice round' : <><Icon name="gem" /> Perfect Run goal</>}</strong>
            <span>{perfectProgress.correct}/{pack.length} correct</span>
          </div>
          {!perfectRunShortPack && (
            <div className="perfect-run-track" aria-hidden="true">
              <span style={{ width: `${perfectProgress.percent}%` }} />
            </div>
          )}
          <p role="status">{perfectRunMessage}</p>
        </section>
      )}

      {/* Live duel strip — rival progress, display only */}
      {roomCode && (
        <div className={`duel-strip ${duel.status}`}>
          <span className={`duel-dot ${duel.status}`} aria-hidden="true" />
          {rival ? (
            <>
              <span className="duel-rival">
                <Icon name={savedRival ? 'finish' : 'duel'} /> {rival.nickname}
              </span>
              <span className="duel-rival-progress">
                {savedRival
                  ? `Finished · ${rival.correct ?? 0}/${oppTotal}`
                  : `${oppDone}/${oppTotal} · ${rival.correct ?? 0} ✓`}
              </span>
              <span className="duel-mini-track" aria-hidden="true">
                <span className="duel-mini-fill" style={{ width: `${oppPct}%` }} />
              </span>
            </>
          ) : (
            <span className="duel-waiting">
              <Icon name="link" /> Share code <b>{roomCode}</b> — waiting for your friend to join…
            </span>
          )}
          {duel.status !== 'open' && <span className="duel-offline">reconnecting…</span>}
        </div>
      )}

      {roomCode && <DuelChat code={roomCode} duel={duel} stage="quiz" />}

      {/* Streak + combo bar */}
      <div className="streak-bar" hidden={!streak && combo <= 1}>
        <div className={`streak-wrap${streak >= 5 ? ' intense' : streak > 0 ? ' active' : ''}`}>
          {streak > 0 && (
            <motion.span
              key={`flame-${streak}`}
              className="streak-flame"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{
                scale: streak >= 5 ? [1, 1.4, 0.95, 1.3, 1] : [1, 1.2, 1],
                opacity: streak >= 5 ? [0.7, 1, 0.85, 1, 0.9] : 1,
              }}
              transition={{
                type: 'spring',
                stiffness: streak >= 5 ? 400 : 300,
                damping: streak >= 5 ? 8 : 12,
                repeat: !still && streak >= 5 ? 1 : 0,
                repeatDelay: 0.15,
              }}
              style={streak >= 5 ? { textShadow: '0 0 20px rgba(255,210,63,0.8), 0 0 40px rgba(255,210,63,0.4)' } : {}}
            ><Icon name="flame" /></motion.span>
          )}
          {streak > 0 && (
            <motion.span
              key={`flame2-${streak}`}
              className="streak-flame streak-flame-2"
              initial={{ scale: 0.3, opacity: 0, rotate: -20 }}
              animate={{
                scale: streak >= 5 ? [0.8, 1.1, 0.7, 1.05, 0.8] : [0.9, 1.05, 0.9],
                opacity: streak >= 5 ? [0.5, 0.9, 0.6, 0.85, 0.5] : 0.7,
                rotate: streak >= 5 ? [-15, 10, -20, 5, -15] : [-5, 5, -5],
              }}
              transition={{
                type: 'spring',
                stiffness: streak >= 5 ? 350 : 250,
                damping: streak >= 5 ? 10 : 14,
                repeat: !still && streak >= 5 ? 1 : 0,
                repeatDelay: 0.1,
                delay: 0.05,
              }}
              style={streak >= 5 ? { textShadow: '0 0 16px rgba(255,179,1,0.7)' } : {}}
            ><Icon name="flame" /></motion.span>
          )}
          <motion.span
            key={streak}
            className="streak-count"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 12 }}
            style={{ color: streak >= 5 ? 'var(--gold)' : 'var(--ink)', fontWeight: streak >= 5 ? 800 : 700 }}
          >
            {streak > 0 ? streak : null}
          </motion.span>
          {streak >= 5 && (
            <motion.span
              className="streak-label"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 300, damping: 14 }}
            >
              {streak >= 8 ? 'ON FIRE!' : 'HOT STREAK!'}
            </motion.span>
          )}
        </div>
        {combo > 1 && (
          <motion.span
            key={combo}
            className="combo-badge"
            initial={{ scale: 0, rotate: -8 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 14 }}
          >COMBO x{combo}!</motion.span>
        )}
      </div>

      {/* Question card */}
      <motion.div
        key={q.id}
        className={interactive ? 'question-card interactive' : 'question-card'}
      >
          <span className="badge">{questionBadge(q, !!reveal)}</span>
          {formatLabel && <p className="question-format">{formatLabel}</p>}
          {q.image_url && !isPair(q) && (
            <div className="q-image-wrap">
              {offline && !offlineMedia[q.id]
                ? <p>{diagramAlt(q.image_url)} · Diagram unavailable offline</p>
                : <img className="q-image" src={offline ? offlineMedia[q.id] : mediaUrl(q.image_url)} alt={diagramAlt(q.image_url)} />}
            </div>
          )}
          {isReading(q) && <ReadingPanel passage={q.passage}
            number={Math.floor(idx / 3) + 1} total={pack.length / 3}
            open={passageOpen} onToggle={togglePassage} disabled={locked && !reveal}
            evidence={reveal?.evidence} />}
          {isListening(q) && <ListeningPlayer audio={reveal?.audio ?? q.audio}
            assisted={cfg.transcript_assist} reveal={!!reveal} />}
          {!readingOnly && <h2>{q.question}</h2>}

          {interactive && (
            <InteractiveAnswer question={q} onAnswer={choose} disabled={locked || answered}
              choice={reveal ? selected : null} correct={reveal?.correct_indices} />
          )}
          {isCalculation(q) ? (
            <CalculationAnswer key={q.id} question={q}
              disabled={locked || answered || !!reveal} onAnswer={choose} />
          ) : typed && (
            <BlankAnswer key={q.id} dictation={isDictation(q)} numeric={q.subject === 'Mathematics'}
              disabled={locked || answered || !!reveal} onAnswer={choose} />
          )}
          {!compare && choices}

          <AnimatePresence>
            {reveal && (
              <motion.div
                className="feedback-line-wrap"
                initial={still ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: still ? 0 : 0.22 }}
              >
                {!compare && (
                  <p className={`feedback-line ${reveal.is_correct ? 'correct' : 'wrong'}`}>
                    {reveal.is_correct
                      ? <><Icon name="correct" /> Nice! Correct!</>
                      : isCalculation(q) && reveal.format_mismatch
                      ? 'Check the requested answer format.'
                      : practice ? 'Not quite. Let’s work it out.' : <><Icon name="wrong" /> Not quite.</>}
                  </p>
                )}
                {practice ? (
                  <PracticeFeedback question={q} reveal={reveal} recall={recall} assisted={cfg.transcript_assist}
                    selected={compare ? selected : null} theme={theme}
                    diagram={recall?.question.image_url && (offline
                      ? offlineMedia[recall.question.id]
                      : mediaUrl(recall.question.image_url))}
                    onRecall={() => setRecalled(true)}
                  />
                ) : !reveal.is_correct && (
                  <p className="feedback-hint" role="status">
                    The tick marks the correct answer.{reveal.explanation && ' See why after this round.'}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

      {/* Floating +pts overlay */}
      <AnimatePresence>
        {popScore && (
          <motion.div
            className="score-pop" role="status"
            initial={still ? false : { opacity: 0, y: 20, scale: 0.6 }}
            animate={still ? { opacity: 1 } : { opacity: 1, y: -40, scale: 1.1 }}
            exit={still ? { opacity: 0 } : { opacity: 0, y: -70, scale: 0.8 }}
            transition={{ duration: still ? 0 : 0.55, ease: 'easeOut' }}
          >
            <ThemeMark theme={theme} /> +{popScore.pts} pts{popScore.combo > 1 ? <> <Icon name="flame" />x{popScore.combo}</> : ''}
          </motion.div>
        )}
      </AnimatePresence>

      {checkError && (
        <div className="next-row" role="alert">
          <p className="err">{checkError}</p>
          {checkBlocked && roomCode
            ? <button className="btn primary" onClick={() => nav(0)}>Reload duel</button>
            : checkBlocked
            ? <button className="btn primary" onClick={() => nav('/play')}>Start a new quiz</button>
            : <button className="btn primary" onClick={() => choose(selected, true)}>Retry answer check</button>}
        </div>
      )}

      {submitError && (
        <div className="next-row" role="alert">
          <p className="err">{submitError}</p>
          {submitBlocked && <button className="btn" onClick={() => nav(roomCode ? '/challenge' : '/play')}>
            {roomCode ? 'Duel room' : 'Start a new quiz'}
          </button>}
        </div>
      )}

      {/* Next / See results button */}
      {hasSeenReveal && !submitBlocked && (
        <motion.div className="next-row" initial={still ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }} transition={still ? { duration: 0 } : { delay: 0.12, type: 'spring', stiffness: 300, damping: 16 }}>
          <motion.button
            className="btn primary big next-btn"
            data-sound="none"
            disabled={submitting}
            onClick={() => {
              if (advancing.current || submitting || !answered || answers.length !== idx + 1) return
              advancing.current = true
              if (isLast) submit(answers)
              else {
                if (recalled) {
                  setMisses(prev => prev.slice(1))
                  setRecalled(false)
                }
                setHasSeenReveal(false)
                setLocked(false); setSelected(null); setReveal(null); setMascot('thinking'); setCheckError('')
                setPassageOpen(pack[idx + 1]?.passage?.position === 1)
                setIdx((cur) => cur + 1)
              }
            }}
            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
          >
            {duelCheck ? (submitting ? 'Checking your result…' : 'Check result again')
              : isLast ? (submitError ? 'Retry saving result' : <>See results <Icon name="target" /></>) : 'Next question →'}
          </motion.button>
        </motion.div>
      )}

      {submitting && <div className="spinner" role="status"
        aria-label={duelCheck ? 'Checking your result' : 'Saving your result'} />}
      {compare && (
        <details className="practice-choices">
          <summary>All answer choices</summary>
          {choices}
        </details>
      )}

      {/* Keep one visible mascot in its own row, clear of the answer controls. */}
      <div className={`quiz-companion${reveal ? ' reacting' : ''}`} aria-hidden="true">
        <Campus compact />
        <div className="quiz-mascot-track">
          <WalkingMascot
            type={['S1', 'S2', 'S3'].includes(cfg.class_level) ? 'shs' : 'youth'}
            gender={user?.avatar?.gender || 'female'}
            size={64}
            reaction={mascot}
            speed={1}
            y={6}
            avatar={user?.avatar}
            classLevel={cfg.class_level}
          />
        </div>
        <div className="mascot-anchor">
          <Mascot type={['S1', 'S2', 'S3'].includes(cfg.class_level) ? 'shs' : 'youth'}
            state={mascot} size={76} gender={user?.avatar?.gender}
            classLevel={cfg.class_level} avatar={user?.avatar} />
        </div>
      </div>
    </div>
  )
}
