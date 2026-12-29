import { Link, useLocation, useNavigate } from 'react-router-dom'
import { version } from '../../package.json'
import CampusHeader from '../components/CampusHeader.jsx'
import ModeIcon from '../components/ModeIcon.jsx'
import { Icon } from '../components/Icon.jsx'

const modes = [
  ['duel', 'Live Duel', 'Challenge a friend to the same questions.'],
  ['offline', 'Offline Practice', 'Download a pack to play without data. Results stay on this device.'],
  ['daily', 'Daily Challenge', 'Sign in to take on the day’s questions and compare scores.'],
  ['free', 'Free Play', 'Choose a subject and practise at your own pace.'],
]

const policies = [
  ['/privacy-policy', 'Privacy Policy', 'lock'],
  ['/terms-and-conditions', 'Terms & Conditions', 'copy'],
  ['/cookie-policy', 'Cookies & Tracking', 'cookie'],
]

export default function About() {
  const nav = useNavigate()
  const { state } = useLocation()
  const fromSettings = state?.from === '/settings'
  return (
    <main className="screen about-page">
      <button className="back" onClick={() => fromSettings ? nav(-1) : nav('/')}>
        ‹ {fromSettings ? 'Settings' : 'Home'}
      </button>
      <CampusHeader title="About KwizBox" icon="books">
        <span className="about-version">Web version {version}</span>
      </CampusHeader>

      <section className="preference-card">
        <h2>Learning in Ghana</h2>
        <p>KwizBox is a free quiz app for learners in Upper Primary (Basic 4–6), JHS 1–3 and SHS 1–3.</p>
        <p>Questions follow Ghana’s NaCCA curriculum. Subjects and topics vary by class. KwizBox is independent and has no official affiliation with or endorsement from NaCCA.</p>
      </section>

      <section className="preference-card">
        <h2>Four ways to play</h2>
        <ul className="about-modes">
          {modes.map(([mode, title, detail]) => (
            <li key={mode}>
              <ModeIcon mode={mode} />
              <div><h3>{title}</h3><p>{detail}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <nav className="preference-card" aria-label="Policies">
        <h2>Policies</h2>
        {policies.map(([to, label, icon]) => (
          <Link className="preference-link" key={to} to={to}>
            <Icon name={icon} />{label}<span aria-hidden="true">›</span>
          </Link>
        ))}
      </nav>
      <section className="preference-card">
        <h2>Help and feedback</h2>
        <p>Found a question that needs a correction? Share the class, subject and question with the KwizBox team. Keep passwords and personal details private.</p>
        <a className="preference-link" href="mailto:amoakobarnie@gmail.com">
          <Icon name="chat" />amoakobarnie@gmail.com
        </a>
      </section>
    </main>
  )
}
