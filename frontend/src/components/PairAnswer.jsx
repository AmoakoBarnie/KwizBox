import { useRef, useState } from 'react'
import { playSound } from '../sound.js'
import { mediaUrl } from '../api.js'
import { connectPair, shuffledIndices, validPairColumns, validSelection } from '../interactiveAnswers.js'
import photoCredits from '../questionPhotoCredits.json'
import './PairAnswer.css'

const positions = [0, 1, 2, 3]
const empty = [null, null, null, null]

// Marker centres match the numbered circles in the 480 × 320 reviewed SVGs.
// Use percentages to keep targets aligned at every zoom and screen width.
function Diagram({ question, marker }) {
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState(false)
  const [zoom, setZoom] = useState(false)
  const unavailable = failed || !question.image_url
  const descriptions = text || unavailable
  return <>
    {unavailable ? <span role="status">Diagram unavailable. Use the marker descriptions.</span> :
      <div className="pair-tools">
        <button type="button" className="pair-describe" onClick={() => setText(!text)}>
          {text ? 'Show diagram' : 'Read markers'}
        </button>
        {!text && <button type="button" className="pair-zoom" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? 'Fit diagram' : 'Zoom in'}
        </button>}
      </div>}
    {descriptions ?
      <div className="pair-descriptions">{positions.map(i => marker(i, true))}</div> :
      <div className="pair-viewport" tabIndex={zoom ? 0 : undefined} aria-label={zoom ? 'Scroll to see the full diagram' : undefined}>
        <div className="pair-diagram" data-zoom={zoom}>
          <img alt="Diagram with four numbered markers" src={mediaUrl(question.image_url)}
            width="480" height="320" draggable={false} onError={() => setFailed(true)} />
          {positions.map(i => marker(i, false))}
        </div>
      </div>}
  </>
}

function Lines({ left, right, links }) {
  return (
    <svg className="pair-lines" aria-hidden="true" viewBox="0 0 100 400" preserveAspectRatio="none">
      {left.map((prompt, row) => {
        const choice = links[prompt]
        if (choice === null) return null
        const y = row * 100 + 50
        const end = right.indexOf(choice) * 100 + 50
        return <path key={prompt} data-pair={row} vectorEffect="non-scaling-stroke"
          d={`M0 ${y} C48 ${y} 52 ${end} 100 ${end}`} />
      })}
    </svg>
  )
}

// File titles can give away a component name. Show credits only in feedback.
function PhotoCredits({ image }) {
  const credits = photoCredits[image]
  if (!Array.isArray(credits)) return null
  return (
    <details className="photo-credits">
      <summary>Photographs and licences</summary>
      <p>Unchanged Wikimedia Commons thumbnails in marker order.</p>
      <ol>
        {credits.map(({ title, author, source, license, license_url }) => (
          <li key={source}>
            <a href={source} target="_blank" rel="noopener noreferrer">{title.replaceAll('_', ' ')}</a>
            {' — '}{author} · <a href={license_url} target="_blank" rel="noopener noreferrer">{license}</a>
          </li>
        ))}
      </ol>
    </details>
  )
}

// Reuse the same correction view in scored rounds, the summary and local retries.
export function PairReview({ question, choice, correct }) {
  if (!validPairColumns(question) || !validSelection(question, choice) || !validSelection(question, correct)) {
    return <p>Pair details unavailable.</p>
  }
  const diagram = question.question_type === 'diagram_label'
  const count = correct.filter((option, i) => option === choice[i]).length
  return (
    <div className="pair-review">
      <strong className="pair-tally" role="status">{count} of 4 correct</strong>
      {diagram && <Diagram question={question} marker={(i, asText) => asText
        ? <span key={i}><b>{i + 1}.</b> {question.prompts[i]}</span>
        : null} />}
      <ul>
        {correct.map((option, i) => {
          const right = option === choice[i]
          return (
            <li key={i} data-right={right}>
              <span className="pair-result" aria-label={right ? 'Correct' : 'Missed'}>{right ? '✓' : '✕'}</span>
              <div>
                {diagram ? <span>Marker {i + 1}</span> : question.prompts[i]}
                <b> → {question.options[option]}</b>
                {!right && <small>You chose {question.options[choice[i]]}</small>}
              </div>
            </li>
          )
        })}
      </ul>
      {diagram && <PhotoCredits image={question.image_url} />}
    </div>
  )
}

export default function PairAnswer({ question, onAnswer, disabled, choice, correct }) {
  const diagram = question.question_type === 'diagram_label'
  const [left] = useState(() => diagram ? positions : shuffledIndices(positions))
  const [right] = useState(() => shuffledIndices(positions))
  const [links, setLinks] = useState(empty)
  const [active, setActive] = useState(null)
  const drag = useRef(null)
  if (choice) return <PairReview question={question} choice={choice} correct={correct} />
  if (!validPairColumns(question)) return <p role="alert">This question is missing a pair.</p>
  const count = links.filter(i => i !== null).length

  function connect(a, b) {
    if (disabled || a.side === b.side) return
    const [prompt, option] = a.side === 'left' ? [a.index, b.index] : [b.index, a.index]
    playSound('toggle')
    setLinks(previous => connectPair(previous, prompt, option))
    setActive(null)
  }

  function endpoint(side, index) {
    const item = { side, index }
    const selected = active?.side === side && active.index === index
    return {
      type: 'button', disabled, draggable: !disabled, 'data-index': index, 'data-side': side,
      'data-sound': active && active.side !== side ? 'none' : 'select', 'aria-pressed': selected,
      onClick: () => {
        if (active && active.side !== side) connect(active, item)
        else setActive(selected ? null : item)
      },
      // Touch events stay on the first button even after a finger moves.
      // The numbered chips are drag handles. The rest of each row can scroll.
      onTouchEnd: event => {
        if (disabled || event.touches.length || event.changedTouches.length !== 1) return
        const { clientX, clientY } = event.changedTouches[0]
        const target = document.elementFromPoint(clientX, clientY)?.closest('button[data-side]')
        if (!target || target.dataset.side === side ||
            !event.currentTarget.closest('.pair-answer').contains(target)) return
        event.preventDefault()
        connect(item, { side: target.dataset.side, index: Number(target.dataset.index) })
      },
      onDragStart: event => {
        drag.current = item
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', side)
        setActive(item)
      },
      onDragOver: event => {
        if (drag.current && drag.current.side !== side) event.preventDefault()
      },
      onDrop: event => {
        event.preventDefault()
        if (drag.current) connect(drag.current, item)
        drag.current = null
      },
      onDragEnd: () => { drag.current = null; setActive(null) },
    }
  }

  function prompt(i, asText = false) {
    const linked = links[i] !== null
    const pos = left.indexOf(i)
    const marker = diagram && !asText
    const name = (diagram ? 'Marker ' : 'Item ') + (pos + 1) + ', ' + question.prompts[i]
    const association = linked ? ', paired with ' + question.options[links[i]] : ', unpaired'
    return (
      <button key={i} {...endpoint('left', i)} data-pair={linked ? pos : undefined}
        aria-label={name + association} className={marker ? 'pair-marker' : 'pair-prompt'}
        style={marker ? { left: i % 2 ? '91.6667%' : '8.3333%', top: i < 2 ? '25%' : '75%' } : undefined}>
        <span className="pair-chip">{pos + 1}</span>
        {!marker && <span>{question.prompts[i]}</span>}
      </button>
    )
  }

  function option(i) {
    const promptIndex = links.indexOf(i)
    const pos = left.indexOf(promptIndex)
    const linked = pos !== -1
    const linkedTo = diagram ? 'marker ' + (promptIndex + 1) : question.prompts[promptIndex]
    return (
      <button key={i} {...endpoint('right', i)} className="pair-choice" data-pair={linked ? pos : undefined}
        aria-label={question.options[i] + (linked ? ', paired with ' + linkedTo : ', unpaired')}>
        <span className="pair-chip">{linked ? pos + 1 : ''}</span>
        <span>{question.options[i]}</span>
      </button>
    )
  }

  return (
    <div className="interactive-answer pair-answer" role="group" aria-label={question.question}>
      <div className="pair-top">
        <strong role="status">{count} of 4 paired</strong>
        <button type="button" className="pair-reset" disabled={disabled}
          onClick={() => { setLinks(empty); setActive(null) }}>Reset</button>
      </div>
      <span className="pair-guide" aria-live="polite">
        {active?.side === 'left' ? (diagram ? 'Choose the matching label.' : 'Choose its match on the right.')
          : active ? (diagram ? 'Choose the matching marker.' : 'Choose its match on the left.')
          : count === 4 ? 'Check your pairs. Select a pair again to undo it.'
          : diagram ? 'Select a number and its label.' : 'Select one item from each side.'}
      </span>
      {diagram ? <>
        <Diagram question={question} marker={prompt} />
        <div className="pair-bank">{right.map(option)}</div>
      </> : (
        <div className="pair-board">
          <div className="pair-column">{left.map(i => prompt(i))}</div>
          <Lines left={left} right={right} links={links} />
          <div className="pair-column">{right.map(option)}</div>
        </div>
      )}
      <button type="button" className="btn primary submit-interactive" data-sound="none" disabled={disabled || count !== 4}
        onClick={() => onAnswer(links)}>Submit answer</button>
    </div>
  )
}
