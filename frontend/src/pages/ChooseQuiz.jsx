import { listeningParams, supportsListening } from '../listening.js'
import { ListeningSetup } from '../components/ListeningPlayer.jsx'
import { calculationParams, supportsCalculations } from '../calculations.js'
import { Icon } from '../components/Icon.jsx'
import { CLASSES, classLabel } from '../classLevels.js'
import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { SUBJECTS } from '../subjects.js'
import { readingParams, supportsReading } from '../reading.js'
import { resolveCurriculumSelection } from '../quizRules.js'
import Mascot from '../components/Mascot.jsx'
import {
  OFFLINE_PACK_SIZES,
  cacheOfflineMedia,
  clearOfflinePack,
  connectionIsMetered,
  effectiveDownloadCount,
  getOfflineLibrary,
  getOfflinePrefs,
  offlineLibraryStats,
  offlinePackId,
  removeOfflinePack,
  requestOfflinePack,
  saveOfflinePack,
  saveOfflinePrefs,
} from '../offlinePractice.js'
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
  const selection = { class_level: cls, subject, daily, offline }
  const canRead = supportsReading(selection)
  const canCalculate = supportsCalculations(selection)
  const canListen = supportsListening(selection)
  const [activity, setActivity] = useState(() => {
    if (canListen && params.get('listening') === 'true') return 'listening'
    if (canRead && params.get('reading_passages') === 'true') return 'reading'
    if (canCalculate && params.get('calculations') === 'true') return 'calculations'
    return ''
  })
  const [assisted, setAssisted] = useState(() => params.get('transcript_assist') === 'true')
  const listening = canListen && activity === 'listening'
  const otherActivity = (canRead && activity === 'reading') || (canCalculate && activity === 'calculations')
  const special = listening || otherActivity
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
  const [library, setLibrary] = useState([])
  const [prefs, setPrefs] = useState(getOfflinePrefs)
  const [offlineBusy, setOfflineBusy] = useState(false)
  const [offlineMessage, setOfflineMessage] = useState('')
  const [downloadState, setDownloadState] = useState(null)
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

  // Load the offline library saved on this device and track connection changes.
  useEffect(() => {
    let cancelled = false
    if (offline) {
      setPrefs(getOfflinePrefs())
      getOfflineLibrary()
        .then((packs) => { if (!cancelled) setLibrary(packs) })
        .catch(() => {})
    }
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
    const p = !special ? new URLSearchParams({ class_level: cls, subject })
      : listening ? listeningParams({ ...selection, transcript_assist: assisted })
      : canCalculate ? calculationParams(selection) : readingParams(selection)
    if (!special && topic) p.set('topic', topic)
    if (!special && subTopic) p.set('sub_topic', subTopic)
    if (daily) p.set('daily', 'true')
    if (!offline && !daily && perfectRun) p.set('perfect_run', 'true')
    nav(`/quiz?${p.toString()}`)
  }

  const empty = loaded && subject !== 'Mixed' && topics.length === 0
  const invalidFilter = !special && loaded && ((topic && !topics.includes(topic)) ||
    (subTopic && !subTopics.includes(subTopic)))
  const ready = special || Boolean(cls && subject && loaded && !empty && !invalidFilter)
  const libraryStats = offlineLibraryStats(library)
  const selectionSaved = offline && library.some((pack) => pack.id === offlinePackId({ class_level: cls, subject, topic, sub_topic: subTopic }))
  function offlineConfig() {
    const config = { class_level: cls, subject }
    if (topic) config.topic = topic
    if (subTopic) config.sub_topic = subTopic
    return config
  }

  const wifiBlocked = prefs.wifiOnly && connectionIsMetered()
  const effectivePackSize = prefs.lowData ? 12 : prefs.packSize

  function updatePrefs(patch) {
    setPrefs(saveOfflinePrefs(patch))
  }

  async function fetchAndSavePack(config, count, { busyKey, isUpdate }) {
    setOfflineBusy(true)
    setOfflineMessage('')
    setDownloadState({ key: busyKey, stage: 'questions', done: 0, total: 0 })
    try {
      // Low-data packs skip diagram caching, so they only contain
      // text-only questions whose stems need no downloaded image.
      // requestOfflinePack retries at the legacy 20 cap if a rolled-back
      // backend rejects the newer 36-question request.
      const questions = await requestOfflinePack((payload) => api.offlinePack(payload), {
        ...config,
        count,
        ...(prefs.lowData ? { text_only: true } : {}),
      })
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error('No questions are available for this selection.')
      }
      setDownloadState({ key: busyKey, stage: 'saving', done: questions.length, total: questions.length })
      const saved = await saveOfflinePack({ config, questions, created_at: new Date().toISOString() })
      if (!prefs.lowData) {
        setDownloadState({ key: busyKey, stage: 'media', done: 0, total: 0 })
        try {
          await cacheOfflineMedia(questions, ({ done, total }) => {
            setDownloadState({ key: busyKey, stage: 'media', done, total })
          })
        } catch {}
      }
      setLibrary(await getOfflineLibrary())
      setOfflineMessage(isUpdate
        ? `Pack updated — ${saved.questions.length} questions saved on this device.`
        : `${saved.questions.length} questions saved on this device for practice only.`)
      return saved
    } catch (e) {
      setOfflineMessage(`Could not save an offline pack: ${e.message}`)
      return null
    } finally {
      setOfflineBusy(false)
      setDownloadState(null)
    }
  }

  async function downloadOfflinePack() {
    if (!ready) { setOfflineMessage('Pick a class and subject first.'); return }
    if (!online) { setOfflineMessage('Connect to the internet once to save a pack.'); return }
    if (wifiBlocked) {
      setOfflineMessage('Wi-Fi only is on and this connection looks mobile or metered. Connect to Wi-Fi to download.')
      return
    }
    const config = offlineConfig()
    const isUpdate = library.some((pack) => pack.id === offlinePackId(config))
    await fetchAndSavePack(config, effectivePackSize, { busyKey: 'new', isUpdate })
  }

  async function updateLibraryPack(pack) {
    if (!online) { setOfflineMessage('Connect to the internet once to update a pack.'); return }
    if (wifiBlocked) {
      setOfflineMessage('Wi-Fi only is on and this connection looks mobile or metered. Connect to Wi-Fi to update.')
      return
    }
    const count = effectiveDownloadCount(pack.questions?.length, prefs)
    await fetchAndSavePack(pack.config, count, { busyKey: pack.id, isUpdate: true })
  }

  function startOfflinePractice(pack) {
    if (!pack?.questions?.length) {
      setOfflineMessage('Save a pack while online first.')
      return
    }
    nav(`/quiz?offline=true&pack=${encodeURIComponent(pack.id)}`)
  }

  async function removeLibraryPack(pack) {
    setOfflineBusy(true)
    try {
      setLibrary(await removeOfflinePack(pack.id))
      setOfflineMessage('Saved pack removed from this device.')
    } catch {
      setLibrary(await getOfflineLibrary())
      setOfflineMessage('Some downloads could not be removed. Please try again.')
    } finally {
      setOfflineBusy(false)
    }
  }

  async function removeAllDownloads() {
    setOfflineBusy(true)
    try {
      await clearOfflinePack()
      setLibrary([])
      setPrefs(getOfflinePrefs())
      setOfflineMessage('All saved packs removed from this device.')
    } catch {
      setLibrary(await getOfflineLibrary())
      setOfflineMessage('Some downloads could not be removed. Please try again.')
    } finally {
      setOfflineBusy(false)
    }
  }

  function downloadProgressBar(key) {
    if (!downloadState || downloadState.key !== key) return null
    const { stage, done, total } = downloadState
    const percent = stage === 'questions' ? 15
      : stage === 'saving' ? 40
        : total ? 40 + Math.round((60 * done) / total) : 40
    const label = stage === 'questions' ? 'Downloading questions…'
      : stage === 'saving' ? `Saving ${total} questions on this device…`
        : total ? `Saving images ${done} of ${total}…` : 'Saving images…'
    return (
      <div className="offline-progress" role="status">
        <span className="offline-progress-label">{label}</span>
        <div
          className="offline-progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={1000}
          aria-valuenow={percent * 10}
        >
          <div className="offline-progress-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
    )
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 KB'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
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
                onClick={() => { if (c !== cls) { setCurriculum(null); setCurriculumError(''); setTopic(''); setSubTopic(''); setActivity(''); setCls(c) } setOpen(null) }}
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
                onClick={() => { if (s !== subject) { setCurriculum(null); setCurriculumError(''); setTopic(''); setSubTopic(''); setActivity(''); setSubject(s) } setOpen(null) }}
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
      {offline && (
        <section className="card offline-library" aria-label="Offline library">
          <div className="offline-library-head">
            <h3>Offline library</h3>
            <p className="offline-library-stats" role="status">
              {libraryStats.pack_count} saved pack{libraryStats.pack_count === 1 ? '' : 's'}
              {' · '}{libraryStats.question_count} questions
              {' · '}about {formatBytes(libraryStats.total_bytes)}
            </p>
          </div>
          {library.length === 0 ? (
            <p className="hint">
              Nothing saved yet. Choose a class and subject below, then tap
              “Save for offline” to download a pack you can play without data.
            </p>
          ) : library.map((pack) => {
            const lastAttempt = pack.history?.[pack.history.length - 1]
            return (
              <div className="offline-library-pack" key={pack.id}>
                <strong>{classLabel(pack.config?.class_level)} · {pack.config?.subject}</strong>
                <p className="offline-pack-summary">
                  {pack.questions.length} questions
                  {pack.config?.topic ? ` · ${pack.config.topic}` : ''}
                  {pack.config?.sub_topic ? ` · ${pack.config.sub_topic}` : ''}
                  {pack.created_at ? ` · saved ${formatSavedAt(pack.created_at)}` : ''}
                  {pack.updated_at && pack.updated_at !== pack.created_at ? ` · updated ${formatSavedAt(pack.updated_at)}` : ''}
                </p>
                {lastAttempt && (
                  <p className="offline-pack-attempt">
                    Last practice: {lastAttempt.correct}/{lastAttempt.total} correct
                    {lastAttempt.at ? ` · ${formatSavedAt(lastAttempt.at)}` : ''}
                  </p>
                )}
                {downloadProgressBar(pack.id)}
                <div className="row offline-library-actions">
                  <button className="btn primary" onClick={() => startOfflinePractice(pack)} disabled={offlineBusy}>Practice offline</button>
                  <button className="btn" onClick={() => updateLibraryPack(pack)} disabled={offlineBusy || !online}>Update</button>
                  <button className="link danger-link" onClick={() => removeLibraryPack(pack)} disabled={offlineBusy}>Remove</button>
                </div>
              </div>
            )
          })}
          {library.length > 0 && (
            <button className="link danger-link" onClick={removeAllDownloads} disabled={offlineBusy}>Remove all downloads</button>
          )}
        </section>
      )}
      {offline && online && <p className="hint">{library.length
        ? 'Saved packs are listed above. Choose a new class or subject below to save another pack.'
        : 'Choose a class and subject to save questions on this device.'}</p>}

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

          {(canRead || canCalculate) && (
            <div className="section-row reading-option">
              <label className={`${canRead ? 'reading-toggle' : 'calculation-toggle'}${otherActivity ? ' selected' : ''}`}>
                <input type="checkbox" checked={otherActivity} onChange={event => {
                  setActivity(event.target.checked ? (canRead ? 'reading' : 'calculations') : '')
                  setOpen(null)
                }} />
                <span className="perfect-run-toggle-copy">
                  {canRead ? <>
                    <strong><Icon name="books" /> Reading comprehension</strong>
                    <small>Read four passages and answer three questions on each. Take your time reading.</small>
                  </> : <>
                    <strong><Icon name="math" /> Mathematical calculations</strong>
                    <small>Solve 12 problems at your own pace with a keypad, hints and space to work.</small>
                  </>}
                </span>
                <span className="perfect-run-state" aria-hidden="true">{otherActivity ? 'On' : 'Off'}</span>
              </label>
            </div>
          )}

          {canListen && (
            <div className="section-row reading-option">
              <label className={`listening-toggle${listening ? ' selected' : ''}`}>
                <input type="checkbox" checked={listening} onChange={event => {
                  setActivity(event.target.checked ? 'listening' : '')
                  setOpen(null)
                }} />
                <span className="perfect-run-toggle-copy">
                  <strong><Icon name="headphones" /> Listening practice</strong>
                  <small>Listen to 12 recordings. Replay at your own pace without a timer.</small>
                </span>
                <span className="perfect-run-state" aria-hidden="true">{listening ? 'On' : 'Off'}</span>
              </label>
              {listening && <ListeningSetup assisted={assisted} onChange={setAssisted} />}
            </div>
          )}

          {/* Topic */}
          {!special && <div className="section-row">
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
          </div>}

          {/* Sub-topic */}
          {!special && loaded && topic && (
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
                  <strong><Icon name="gem" /> Perfect Run goal</strong>
                  <small>Try to get all 12 right. A miss keeps the round going.</small>
                </span>
                <span className="perfect-run-state" aria-hidden="true">{perfectRun ? 'On' : 'Off'}</span>
              </label>
            </div>
          )}
        </div>

        {!special && online && loadingTopics && <p className="hint" role="status">Loading curriculum…</p>}
        {!special && curriculumError && <div role="alert"><p className="err">{curriculumError}</p><button className="btn" onClick={() => setCurriculumRetry(n => n + 1)}>Retry loading topics</button></div>}

      </>}
      {invalidFilter && <p role="alert">This saved topic is unavailable in this mode. Pick a topic or choose All topics before starting.</p>}
      {offline ? (
        <div className="offline-practice-card mode-pack">
          {online && <button className="btn primary" onClick={downloadOfflinePack} disabled={!ready || offlineBusy}>
            {offlineBusy && downloadState?.key === 'new' ? 'Saving…' : selectionSaved ? 'Update saved pack' : 'Save for offline'}
          </button>}
          {downloadProgressBar('new')}
          <div className="offline-prefs">
            <label className="offline-pref">
              <input
                type="checkbox"
                checked={prefs.wifiOnly}
                onChange={(e) => updatePrefs({ wifiOnly: e.target.checked })}
              />
              Download over Wi-Fi only
            </label>
            <label className="offline-pref">
              <input
                type="checkbox"
                checked={prefs.lowData}
                onChange={(e) => updatePrefs({ lowData: e.target.checked })}
              />
              Low-data mode (smaller packs, no image downloads)
            </label>
            <label className="offline-pref">
              Questions per pack
              <select
                value={prefs.packSize}
                disabled={prefs.lowData}
                onChange={(e) => updatePrefs({ packSize: Number(e.target.value) })}
              >
                {OFFLINE_PACK_SIZES.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
          </div>
          {online && wifiBlocked && (
            <p className="hint" role="status">
              Wi-Fi only is on and this connection looks mobile or metered. Connect to Wi-Fi to download.
            </p>
          )}
          {online && prefs.lowData && (
            <p className="hint" role="status">Low-data mode downloads 12 questions per pack and skips images.</p>
          )}
          <p className="offline-practice-status" role="status">
            {!online
              ? (library.length ? 'You are offline. Your saved packs above are ready to play.' : 'You are offline. Connect once to save your first practice pack.')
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
          Start quiz <Icon name="play" />
        </motion.button>

        <p className="hint" style={{ textAlign: 'center', marginTop: 4 }}>
          {!online
            ? 'Reconnect to start or choose Offline Practice from Play modes.'
            : !ready
              ? (empty ? 'No questions yet for this class and subject. Choose another subject.'
                : cls && subject ? 'Waiting for curriculum topics' : 'Pick a class and subject to begin')
              : listening ? `${classLabel(cls)} · English · Listening${assisted ? " with transcripts" : ""}`
              : special && canRead ? `${classLabel(cls)} · English · Reading comprehension`
              : special ? `${classLabel(cls)} · Mathematics · Calculations`
              : `${classLabel(cls)} · ${subject}${topic ? ` · ${topic}` : ''} — up to 12 questions`}
        </p>
      </>}
    </div>
  )
}
