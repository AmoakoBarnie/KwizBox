import { useEffect, useState } from 'react'
import { api, mediaUrl } from '../api.js'
import { formatInstructions } from '../calculations.js'
import { classLabel } from '../classLevels.js'
import { subjectLabel } from '../subjects.js'
import { answerText } from '../interactiveAnswers.js'
import { reportReasons, reportStatuses, reviewDecision } from '../questionReports.js'
import ListeningPlayer from './ListeningPlayer.jsx'
import ReadingPanel from './ReadingPanel.jsx'
import './QuestionReports.css'

function IssuedQuestion({ question: q }) {
  const localImage = /^\/media\/questions\/[\w-]+\.(svg|png|jpe?g|webp)$/i.test(q.image_url)
  return (
    <div>
      <p>{[q.topic, q.sub_topic, q.difficulty].filter(Boolean).join(' · ')}</p>
      {q.passage && <ReadingPanel passage={q.passage} evidence={q.evidence} />}
      {q.audio && <ListeningPlayer audio={q.audio} reveal />}
      <p><strong>{q.question}</strong></p>
      {localImage && <img src={mediaUrl(q.image_url)} alt="Original question illustration" loading="lazy" />}
      {q.image_url && !localImage && <p>Check the original image in the catalogue.</p>}
      {q.prompts && <ol>{q.prompts.map((text, i) => <li key={i}>{text}</li>)}</ol>}
      <ol type="A">{q.options.map((text, i) => <li key={i}>{text}</li>)}</ol>
      {q.calculation && <>
        <p><strong>Answer format</strong> · {formatInstructions[q.calculation.format]}</p>
        <p>Hints · {q.calculation.hints.join(' · ')}</p>
      </>}
      <p><strong>Answer key</strong> · {answerText(q, q)}</p>
      <p><strong>Explanation</strong> · {q.explanation || 'None supplied'}</p>
    </div>
  )
}

function ReportCase({ item, token, onSaved }) {
  const [checked, setChecked] = useState(false)
  const [pr, setPr] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const q = item.question
  const open = item.status === 'open'
  const fixing = item.status === 'needs_fix'

  async function decide(status) {
    const decision = reviewDecision(item, status, checked, pr)
    if (saving || !decision) return
    setSaving(true)
    setError('')
    try {
      const result = await api.admin.reviewQuestion(item.id, decision, token)
      if (!result?.saved) throw new Error()
      onSaved(item.id, status)
    } catch (e) {
      setError(e.status === 409
        ? 'This report changed. Refresh before reviewing it again.'
        : 'Decision not confirmed. Refresh the list to check before retrying.')
      setSaving(false)
    }
  }
  return (
    <details className="qr-case">
      <summary>
        {classLabel(q.class_level)} · {subjectLabel(q.subject, q.class_level)} · Question {q.id}
        <small>{reportReasons[item.reason]} · Report {item.id} · {item.reported_on}</small>
      </summary>
      <IssuedQuestion question={q} />
      {item.reviewed_by && <p>Last action by {item.reviewed_by} on {item.reviewed_at} UTC</p>}
      {item.correction_pr && <p>Correction recorded in PR #{item.correction_pr}</p>}
      <div className="qr-checks">
        {fixing && <>
          <p>Review the correction separately. Retest the revised item before closing this report.</p>
          <label>Correction PR number
            <input inputMode="numeric" value={pr} maxLength={10} disabled={saving}
              onChange={e => setPr(e.target.value)} />
          </label>
        </>}
        {(open || fixing) && (
          <label className="qr-checkbox">
            <input type="checkbox" checked={checked} disabled={saving} onChange={e => setChecked(e.target.checked)} />
            {open ? 'I checked the key, choices, explanation and class level.'
              : 'I retested the correction and checked the key, choices, explanation and class level.'}
          </label>
        )}
        <div className="qr-actions">
          {open ? <>
            <button className="btn primary" disabled={!checked || saving}
              onClick={() => decide('needs_fix')}>Needs correction</button>
            <button className="btn ghost" disabled={!checked || saving}
              onClick={() => decide('verified')}>Correct as shown</button>
          </> : <>
            {fixing && <button className="btn primary"
              disabled={saving || !reviewDecision(item, 'retested', checked, pr)}
              onClick={() => decide('retested')}>Record retest</button>}
            <button className="btn ghost" disabled={saving} onClick={() => decide('open')}>Reopen</button>
          </>}
        </div>
        {saving && <p role="status">Saving decision…</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  )
}

function ReportPage({ token, status, questionId, refresh }) {
  const [pages, setPages] = useState([0])
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const after = pages.at(-1)
  useEffect(() => {
    const controller = new AbortController()
    const params = { status, after, ...(questionId && { question_id: questionId }) }
    api.admin.questionReports(params, token, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setData({ ...result, cursor: result.cases.at(-1)?.id })
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [token, status, questionId, after])

  function navigate(next) {
    setData(null)
    setNotice('')
    setPages(next)
  }
  function saved(id, next) {
    setNotice('Report ' + id + ' moved to ' + reportStatuses[next] + '.')
    setData(current => current && ({
      ...current, cases: current.cases.filter(item => item.id !== id),
    }))
  }
  if (failed) return <div role="alert">Couldn’t load reports. Check your staff login and connection. <button className="btn ghost" onClick={refresh}>Retry</button></div>
  if (!data) return <p role="status">Loading reports…</p>
  return <>
    {notice && <p role="status">{notice}</p>}
    {data.cases.length === 0 && <p>No matching reports on this page.</p>}
    {data.cases.map(item => (
      <ReportCase key={item.id} item={item} token={token} onSaved={saved} />
    ))}
    <div className="qr-actions">
      {pages.length > 1 && <button className="btn ghost"
        onClick={() => navigate(pages.slice(0, -1))}>Previous page</button>}
      {data.more && <button className="btn ghost"
        onClick={() => navigate([...pages, data.cursor])}>Next page</button>}
    </div>
  </>
}

export default function QuestionInbox({ token }) {
  const [status, setStatus] = useState('open')
  const [filter, setFilter] = useState('')
  const [questionId, setQuestionId] = useState('')
  const [refresh, setRefresh] = useState(0)
  const reload = () => setRefresh(n => n + 1)
  return (
    <section className="qr-inbox" aria-label="Question reports">
      <h2>Question reports</h2>
      <p>Check the version shown in the quiz. Your decision records the review and leaves questions and scores unchanged.</p>
      <form className="qr-actions qr-filters" onSubmit={e => {
        e.preventDefault()
        setQuestionId(filter.trim())
        reload()
      }}>
        <label>Status
          <select value={status} onChange={e => setStatus(e.target.value)}>
            {Object.entries(reportStatuses).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
        <label>Question ID
          <input value={filter} onChange={e => setFilter(e.target.value)} placeholder="All questions"
            pattern="-?[0-9]+" maxLength={16} title="Enter the number, including its minus sign if shown." />
        </label>
        <button type="submit" className="btn ghost">Refresh</button>
      </form>
      <ReportPage key={[status, questionId, refresh].join('/')} token={token} status={status}
        questionId={questionId} refresh={reload} />
    </section>
  )
}
