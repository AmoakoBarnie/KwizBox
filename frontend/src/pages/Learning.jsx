import TopicTrail from '../components/TopicTrail.jsx'
import { accountTheme } from '../rewards.js'
import { Icon } from '../components/Icon.jsx'
import CampusHeader from '../components/CampusHeader.jsx'
import { subjectLabel } from '../subjects.js'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { CLASSES, classLabel } from '../classLevels.js'
import {
  dailyPlan, learningPath, listeningTopic, masteryMap, percentage, practiceUrl, revisionTopics, topicKey, weeklyReport,
} from '../learning.js'
import TutorOptions from '../components/TutorOptions.jsx'
import { defaultLesson } from '../tutorPractice.js'
import StudyQuestion from '../components/StudyQuestion.jsx'
import './Learning.css'
import { playSound } from '../sound.js'

const views = [
  ['today', 'Today', 'M5 5h14v15H5zM8 3v4m8-4v4M5 10h14m-10 5 2 2 4-4'],
  ['journey', 'Journey', 'M5 15a3 3 0 1 0 .1 0M19 3a3 3 0 1 0 .1 0M8 18h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8'],
  ['notebook', 'Notebook', 'M6 3h13v18H6zM4 7h4m-4 5h4m-4 5h4m4-10h4m-4 4h4'],
  ['progress', 'Progress', 'M3 3v18h18M8 16v-4m5 4V5m5 11V9'],
]
const shortDate = date => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function Plan({ data, practise, guide, show }) {
  const plan = dailyPlan(data)
  const done = plan.filter(row => row.done).length
  const guided = plan.filter(row => !listeningTopic(row))
  const example = guided.find(row => !row.done) || guided[0]
  const revise = revisionTopics(data.topics, data.mistakes)
  const [all, setAll] = useState(false)
  const [options, setOptions] = useState(defaultLesson)
  return <>
    <section className="learn-panel learn-plan">
      <div className="learn-line">
        <div>
          <div className="learn-label">{shortDate(data.today)} · Daily Learning Plan</div>
          <h2>{done === plan.length ? 'Plan complete!' : done ? 'Keep going!' : 'Ready for today?'}</h2>
          <p className="learn-note">Finish a Free Play or Daily quiz on each topic.</p>
        </div>
        <div className="learn-ring" aria-label={done + ' of ' + plan.length + ' steps done'}>
          <svg viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="34" />
            <circle cx="40" cy="40" r="34" pathLength="100" strokeDasharray={(100 * done / plan.length) + ' 100'} />
          </svg>
          <strong>{done}/{plan.length}</strong>
        </div>
      </div>
      {plan.map((row, i) => <button key={topicKey(row)} className="learn-step" data-done={row.done}
        onClick={() => practise(row)}>
        <span className="learn-number">{row.done ? '✓' : i + 1}</span>
        <span><small>{row.done ? 'Done' : row.goal} · {subjectLabel(row.subject, data.class_level)}</small><b>{row.topic}</b></span>
        <span className="learn-action">{row.done ? 'Replay' : 'Start'} ›</span>
      </button>)}
      <p className="learn-note">Up to 5 questions per round{plan.some(listeningTopic) && ' (12 for listening)'} · Resets at midnight UTC</p>
    </section>
    <section className="learn-panel">
      <h2>Smart Revision</h2>
      {!revise.length && <p className="learn-note">{data.subjects.length
        ? 'You’re up to date. Try another topic on your journey.'
        : 'Finish your first quiz to see which topics to revisit.'}</p>}
      {revise.slice(0, all ? revise.length : 3).map(row => (
        <div className="learn-line learn-row" key={topicKey(row)}>
          <div>
            <small>{subjectLabel(row.subject, data.class_level)}</small>
            <h3>{row.topic}</h3>
            <p className="learn-note">{row.correct} of {row.questions_answered} correct
              {row.misses > 0 && ' · ' + row.misses + ' to retry'}</p>
          </div>
          <button className="learn-text" aria-label={'Revise ' + row.topic} onClick={() => practise(row)}>Revise ›</button>
        </div>
      ))}
      {revise.length > 3 && <button className="learn-text" onClick={() => setAll(!all)}>
        {all ? 'Show fewer topics' : 'Show all ' + revise.length + ' topics'}</button>}
      {data.mistakes.length > 0 && <button className="learn-cta" onClick={() => show('notebook')}>
        Review mistakes ({data.mistakes.length}) ›</button>}
    </section>
    {data.reviewed && example && <section className="learn-panel learn-coach">
      <div className="learn-line">
        <div><h2>AI Tutor</h2>
          <p className="learn-note">{subjectLabel(example.subject, data.class_level)} · {options.allTopics ? 'All topics' : example.topic}</p>
        </div>
        <button className="learn-cta" data-sound="open" onClick={() => guide(example, options)}>Try it ›</button>
      </div>
      <p className="learn-note">Get hints and guided retries. Practise at your own pace without changing your marks.</p>
      <TutorOptions value={options} onChange={setOptions} />
    </section>}
  </>
}

function Journey({ data, practise, guide, subject, selectSubject }) {
  const { user } = useAuth()
  const focus = useRef(null)
  const [picked, setPicked] = useState(null)
  const [options, setOptions] = useState(defaultLesson)
  const subjects = [...new Set(data.topics.map(row => row.subject))]
  const current = subjects.includes(subject) ? subject : (revisionTopics(data.topics, data.mistakes)[0]?.subject || dailyPlan(data)[0].subject)
  const path = learningPath(data.topics, current)
  const done = path.filter(row => row.mastered).length
  const selected = path.findIndex(row => topicKey(row) === picked)
  const index = selected >= 0 ? selected : Math.min(done, path.length - 1)
  const topic = path[index]
  const choose = i => setPicked(topicKey(path[i]))
  const mastery = row => row.questions_answered < 5
    ? (row.questions_answered ? row.questions_answered + ' of 5 answers' : 'New topic')
    : Math.floor((row.mastery_score + Number.EPSILON) * 100) + '% mastery'

  return <section className="learning-journey" aria-label="My Learning Journey">
    <div className="journey-picker">
      <select aria-label="Journey subject" value={current} onChange={e => selectSubject(e.target.value)}>
        {subjects.map(name => <option key={name} value={name}>{subjectLabel(name, data.class_level)}</option>)}
      </select>
      <span>{done} of {path.length} mastered</span>
    </div>
    <div className="journey-focus" ref={focus} tabIndex={-1}>
      <TopicTrail theme={accountTheme(user)} total={path.length} completed={done} selected={index}
        topics={path} onPick={choose} />
      <div className="journey-copy">
        <div aria-live="polite" aria-atomic="true">
          <div className="journey-mastery">
            <strong>{topic.mastered ? 'Mastered' : topic.status === 'Current' ? 'Current topic' : topic.status}</strong>
            <span>{mastery(topic)}</span>
          </div>
          <h2>{topic.topic}</h2>
        </div>
        {topic.questions_answered >= 5 ? <>
          <div className="journey-meter">
            <progress aria-label={topic.topic + ' mastery'} value={topic.mastery_score} max="1" />
          </div>
          <div className="journey-count">
            <span>{topic.correct} of {topic.questions_answered} correct</span>
            <span>Goal 80%</span>
          </div>
        </> : <p className="learn-note">Mastery starts at 5 answers. Aim for 80%.</p>}
        <div className="journey-actions">
          <button className="learn-cta" onClick={() => practise(topic)}>
            {topic.mastered ? 'Review' : 'Practise'} <span aria-hidden="true">→</span>
          </button>
          {data.reviewed && !listeningTopic(topic) &&
            <button className="journey-tutor" data-sound="open" onClick={() => guide(topic, options)}><Icon name="books" /> AI Tutor</button>}
        </div>
        {data.reviewed && !listeningTopic(topic) &&
          <TutorOptions value={options} onChange={setOptions} />}
      </div>
    </div>
    <div className="journey-key">
      <h3>All topics</h3><small>{done === path.length ? 'All mastered!' : 'Choose any topic'}</small>
    </div>
    <ol className="learn-path">
      {path.map((row, i) =>
        <li key={row.topic} data-stage={row.status} aria-current={row.status === 'Current' ? 'step' : undefined}>
          <button className="journey-select" aria-pressed={index === i} onClick={() => {
            choose(i)
            focus.current?.focus({ preventScroll: true })
            focus.current?.scrollIntoView({ block: 'center' })
          }}>
            <span className="learn-number">{row.mastered ? '✓' : i + 1}</span>
            <span>{row.topic}<small>{row.status} · {mastery(row)}</small></span>
          </button>
          <button className="learn-text" onClick={() => practise(row)}>
            {row.mastered ? 'Review' : 'Practise'} ›
          </button>
        </li>)}
    </ol>
    <p className="learn-note">Mastery depends on accuracy and how many questions you answer.</p>
  </section>
}


function Notebook({ data, retry, show }) {
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(6)
  const subjects = [...new Set(data.mistakes.map(item => item.question.subject))]
  const matches = data.mistakes.filter(item => !filter || item.question.subject === filter)
  return <section className="learn-panel">
    <h2>Mistake Notebook</h2>
    <p className="learn-note">Missed questions from Free Play and Daily Challenge stay here until you get them right in a graded round.</p>
    {!data.mistakes.length ? <>
      <h3>No questions to retry</h3>
      <button className="learn-cta" onClick={() => show('journey')}>Explore topics ›</button>
    </> : <>
      {subjects.length > 1 && <select aria-label="Notebook subject" value={filter} onChange={e => {
        setFilter(e.target.value)
        setLimit(6)
      }}>
        <option value="">All subjects</option>
        {subjects.map(name => <option key={name} value={name}>{subjectLabel(name, data.class_level)}</option>)}
      </select>}
      <p className="learn-label">{matches.length} to retry · Most recent first</p>
      {matches.slice(0, limit).map(item =>
        <button key={item.question.id} className="learn-entry" data-sound="open" onClick={() => retry(item)}>
          <small>{subjectLabel(item.question.subject, data.class_level)} · {shortDate(item.missed_at * 1000)}</small>
          <b>{item.question.question}</b>
          <span className="learn-action">{data.reviewed ? 'Retry with AI Tutor' : 'Try again'} ›</span>
        </button>)}
      {limit < matches.length && <button className="learn-text" onClick={() => setLimit(limit + 6)}>Show more</button>}
    </>}
  </section>
}

function Report({ data, selectSubject }) {
  const { current, previous, change } = weeklyReport(data.today, data.activity)
  const peak = Math.max(1, ...current.days.map(day => day.total))
  return <>
    <section className="learn-panel">
      <h2>Weekly Report</h2>
      <p className="learn-note">{shortDate(current.days[0].day)} – {shortDate(data.today)} · All completed online rounds</p>
      <div className="learn-stats">
        <span><b>{percentage(current.correct, current.total)}</b>Accuracy</span>
        <span><b>{current.sessions}</b>Rounds</span>
        <span><b>{current.active}/7</b>Active days</span>
      </div>
      <div className="learn-chart" aria-label="Questions answered by day" role="list">
        {current.days.map(day => <div key={day.day} role="listitem"
          aria-label={shortDate(day.day) + ', ' + day.correct + ' of ' + day.total + ' correct'}>
          <b>{day.total}</b>
          <i style={{ height: (3 + 52 * day.total / peak) + 'px' }} />
          <small>{new Date(day.day).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}</small>
        </div>)}
      </div>
      <h3>{current.total ? current.correct + ' of ' + current.total + ' questions correct' : 'No answers yet this week'}</h3>
      <p className="learn-note">{change === null
        ? 'Play in both weeks to see your accuracy change.'
        : change === 0 ? 'Your accuracy held steady.' :
          'Accuracy ' + (change > 0 ? 'rose' : 'fell') + ' by ' + Math.abs(change) + ' percentage point' + (Math.abs(change) === 1 ? '.' : 's.')}</p>
      <p className="learn-note">Previous 7 days · {previous.total
        ? <>{previous.correct}/{previous.total} correct ({percentage(previous.correct, previous.total)}) · {previous.active} active {previous.active === 1 ? 'day' : 'days'}</>
        : 'No answers recorded'}</p>
    </section>
    <section className="learn-panel">
      <h2>Mastery Map</h2>
      <p className="learn-note">All-time Free Play and Daily accuracy. Select a subject to see your topic path.</p>
      {masteryMap(data).map(row =>
        <button key={row.subject} className="learn-subject" disabled={!row.available}
          onClick={() => selectSubject(row.subject)} data-level={row.label}>
          <span className="learn-line"><b>{subjectLabel(row.subject, data.class_level)}</b><strong>{percentage(row.correct, row.total)}</strong></span>
          <span className="learn-meter"><i style={{ width: row.total ? percentage(row.correct, row.total) : '0%' }} /></span>
          <span className="learn-line"><small>{row.label}</small><small>{row.available ? row.mastered + '/' + row.available + ' mastered ›' : 'No active topics'}</small></span>
        </button>)}
    </section>
  </>
}

function Dashboard({ learner, classLevel, view, show, subject }) {
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [study, setStudy] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    let timer
    setError(null)
    setData(null)
    setStudy(null)
    const reload = () => setRefresh(n => n + 1)
    api.learning(classLevel, controller.signal).then(result => {
      if (controller.signal.aborted) return
      // A different account may have signed in using another tab.
      if (result.learner_id !== learner) {
        setError('session')
        return
      }
      setData(result)
      const midnight = Date.parse(result.today) + 86400000
      timer = setTimeout(reload, Math.max(60000, Math.min(86400000, midnight - Date.now() + 1000)))
    }).catch(err => {
      if (!controller.signal.aborted) {
        setError(err.status === 401 ? 'session' : 'network')
        playSound('error')
      }
    })
    function revalidate() {
      if (!document.hidden) reload()
    }
    document.addEventListener('visibilitychange', revalidate)
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', revalidate)
    }
  }, [learner, classLevel, refresh])

  if (error) return <div className="learn-panel" role="alert">
    {error === 'session' ? <>
      <p>Your session has changed. Reload to check your account.</p>
      <button className="learn-cta" onClick={() => window.location.reload()}>Reload</button>
    </> : <>
      <p>Could not load your learning. Check your connection and try again.</p>
      <button className="learn-cta" onClick={() => setRefresh(n => n + 1)}>Retry</button>
    </>}
  </div>
  if (!data) return <p role="status">Loading your learning…</p>
  const actions = {
    data, show, subject,
    selectSubject: name => show('journey', name),
    practise: row => navigate(practiceUrl(classLevel, row)),
    guide: (row, options) => setStudy({ row, options }),
    retry: mistake => setStudy({ mistake, mistakes: data.mistakes }),
  }
  return <>
    <nav className="learn-nav" aria-label="My Learning">
      {views.map(([id, name, path]) =>
        <button key={id} data-sound="select" aria-current={view === id ? 'page' : undefined} onClick={() => show(id)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>{name}
        </button>)}
    </nav>
    {view === 'progress' ? <Report {...actions} /> : !data.topics.length
      ? <p className="learn-panel">There are no active topics for this class yet. Choose another class above.</p>
      : view === 'journey' ? <Journey key={subject} {...actions} />
      : view === 'notebook' ? <Notebook {...actions} />
      : <Plan {...actions} />}
    {study && <StudyQuestion study={study} classLevel={classLevel} reviewed={data.reviewed}
      close={() => setStudy(null)} practise={actions.practise} />}
  </>
}

export default function Learning() {
  const { user, loading } = useAuth()
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const classLevel = [params.get('class_level'), user?.class_level, 'B4'].find(code => CLASSES.includes(code))
  const view = views.find(([id]) => id === params.get('view'))?.[0] || 'today'
  function show(nextView, subject, level = classLevel) {
    setParams({ class_level: level, view: nextView, ...(subject && { subject }) })
    window.scrollTo(0, 0)
  }

  return <main className="screen learning" data-view={view}>
    <button className="back" onClick={() => nav('/')}>‹ Home</button>
    <CampusHeader title="My Learning" icon="books">
      {user && <select aria-label="Learning class" value={classLevel} onChange={e => show(view, null, e.target.value)}>
        {CLASSES.map(code => <option key={code} value={code}>{classLabel(code)}</option>)}
      </select>}
    </CampusHeader>
    {loading ? <p role="status">Checking your session…</p> : !user
      ? <section className="learn-panel">
        <p>Connect and sign in or play as a guest to start your learning journey.</p>
        <button className="learn-cta" onClick={() => nav('/')}>Get started ›</button>
      </section>
      : <Dashboard learner={user.id} key={user.id + ':' + classLevel} classLevel={classLevel} show={show} view={view} subject={params.get('subject')} />}
  </main>
}
