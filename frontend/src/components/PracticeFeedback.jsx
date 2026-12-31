import ListeningPlayer from './ListeningPlayer.jsx'
import { isDictation, isListening } from '../listening.js'
import { PracticeCalculation, Solution } from './CalculationAnswer.jsx'
import { isCalculation } from '../calculations.js'
import ReadingPanel from './ReadingPanel.jsx'
import { diagramAlt } from '../diagramAlt.js'
import { useState } from 'react'
import InteractiveAnswer from './InteractiveAnswer.jsx'
import { answerText, isInteractive, isPair, practiceCorrect } from '../interactiveAnswers.js'
import { PracticeBlank } from './BlankAnswer.jsx'
import { ThemeMark } from './ThemeArt.jsx'
import PracticeDiagram from './PracticeDiagram.jsx'
import { practiceVisual, substitutionHint } from '../practiceVisual.js'
import './PracticeFeedback.css'
import { playSound } from '../sound.js'

function CompareAnswers({ question, reveal, choice, theme }) {
  const answer = answerText(question, reveal)
  const hint = substitutionHint(question, choice, reveal)
  const visual = practiceVisual(question, answer, reveal.explanation)
  return (
    <>
      <div className={`feedback-line practice-compare ${reveal.is_correct ? 'correct' : 'wrong'}`}>
        {!reveal.is_correct && (
          <div>
            <span>Your answer</span>
            <strong className="practice-miss">{question.options[choice]} <span aria-hidden="true">✗</span></strong>
          </div>
        )}
        <div>
          <span>{reveal.is_correct ? 'Correct!' : 'Correct answer'}</span>
          <strong>{answer} <span aria-hidden="true">✓</span></strong>
        </div>
      </div>
      {reveal.explanation && (
        <section className="practice-why">
          {visual && <PracticeDiagram visual={visual} />}
          <div className="practice-reason">
            <h3><ThemeMark theme={theme} /> {visual?.title ?? 'Why this works'}</h3>
            {hint && <p>{hint}</p>}
            <Solution question={question} explanation={reveal.explanation} />
          </div>
        </section>
      )}
    </>
  )
}

// The scored answer has already been checked and its timer stopped. This
// optional recall uses only feedback already shown to the learner.
export default function PracticeFeedback({ question, reveal, recall, diagram, onRecall, assisted, selected, theme }) {
  const [choice, setChoice] = useState(null)
  function choose(answer) {
    if (choice !== null) return
    setChoice(answer)
    onRecall()
    playSound(practiceCorrect(recall.question, answer, recall) ? 'correct' : 'wrong')
  }
  return (
    <div className="practice-feedback">
      <div role="status">
        {selected != null ? (
          <CompareAnswers question={question} reveal={reveal} choice={selected} theme={theme} />
        ) : <>
          {!reveal.is_correct && !isPair(question) && <strong>Answer · {answerText(question, reveal)}</strong>}
          <Solution question={question} explanation={reveal.explanation} />
        </>}
      </div>
      {recall && (
        <details className="recall">
          <summary>Try an earlier question again</summary>
          <small>Practice only · Your score stays the same</small>
          {diagram && !isPair(recall.question) && <img className="q-image" src={diagram} alt={diagramAlt(recall.question.image_url)} />}
          {isListening(recall.question) && <ListeningPlayer audio={recall.question.audio} reveal={choice !== null}
            assisted={assisted && !isDictation(recall.question)} />}
          {recall.question.passage && <ReadingPanel passage={recall.question.passage}
            evidence={choice !== null ? recall.evidence : null} />}
          <h3>{recall.question.question}</h3>
          {isInteractive(recall.question) ? (
            <InteractiveAnswer question={recall.question} choice={choice} disabled={choice !== null}
              correct={recall.correct_indices} onAnswer={choose} />
          ) : isCalculation(recall.question) ? (
            <PracticeCalculation question={recall.question} disabled={choice !== null}
              onChoice={choose} />
          ) : recall.question.question_type === 'fill_blank' || isDictation(recall.question) ? (
            <PracticeBlank question={recall.question} disabled={choice !== null} onChoice={choose} />
          ) : recall.question.options.map((text, index) => (
            <button key={index} type="button" data-sound="none" disabled={choice !== null}
              onClick={() => choose(index)}>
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
