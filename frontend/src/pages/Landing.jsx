import { CLASSES, classLabel, isSeniorClass } from '../classLevels.js'
import LiveDuelButton from '../components/LiveDuelButton.jsx'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { getOfflinePack } from '../offlinePractice.js'
import '../offlinePractice.css'
import './LandingClass.css'
import HeroStage from '../components/HeroStage.jsx'
import Mascot from '../components/Mascot.jsx'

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

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.05 * i, duration: 0.4, ease: 'easeOut' } }),
}

export default function Landing() {
  const { guestLogin, login, register, user, logout, loggingOut, logoutError, isAuthed, isGuest } = useAuth()
  const nav = useNavigate()
  const location = useLocation()
  // If we arrived from a guest game ("log in to continue"), open the Login tab.
  const afterAuth = location.state?.duel ? '/challenge' : '/play'
  const initialTab = location?.state?.openTab
    || (location.pathname === '/login' ? 'login' : location.pathname === '/signup' ? 'signup' : null)
  const [tab, setTab] = useState(initialTab)
  const [form, setForm] = useState({ nickname: '', password: '', class_level: '', school_code: '', age: '', gender: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [offlinePack, setOfflinePack] = useState(null)
  useEffect(() => {
    let cancelled = false
    getOfflinePack().then(saved => { if (!cancelled) setOfflinePack(saved) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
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
    try { await guestLogin({ nickname: form.nickname || 'Guest', class_level: selectedClass, school_code: form.school_code || undefined, age: form.age ? Number(form.age) : undefined, gender: form.gender || undefined }); nav(afterAuth) }
    catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  async function doLogin(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await login({ nickname: form.nickname, password: form.password }); nav(afterAuth) }
    catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  async function doSignup(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await register({ nickname: form.nickname, password: form.password, class_level: selectedClass, school_code: form.school_code || undefined, age: form.age ? Number(form.age) : undefined, gender: form.gender || undefined }); nav(afterAuth) }
    catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <motion.div className="screen landing">
    {/* shield admin button — landing page only */}
    <motion.a
      href="/admin"
      className="admin-shield"
      title="Admin login"
      initial={{ opacity: 0, scale: 0.5 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.12 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
    >
      🛡️
    </motion.a>

    <motion.div className="hero" initial="hidden" animate="show">
      <motion.div className="flag-stripe" variants={fadeUp} custom={0} />
      <HeroStage classLevel={preview ? selectedClass : user?.class_level} />
        <motion.p className="subtitle" variants={fadeUp} custom={3}>
          Master your subjects, challenge your friends and track your progress from Primary 4 to SHS 3.
        </motion.p>
        <motion.div className="hero-badge" variants={fadeUp} custom={4}>
          <span className="dot" /> NaCCA-aligned · Low-data · Works on any phone
        </motion.div>
        <motion.div className="feature-row" variants={fadeUp} custom={5}>
          <div className="feature"><span><b>16</b> Subjects</span></div>
          <div className="feature"><span><b>Daily</b> Challenges</span></div>
          <div className="feature"><span><b>Offline</b> Practice</span></div>
        </motion.div>
      </motion.div>

      <LiveDuelButton />

      {offlinePack?.questions?.length > 0 && (
        <section className="offline-practice-card" aria-label="Saved offline practice">
          <h3>Practise without data</h3>
          <p className="offline-pack-summary">{offlinePack.questions.length} saved questions · {classLabel(offlinePack.config?.class_level)} {offlinePack.config?.subject}</p>
          <p className="hint">No login is needed. Practice results stay on this device.</p>
          <button className="btn primary" onClick={() => nav('/quiz?offline=true')}>Practise offline</button>
        </section>
      )}

      {!showAccountForm ? (
        <motion.div className="card center" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <p className="hi">Hi, <b>{user.nickname}</b> {isGuest ? <span className="pill">Guest</span> : null}</p>
          <div className="row">
            <button className="btn primary" onClick={() => nav('/choose-quiz')}>Play ▶</button>
            <button className="btn" onClick={() => nav('/profile')}>My Progress</button>
            {isAuthed && <button className="btn" onClick={() => nav('/settings')}>⚙️ Settings</button>}
          </div>
          <button className="link" disabled={loggingOut} onClick={() => logout().catch(() => {})}>
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
          {logoutError && <p className="err" role="alert">{logoutError}</p>}
        </motion.div>
      ) : (
        <motion.div className="card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          {/* Always-visible choices — the form pops up only after a click */}
          <div className="tabs">
            <button className={tab === 'guest' ? 'tab active' : 'tab'} onClick={() => setTab('guest')}>Play as Guest</button>
            <button className={tab === 'login' ? 'tab active' : 'tab'} onClick={() => setTab('login')}>Login</button>
            <button className={tab === 'signup' ? 'tab active' : 'tab'} onClick={() => setTab('signup')}>Sign up</button>
          </div>

          {/* Pop-up panel: only shown once a choice is clicked */}
          <AnimatePresence mode="wait">
          {tab && (
            <motion.div
              className="popup-panel"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 280, damping: 24 }}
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
                  <button type="submit" className="btn primary" disabled={busy}>Start playing ▶</button>
                  <p className="hint">Guest progress is saved on this device only. Sign up to keep it forever and join leaderboards.</p>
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
        </motion.div>
      )}

      <div className="policy-foot">
        <a href="/privacy-policy" className="policy-link">Privacy Policy</a>
        <a href="/terms-and-conditions" className="policy-link">Terms &amp; Conditions</a>
        <a href="/cookie-policy" className="policy-link">Cookies &amp; Tracking</a>
      </div>
    </motion.div>
  )
}
