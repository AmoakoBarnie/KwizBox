import { useId, useState } from 'react'
import { evidenceParts, validPassage } from '../reading.js'
import { Icon } from './Icon.jsx'
import './ReadingPanel.css'

const sizeKey = 'kwizbox_reading_size'
const fontSizes = [16, 18, 21, 24]
function preferredSize() {
  try {
    const saved = Number(localStorage.getItem(sizeKey) ?? 1)
    if (Number.isInteger(saved) && fontSizes[saved]) return saved
  } catch { /* Reading still works if storage is disabled. */ }
  return 1
}

// Scored questions control the panel to pause the answer clock. Each
// unscored practice or review item can open and close independently.
export default function ReadingPanel({ passage, evidence, open, onToggle, disabled, number, total }) {
  const [expanded, setExpanded] = useState(false)
  const [size, setSize] = useState(preferredSize)
  const region = useId()
  if (!validPassage(passage)) return null
  const visible = open ?? expanded
  const parts = evidenceParts(passage.text, evidence)
  function resize(next) {
    setSize(next)
    try { localStorage.setItem(sizeKey, String(next)) } catch { /* Session only. */ }
  }
  function toggle(event) {
    const panel = event.currentTarget.closest('.reading-panel')
    if (onToggle) onToggle(!visible)
    else setExpanded(!visible)
    // Leave the title and toggle in reach even after a long passage.
    if (panel.getBoundingClientRect().top < 64) panel.scrollIntoView({ block: 'start' })
  }
  return (
    <section className="reading-panel" aria-label={'Passage · ' + passage.title}>
      <div className="reading-progress">
        <span><Icon name="books" /> Passage{number && ' ' + number + ' of ' + total}</span>
        <span>Question {passage.position} of 3</span>
      </div>
      <strong className="reading-title">{passage.title}</strong>
      {visible && (
        <div className="reading-size" role="group" aria-label="Text size">
          <button type="button" className="reading-smaller" aria-label="Smaller text"
            disabled={size === 0} onClick={() => resize(size - 1)}>A−</button>
          <span aria-live="polite">{['Small', 'Standard', 'Large', 'Extra large'][size]}</span>
          <button type="button" className="reading-larger" aria-label="Larger text"
            disabled={size === fontSizes.length - 1} onClick={() => resize(size + 1)}>A+</button>
        </div>
      )}
      <div id={region} hidden={!visible}>
        <div className="reading-text" style={{ fontSize: fontSizes[size] }}>
          {visible && (parts ? <>{parts[0]}<mark>{parts[1]}</mark>{parts[2]}</> : passage.text)}
        </div>
        {onToggle && !evidence && <small>The timer pauses while you read.</small>}
      </div>
      <button type="button" className="reading-toggle-text" aria-expanded={visible}
        aria-controls={region} disabled={disabled} onClick={toggle}>
        {visible ? (onToggle && !evidence ? 'Show question' : 'Close passage') : 'Read passage'}
      </button>
      {parts && !visible && <div className="reading-evidence">
        <strong>From the passage</strong>
        <mark>{parts[1]}</mark>
      </div>}
    </section>
  )
}
