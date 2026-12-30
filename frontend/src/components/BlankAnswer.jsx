import { dictationIndex, isDictation } from '../listening.js'
import { useState } from 'react'
import './BlankAnswer.css'

// Practice checks only use choices that the server has already revealed.
function practiceIndex(text, options) {
  const value = text.trim().replace(/^0+(?=\d)/, '').toLowerCase()
  return options.findIndex(option => option.toLowerCase() === value)
}

export default function BlankAnswer({ numeric, dictation = false, disabled, onAnswer }) {
  const [input, setInput] = useState('')
  const text = input.trim()
  const valid = dictation ? /[A-Za-z]/.test(text) : numeric ? /^[0-9]+$/.test(text) : /^[A-Za-z]+$/.test(text)
  return (
    <form className="blank-answer" onSubmit={event => {
      event.preventDefault()
      if (valid && !disabled) onAnswer(text)
    }}>
      <label>
        {dictation ? 'Type what you heard' : numeric ? 'Enter the missing number in digits' : 'Type the missing word'}
        <input type="text" inputMode={numeric ? 'numeric' : 'text'} maxLength={dictation ? 128 : 32} autoCorrect="off"
          value={input} onChange={event => setInput(event.target.value)}
          disabled={disabled} autoComplete="off" spellCheck={false} autoCapitalize="none"
          placeholder={dictation ? 'Your answer' : numeric ? 'Number' : 'Word'} />
      </label>
      {text && !valid && <small role="status">{dictation ? 'Type an answer using letters.' : numeric
        ? 'Use digits only, without commas or units.'
        : 'Enter one word using letters only.'}</small>}
      <button type="submit" data-sound="none" className="btn primary" disabled={disabled || !valid}>Check answer</button>
    </form>
  )
}

export function PracticeBlank({ question, disabled, onChoice }) {
  const dictation = isDictation(question)
  const index = dictation ? dictationIndex : practiceIndex
  return <BlankAnswer numeric={question.options.every(o => /^\d+$/.test(o))}
    dictation={dictation} disabled={disabled} onAnswer={text => onChoice(index(text, question.options))} />
}
