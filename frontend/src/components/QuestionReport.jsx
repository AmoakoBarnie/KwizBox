import { useState } from 'react'
import { api } from '../api.js'
import { reportReasons } from '../questionReports.js'
import './QuestionReports.css'

export default function QuestionReport({ attemptId, questionId, number }) {
  const [reason, setReason] = useState('')
  const [step, setStep] = useState('closed')
  const busy = step === 'sending'
  async function send(event) {
    event.preventDefault()
    if (!reason || busy) return
    setStep('sending')
    try {
      const receipt = await api.reportQuestion({ attempt_id: attemptId, question_id: questionId, reason })
      setStep(receipt?.received === true ? 'sent' : 'retry')
    } catch (e) {
      setStep([401, 403, 404].includes(e.status) ? 'unavailable' : 'retry')
    }
  }

  if (step === 'sent') return <p className="qr-receipt" role="status">Thanks for helping. Report received.</p>
  if (step === 'unavailable') return <p role="alert">Reporting is unavailable for this result. Your score is safe.</p>
  if (step === 'closed') return (
    <button type="button" className="qr-link" aria-label={'Report question ' + number}
      onClick={() => setStep('choose')}>Report question</button>
  )
  return (
    <form className="qr-form" onSubmit={send} aria-label={'Report question ' + number}>
      <label>What should a teacher check?
        <select value={reason} disabled={busy} required onChange={e => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {Object.entries(reportReasons).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <small>We send the question and reason without your name or answer. Your score stays the same.</small>
      {step === 'retry' && <p role="alert">We couldn’t confirm your report. Check your connection and try again.</p>}
      <div className="qr-actions">
        <button type="submit" className="btn primary" disabled={busy || !reason}>
          {busy ? 'Sending…' : step === 'retry' ? 'Retry report' : 'Send report'}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => {
          setReason('')
          setStep('closed')
        }}>Cancel</button>
      </div>
    </form>
  )
}
