import { clearDeviceLooks } from '../avatarWardrobe.js'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { chatAllowed, setChatAllowed, watchChatPreference } from '../duelChatPreference.js'
import { clearOfflinePack, getOfflineLibrary, offlineLibraryStats } from '../offlinePractice.js'
import { classLabel, isSeniorClass } from '../classLevels.js'
import { shopThemes } from '../rewards.js'
import SoundSettings from '../components/SoundSettings.jsx'
import { playSound } from '../sound.js'
import { useDevicePreferences } from '../components/DevicePreferences.jsx'
import GuestProgressNotice from '../components/GuestProgressNotice.jsx'
import Campus from '../components/Campus.jsx'
import Mascot from '../components/Mascot.jsx'
import { BrandIcon } from '../components/Wordmark.jsx'
import { Icon } from '../components/Icon.jsx'

function Switch({ label, checked, onChange, icon }) {
  return (
    <label className="preference-switch">
      <Icon name={icon} />
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
    </label>
  )
}

function Account({ user }) {
  const nav = useNavigate()
  const device = useDevicePreferences()
  const replies = useSyncExternalStore(watchChatPreference, chatAllowed)
  const [chatError, setChatError] = useState(false)
  const [warning, setWarning] = useState('')
  const hasShop = !user.is_guest && shopThemes(user.progress?.rewards)?.catalog.length > 0

  function save(action) {
    setWarning(action() ? '' : 'This change only lasts until you reload. Browser storage is unavailable.')
  }

  return (
    <>
      <section className="preference-card">
        <h2>My account</h2>
        <dl className="account-fields">
          <div><dt>Nickname</dt><dd>{user.nickname}</dd></div>
          <div><dt>Class</dt><dd>{classLabel(user.class_level) || 'Not set'}</dd></div>
          <div><dt>School code</dt><dd>{user.school_code || 'None'}</dd></div>
          <div><dt>Account type</dt><dd>{user.is_guest ? 'Guest session' : 'Registered account'}</dd></div>
        </dl>
        {user.is_guest && (
          <div className="guest-nudge">
            <GuestProgressNotice />
            <div className="row">
              <Link className="btn primary" to="/signup">Create account</Link>
              <Link className="btn" to="/login">Log in</Link>
            </div>
          </div>
        )}
        <button className="preference-link" onClick={() => nav('/profile#avatar')}>
          <Icon name="palette" />Edit my avatar<span aria-hidden="true">›</span>
        </button>
        {hasShop && <Link className="preference-link" to="/profile#theme-shop">
          <Icon name="shop" />Theme Shop<span aria-hidden="true">›</span>
        </Link>}
      </section>

      <section className="preference-card">
        <h2>On this device</h2>
        <Switch label="Game audio" icon={device.muted ? 'mute' : 'sound'}
          checked={!device.muted} onChange={() => save(device.toggleSound)} />
        <Switch label="Dark mode" icon="moon" checked={device.dark} onChange={() => save(device.toggleMode)} />
        {warning && <p role="status">{warning}</p>}
      </section>

      <section className="preference-card">
        <h2>Family settings</h2>
        <Switch label="Allow duel replies on this device" icon="chat" checked={replies}
          onChange={value => setChatError(!setChatAllowed(value))} />
        {chatError && <p role="alert">Could not save the family setting on this device.</p>}
        <p>Switch this off to hide preset replies for everyone using this browser. Learners can still play duels.</p>
      </section>
    </>
  )
}

function Security({ user, pending, run, onPasswordChanged }) {
  const { changePassword, deleteAccount } = useAuth()
  const nav = useNavigate()
  const [confirmed, setConfirmed] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function update(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const next = data.get('next')
    if ([...next].length < 6 || [...next].length > 100) {
      playSound('error')
      return setError('Use between 6 and 100 characters for the new password.')
    }
    if (next !== data.get('repeat')) {
      playSound('error')
      return setError('New passwords do not match.')
    }
    setError('')
    run('change', async () => {
      try {
        const changed = await changePassword({ current_password: data.get('current'), new_password: next })
        if (changed) {
          playSound('confirm')
          onPasswordChanged()
        }
      } catch (err) {
        playSound('error')
        setError(err.message || 'Could not change your password. Please try again.')
      }
    })
  }

  function remove() {
    if (!confirmed || (!user.is_guest && !password)) return
    run('delete', async () => {
      await deleteAccount(user.is_guest ? {} : { password })
      playSound('delete')
      nav('/', { replace: true })
    })
  }

  return (
    <>
      <section className="preference-card">
        <h2>{user.is_guest ? 'Guest security' : 'Change password'}</h2>
        {user.is_guest ? (
          <>
            <p>Guests have no password. Create an account to protect future progress. Guest scores won’t transfer.</p>
            <Link className="btn primary" to="/signup">Create account</Link>
          </>
        ) : (
          <form onSubmit={update} className="settings-form">
            <p>Changing your password signs you out on all devices. Log back in with the new password.</p>
            <label>Current password
              <input name="current" type="password" autoComplete="current-password" required />
            </label>
            <label>New password (6–100 characters)
              <input name="next" type="password" autoComplete="new-password" required />
            </label>
            <label>Confirm new password
              <input name="repeat" type="password" autoComplete="new-password" required />
            </label>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="btn primary" disabled={!!pending}>
              {pending === 'change' ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        )}
      </section>

      <section className="preference-card delete-card">
        <h2>{user.is_guest ? 'Delete guest account' : 'Delete account'}</h2>
        <p>This permanently removes your account, scores and progress. Downloaded practice stays on the device until you clear it under Data.</p>
        {!user.is_guest && (
          <label className="confirm-password">Enter password to confirm
            <input type="password" autoComplete="current-password" value={password}
              onChange={e => setPassword(e.target.value)} />
          </label>
        )}
        <label className="confirmation">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I understand this will permanently delete my account and data.
        </label>
        <button className="btn danger" disabled={!!pending || !confirmed || (!user.is_guest && !password)}
          onClick={remove}>{pending === 'delete' ? 'Deleting…' : 'Delete My Account'}</button>
      </section>
    </>
  )
}

function download(data) {
  const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'kwizbox-account.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Data({ user, pending, run }) {
  const [stats, setStats] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const [update, refresh] = useState(0)
  const device = useDevicePreferences()

  useEffect(() => {
    let active = true
    getOfflineLibrary().then(packs => {
      if (active) setStats(offlineLibraryStats(packs))
    }).catch(() => { if (active) setStats(null) })
    return () => { active = false }
  }, [update])

  function clear() {
    run('clear', async () => {
      // Leave device-wide family restrictions, login and the public shell alone.
      for (const key of [
        'kwizbox_badges_owner', 'kwizbox_badges', 'kwizbox_last_result', 'kwizbox_last_cfg',
        'stem_mode', 'app_mode', 'stem_mute', 'kwizbox_audio_v1', 'kwiz_shop_theme', 'stem_theme', 'stem_sound',
      ]) localStorage.removeItem(key)
      delete window.__lastQuizUserId
      delete window.__lastQuizResult
      delete window.__lastQuizCfg
      delete window.__lastQuizBadgeIds
      clearDeviceLooks()
      device.reset()
      await clearOfflinePack()
      setConfirm(false)
      refresh(n => n + 1)
      return 'Local data cleared'
    })
  }

  return (
    <>
      <section className="preference-card">
        <h2>Export my data</h2>
        <p>Download your profile, scores and progress summary as a JSON file. This personal file excludes offline results. Save it somewhere private.</p>
        <button className="btn primary" disabled={!!pending} onClick={() => run('export', async () => {
          const data = await api.me()
          if (data.id !== user.id) throw new Error('Account changed. Reload Settings before exporting.')
          download(data)
          return 'Download requested. Check your downloads for kwizbox-account.json.'
        })}>
          <Icon name="download" /> {pending === 'export' ? 'Preparing…' : 'Export Data'}
        </button>
      </section>
      <section className="preference-card">
        <h2>Offline Practice</h2>
        {stats && <p>{stats.pack_count} saved {stats.pack_count === 1 ? 'pack' : 'packs'} · {stats.question_count} questions on this device</p>}
        <Link className="preference-link" to="/choose-quiz?offline=true">
          <Icon name="offline" />Manage packs and download settings<span aria-hidden="true">›</span>
        </Link>
      </section>
      <section className="preference-card">
        <h2>Clear local data</h2>
        <p>Remove saved avatar looks, downloaded packs, offline results and cached scores for everyone on this browser. Sound, display and download preferences will reset.</p>
        <p>Your online progress, equipped theme and family setting will stay unchanged. The app can still open offline.</p>
        {confirm ? (
          <div role="group" aria-label="Confirm clearing local data">
            <p>This cannot be undone. Clear the data on this device?</p>
            <div className="row">
              <button autoFocus className="btn" disabled={!!pending} onClick={() => setConfirm(false)}>Cancel</button>
              <button className="btn danger" disabled={!!pending} onClick={clear}>
                {pending === 'clear' ? 'Clearing…' : 'Clear local data'}
              </button>
            </div>
          </div>
        ) : <button className="btn" disabled={!!pending} onClick={() => setConfirm(true)}>Clear Cache</button>}
      </section>
    </>
  )
}

function AudioPanel() {
  return <section className="preference-card settings-audio">
    <h2>Sound settings</h2>
    <SoundSettings />
  </section>
}

const tabs = ['Account', 'Audio', 'Security', 'Data']

function SettingsPanel({ user, onPasswordChanged }) {
  const { logout, loggingOut, logoutError } = useAuth()
  const nav = useNavigate()
  const { hash, state } = useLocation()
  const tab = tabs.find(t => '#' + t.toLowerCase() === hash) || 'Account'
  const [pending, setPending] = useState('')
  const [notice, setNotice] = useState(null)

  async function run(action, task) {
    if (pending || loggingOut) return
    setPending(action)
    setNotice(null)
    try {
      const message = await task()
      if (message) {
        setNotice({ message })
        playSound(action === 'export' ? 'download' : 'confirm')
      }
    } catch (error) {
      const message = action === 'clear'
        ? 'Some data could not be cleared. Check your storage settings and try again.'
        : error.message || 'Something went wrong. Please try again.'
      playSound('error')
      setNotice({ message, error: true })
    } finally {
      setPending('')
    }
  }

  return (
    <main className="screen settings">
      <button className="back" onClick={() => nav(state?.from === '/' ? '/' : '/profile')}>‹ Back</button>
      <header className="profile-header">
        <Campus compact />
        <div className="profile-avatar-ring">
          <Mascot type={isSeniorClass(user.class_level) ? 'shs' : 'youth'} gender={user.avatar?.gender}
            avatar={user.avatar} size={130} state="thinking" classLevel={user.class_level || 'B7'} />
        </div>
        <div className="profile-identity">
          <h1 className="profile-name">Settings</h1>
          <div className="profile-meta-row">
            <span className="profile-chip">{user.nickname}</span>
            {user.class_level && <span className="profile-chip profile-chip-gold">{classLabel(user.class_level)}</span>}
          </div>
        </div>
      </header>

      <nav className="settings-tabs" aria-label="Settings sections">
        {tabs.map(t => (
          <button key={t} aria-pressed={tab === t} disabled={!!pending || loggingOut}
            className={'settings-tab-btn' + (tab === t ? ' active' : '')}
            onClick={() => {
              setNotice(null)
              nav('/settings' + (t === 'Account' ? '' : '#' + t.toLowerCase()), { replace: true, state })
            }}>{t}</button>
        ))}
        <Link className="settings-tab-btn" to="/about" state={{ from: '/settings' }}>About</Link>
      </nav>

      {tab === 'Account' && <Account user={user} />}
      {tab === 'Audio' && <AudioPanel />}
      {tab === 'Security' && <Security user={user} pending={pending || loggingOut} run={run} onPasswordChanged={onPasswordChanged} />}
      {tab === 'Data' && <Data user={user} pending={pending || loggingOut} run={run} />}
      {notice && <p className="preference-notice" role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}

      <button className="btn" disabled={!!pending || loggingOut}
        onClick={() => logout().then(() => {
          playSound('back')
          nav('/', { replace: true })
        }).catch(() => playSound('error'))}>
        {loggingOut ? 'Logging out…' : 'Log out'}
      </button>
      {logoutError && <p className="err" role="alert">{logoutError}</p>}
    </main>
  )
}

export default function Settings() {
  const { user, loading } = useAuth()
  const [changed, setChanged] = useState(false)
  const { hash } = useLocation()
  if (hash === '#about' || hash === '#policies') return <Navigate to="/about" replace />
  if (loading) return <main className="screen center"><p role="status">Loading settings…</p></main>
  if (user) return <SettingsPanel key={user.id} user={user} onPasswordChanged={() => setChanged(true)} />

  const offline = navigator.onLine === false
  return (
    <main className="screen settings">
      <Link className="back" to="/">‹ Home</Link>
      <section className="preference-card">
        <h1>Settings</h1>
        {changed && <p role="status">Password updated. Log in with your new password.</p>}
        {offline && <p>Reconnect to manage your account.</p>}
        {!offline && !changed && <p>Log in to manage your account.</p>}
        {!offline && <Link className="btn primary" to="/login">Log in</Link>}
        <Link className="preference-link" to="/choose-quiz?offline=true"><Icon name="offline" />Offline Practice</Link>
        <Link className="preference-link" to="/about" state={{ from: '/settings' }}><BrandIcon size={20} />About KwizBox</Link>
      </section>
      <details className="preference-card">
        <summary>Audio</summary>
        <SoundSettings />
      </details>
    </main>
  )
}
