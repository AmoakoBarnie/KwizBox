import { subjectLabel } from '../subjects.js'
import ListeningPlayer from './ListeningPlayer.jsx'
import { isDictation, isListening } from '../listening.js'
import { PracticeCalculation, Solution } from './CalculationAnswer.jsx'
import { isCalculation } from '../calculations.js'
import ReadingPanel from './ReadingPanel.jsx'
import { diagramAlt } from '../diagramAlt.js'
import { useEffect, useRef, useState } from 'react'
import InteractiveAnswer from './InteractiveAnswer.jsx'
import { answerText, isInteractive, isPair, practiceCorrect } from '../interactiveAnswers.js'
import { PracticeBlank } from './BlankAnswer.jsx'
import { api, mediaUrl } from '../api.js'
import { tutorHints, tutorReflection } from '../learningTutor.js'
import { playSound } from '../sound.js'

// Both sources are unscored. A notebook item was graded in an earlier quiz.
// A guided example uses the existing practice-only pack without saving a pack.
export default function StudyQuestion({ study, classLevel, reviewed, close, practise }) {
  const dialog = useRef(null)
  const [item, setItem] = useState(study.mistake)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  const [choice, setChoice] = useState(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])

  useEffect(() => {
    if (study.mistake || !reviewed) return
    const controller = new AbortController()
    const { subject, topic } = study.row
    setError(false)
    api.offlinePack({ class_level: classLevel, subject, topic, count: 1, daily: false },
      undefined, controller.signal).then(([question]) => {
      if (controller.signal.aborted) return
      if (!question || question.class_level !== classLevel || question.subject !== subject ||
        question.topic !== topic || !question.options?.[question.answer_index]) throw new Error()
      setItem({ question, correct_index: question.answer_index, explanation: question.explanation })
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError(true)
        playSound('error')
      }
    })
    return () => controller.abort()
  }, [study, classLevel, reviewed, attempt])

  useEffect(() => {
    if (step || choice !== null) dialog.current.scrollTop = dialog.current.scrollHeight
  }, [step, choice])

  const q = item?.question
  const hints = q && reviewed ? tutorHints(q) : []
  const answered = choice !== null
  function choose(answer) {
    if (answered) return
    setChoice(answer)
    playSound(practiceCorrect(q, answer, item) ? 'correct' : 'wrong')
  }
  return (
    <dialog className="learn-dialog" ref={dialog} onCancel={() => { playSound('close'); close() }} aria-labelledby="study-title">
      <div className="learn-line">
        <h2 id="study-title">{study.mistake ? 'Try it again' : 'AI Tutor'}</h2>
        <button className="learn-text" data-sound="close" onClick={close}>Close</button>
      </div>
      <p className="learn-note">Practice only · Your marks stay the same.</p>
      {error ? <div role="alert">
        <p>Could not load an example. Check your connection or choose another topic.</p>
        <button className="learn-text" onClick={() => setAttempt(n => n + 1)}>Try again</button>
      </div> : !q ? <p role="status">Finding a reviewed example…</p> : (
        <>
          <p className="learn-label">{subjectLabel(q.subject, q.class_level)} · {q.topic}</p>
          {q.image_url && !isPair(q) && <img className="q-image" src={mediaUrl(q.image_url)} alt={diagramAlt(q.image_url)} />}
          {isListening(q) && <ListeningPlayer audio={q.audio} reveal={answered} />}
          {q.passage && <ReadingPanel passage={q.passage} evidence={answered ? item.evidence : null} />}
          <h3>{q.question}</h3>
          {isInteractive(q) ? (
            <InteractiveAnswer question={q} choice={choice} disabled={answered}
              correct={item.correct_indices} onAnswer={choose} />
          ) : isCalculation(q) ? (
            <PracticeCalculation question={q} disabled={answered} onChoice={choose} />
          ) : <div className="learn-choices">
            {q.question_type === 'fill_blank' || isDictation(q) ? (
              <PracticeBlank question={q} disabled={answered} onChoice={choose} />
            ) : q.options.map((option, index) => (
              <button key={index} data-sound="none" disabled={answered} onClick={() => choose(index)}
                data-answer={!answered ? '' : index === item.correct_index ? 'right' : index === choice ? 'wrong' : ''}>
                <b>{String.fromCharCode(65 + index)}</b>
                <span>{option}{answered && (index === item.correct_index ? ' ✓' : index === choice ? ' ✕' : '')}</span>
              </button>
            ))}
          </div>}
          {reviewed && !answered && !isCalculation(q) && <>
            <div aria-live="polite">
              {hints.slice(0, step).map((hint, index) => <p className="learn-clue" key={hint}><b>Hint {index + 1}</b> {hint}</p>)}
            </div>
            {step < hints.length && (
              <button className="learn-text" data-sound="hint" onClick={() => setStep(s => s + 1)}>
                {step ? 'One more hint' : 'Ask AI Tutor for a hint'}
              </button>
            )}
          </>}
          {answered && <>
            <div role="status" className="learn-clue">
              <strong>{practiceCorrect(q, choice, item) ? 'You got it!' : isPair(q) ? 'Review the missed matches above.' : 'Correct answer · ' + answerText(q, item)}</strong>
              <Solution question={q} explanation={item.explanation} />
              {study.mistake && item.selected_index >= 0 && <p>In your quiz you chose <b>{answerText(q, item, 'selected')}</b>.</p>}
              {reviewed && <p>{tutorReflection(q)}</p>}
            </div>
            <button className="btn primary" onClick={() => practise(q)}>{isListening(q) ? 'Practise listening in Free Play' : isCalculation(q) ? 'Practise calculations in Free Play' : 'Practise this topic in Free Play'}</button>
          </>}
        </>
      )}
    </dialog>
  )
}
