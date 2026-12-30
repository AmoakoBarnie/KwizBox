import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { isListening } from '../listening.js'
import { playSound } from '../sound.js'
import { followUps, lessonSize, practiceItems } from '../tutorPractice.js'
import { BrandIcon } from './Wordmark.jsx'
import StudyRound from './StudyRound.jsx'

// The lesson ends when the dialog closes. Reuse same-topic notebook items
// first. Request a practice pack only on entry from Today/Journey or when
// the learner explicitly asks to go beyond an isolated notebook mistake.
export default function StudyQuestion({ study, classLevel, reviewed, close, practise }) {
  const dialog = useRef(null)
  const [item, setItem] = useState(study.mistake)
  const [remaining, setRemaining] = useState(() => study.mistake && reviewed
    ? followUps(study.mistake, study.mistakes ?? [], true) : [])
  const [number, setNumber] = useState(1)
  const [request, setRequest] = useState(study.mistake ? null : 'first')
  const [error, setError] = useState('')
  const [restart, setRestart] = useState(0)

  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    if (!request || !reviewed) return
    const controller = new AbortController()
    const { subject, topic } = study.row || study.mistake.question
    const focus = { class_level: classLevel, subject, topic }
    // A mount that React immediately cleans up must not request a second pack.
    queueMicrotask(async () => {
      if (controller.signal.aborted) return
      try {
        const pack = await api.offlinePack({ ...focus, count: lessonSize, daily: false }, undefined, controller.signal)
        if (controller.signal.aborted) return
        const items = practiceItems(pack, focus)
        const [next, ...others] = request === 'first' ? items : followUps(study.mistake, items, true)
        if (!next) {
          setError(request === 'first' ? 'load' : 'empty')
          if (request === 'first') playSound('error')
        } else {
          setItem(next)
          setRemaining(followUps(next, others, true))
          setNumber(request === 'first' ? 1 : 2)
        }
      } catch (err) {
        if (controller.signal.aborted) return
        setError(request !== 'first' && err.status === 404 ? 'empty' : 'load')
        playSound('error')
      }
      setRequest(null)
    })
    return () => controller.abort()
  }, [study, classLevel, reviewed, request])

  function advance(supported) {
    const [next, ...others] = followUps(item, remaining, supported)
    if (!next) {
      setError('')
      setRequest('more')
      return
    }
    setNumber(n => n + 1)
    setItem(next)
    setRemaining(others)
  }

  const canFetch = study.mistake && number === 1 && !isListening(study.mistake.question)
  const canAdvance = reviewed && (remaining.length > 0 || canFetch) && error !== 'empty'
  const total = number + remaining.length
  return (
    <dialog className="learn-dialog" ref={dialog} onCancel={() => { playSound('close'); close() }} aria-labelledby="study-title">
      <div className="learn-line">
        <h2 id="study-title">{reviewed && <BrandIcon size={32} />}{reviewed ? 'AI Tutor' : 'Try it again'}</h2>
        <button className="learn-text" data-sound="close" onClick={close}>Close</button>
      </div>
      <p className="learn-note study-mode">
        {total > 1 ? <b>Question {number} of {total}</b> : <b>Practice only</b>}
        <span>Your marks stay the same.</span>
      </p>
      {item && <StudyRound key={number + '-' + restart} item={item} reviewed={reviewed}
        dialog={dialog} practise={practise} advance={canAdvance ? advance : null}
        replay={() => setRestart(n => n + 1)} pending={!!request} />}
      {request && <p role="status">Finding a reviewed question…</p>}
      {error === 'empty' && <p role="status">No other example is available for this topic. You can retry this one.</p>}
      {error === 'load' && <div role="alert">
        <p>Could not load an example. Check your connection or choose another topic.</p>
        <button className="learn-text" onClick={() => {
          setError('')
          setRequest(item ? 'more' : 'first')
        }}>Try again</button>
      </div>}
    </dialog>
  )
}
