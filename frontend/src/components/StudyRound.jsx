import { useEffect, useRef, useState } from 'react'
import { mediaUrl } from '../api.js'
import { isCalculation } from '../calculations.js'
import { diagramAlt } from '../diagramAlt.js'
import { answerText, isInteractive, isPair, practiceCorrect } from '../interactiveAnswers.js'
import { tutorCheck, tutorHints } from '../learningTutor.js'
import { isDictation, isListening } from '../listening.js'
import { playSound } from '../sound.js'
import { subjectLabel } from '../subjects.js'
import { retryClue, workedSteps } from '../tutorPractice.js'
import { PracticeBlank } from './BlankAnswer.jsx'
import { PracticeCalculation, Solution } from './CalculationAnswer.jsx'
import { Icon } from './Icon.jsx'
import InteractiveAnswer from './InteractiveAnswer.jsx'
import ListeningPlayer from './ListeningPlayer.jsx'
import ReadingPanel from './ReadingPanel.jsx'

function Response({ item, choice, submit, solved, miss }) {
  const q = item.question
  const disabled = choice !== null
  // Keep the draft mounted during coaching. InteractiveAnswer treats a
  // non-null choice as permission to show the complete correction.
  if (isInteractive(q)) return (
    <InteractiveAnswer question={q} choice={solved ? choice : null} disabled={disabled}
      correct={item.correct_indices} onAnswer={submit} />
  )
  if (isCalculation(q)) return <PracticeCalculation question={q} disabled={disabled} onChoice={submit} />
  if (q.question_type === 'fill_blank' || isDictation(q)) {
    return <PracticeBlank question={q} disabled={disabled} onChoice={submit} />
  }
  return <div className="learn-choices">
    {q.options.map((option, index) => {
      const right = solved && index === item.correct_index
      const wrong = !right && (index === choice || (!solved && index === miss))
      return <button key={index} data-sound="none" disabled={disabled || index === miss} onClick={() => submit(index)}
        data-answer={right ? 'right' : wrong ? 'wrong' : ''}>
        <b>{String.fromCharCode(65 + index)}</b>
        <span>{option}{right ? ' ✓' : wrong ? ' ✕' : ''}</span>
      </button>
    })}
  </div>
}

function Hints({ hints, step, request }) {
  return <div className="tutor-hints">
    <div aria-live="polite">
      {hints.slice(0, step).map((hint, index) => <p className="learn-clue" key={hint}>
        <b>{index ? '2 · Work it out' : '1 · Find the clue'}</b>{hint}
      </p>)}
    </div>
    {step < hints.length && <button className="learn-text" data-sound="hint" onClick={request}>
      <Icon name="bulb" />{step ? 'One more hint' : 'Ask AI Tutor for a hint'}
    </button>}
  </div>
}

function Review({ item, reviewed, correct, retried, hints }) {
  const q = item.question
  const steps = reviewed ? workedSteps(q, item.correct_index) : []
  return <div role="status" className="learn-clue study-review">
    <strong>{correct ? 'You got it!' : isPair(q) ? 'Review the missed matches above.' : 'Correct answer · ' + answerText(q, item)}</strong>
    {correct && retried && <p>You found it on your second try.</p>}
    {reviewed && !isCalculation(q) && (steps.length ?
      <ol className="study-steps">{steps.map(step => <li key={step}>{step}</li>)}</ol> :
      <>
        <p><b>1 · Method</b>{hints[1]}</p>
        {item.explanation && <b>2 · Why it works</b>}
      </>)}
    <Solution question={q} explanation={item.explanation} />
    {item.selected_index >= 0 && <p>In your quiz you chose <b>{answerText(q, item, 'selected')}</b>.</p>}
    {reviewed && <p><b>{isCalculation(q) ? 'Check your working' : 'Check your thinking'}</b>{tutorCheck(q)}</p>}
  </div>
}

export default function StudyRound({ item, reviewed, dialog, practise, advance, replay, pending }) {
  const q = item.question
  const [choice, setChoice] = useState(null)
  const [miss, setMiss] = useState(null)
  const [step, setStep] = useState(0)
  const question = useRef(null)
  const feedback = useRef(null)
  const hints = reviewed ? tutorHints(q) : []
  const correct = choice !== null && practiceCorrect(q, choice, item)
  const solved = choice !== null && (!reviewed || correct || miss !== null)
  const coaching = choice !== null && !solved
  const retrying = miss !== null && !solved

  useEffect(() => {
    if (choice !== null) {
      feedback.current.focus({ preventScroll: true })
      feedback.current.scrollIntoView({ block: 'nearest' })
    } else if (step) {
      dialog.current.scrollTop = dialog.current.scrollHeight
    } else {
      dialog.current.scrollTop = 0
      question.current.focus({ preventScroll: true })
      if (retrying) question.current.scrollIntoView({ block: 'nearest' })
    }
  }, [choice, step, retrying, dialog])

  function retry() {
    setMiss(choice)
    setChoice(null)
    setStep(0)
  }

  function choose(answer) {
    if (choice !== null) return
    setChoice(answer)
    playSound(practiceCorrect(q, answer, item) ? 'correct' : 'wrong')
  }

  return <>
    <p className="learn-label">{subjectLabel(q.subject, q.class_level)} · {q.topic}</p>
    {q.image_url && !isPair(q) && <img className="q-image" src={mediaUrl(q.image_url)} alt={diagramAlt(q.image_url)} />}
    {isListening(q) && <ListeningPlayer audio={q.audio} reveal={solved} />}
    {q.passage && <ReadingPanel passage={q.passage} evidence={solved ? item.evidence : null} />}
    <h3 ref={question} tabIndex={-1}>{q.question}</h3>
    {retrying && <div className="learn-clue tutor-retry">
      <b>Second try</b>{retryClue(q, miss, item.correct_indices) ?? hints[0]}
      {!isCalculation(q) && <details><summary>Review the method</summary>{hints[1]}</details>}
    </div>}
    <Response item={item} choice={choice} submit={choose} solved={solved} miss={miss} />
    {reviewed && choice === null && !retrying && !isCalculation(q) && (
      <Hints hints={hints} step={step} request={() => setStep(s => s + 1)} />
    )}
    {coaching && <div className="study-feedback" ref={feedback} tabIndex={-1}>
      <div className="learn-clue tutor-retry" role="status">
        <strong>Let’s try that again</strong>
        <p>{retryClue(q, choice, item.correct_indices) ?? hints[0]}</p>
        <p><b>Try this method</b>{hints[1]}</p>
      </div>
      <div className="study-actions">
        <button className="learn-cta" onClick={retry}>Try again</button>
        <button className="learn-text" onClick={() => setMiss(choice)}>Show solution</button>
      </div>
    </div>}
    {solved && <div className="study-feedback" ref={feedback} tabIndex={-1}>
      <Review item={item} reviewed={reviewed} correct={correct} retried={miss !== null} hints={hints} />
      {reviewed && <div className="study-actions">
        {advance && <button className="learn-cta" disabled={pending}
          onClick={() => advance(!correct || miss !== null || step > 0)}>Follow-up question ›</button>}
        <button className="learn-text" disabled={pending} onClick={replay}>Try this again</button>
      </div>}
      <button className={reviewed ? 'learn-text study-free' : 'btn primary'} onClick={() => practise(q)}>
        {isListening(q) ? 'Practise listening in Free Play' : isCalculation(q)
          ? 'Practise calculations in Free Play' : 'Practise this topic in Free Play'}
      </button>
    </div>}
  </>
}
