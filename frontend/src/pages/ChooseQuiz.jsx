import { CLASSES, classLabel } from '../classLevels.js'
import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { SUBJECTS } from '../subjects.js'
import { resolveCurriculumSelection } from '../quizRules.js'
import Mascot from '../components/Mascot.jsx'
import { cacheOfflineMedia, clearOfflinePack, getOfflinePack, saveOfflinePack } from '../offlinePractice.js'
import { getOfflineShellStatus, offlineShellMessages, refreshOfflineShellStatus, subscribeOfflineShell } from '../offlineShell.js'
import '../offlinePractice.css'


export default function ChooseQuiz() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [cls, setCls] = useState(params.get('class_level') || user?.class_level || '')
  const [subject, setSubject] = useState(params.get('subject') || '')
  const [topic, setTopic] = useState(params.get('topic') || '')
  const [subTopic, setSubTopic] = useState(params.get('sub_topic') || '')
  const offline = params.get('offline') === 'true'
  const daily = !offline && params.get('daily') === 'true'
  const mode = offline ? 'Offline Practice' : daily ? 'Daily Challenge' : 'Free Play'
  const [perfectRun, setPerfectRun] = useState(
    () => !offline && !daily && params.get('perfect_run') === 'true',
  )
  const [curriculum, setCurriculum] = useState(null)
  const [curriculumError, setCurriculumError] = useState('')
  const [curriculumRetry, setCurriculumRetry] = useState(0)
  const curriculumKey = JSON.stringify([cls, subject, offline, daily])
  const loaded = curriculum?.key === curriculumKey
  const byTopic = loaded ? curriculum.byTopic : {}
  const topics = Object.keys(byTopic).sort()
  const subTopics = Array.isArray(byTopic[topic]) ? byTopic[topic].slice().sort() : []
  const loadingTopics = Boolean(cls && subject && !loaded && !curriculumError)
  const [open, setOpen] = useState(null) // 'class' | 'subject' | 'topic' | 'subtopic'
  const [offlinePack, setOfflinePack] = useState(null)
  const [offlineBusy, setOfflineBusy] = useState(false)
  const [offlineMessage, setOfflineMessage] = useState('')
  const [shellStatus, setShellStatus] = useState(getOfflineShellStatus)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    if (!offline) return
    const unsubscribe = subscribeOfflineShell(setShellStatus)
    refreshOfflineShellStatus().then(setShellStatus)
    return unsubscribe
  }, [offline])

  // One curriculum request per class/subject. Preserve valid deep-link
  // selections and ignore obsolete responses from rapid selection changes.
  useEffect(() => {
    let cancelled = false
    setCurriculumError('')
    if (!cls || !subject || !online) return
    api.curriculum.topics(daily, offline)
      .then(data => {
        if (cancelled) return
        const next = data?.[subject]?.[cls] || {}
        const selection = resolveCurriculumSelection(next, topic, subTopic, true)
        setTopic(selection.topic)
        setSubTopic(selection.subTopic)
        setCurriculum({ key: curriculumKey, byTopic: next })
      })
      .catch(() => {
        if (!cancelled) setCurriculumError('Could not load topics. Check your connection and retry.')
      })
    return () => { cancelled = true }
  }, [cls, subject, offline, daily, curriculumRetry, online])

  // Load any pack saved on this device and track connection changes.
  useEffect(() => {
    let cancelled = false
    if (offline) getOfflinePack()
      .then((saved) => { if (!cancelled) setOfflinePack(saved) })
      .catch(() => {})
    const goOnline = () => setOnline(true)
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      cancelled = true
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [offline])

  function toggle(s) {
    if (s === 'topic' && (!cls || !subject)) return
    setOpen(open === s ? null : s)
  }

  function start() {
    if (!ready || !online) return
    const p = new URLSearchParams({ class_level: cls, subject })
    if (topic) p.set('topic', topic)
    if (subTopic) p.set('sub_topic', subTopic)
    if (daily) p.set('daily', 'true')
    if (!offline && !daily && perfectRun) p.set('perfect_run', 'true')
    nav(`/quiz?${p.toString()}`)
  }

  const empty = loaded && subject !== 'Mixed' && topics.length === 0
  const invalidFilter = loaded && ((topic && !topics.includes(topic)) ||
    (subTopic && !subTopics.includes(subTopic)))
  const ready = Boolean(cls && subject && loaded && !empty && !invalidFilter)
  function offlineConfig() {
    const config = { class_level: cls, subject }
    if (topic) config.topic = topic
    if (subTopic) config.sub_topic = subTopic
    return config
  }

  async function downloadOfflinePack() {
    if (!ready) { setOfflineMessage('Pick a class and subject first.'); return }
    if (!online) { setOfflineMessage('Connect to the internet once to save a pack.'); return }
    setOfflineBusy(true)
    setOfflineMessage('Saving questions…')
    try {
      const config = offlineConfig()
      const questions = await api.offlinePack({ ...config, count: 12 })
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('No questions are available for this selection.')
      }
      const saved = { config, questions, created_at: new Date().toISOString() }
      await saveOfflinePack(saved)
      try { await cacheOfflineMedia(questions) } catch {}
      setOfflinePack(saved)
      setOfflineMessage(`${questions.length} questions saved on this device for practice only.`)
    } catch (e) {
      setOfflineMessage(`Could not save an offline pack: ${e.message}`)
    } finally {
      setOfflineBusy(false)
    }
  }

  function startOfflinePractice() {
    if (!offlinePack?.questions?.length) {
      setOfflineMessage('Save a pack while online first.')
      return
    }
    nav('/quiz?offline=true')
  }

  async function removeOfflinePack() {
    setOfflineBusy(true)
    try {
      await clearOfflinePack()
      setOfflinePack(null)
      setOfflineMessage('Saved pack removed from this device.')
    } finally {
      setOfflineBusy(false)
    }
  }

  function formatSavedAt(value) {
    if (!value) return ''
    try {
      return new Date(value).toLocaleString('en-GB', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
      })
    } catch {
      return ''
    }
  }

  /* ===== Inline expandable panel for each section ===== */
  function ClassPanel() {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut', type: 'spring', stiffness: 220, damping: 14 }}
        style={{ overflow: 'hidden' }}
      >
        <div className="inline-panel">
          <div className="inline-panel-head">
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>Class {classLabel(cls)}</span>
          </div>
          <div className="inline-panel-body">
            {CLASSES.map(c => (
              <button
                key={c}
                className={`inline-chip${cls === c ? ' selected' : ''}`}
                onClick={() => { if (c !== cls) { setCurriculum(null); setCurriculumError(''); setTopic(''); setSubTopic(''); setCls(c) } setOpen(null) }}
                style={{ width: '100%', textAlign: 'left' }}
              >
                {classLabel(c)}
                {cls === c && <span className="popup-check">✓</span>}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    )
  }

  function SubjectPanel() {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut', type: 'spring', stiffness: 220, damping: 14 }}
        style={{ overflow: 'hidden' }}
      >
        <div className="inline-panel">
          <div className="inline-panel-head">
            <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>{subject}</span>
          </div>
          <div className="inline-panel-body inline-panel-body-scroll">
            {SUBJECTS.map(s => (
              <button
                key={s}
                className={`inline-chip${subject === s ? ' selected' : ''}`}
                onClick={() => { if (s !== subject) { setCurriculum(null); setCurriculumError(''); setTopic(''); setSubTopic(''); setSubject(s) } setOpen(null) }}
                style={{ width: '100%', textAlign: 'left' }}
              >
                {s}
                {subject === s && <span className="popup-check">✓</span>}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    )
  }

  function TopicPanel() {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut', type: 'spring', stiffness: 220, damping: 14 }}
        style={{ overflow: 'hidden' }}
      >
        <div className="inline-panel">
          <div className="inline-panel-body">
            <button
              className={`inline-chip${topic === '' ? ' selected' : ''}`}
              onClick={() => { setTopic(''); setSubTopic(''); setOpen(null) }}
              style={{ width: '100%', textAlign: 'left' }}
            >
              All topics
              {topic === '' && <span className="popup-check">✓</span>}
            </button>
            {topics.map(t => (
              <button
                key={t}
                className={`inline-chip${topic === t ? ' selected' : ''}`}
                onClick={() => { if (t !== topic) { setTopic(t); setSubTopic('') } setOpen(null) }}
                style={{ width: '100%', textAlign: 'left' }}
              >
                {t}
                {topic === t && <span className="popup-check">✓</span>}
              </button>
            ))}
            {online && loadingTopics && <div className="hint" style={{ textAlign: 'center', padding: '8px' }}>Loading…</div>}
          </div>
        </div>
      </motion.div>
    )
  }

  function SubTopicPanel() {
    return (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut', type: 'spring', stiffness: 220, damping: 14 }}
        style={{ overflow: 'hidden' }}
      >
        <div className="inline-panel">
          <div className="inline-panel-body">
            <button
              className={`inline-chip${subTopic === '' ? ' selected' : ''}`}
              onClick={() => { setSubTopic(''); setOpen(null) }}
              style={{ width: '100%', textAlign: 'left' }}
            >
              All sub-topics
              {subTopic === '' && <span className="popup-check">✓</span>}
            </button>
            {subTopics.map(st => (
              <button
                key={st}
                className={`inline-chip${subTopic === st ? ' selected' : ''}`}
                onClick={() => { setSubTopic(st); setOpen(null) }}
                style={{ width: '100%', textAlign: 'left' }}
              >
                {st}
                {subTopic === st && <span className="popup-check">✓</span>}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="screen play">
      <button className="back" onClick={() => nav('/play', { state: { quizSelection: { classLevel: cls, subject } } })}>‹ Play modes</button>

      <motion.h2 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ textAlign: 'center', margin: 0 }}>
        {mode}
      </motion.h2>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
        {['S1', 'S2', 'S3'].includes(cls)
          ? <Mascot type="shs" state="thinking" size={80} gender={user?.avatar?.gender} avatar={user?.avatar} classLevel={cls} />
          : <Mascot type="youth" state="thinking" size={80} gender={user?.avatar?.gender} avatar={user?.avatar} classLevel={cls || 'B4'} />
        }
      </motion.div>

      {daily && <p className="hint">Play up to 12 questions from today’s selection.</p>}
      {offline && offlinePack?.questions?.length > 0 && (
        <section className="card saved-pack" aria-label="Saved pack">
          <strong>{classLabel(offlinePack.config?.class_level)} · {offlinePack.config?.subject}</strong>
          <p className="offline-pack-summary">
            {offlinePack.questions.length} questions
            {offlinePack.config?.topic ? ` · ${offlinePack.config.topic}` : ''}
            {offlinePack.created_at ? ` · saved ${formatSavedAt(offlinePack.created_at)}` : ''}
          </p>
          <div className="row">
            <button className="btn primary" onClick={startOfflinePractice} disabled={offlineBusy}>Practise offline</button>
            <button className="link" onClick={removeOfflinePack} disabled={offlineBusy}>Remove</button>
          </div>
        </section>
      )}
      {offline && online && <p className="hint">{offlinePack?.questions?.length
        ? 'Choose a new set below to replace your saved questions.'
        : 'Choose a class and subject to save up to 12 questions on this device.'}</p>}

      {(!offline || online) && <>
        {/* Selection rows — click to expand inline */}
        <div className="card" style={{ padding: '14px 14px' }}>

          {/* Your class */}
          <div className="section-row">
            <button className="section-row-btn" onClick={() => toggle('class')}>
              <div className="section-row-label">
                <span className="label-dot" />
                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--muted)' }}>Your class</span>
              </div>
              <div className="section-row-value">
                <span className={cls ? '' : 'placeholder'}>{classLabel(cls) || '— pick —'}</span>
                <span className="section-arrow">{open === 'class' ? '▴' : '▾'}</span>
              </div>
            </button>
            <AnimatePresence>
              {open === 'class' && <ClassPanel />}
            </AnimatePresence>
          </div>

          {/* Subject */}
          <div className="section-row">
            <button className="section-row-btn" onClick={() => toggle('subject')}>
              <div className="section-row-label">
                <span className="label-dot" />
                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--muted)' }}>Subject</span>
              </div>
              <div className="section-row-value">
                <span className={subject ? '' : 'placeholder'}>{subject || '— pick —'}</span>
                <span className="section-arrow">{open === 'subject' ? '▴' : '▾'}</span>
              </div>
            </button>
            <AnimatePresence>
              {open === 'subject' && <SubjectPanel />}
            </AnimatePresence>
          </div>

          {/* Topic */}
          <div className="section-row">
            <button className="section-row-btn" onClick={() => toggle('topic')} disabled={!loaded || empty} style={{ opacity: loaded && !empty ? 1 : 0.5 }}>
              <div className="section-row-label">
                <span className="label-dot" />
                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--muted)' }}>Topic</span>
              </div>
              <div className="section-row-value">
                <span className={topic ? '' : 'placeholder'}>{topic || (!ready ? '— pick class & subject —' : 'All topics')}</span>
                <span className="section-arrow">{open === 'topic' ? '▴' : '▾'}</span>
              </div>
            </button>
            <AnimatePresence>
              {open === 'topic' && <TopicPanel />}
            </AnimatePresence>
          </div>

          {/* Sub-topic */}
          {loaded && topic && (
            <div className="section-row">
              <button className="section-row-btn" onClick={() => toggle('subtopic')}>
                <div className="section-row-label">
                  <span className="label-dot" />
                  <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--muted)' }}>Sub-topic</span>
                </div>
                <div className="section-row-value">
                  <span className={subTopic ? '' : 'placeholder'}>{subTopic || 'All sub-topics'}</span>
                  <span className="section-arrow">{open === 'subtopic' ? '▴' : '▾'}</span>
                </div>
              </button>
              <AnimatePresence>
                {open === 'subtopic' && <SubTopicPanel />}
              </AnimatePresence>
            </div>
          )}

          {/* Free Play only: the goal changes presentation, never the pack or grading. */}
          {!offline && !daily && (
            <div className="section-row perfect-run-option">
              <label className={`perfect-run-toggle${perfectRun ? ' selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={perfectRun}
                  onChange={(event) => setPerfectRun(event.target.checked)}
                />
                <span className="perfect-run-toggle-copy">
                  <strong>💎 Perfect Run goal</strong>
                  <small>Try to get all 12 right. A miss keeps the round going.</small>
                </span>
                <span className="perfect-run-state" aria-hidden="true">{perfectRun ? 'On' : 'Off'}</span>
              </label>
            </div>
          )}
        </div>

        {online && loadingTopics && <p className="hint" role="status">Loading curriculum…</p>}
        {curriculumError && <div role="alert"><p className="err">{curriculumError}</p><button className="btn" onClick={() => setCurriculumRetry(n => n + 1)}>Retry loading topics</button></div>}

      </>}
      {invalidFilter && <p role="alert">This saved topic is unavailable in this mode. Pick a topic or choose All topics before starting.</p>}
      {offline ? (
        <div className="offline-practice-card mode-pack">
          {online && <button className="btn primary" onClick={downloadOfflinePack} disabled={!ready || offlineBusy}>
            {offlineBusy ? 'Saving…' : offlinePack?.questions?.length ? 'Save current selection' : 'Save for offline'}
          </button>}
          <p className="offline-practice-status" role="status">
            {!online
              ? (offlinePack?.questions?.length ? 'Ready to play without data.' : 'Connect once to save your first practice pack.')
              : offlineMessage}
          </p>
          <p className="offline-shell-status hint" role="status" data-offline-shell={shellStatus}>{offlineShellMessages[shellStatus]}</p>
          <p className="hint">Practice scores stay on this device.</p>
        </div>
      ) : <>
        {/* Start button */}
        <motion.button
          className="btn primary big start-btn"
          onClick={start}
          disabled={!ready || !online}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
        >
          Start quiz 🚀
        </motion.button>

        <p className="hint" style={{ textAlign: 'center', marginTop: 4 }}>
          {!online
            ? 'Reconnect to start or choose Offline Practice from Play modes.'
            : !ready
              ? (empty ? 'No questions yet for this class and subject. Choose another subject.'
                : cls && subject ? 'Waiting for curriculum topics' : 'Pick a class and subject to begin')
              : `${classLabel(cls)} · ${subject}${topic ? ` · ${topic}` : ''} — up to 12 questions`}
        </p>
      </>}
    </div>
  )
}
