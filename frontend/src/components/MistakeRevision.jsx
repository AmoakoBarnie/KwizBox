import { useMemo, useState } from 'react'
import { mediaUrl } from '../api.js'
import './MistakeRevision.css'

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
export default function MistakeRevision({ items }) {
  const [open, setOpen] = useState(false)
  const [choices, setChoices] = useState({})
  const panelId = 'mistake-revision-panel'
  const optionsById = useMemo(
    () => new Map((items || []).map((item) => [String(item.question_id), displayOptionsFor(item)])),
    [items],
  )

  if (!items?.length) return null

  const completed = items.filter((item) => choices[item.question_id] != null).length

  function choose(item, index) {
    if (choices[item.question_id] != null) return
    setChoices((prev) => ({ ...prev, [item.question_id]: index }))
  }

  return (
    <section className="mistake-revision card" aria-label="Revise mistakes">
      <button
        type="button"
        className="btn primary mistake-revision-toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>🔁 Revise mistakes</span>
        <span>{items.length} to practise</span>
      </button>
      <p className="hint">Practice only — your quiz score stays the same.</p>

      {open && (
        <div id={panelId} className="mistake-revision-body">
          <p className="revision-progress" role="status">
            {completed} of {items.length} revised
          </p>

          {items.map((item, itemIndex) => {
            const choice = choices[item.question_id]
            const answered = choice != null
            const options = optionsById.get(String(item.question_id))
              || (item.options || []).map((text, index) => ({ text, index }))
            return (
              <article className="revision-item" key={item.question_id}>
                <h3>Missed question {itemIndex + 1}</h3>
                {item.image_url && (
                  <div className="q-image-wrap">
                    <img className="q-image" src={mediaUrl(item.image_url)} alt="Question diagram" />
                  </div>
                )}
                <p className="revision-question">{item.question}</p>
                <div className="revision-options">
                  {options.map((option, displayIndex) => {
                    const isCorrect = option.index === item.correct_index
                    const isPicked = choice === option.index
                    const className = `revision-option${answered && isCorrect ? ' correct' : ''}${answered && isPicked && !isCorrect ? ' wrong' : ''}`
                    return (
                      <button
                        key={option.index}
                        type="button"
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
                      {choice === item.correct_index
                        ? 'You remembered it!'
                        : `Correct answer: ${item.options[item.correct_index]}`}
                    </strong>
                    {item.explanation && <p>{item.explanation}</p>}
                  </div>
                )}
              </article>
            )
          })}

          {completed === items.length && (
            <p className="revision-complete" role="status">
              ✅ Revision complete. Nice work going back over those questions!
            </p>
          )}
        </div>
      )}
    </section>
  )
}
