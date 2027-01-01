import { listeningParams, supportsListening } from '../listening.js'
import { ListeningSetup } from '../components/ListeningPlayer.jsx'
import { calculationParams, supportsCalculations } from '../calculations.js'
import { Icon } from '../components/Icon.jsx'
import SubjectIcon from '../components/SubjectIcon.jsx'
import { CLASSES, classLabel } from '../classLevels.js'
import { useState, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { subjectLabel, subjectsForClass } from '../subjects.js'
import { readingParams, supportsReading } from '../reading.js'
import { PERFECT_RUN_TARGET, resolveCurriculumSelection, roundCapacity } from '../quizRules.js'
import PlayBanner from '../components/PlayBanner.jsx'
import { useStillMascots } from '../components/Mascot.jsx'
import './ChooseQuiz.css'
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
import { playSound } from '../sound.js'


// Keep the panel mounted across background updates so a choice stays
// under a learner’s finger while curriculum data arrives.
function ChoiceRow({ label, icon, selected, options, display, placeholder, expanded, toggle, choose, disabled, grid, subjects }) {
  const trigger = useRef(null)
  const still = useStillMascots()
  function close() {
    if (!expanded) return
    toggle()
    trigger.current.focus({ preventScroll: true })
  }
  return (
    <div className={subjects ? 'section-row subject-choices' : 'section-row'} onKeyDown={event => {
      if (event.key === 'Escape' && expanded) close()
    }}>
      <button ref={trigger} className="section-row-btn" aria-expanded={expanded} onClick={toggle} disabled={disabled}>
        <span className="section-row-label">
          {subjects && selected ? <SubjectIcon subject={selected} /> : <Icon name={icon} />}{label}
        </span>
        <span className="section-row-value">
          <span className={selected ? '' : 'placeholder'}>{selected ? display(selected) : placeholder}</span>
          <span aria-hidden="true" className="section-arrow" />
        </span>
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={still ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: still ? 0 : .18, ease: 'easeOut' }}
            style={{ overflow: 'hidden' }}
          >
            <div className="inline-panel">
              <div className={grid ? 'inline-panel-body class-grid' : 'inline-panel-body inline-panel-body-scroll'}>
                {options.map(option => (
                  <button key={option} className={selected === option ? 'inline-chip selected' : 'inline-chip'}
                    data-sound="select"
                    aria-pressed={selected === option} onClick={() => { choose(option); close() }}>
                    {subjects && <span className="subject-stamp"><SubjectIcon subject={option} /></span>}
                    <span>{display(option)}</span>
                    {selected === option && <span className="popup-check" aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function requestedActivity(params, selection) {
  if (supportsListening(selection) && params.get('listening') === 'true') return 'listening'
  if (supportsReading(selection) && params.get('reading_passages') === 'true') return 'reading'
  if (supportsCalculations(selection) && params.get('calculations') === 'true') return 'calculations'
  return ''
}

export default function ChooseQuiz() {
  const audioActive = useRef(false)
  useEffect(() => {
    audioActive.current = true
    return () => { audioActive.current = false }
  }, [])
  const announce = name => { if (audioActive.current) playSound(name) }
  const { user } = useAuth()
  const still = useStillMascots()
  const nav = useNavigate()
  const [params] = useSearchParams()
  // A direct visit can render before the saved account arrives. An explicit
  // link or a choice already made on this screen must always take priority.
  const initialClass = params.get('class_level') || user?.class_level || ''
  const [chosenClass, setCls] = useState('')
  const cls = chosenClass || (CLASSES.includes(initialClass) ? initialClass : '')
  const [unavailableSubject, setUnavailableSubject] = useState(false)
  const [subject, setSubject] = useState(params.get('subject') || '')
  const [topic, setTopic] = useState(params.get('topic') || '')
  const [subTopic, setSubTopic] = useState(params.get('sub_topic') || '')
  const offline = params.get('offline') === 'true'
  const daily = !offline && params.get('daily') === 'true'
  const selection = { class_level: cls, subject, daily, offline }
  const [chosenActivity, setActivity] = useState(null)
  const activity = chosenActivity ?? requestedActivity(params, selection)
  const [assisted, setAssisted] = useState(() => params.get('transcript_assist') === 'true')
  const mode = offline ? 'Offline Practice' : daily ? 'Daily Challenge' : 'Free Play'
  const [wantsPerfect, setPerfectRun] = useState(
    () => !offline && !daily && params.get('perfect_run') === 'true',
  )
  const [curriculum, setCurriculum] = useState(null)
  const [curriculumError, setCurriculumError] = useState('')
  const [curriculumRetry, setCurriculumRetry] = useState(0)
  const [prefs, setPrefs] = useState(getOfflinePrefs)
  const textOnly = offline && prefs.lowData
  const curriculumKey = JSON.stringify([cls, offline, daily, textOnly])
  const loaded = curriculum?.key === curriculumKey
  const available = loaded ? subjectsForClass(curriculum.data, cls, curriculum.sizes) : []
  const activities = loaded ? curriculum.activities : null
  const canRead = supportsReading(selection) && activities?.reading > 0
  const canCalculate = supportsCalculations(selection) && activities?.calculations > 0
  const canListen = supportsListening(selection) && activities?.listening > 0
  const listening = canListen && activity === 'listening'
  const otherActivity = (canRead && activity === 'reading') || (canCalculate && activity === 'calculations')
  const special = listening || otherActivity
  const activityUnavailable = loaded && Boolean(activity) && !special
  const byTopic = loaded ? curriculum.data?.[subject]?.[cls] || {} : {}
  const { topics, subTopics } = resolveCurriculumSelection(byTopic, topic, subTopic, true)
  const loadingTopics = Boolean(cls && !loaded && !curriculumError)
  const [open, setOpen] = useState(null) // 'class' | 'subject' | 'topic' | 'subtopic'
  const [library, setLibrary] = useState([])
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

  // Load class choices before the learner picks a subject. Preserve valid deep-link
  // selections and ignore obsolete responses from rapid selection changes.
  useEffect(() => {
    let cancelled = false
    setCurriculumError('')
    if (!cls || !online) return
    setCurriculum(null)
    let midnight
    api.curriculum.topics(daily, offline, textOnly, cls)
      .then(result => {
        if (cancelled) return
        const data = result.topics ?? result
        const { sizes, activities, refresh_in: refreshIn } = result
        if (daily && refreshIn > 0) {
          midnight = setTimeout(() => setCurriculumRetry(n => n + 1), refreshIn * 1000)
        }
        if (!subjectsForClass(data, cls, sizes).includes(subject)) {
          if (subject) setUnavailableSubject(true)
          setSubject('')
          setTopic('')
          setSubTopic('')
          setActivity('')
        }
        setCurriculum({ key: curriculumKey, data, sizes, activities })
      })
      .catch(() => {
        if (!cancelled) setCurriculumError('Could not load topics. Check your connection and retry.')
      })
    return () => { cancelled = true; clearTimeout(midnight) }
  }, [cls, offline, daily, textOnly, curriculumRetry, online])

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

  function resetFilters() {
    setUnavailableSubject(false)
    setTopic('')
    setSubTopic('')
    setActivity('')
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

  const empty = loaded && Boolean(subject) && subject !== 'Mixed' && topics.length === 0
  const invalidFilter = !special && loaded && ((topic && !topics.includes(topic)) ||
    (subTopic && !subTopics.includes(subTopic)))
  const capacity = !loaded || offline ? null : special
    ? activities[listening && assisted ? 'assisted' : activity] ?? 0
    : roundCapacity(curriculum.sizes, subject, topic, subTopic)
  const ready = available.includes(subject) && !activityUnavailable && capacity !== 0 &&
    (special || (!empty && !invalidFilter))
  const canPerfect = ready && !daily && !offline && capacity >= PERFECT_RUN_TARGET
  const perfectRun = canPerfect && wantsPerfect
  const length = Math.min(PERFECT_RUN_TARGET, capacity ?? PERFECT_RUN_TARGET)
  const roundLabel = `up to ${length} question${length === 1 ? '' : 's'}`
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

  async function saveDiagrams(questions, key) {
    const { cached, total } = await cacheOfflineMedia(questions, ({ done, total }) => {
      setDownloadState({ key, stage: 'media', done, total })
    })
    if (cached < total) {
      throw new Error('Some diagrams could not be saved. Check your connection and storage, or choose low-data mode.')
    }
  }

  async function restoreDiagrams(pack) {
    if (!online || offlineBusy) return
    if (prefs.lowData || wifiBlocked) {
      setOfflineMessage(prefs.lowData ? 'Turn off low-data mode to restore diagrams.' : 'Connect to Wi-Fi to restore diagrams.')
      return
    }
    setOfflineBusy(true)
    setOfflineMessage('')
    try {
      await saveDiagrams(pack.questions, pack.id)
      setOfflineMessage('Diagrams are ready. Your questions and practice history are unchanged.')
      announce('download')
    } catch (error) {
      setOfflineMessage(error.message)
      announce('error')
    } finally {
      setOfflineBusy(false)
      setDownloadState(null)
    }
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
      // Verify all diagrams before replacing a previous working download.
      await saveDiagrams(questions, busyKey)
      setDownloadState({ key: busyKey, stage: 'saving', done: questions.length, total: questions.length })
      const saved = await saveOfflinePack({ config, questions, created_at: new Date().toISOString() })
      setLibrary(await getOfflineLibrary())
      setOfflineMessage(isUpdate
        ? `Pack updated — ${saved.questions.length} questions saved on this device.`
        : `${saved.questions.length} questions saved on this device for practice only.`)
      announce('download')
      return saved
    } catch (e) {
      setOfflineMessage(`Could not save an offline pack: ${e.message}`)
      announce('error')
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
      announce('delete')
    } catch {
      setLibrary(await getOfflineLibrary())
      setOfflineMessage('Some downloads could not be removed. Please try again.')
      announce('error')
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
      announce('delete')
    } catch {
      setLibrary(await getOfflineLibrary())
      setOfflineMessage('Some downloads could not be removed. Please try again.')
      announce('error')
    } finally {
      setOfflineBusy(false)
    }
  }

  function downloadProgressBar(key) {
    if (!downloadState || downloadState.key !== key) return null
    const { stage, done, total } = downloadState
    // Only diagram caching reports a measurable total. Avoid invented
    // percentages during the network request or the local write.
    const measured = stage === 'media' && total > 0
    const label = stage === 'questions' ? 'Downloading questions…'
      : stage === 'saving' ? `Saving ${total} questions on this device…`
        : total ? `Saving images ${done} of ${total}…` : 'Saving images…'
    return (
      <div className="offline-progress" role="status">
        <span className="offline-progress-label">{label}</span>
        <div
          className="offline-progress-track"
          role="progressbar"
          aria-label={label}
          aria-valuemax={measured ? total : undefined}
          aria-valuenow={measured ? done : undefined}
        >
          <div className="offline-progress-fill" style={measured ? { width: `${100 * done / total}%` } : undefined} />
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

  return (
    <div className="screen play quiz-setup">
      <button className="back" onClick={() => nav('/play', { state: { quizSelection: { classLevel: cls, subject } } })}>‹ Play modes</button>

      <PlayBanner mode={mode} classLevel={cls} avatar={user?.avatar} />
      {daily && <p className="hint">Only your first finish for each selection earns points today. Replays are practice. A new day starts at midnight UTC.</p>}
      {offline && (library.length > 0 || !online) && (
        <section className="card offline-library" aria-label="Offline library">
          <div className="offline-library-head">
            <h3><Icon name="books" /> Offline library</h3>
            <p className="offline-library-stats" role="status">
              {libraryStats.pack_count} saved pack{libraryStats.pack_count === 1 ? '' : 's'}
              {' · '}{libraryStats.question_count} questions
              {' · '}about {formatBytes(libraryStats.total_bytes)}
            </p>
          </div>
          {library.length === 0 ? (
            <p className="hint">Nothing saved on this device yet.</p>
          ) : library.map((pack) => {
            const lastAttempt = pack.history?.[pack.history.length - 1]
            return (
              <div className="offline-library-pack" key={pack.id}>
                <div className="pack-title">
                  <span className="subject-stamp"><SubjectIcon subject={pack.config.subject} /></span>
                  <strong>{classLabel(pack.config.class_level)} · {subjectLabel(pack.config.subject, pack.config.class_level)}</strong>
                  <span className="pack-saved"><Icon name="check" /> Saved</span>
                </div>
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
                  {pack.questions.some(q => q.image_url) && (
                    <button className="btn" onClick={() => restoreDiagrams(pack)} disabled={offlineBusy || !online}>Restore diagrams</button>
                  )}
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
      {offline && online && library.length > 0 && <p className="hint">Choose a class and subject to save another pack.</p>}

      {(!offline || online) && <>
        {/* Selection rows — click to expand inline */}
        <div className="card quiz-options">

          <ChoiceRow label="Your class" icon="cap" grid selected={cls} options={CLASSES}
            display={classLabel} placeholder="Choose" expanded={open === 'class'} toggle={() => toggle('class')}
            choose={value => { if (cls !== value) { resetFilters(); setCurriculum(null); setCurriculumError(''); setSubject(''); setCls(value) } }} />

          <ChoiceRow label="Subject" icon="books" subjects selected={available.includes(subject) ? subject : ''} options={available} disabled={!available.length}
            display={value => subjectLabel(value, cls)} placeholder="Choose" expanded={open === 'subject'} toggle={() => toggle('subject')}
            choose={value => { if (subject !== value) { resetFilters(); setSubject(value) } }} />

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
                    <small>Answer three questions per passage. Take your time reading.</small>
                  </> : <>
                    <strong><Icon name="math" /> Mathematical calculations</strong>
                    <small>Solve problems at your own pace with a keypad, hints and space to work.</small>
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
                  <small>Replay each recording at your own pace without a timer.</small>
                </span>
                <span className="perfect-run-state" aria-hidden="true">{listening ? 'On' : 'Off'}</span>
              </label>
              {listening && <ListeningSetup assisted={assisted} onChange={setAssisted} />}
            </div>
          )}

          {!special && (
            <ChoiceRow label="Topic" icon="target" selected={topics.includes(topic) ? topic : ''} options={['', ...topics]}
              display={value => value || 'All topics'} placeholder={invalidFilter ? 'Select a valid topic' : ready ? 'All topics' : 'Choose class & subject'}
              disabled={!subject || !loaded || empty || (subject === 'Mixed' && !invalidFilter)} expanded={open === 'topic'} toggle={() => toggle('topic')}
              choose={value => { if (value !== topic || !value) { setTopic(value); setSubTopic('') } }} />
          )}

          {!special && loaded && topics.includes(topic) && (
            <ChoiceRow label="Sub-topic" icon="notes" selected={subTopics.includes(subTopic) ? subTopic : ''} options={['', ...subTopics]}
              display={value => value || 'All sub-topics'} placeholder="All sub-topics"
              expanded={open === 'subtopic'} toggle={() => toggle('subtopic')} choose={setSubTopic} />
          )}

          {activityUnavailable && <div role="alert">
            <p>This activity is unavailable. Choose another activity or subject.</p>
            {!empty && <button className="btn" onClick={() => setActivity('')}>Use standard questions</button>}
          </div>}
          {listening && assisted && !capacity && <p role="alert">No recordings with transcripts are available. Turn off Read along to continue.</p>}
          {!offline && !daily && (
            <div className="section-row perfect-run-option">
              <label className={`perfect-run-toggle${perfectRun ? ' selected' : ''}`}>
                <input
                  type="checkbox"
                  disabled={!canPerfect}
                  checked={perfectRun}
                  onChange={(event) => setPerfectRun(event.target.checked)}
                />
                <span className="perfect-run-toggle-copy">
                  <strong><Icon name="gem" /> Perfect Run goal</strong>
                  <small>{canPerfect ? 'Try to get all 12 right. A miss keeps the round going.'
                    : ready && capacity !== null ? 'Practise this shorter round or choose a wider selection for 12 questions.'
                      : 'Choose a selection with 12 questions.'}</small>
                </span>
                <span className="perfect-run-state" aria-hidden="true">{perfectRun ? 'On' : 'Off'}</span>
              </label>
            </div>
          )}
        </div>

        {!cls && initialClass && <p role="alert">This saved class is unavailable. Choose a class to see subjects.</p>}
        {loaded && !available.length && <p role="status">No reviewed subjects are available for this class in this mode. Choose another class or play mode.</p>}
        {loaded && available.length > 0 && unavailableSubject && <p role="alert">This saved subject is unavailable for this class and mode. Choose another subject to continue.</p>}
        {online && loadingTopics && <p className="hint" role="status">Loading curriculum…</p>}
        {curriculumError && <div role="alert"><p className="err">{curriculumError}</p><button className="btn" onClick={() => setCurriculumRetry(n => n + 1)}>Retry loading topics</button></div>}

      </>}
      {invalidFilter && <p role="alert">This saved topic is unavailable in this mode. Pick a topic or choose All topics before starting.</p>}
      {offline ? (
        <section className="offline-practice-card mode-pack" aria-label="Offline practice">
          {online && <div className="offline-prefs">
            <label className="offline-pref pack-size">
              <Icon name="download" /> Questions per pack
              <select
                value={effectivePackSize}
                disabled={offlineBusy || prefs.lowData}
                onChange={(e) => updatePrefs({ packSize: Number(e.target.value) })}
              >
                {OFFLINE_PACK_SIZES.map((size) => (
                  <option key={size} value={size}>Up to {size}</option>
                ))}
              </select>
            </label>
            <label className="offline-pref">
              <input
                type="checkbox"
                disabled={offlineBusy}
                checked={prefs.wifiOnly}
                onChange={(e) => updatePrefs({ wifiOnly: e.target.checked })}
              />
              Download over Wi-Fi only
            </label>
            <label className="offline-pref">
              <input
                type="checkbox"
                disabled={offlineBusy}
                checked={prefs.lowData}
                onChange={(e) => updatePrefs({ lowData: e.target.checked })}
              />
              Low-data mode (text only)
            </label>
          </div>}
          {online && wifiBlocked && (
            <p className="hint" role="status">
              Wi-Fi only is on and this connection looks mobile or metered. Connect to Wi-Fi to download.
            </p>
          )}
          {online && prefs.lowData && (
            <p className="hint" role="status">Low-data mode offers up to 12 questions without images. Turn it off for more choices.</p>
          )}
          {online && <button className="btn primary" onClick={downloadOfflinePack} disabled={!ready || offlineBusy || wifiBlocked}>
            <Icon name={selectionSaved ? 'refresh' : 'download'} />
            {offlineBusy && downloadState?.key === 'new' ? 'Saving…' : selectionSaved ? 'Update saved pack' : 'Save for offline'}
          </button>}
          {downloadProgressBar('new')}
          <p className="offline-practice-status" role="status">
            {!online
              ? (library.length ? 'You are offline. Choose a saved pack above.' : 'You are offline. Connect once to save your first practice pack.')
              : offlineMessage}
          </p>
          <p className="hint local-score"><Icon name="offline" /> Practice scores stay on this device.</p>
          <p className="offline-shell-status hint" role="status" data-offline-shell={shellStatus}>{offlineShellMessages[shellStatus]}</p>
        </section>
      ) : <>
        {/* Start button */}
        <motion.button
          className="btn primary big start-btn"
          aria-label="Start quiz"
          aria-describedby={online && ready ? 'round-size' : 'round-hint'}
          onClick={start}
          disabled={!ready || !online}
          whileTap={still ? undefined : { scale: 0.98 }}
        >
          <span>Start quiz <Icon name="play" /></span>
          {online && ready && <span id="round-size" className="round-size">{roundLabel}</span>}
        </motion.button>

        <p id="round-hint" className="hint">
          {!online
            ? 'Reconnect to start or choose Offline Practice from Play modes.'
            : !ready
              ? (empty ? 'Choose an activity above or another subject.'
                : loadingTopics ? 'Waiting for curriculum topics'
                  : invalidFilter ? 'Choose an available topic to begin.' : 'Pick a class and subject to begin')
              : listening ? `${classLabel(cls)} · English Language · Listening${assisted ? ' with transcripts' : ''}`
              : special && canRead ? `${classLabel(cls)} · English Language · Reading comprehension`
              : special ? `${classLabel(cls)} · Mathematics · Calculations`
              : `${classLabel(cls)} · ${subjectLabel(subject, cls)}${topic ? ` · ${topic}` : ''}`}
        </p>
      </>}
    </div>
  )
}
