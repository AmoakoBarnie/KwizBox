import { useEffect, useId, useRef, useState } from 'react'
import { calculationIndex, formatInstructions, isCalculation, matchesFormat, parseNumber } from '../calculations.js'
import { Icon } from './Icon.jsx'
import './CalculationAnswer.css'

const keys = ['7', '8', '9', 'backspace', '4', '5', '6', 'clear', '1', '2', '3', '/', '0', '.', ',']
const labels = { backspace: 'Backspace', clear: 'Clear answer', '/': 'Fraction bar', '.': 'Decimal point', ',': 'Thousands separator' }

// Each stroke includes its drawing tool, so undo can restore erased writing.
// The SVG's logical coordinates stay fixed when a device rotates.
function WorkingSpace() {
  const [strokes, setStrokes] = useState([])
  const [erase, setErase] = useState(false)
  const active = useRef(null)
  const paper = useRef(null)

  useEffect(() => {
    // Touch events stay on the element where the gesture began, even past
    // its edge. Keep the fallback for mobile WebViews local to the paper.
    const surface = paper.current
    function holdPage(event) {
      if (event.cancelable) event.preventDefault()
    }
    surface.addEventListener('touchstart', holdPage, { passive: false })
    surface.addEventListener('touchmove', holdPage, { passive: false })
    return () => {
      surface.removeEventListener('touchstart', holdPage)
      surface.removeEventListener('touchmove', holdPage)
    }
  }, [])

  function point(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const x = Math.round(600 * (event.clientX - box.left) / box.width)
    const y = Math.round(360 * (event.clientY - box.top) / box.height)
    return x + ',' + y
  }
  function start(event) {
    if (active.current !== null || event.button !== 0) return
    event.preventDefault()
    active.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    const p = point(event)
    setStrokes(lines => [...lines, { erase, points: p + ' ' + p }])
  }
  function finish(event) {
    // Another finger lifting must not interrupt the writing hand.
    if (active.current === event.pointerId) active.current = null
  }
  function move(event) {
    if (active.current !== event.pointerId) return
    const p = point(event)
    setStrokes(lines => {
      const last = lines.at(-1)
      if (!last) return lines
      return [...lines.slice(0, -1), { ...last, points: last.points + ' ' + p }]
    })
  }

  return (
    <div className="calc-work">
      <small>Draw or type your working. It clears on the next question.</small>
      <svg ref={paper} className="calc-paper" role="img" aria-label="Drawing space for your working"
        viewBox="0 0 600 360" preserveAspectRatio="none"
        onPointerDown={start} onPointerMove={move}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        {strokes.map((line, i) => (
          <polyline key={i} fill="none" stroke={line.erase ? 'white' : '#193c64'}
            strokeWidth={line.erase ? 34 : 4} strokeLinecap="round" strokeLinejoin="round"
            points={line.points} />
        ))}
      </svg>
      <div className="calc-tools">
        <button type="button" className="calc-erase" aria-pressed={erase}
          onClick={() => setErase(value => !value)}>Eraser</button>
        <button type="button" className="calc-undo" disabled={!strokes.length}
          onClick={() => setStrokes(lines => lines.slice(0, -1))}>Undo</button>
        <button type="button" className="calc-forget" aria-label="Clear drawing" disabled={!strokes.length}
          onClick={() => setStrokes([])}>Clear</button>
      </div>
      <textarea aria-label="Working notes" autoComplete="off" rows={3} spellCheck={false}
        placeholder="Write your steps here…" />
    </div>
  )
}

export function Solution({ question, explanation }) {
  if (!explanation) return null
  if (!isCalculation(question)) return <p>{explanation}</p>
  return (
    <div className="calc-solution">
      <strong>Step-by-step solution</strong>
      <ol className="calc-steps">
        {explanation.split('\n').filter(Boolean).map((step, i) => <li key={i}>{step}</li>)}
      </ol>
    </div>
  )
}

export function PracticeCalculation({ question, disabled, onChoice }) {
  return <CalculationAnswer question={question} disabled={disabled}
    onAnswer={text => onChoice(calculationIndex(text, question))} />
}

export default function CalculationAnswer({ question, disabled, onAnswer }) {
  const { hints, unit, format } = question.calculation
  const [input, setInput] = useState('')
  const [step, setStep] = useState(0)
  const [working, setWorking] = useState(false)
  const field = useRef(null)
  const id = useId()
  const text = input.trim()
  const parsed = parseNumber(text)
  const mismatch = parsed && !matchesFormat(parsed, format)
  const prefix = unit === 'GH₵'

  function press(key) {
    if (disabled) return
    const node = field.current
    let start = node.selectionStart
    const end = node.selectionEnd
    if (key === 'backspace' && start === end) start = Math.max(0, start - 1)
    const insert = key === 'backspace' ? '' : key
    const next = key === 'clear' ? '' : input.slice(0, start) + insert + input.slice(end)
    if (next.length > 32 && next.length > input.length) return
    setInput(next)
    // Restore the caret after React writes the new controlled value.
    const cursor = key === 'clear' ? 0 : start + insert.length
    requestAnimationFrame(() => {
      if (node.isConnected && node.value === next) node.setSelectionRange(cursor, cursor)
    })
  }

  return (
    <form className="calc-answer" autoComplete="off" onSubmit={event => {
      event.preventDefault()
      if (parsed && !disabled) onAnswer(text)
    }}>
      <div className="calc-tools">
        <button type="button" className="calc-work-toggle" aria-expanded={working} aria-controls={id + '-work'}
          onClick={() => setWorking(value => !value)}>
          <Icon name="pen" /> {working ? 'Hide work' : 'Working space'}
        </button>
        {!disabled && <button type="button" className="calc-hint" data-sound="hint" disabled={step === hints.length}
          onClick={() => setStep(i => Math.min(i + 1, hints.length))}>
          <Icon name="bulb" /> {step === 0 ? 'Hint' : step < hints.length ? 'Next hint' : 'All hints'}
        </button>}
      </div>
      <div aria-live="polite">
        {step > 0 && <ol className="calc-hints">
          {hints.slice(0, step).map((hint, i) => <li key={i}>{hint}</li>)}
        </ol>}
      </div>
      <div id={id + '-work'} hidden={!working}><WorkingSpace /></div>
      <label className="calc-field">
        <span>Your answer</span>
        <span className="calc-entry">
          {prefix && <b className="calc-unit">{unit}</b>}
          <input ref={field} type="text" inputMode="none" autoComplete="off" spellCheck={false}
            placeholder="?" disabled={disabled} value={input} onChange={event => setInput(event.target.value)}
            aria-describedby={id + '-format'} aria-invalid={!!text && !parsed} />
          {unit && !prefix && <b className="calc-unit">{unit}</b>}
        </span>
      </label>
      <small role="status" id={id + '-format'} className={mismatch || (text && !parsed) ? 'calc-caution' : ''}>
        {text && !parsed
          ? 'Enter one number without units. Use up to 12 digits or a fraction like 3/4 with a nonzero denominator.'
          : formatInstructions[format]}
      </small>
      {!disabled && <>
        <div className="calc-pad" role="group" aria-label="Number keypad">
          {keys.map(key => (
            <button key={key} type="button" className="calc-key" data-key={key}
              aria-label={labels[key]} onClick={() => press(key)}>
              {key === 'backspace' ? '⌫' : key === 'clear' ? 'Clear' : key}
            </button>
          ))}
        </div>
        <button type="submit" data-sound="none" className="btn primary calc-submit" disabled={!parsed}>Check answer</button>
      </>}
    </form>
  )
}
