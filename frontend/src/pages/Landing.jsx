import { playSound } from '../sound.js'
import GuestProgressNotice from '../components/GuestProgressNotice.jsx'
import { Icon } from '../components/Icon.jsx'
import { CLASSES, classLabel, isSeniorClass } from '../classLevels.js'
import PlayModes from '../components/PlayModes.jsx'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { shopThemes } from '../rewards.js'
import './LandingClass.css'
import './Home.css'
import HeroStage from '../components/HeroStage.jsx'
import Mascot, { useStillMascots } from '../components/Mascot.jsx'

function ClassPicker({ value, onChange, avatar }) {
  return (
    <div className="signup-class">
      <label>Your class
        <select value={value} onChange={event => onChange(event.target.value)}>
          {CLASSES.map(code => <option key={code} value={code}>{classLabel(code)}</option>)}
        </select>
      </label>
      <div className="signup-preview">
        <Mascot size={76} state="thinking" classLevel={value} avatar={avatar} />
        <small aria-live="polite">{isSeniorClass(value) ? 'SHS mascot' : 'Youth mascot'}</small>
      </div>
    </div>
  )
}

const AGES = Array.from({ length: 95 }, (_, i) => i + 5) // 5..99
const SEXES = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]

export default function Landing() {
  const { guestLogin, login, register, user, logout, loggingOut, logoutError, isAuthed, isGuest } = useAuth()
  const hasShop = isAuthed && shopThemes(user.progress?.rewards)?.catalog.length > 0
  const nav = useNavigate()
  const still = useStillMascots()
  const location = useLocation()
  // If we arrived from a guest game ("log in to continue"), open the Login tab.
  function afterAuth() {
    playSound('confirm')
    if (location.state?.duel) {
      nav('/challenge', { state: { duelSelection: location.state.duelSelection } })
    } else {
      nav('/play')
    }
  }
  const initialTab = location?.state?.openTab
    || (location.pathname === '/login' ? 'login' : location.pathname === '/signup' ? 'signup' : null)
  const [tab, setTab] = useState(initialTab)
  const [form, setForm] = useState({ nickname: '', password: '', class_level: '', school_code: '', age: '', gender: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (initialTab) setTab(initialTab)
    if (location.state?.duel) document.querySelector('.landing .tabs')?.scrollIntoView({ block: 'center' })
  }, [initialTab, location.state])
  // A guest remains signed in until registration/login succeeds. Explicit
  // account intent must still display the form instead of the greeting.
  const showAccountForm = !user || (isGuest && (tab === 'signup' || tab === 'login'))

  const selectedClass = form.class_level || user?.class_level || 'B4'
  const preview = showAccountForm && (tab === 'signup' || tab === 'guest')

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })) }

  async function doGuest(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await guestLogin({ nickname: form.nickname || 'Guest', class_level: selectedClass, school_code: form.school_code || undefined, age: form.age ? Number(form.age) : undefined, gender: form.gender || undefined }); afterAuth() }
    catch (e) { setErr(e.message); playSound('error') } finally { setBusy(false) }
  }
  async function doLogin(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await login({ nickname: form.nickname, password: form.password }); afterAuth() }
    catch (e) { setErr(e.message); playSound('error') } finally { setBusy(false) }
  }
  async function doSignup(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await register({ nickname: form.nickname, password: form.password, class_level: selectedClass, school_code: form.school_code || undefined, age: form.age ? Number(form.age) : undefined, gender: form.gender || undefined }); afterAuth() }
    catch (e) { setErr(e.message); playSound('error') } finally { setBusy(false) }
  }

  return (
    <div className="screen landing" data-form-open={showAccountForm && !!tab}>
      <a href="/admin" className="admin-shield" aria-label="Admin login" title="Admin login">
        <Icon name="shield" />
      </a>
      <div className="hero">
        <HeroStage avatar={user?.avatar} classLevel={preview ? selectedClass : user?.class_level} />
      </div>
      <div className="home-actions">
        {(!showAccountForm || !tab) && <PlayModes />}

        {!showAccountForm ? (
          <div className="card center learner-menu">
            <p className="hi">Hi, <b>{user.nickname}</b> {isGuest ? <span className="pill">Guest</span> : null}</p>
            <div className={hasShop ? 'row with-shop' : 'row'}>
              <button className="btn primary" onClick={() => nav('/learning')}>My Learning</button>
              <button className="btn" onClick={() => nav('/profile')}>My Progress</button>
              {hasShop && (
                <button className="btn" onClick={() => nav('/profile#theme-shop')}><Icon name="shop" /> Theme Shop</button>
              )}
              <button className="btn" onClick={() => nav('/settings', { state: { from: '/' } })}><Icon name="settings" /> Settings</button>
            </div>
            <button className="link" disabled={loggingOut} onClick={() => logout().then(() => playSound('back'), () => playSound('error'))}>
              {loggingOut ? 'Logging out…' : 'Log out'}
            </button>
            {logoutError && <p className="err" role="alert">{logoutError}</p>}
          </div>
        ) : (
          <div className="account-entry">
            {/* Always-visible choices — the form pops up only after a click */}
            <div className="tabs">
              <button aria-pressed={tab === 'guest'} className={tab === 'guest' ? 'tab active' : 'tab'} onClick={() => setTab('guest')}>Play as Guest</button>
              <button aria-pressed={tab === 'login'} className={tab === 'login' ? 'tab active' : 'tab'} onClick={() => setTab('login')}>Login</button>
              <button aria-pressed={tab === 'signup'} className={tab === 'signup' ? 'tab active' : 'tab'} onClick={() => setTab('signup')}>Sign up</button>
            </div>

            {/* Pop-up panel: only shown once a choice is clicked */}
            <AnimatePresence mode="wait">
            {tab && (
              <motion.div
                className="popup-panel"
                initial={still ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: still ? 0 : 0.16 }}
              >
                <button type="button" className="link back-link" onClick={() => setTab(null)}>← Back</button>

                {tab === 'guest' && (
                  <form onSubmit={doGuest} className="form">
                    <label>Nickname (optional)
                      <input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} placeholder="Guest" />
                    </label>
                    <ClassPicker value={selectedClass} onChange={level => set('class_level', level)} avatar={user?.avatar} />
                    <label>Your age
                      <select value={form.age} onChange={(e) => set('age', e.target.value)}>
                        <option value="">Select age</option>
                        {AGES.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </label>
                    <fieldset className="form-fieldset">
                      <legend>Sex</legend>
                      <div className="sex-row">
                        {SEXES.map((s) => (
                          <label key={s.value} className={form.gender === s.value ? 'sex-chip selected' : 'sex-chip'}>
                            <input
                              type="radio"
                              name="guest-sex"
                              value={s.value}
                              checked={form.gender === s.value}
                              onChange={(e) => set('gender', e.target.value)}
                            />
                            {s.label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label>School code (optional)
                      <input value={form.school_code} onChange={(e) => set('school_code', e.target.value)} placeholder="e.g. ADIS-7" />
                    </label>
                    <GuestProgressNotice compact />
                    <button type="submit" className="btn primary" disabled={busy}>Start playing <Icon name="play" /></button>
                  </form>
                )}

                {tab === 'login' && (
                  <form onSubmit={doLogin} className="form">
                    <label>Nickname
                      <input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} required />
                    </label>
                    <label>Password
                      <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required />
                    </label>
                    <button type="submit" className="btn primary" disabled={busy}>Login</button>
                  </form>
                )}

                {tab === 'signup' && (
                  <form onSubmit={doSignup} className="form">
                    {isGuest && <p className="hint">Your new account will save future progress. Scores from this guest session will not transfer.</p>}
                    <label>Nickname
                      <input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} required minLength={2} />
                    </label>
                    <label>Password
                      <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={4} />
                    </label>
                    <ClassPicker value={selectedClass} onChange={level => set('class_level', level)} avatar={user?.avatar} />
                    <label>Your age
                      <select value={form.age} onChange={(e) => set('age', e.target.value)}>
                        <option value="">Select age</option>
                        {AGES.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </label>
                    <fieldset className="form-fieldset">
                      <legend>Sex</legend>
                      <div className="sex-row">
                        {SEXES.map((s) => (
                          <label key={s.value} className={form.gender === s.value ? 'sex-chip selected' : 'sex-chip'}>
                            <input
                              type="radio"
                              name="signup-sex"
                              value={s.value}
                              checked={form.gender === s.value}
                              onChange={(e) => set('gender', e.target.value)}
                            />
                            {s.label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label>School code (optional)
                      <input value={form.school_code} onChange={(e) => set('school_code', e.target.value)} placeholder="e.g. ADIS-7" />
                    </label>
                    <button type="submit" className="btn primary" disabled={busy}>Create account</button>
                  </form>
                )}

                {err && <p className="err">{err}</p>}
              </motion.div>
            )}
            </AnimatePresence>
          </div>
        )}

        <div className="policy-foot">
          <a href="/about" className="policy-link">About KwizBox</a>
          <a href="/privacy-policy" className="policy-link">Privacy Policy</a>
          <a href="/terms-and-conditions" className="policy-link">Terms &amp; Conditions</a>
          <a href="/cookie-policy" className="policy-link">Cookies &amp; Tracking</a>
        </div>
      </div>
    </div>
  )
}
