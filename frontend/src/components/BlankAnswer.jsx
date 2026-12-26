import { useState } from 'react'
import './BlankAnswer.css'

// Practice checks only use choices that the server has already revealed.
export function practiceIndex(text, options) {
  const value = text.trim().replace(/^0+(?=\d)/, '').toLowerCase()
  return options.findIndex(option => option.toLowerCase() === value)
}

export default function BlankAnswer({ numeric, disabled, onAnswer }) {
  const [input, setInput] = useState('')
  const text = input.trim()
  const valid = numeric ? /^[0-9]+$/.test(text) : /^[A-Za-z]+$/.test(text)
  return (
    <form className="blank-answer" onSubmit={event => {
      event.preventDefault()
      if (valid && !disabled) onAnswer(text)
    }}>
      <label>
        {numeric ? 'Enter the missing number in digits' : 'Type the missing word'}
        <input type="text" inputMode={numeric ? 'numeric' : 'text'} maxLength={32}
          value={input} onChange={event => setInput(event.target.value)}
          disabled={disabled} autoComplete="off" spellCheck={false} autoCapitalize="none"
          placeholder={numeric ? 'Number' : 'Word'} />
      </label>
      {text && !valid && <small role="status">{numeric
        ? 'Use digits only, without commas or units.'
        : 'Enter one word using letters only.'}</small>}
      <button type="submit" className="btn primary" disabled={disabled || !valid}>Check answer</button>
    </form>
  )
}
