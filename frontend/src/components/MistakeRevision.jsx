import ListeningPlayer from './ListeningPlayer.jsx'
import { isDictation, isListening } from '../listening.js'
import { PracticeCalculation, Solution } from './CalculationAnswer.jsx'
import { isCalculation } from '../calculations.js'
import { Icon } from './Icon.jsx'
import ReadingPanel from './ReadingPanel.jsx'
import { diagramAlt } from '../diagramAlt.js'
import { useMemo, useState } from 'react'
import { mediaUrl } from '../api.js'
import InteractiveAnswer from './InteractiveAnswer.jsx'
import { answerText, isInteractive, isPair, practiceCorrect } from '../interactiveAnswers.js'
import { PracticeBlank } from './BlankAnswer.jsx'
import './MistakeRevision.css'
import { playSound } from '../sound.js'

// Deterministic per-question option order: revision tests retrieval rather
// than remembering where the correct option appeared in the scored round.
function displayOptionsFor(item) {
  const options = (item.options || []).map((text, index) => ({ text, index }))
  let seed = 1779033703 ^ (item.question_id || 0) ^ options.length
  for (const character of String(item.question_id || '')) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 3437000253)
    seed = (seed << 13) | (seed >>> 19)
  }
  if (!seed) seed = 1

  function nextRandom() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return ((seed >>> 0) % 100000) / 100000
  }

  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom() * (i + 1))
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return options
}

/**
 * Local, unscored practice using only incorrect items from the just-completed
 * Free Play round. It makes no API calls and cannot change the graded result.
 */
export default function MistakeRevision({ items, assisted }) {
  const [open, setOpen] = useState(false)
  const [choices, setChoices] = useState({})
  const panelId = 'mistake-revision-panel'
  const optionsById = useMemo(
    () => new Map((items || []).map((item) => [String(item.question_id), displayOptionsFor(item)])),
    [items],
  )

  if (!items?.length) return null

  const completed = items.filter((item) => choices[item.question_id] != null).length
  const correct = items.filter((item) => practiceCorrect(item, choices[item.question_id], item)).length
  const accuracy = completed ? Math.round(100 * correct / completed) : null

  function choose(item, index) {
    if (choices[item.question_id] != null) return
    setChoices((prev) => prev[item.question_id] != null ? prev : { ...prev, [item.question_id]: index })
    const right = practiceCorrect(item, index, item)
    playSound(right ? 'correct' : 'wrong')
  }

  return (
    <section className="mistake-revision card" aria-label="Revise mistakes">
      <button
        type="button"
        className="btn primary mistake-revision-toggle"
        data-sound={open ? 'close' : 'open'}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span><Icon name="refresh" /> {open ? 'Hide practice' : completed ? 'Review practice'
          : `Retry ${items.length} ${items.length === 1 ? 'question' : 'questions'}`}</span>
        {completed > 0 && <span>{completed === items.length ? `${correct}/${completed} correct` : `${items.length - completed} left`}</span>}
      </button>
      <p className="hint">Practice only — your quiz score stays the same.</p>

      {open && (
        <div id={panelId} className="mistake-revision-body">
          <p className="revision-progress" role="status">
            {completed} of {items.length} revised
            {completed > 0 && (
              <span className="revision-accuracy">
                Revision accuracy · {correct}/{completed} correct ({accuracy}%)
              </span>
            )}
          </p>

          {items.map((item, itemIndex) => {
            const choice = choices[item.question_id]
            const answered = choice != null
            const options = optionsById.get(String(item.question_id))
              || (item.options || []).map((text, index) => ({ text, index }))
            return (
              <article className="revision-item" key={item.question_id}>
                <h3>Missed question {itemIndex + 1}</h3>
                {item.image_url && !isPair(item) && (
                  <div className="q-image-wrap">
                    <img className="q-image" src={mediaUrl(item.image_url)} alt={diagramAlt(item.image_url)} />
                  </div>
                )}
                {isListening(item) && <ListeningPlayer audio={item.audio} reveal={answered} assisted={assisted && !isDictation(item)} />}
                {item.passage && <ReadingPanel passage={item.passage} evidence={answered ? item.evidence : null} />}
                <p className="revision-question">{item.question}</p>
                <div className="revision-options">
                  {isInteractive(item) ? (
                    <InteractiveAnswer question={item}
                      choice={choice} disabled={answered} correct={item.correct_indices}
                      onAnswer={indices => choose(item, indices)} />
                  ) : isCalculation(item) ? (
                    <PracticeCalculation question={item} disabled={answered} onChoice={index => choose(item, index)} />
                  ) : item.question_type === 'fill_blank' || isDictation(item) ? (
                    <PracticeBlank question={item} disabled={answered} onChoice={index => choose(item, index)} />
                  ) : options.map((option, displayIndex) => {
                    const isCorrect = option.index === item.correct_index
                    const isPicked = choice === option.index
                    const className = `revision-option${answered && isCorrect ? ' correct' : ''}${answered && isPicked && !isCorrect ? ' wrong' : ''}`
                    return (
                      <button
                        key={option.index}
                        type="button"
                        data-sound="none"
                        className={className}
                        disabled={answered}
                        onClick={() => choose(item, option.index)}
                      >
                        <span className="opt-key">{String.fromCharCode(65 + displayIndex)}</span>
                        <span>{option.text}</span>
                        {answered && isCorrect && <span aria-hidden="true"> ✓</span>}
                        {answered && isPicked && !isCorrect && <span aria-hidden="true"> ✗</span>}
                      </button>
                    )
                  })}
                </div>
                {answered && (
                  <div className="revision-feedback" role="status">
                    <strong>
                      {practiceCorrect(item, choice, item)
                        ? 'You remembered it!'
                        : isPair(item) ? 'Review the missed matches above.' : `Correct answer: ${answerText(item, item)}`}
                    </strong>
                    <Solution question={item} explanation={item.explanation} />
                  </div>
                )}
              </article>
            )
          })}

          {completed === items.length && (
            <p className="revision-complete" role="status">
              {correct === items.length
                ? 'You got them all right this time!'
                : 'Revision complete. Read the explanations for any answers you missed.'}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
