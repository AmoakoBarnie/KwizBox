import { useLayoutEffect, useRef, useState } from 'react'
import { playSound } from '../sound.js'
import PairAnswer from './PairAnswer.jsx'
import { isPair, moveOption, shuffledIndices } from '../interactiveAnswers.js'
import './InteractiveAnswer.css'

function MultipleChoice({ options, required, selected, change, disabled, correct }) {
  const full = selected.length === required
  return <>
    <div className="interaction-tip" role="status">
      {!disabled && <span>{full ? 'Select again to remove.' : 'Choose ' + required + ' answers'}</span>}
      <strong>{selected.length} of {required} selected</strong>
    </div>
    {options.map((option, index) => {
      const picked = selected.includes(index)
      const verdict = correct && (correct.includes(index) ? (picked ? 'Right' : 'Missed') : picked ? 'Wrong' : '')
      return (
        <button type="button" key={index} className="multi-choice" aria-pressed={picked}
          data-index={index} data-verdict={verdict} disabled={disabled || (full && !picked)}
          onClick={() => change(picked ? selected.filter(i => i !== index) : [...selected, index])}>
          <span className="choice-box" aria-hidden="true">{picked && '✓'}</span>
          <span>{option}</span>
          {verdict && <strong>{verdict}</strong>}
        </button>
      )
    })}
  </>
}

function Ordering({ options, selected, change, disabled, correct, reset }) {
  const rows = useRef([])
  const focusAfterMove = useRef(null)
  const [drag, setDrag] = useState(null)
  const [message, setMessage] = useState('')

  // Reordering can detach a focused DOM node. Keep keyboard users on
  // the same control so they can move the item again without tabbing.
  useLayoutEffect(() => {
    focusAfterMove.current?.focus()
    focusAfterMove.current = null
  }, [selected])

  function move(from, to, button) {
    const result = moveOption(selected, from, to)
    if (disabled || result === selected) return
    focusAfterMove.current = button
    playSound('select')
    change(result)
    setMessage(options[selected[from]] + ' moved to position ' + (to + 1))
  }

  function pointerTarget(y) {
    const pos = rows.current.findIndex(row => y < row.getBoundingClientRect().bottom)
    return pos === -1 ? selected.length - 1 : pos
  }

  return <>
    {!disabled && <div className="interaction-tip">
      <span>Drag the numbers or use the arrows.</span>
      <button className="reset-order" type="button"
        onClick={() => { reset(); setMessage('Starting order restored') }}>Reset</button>
    </div>}
    <span className="order-live" role="status">{message}</span>
    {selected.map((index, pos) => {
      const verdict = correct && (correct[pos] === index ? 'Right' : 'Wrong')
      return (
        <div key={index} className="order-row" data-index={index}
          data-target={drag?.to === pos} ref={el => { rows.current[pos] = el }}
          data-verdict={verdict}>
          <span className="order-handle"
            onPointerDown={event => {
              if (disabled || !event.isPrimary || event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              setDrag({ from: pos, to: pos })
            }}
            onPointerMove={event => {
              if (drag && event.isPrimary) setDrag({ ...drag, to: pointerTarget(event.clientY) })
            }}
            onPointerUp={event => {
              if (drag && event.isPrimary) move(drag.from, pointerTarget(event.clientY))
              setDrag(null)
            }}
            onLostPointerCapture={() => setDrag(null)}
          >{pos + 1}</span>
          <span className="order-text">{options[index]}</span>
          {verdict ? <strong>{verdict === 'Right' ? '✓' : 'Goes in ' + (correct.indexOf(index) + 1)}</strong>
            : <div className="order-controls">
              {[-1, 1].map(delta => {
                const up = delta < 0
                const edge = pos + delta < 0 || pos + delta >= selected.length
                return <button key={delta} type="button" className={up ? 'move-up' : 'move-down'}
                  aria-label={`Move ${options[index]} ${up ? 'up' : 'down'} from position ${pos + 1}`}
                  disabled={disabled} aria-disabled={edge} data-sound="none"
                  onClick={event => move(pos, pos + delta, event.currentTarget)}>
                  {up ? '↑' : '↓'}
                </button>
              })}
            </div>}
        </div>
      )
    })}
  </>
}

// Keep original option indices even when the displayed sequence changes.
// A completed revision item can be reopened without losing its selection.
export default function InteractiveAnswer(props) {
  if (isPair(props.question)) return <PairAnswer {...props} />
  return <SelectionAnswer {...props} />
}

function SelectionAnswer({ question, onAnswer, disabled, choice, correct }) {
  const ordering = question.question_type === 'ordering'
  const [initial] = useState(() => ordering ? shuffledIndices(question.options) : [])
  const [draft, change] = useState(initial)
  const required = question.required_count ?? correct?.length
  const selected = choice ?? draft
  const shared = { options: question.options, selected, change, disabled, correct: choice ? correct : null }

  return (
    <div className="interactive-answer" role="group" aria-label={question.question}>
      {ordering ? <Ordering {...shared} reset={() => change(initial)} />
        : <MultipleChoice {...shared} required={required} />}
      {!choice && <button type="button" className="btn primary submit-interactive" data-sound="none"
        disabled={disabled || (!ordering && selected.length !== required)}
        onClick={() => onAnswer(selected)}>Submit answer</button>}
    </div>
  )
}
