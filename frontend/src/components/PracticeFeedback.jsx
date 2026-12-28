import { PracticeCalculation, Solution } from './CalculationAnswer.jsx'
import { isCalculation } from '../calculations.js'
import ReadingPanel from './ReadingPanel.jsx'
import { diagramAlt } from '../diagramAlt.js'
import { useState } from 'react'
import InteractiveAnswer from './InteractiveAnswer.jsx'
import { answerText, isInteractive, isPair, practiceCorrect } from '../interactiveAnswers.js'
import BlankAnswer, { practiceIndex } from './BlankAnswer.jsx'
import './PracticeFeedback.css'

// The scored answer has already been checked and its timer stopped. This
// optional recall uses only feedback already shown to the learner.
export default function PracticeFeedback({ question, reveal, recall, diagram, onRecall }) {
  const [choice, setChoice] = useState(null)
  return (
    <div className="practice-feedback">
      <div role="status">
        {!reveal.is_correct && !isPair(question) && <strong>Answer · {answerText(question, reveal)}</strong>}
        <Solution question={question} explanation={reveal.explanation} />
      </div>
      {recall && (
        <details className="recall">
          <summary>Try an earlier question again</summary>
          <small>Practice only · Your score stays the same</small>
          {diagram && !isPair(recall.question) && <img className="q-image" src={diagram} alt={diagramAlt(recall.question.image_url)} />}
          {recall.question.passage && <ReadingPanel passage={recall.question.passage}
            evidence={choice !== null ? recall.evidence : null} />}
          <h3>{recall.question.question}</h3>
          {isInteractive(recall.question) ? (
            <InteractiveAnswer question={recall.question} choice={choice} disabled={choice !== null}
              correct={recall.correct_indices} onAnswer={indices => { setChoice(indices); onRecall() }} />
          ) : isCalculation(recall.question) ? (
            <PracticeCalculation question={recall.question} disabled={choice !== null}
              onChoice={index => { setChoice(index); onRecall() }} />
          ) : recall.question.question_type === 'fill_blank' ? (
            <BlankAnswer numeric={recall.question.subject === 'Mathematics'} disabled={choice !== null}
              onAnswer={text => { setChoice(practiceIndex(text, recall.question.options)); onRecall() }} />
          ) : recall.question.options.map((text, index) => (
            <button key={index} type="button" disabled={choice !== null}
              onClick={() => { setChoice(index); onRecall() }}>
              {text}
              {choice !== null && (index === recall.correct_index ? ' ✓' : index === choice ? ' ✗' : '')}
            </button>
          ))}
          {choice !== null && (
            <div role="status">
              <strong>{practiceCorrect(recall.question, choice, recall)
                ? 'You remembered it!'
                : isPair(recall.question) ? 'Review the missed matches above.' : 'Answer · ' + answerText(recall.question, recall)}</strong>
              <Solution question={recall.question} explanation={recall.explanation} />
            </div>
          )}
        </details>
      )}
    </div>
  )
}
