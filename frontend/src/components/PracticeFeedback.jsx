import { useState } from 'react'
import './PracticeFeedback.css'

// The scored answer has already been checked and its timer stopped. This
// optional recall uses only feedback already shown to the learner.
export default function PracticeFeedback({ question, reveal, recall, diagram, onRecall }) {
  const [choice, setChoice] = useState(null)
  return (
    <div className="practice-feedback">
      <div role="status">
        {!reveal.is_correct && <strong>Answer · {question.options[reveal.correct_index]}</strong>}
        {reveal.explanation && <p>{reveal.explanation}</p>}
      </div>
      {recall && (
        <details className="recall">
          <summary>Try an earlier question again</summary>
          <small>Practice only · Your score stays the same</small>
          {diagram && <img className="q-image" src={diagram} alt="Earlier question diagram" />}
          <h3>{recall.question.question}</h3>
          {recall.question.options.map((text, index) => (
            <button key={index} type="button" disabled={choice !== null}
              onClick={() => { setChoice(index); onRecall() }}>
              {text}
              {choice !== null && (index === recall.correct_index ? ' ✓' : index === choice ? ' ✗' : '')}
            </button>
          ))}
          {choice !== null && (
            <div role="status">
              <strong>{choice === recall.correct_index
                ? 'You remembered it!'
                : 'Answer · ' + recall.question.options[recall.correct_index]}</strong>
              {recall.explanation && <p>{recall.explanation}</p>}
            </div>
          )}
        </details>
      )}
    </div>
  )
}
