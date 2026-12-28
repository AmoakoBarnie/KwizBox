import Mascot from './Mascot.jsx'
import Campus from './Campus.jsx'
import Wordmark from './Wordmark.jsx'
import './PlayBanner.css'

export default function PlayBanner({ mode, classLevel, avatar }) {
  return (
    <header className="play-banner">
      <Campus compact />
      {mode ? <h2>{mode}</h2> : <Wordmark />}
      <Mascot state="thinking" size={128} classLevel={classLevel || 'B4'} avatar={avatar} />
    </header>
  )
}
