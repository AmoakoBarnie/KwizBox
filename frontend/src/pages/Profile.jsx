import GuestProgressNotice from '../components/GuestProgressNotice.jsx'
import Campus from '../components/Campus.jsx'
import { Icon } from '../components/Icon.jsx'
import { subjectLabel } from '../subjects.js'
import { classLabel } from '../classLevels.js'
import { useState, useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { BADGES, loadBadges, saveBadges, evaluateBadges } from '../badges.js'
import {
  accountTheme,
  coinsLabel,
  firstCorrectProgress,
  missionFraction,
  sanitizeMissions,
  serverBadgeIds,
  shopThemes,
  walletBalance,
} from '../rewards.js'
import ThemeShop from '../components/ThemeShop.jsx'
import { playSound } from '../sound.js'
import Mascot, { useStillMascots } from '../components/Mascot.jsx'
import Confetti from '../components/Confetti.jsx'
import { BadgeMedal, MascotStage } from '../components/ProgressArt.jsx'
import { ThemeSeal } from '../components/ThemeArt.jsx'
import ProgressOverview from './ProgressOverview.jsx'

function BadgeToast({ badge, onDone }) {
  return (
    <motion.div
      className="badge-toast"
      initial={{ opacity: 0, y: 30, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.8 }}
      transition={{ type: 'spring', stiffness: 280, damping: 20 }}
      role="status"
    >
      <span style={{ fontSize: 32 }}><Icon name={badge.icon} /></span>
      <div>
        <div style={{ fontWeight: 800, color: 'var(--gold)', fontSize: 15 }}>{badge.name}</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{badge.desc}</div>
      </div>
      <button className="btn small" onClick={onDone}>Nice!</button>
    </motion.div>
  )
}

function BadgeDetail({ badge, earned, theme, onDismiss }) {
  const dialog = useRef(null)
  const still = useStillMascots()
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return (
    <dialog ref={dialog} className="badge-detail" aria-labelledby="badge-title"
      aria-describedby="badge-state badge-goal" onClose={onDismiss}>
      <div className="medal-stage">
        <Campus compact />
        {earned && !still && <Confetti theme={theme} />}
        <BadgeMedal badge={badge} earned={earned} />
      </div>
      <div className="badge-detail-copy">
        <div id="badge-state"><ThemeSeal theme={theme}>{earned ? 'Badge earned' : 'How to unlock'}</ThemeSeal></div>
        <h2 id="badge-title">{badge.name}</h2>
        <p id="badge-goal">{badge.desc}</p>
        <button type="button" className="btn primary" onClick={() => dialog.current.close()}>Back to badges</button>
      </div>
    </dialog>
  )
}

function Badges({ catalogue, earned, theme }) {
  const unlocked = catalogue.filter(b => earned.includes(b.id))
  const locked = catalogue.filter(b => !earned.includes(b.id))
  const [showAll, setShowAll] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const selected = catalogue.find(b => b.id === selectedId)
  const visible = [...unlocked, ...locked]
  const limit = 6
  return (
    <section className="subjects progress-badges">
      <div className="section-header">
        <h2 className="section-title"><Icon name="gold" /> Badges</h2>
        <span className="section-hint">{unlocked.length} / {catalogue.length} earned</span>
      </div>
      <div id="badge-list" className="badge-grid">
        {(showAll ? visible : visible.slice(0, limit)).map(b => {
          const hasBadge = earned.includes(b.id)
          return (
            <button type="button" key={b.id} className={'badge-item ' + (hasBadge ? 'earned' : 'locked')}
              aria-haspopup="dialog" data-sound={hasBadge ? 'badge' : 'open'} onClick={() => setSelectedId(b.id)}>
              <BadgeMedal badge={b} earned={hasBadge} />
              <span className="badge-name">{b.name}</span>
              <span className="badge-desc">{b.desc}</span>
            </button>
          )
        })}
      </div>
      {visible.length > limit && <button className="btn" aria-expanded={showAll} aria-controls="badge-list"
        onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show fewer badges' : 'Show all ' + visible.length + ' badges'}
      </button>}
      {selected && <BadgeDetail badge={selected} earned={earned.includes(selected.id)}
        theme={theme} onDismiss={() => setSelectedId(null)} />}
    </section>
  )
}

export default function Profile() {
  const nav = useNavigate()
  const { hash } = useLocation()
  const { user, isAuthed, logout, loggingOut, logoutError, updateAvatar, refreshUser } = useAuth()
  const [earned, setEarned] = useState(() => loadBadges(user?.id))
  const [toast, setToast] = useState(null)
  // Avatar state must be declared here — BEFORE the `!user` early return below.
  // Declaring it after the return meant the first render (user still loading)
  // called 3 hooks and the next render called 6: "Rendered more hooks than
  // during the previous render", which crashed the whole profile page.
  const [avatar, setAvatar] = useState(() => user?.avatar || { skin: 'warm', hat: 'none', accessory: 'none', gender: 'male' })
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState('')
  const [progressError, setProgressError] = useState('')
  const [progressRetry, setProgressRetry] = useState(0)

  // Replacing the section must not carry a long badge list's scroll offset
  // into a different view. Opening a preview leaves the section unchanged.
  useEffect(() => { window.scrollTo(0, 0) }, [hash])

  // Pull the server's saved avatar in once the session loads (or after a save).
  useEffect(() => {
    if (user?.avatar) setAvatar(user.avatar)
  }, [user?.avatar?.skin, user?.avatar?.hat, user?.avatar?.accessory, user?.avatar?.gender])

  useEffect(() => {
    if (!user) return
    let active = true
    setProgressError('')
    refreshUser().catch(() => {
      if (active) setProgressError('Could not refresh your progress. Showing the last saved information.')
    })
    return () => { active = false }
  }, [user?.id, refreshUser, progressRetry])

  useEffect(() => {
    if (!user || !isAuthed) return
    const sameUser = window.__lastQuizUserId === user.id
    const result = sameUser ? window.__lastQuizResult || null : null
    const cfg = sameUser ? window.__lastQuizCfg : null
    const server = serverBadgeIds(user.progress?.rewards)
    const { newBadges, newlyAwarded } = server === null
      ? evaluateBadges(result, cfg, loadBadges(user.id), user.progress)
      : { newBadges: server, newlyAwarded: [] }
    setEarned(newBadges)
    if (server === null) saveBadges(newBadges, user.id)
    if (newlyAwarded.length && result) {
      playSound('badge', { key: `profile-award:${user.id}:${result.session_id}:${newlyAwarded.join(',')}` })
    }
    const queued = sameUser ? window.__lastQuizBadgeIds || [] : []
    const awards = [...queued, ...newlyAwarded].filter((id) => newBadges.includes(id))
    const latest = awards[awards.length - 1]
    const badge = BADGES.find((b) => b.id === latest)
    if (badge) setToast(badge)
    delete window.__lastQuizResult
    delete window.__lastQuizCfg
    delete window.__lastQuizBadgeIds
    delete window.__lastQuizUserId
  }, [user?.id, user?.progress, isAuthed])

  if (!user) {
    return (
      <div className="screen center">
        <p>You are not signed in.</p>
        <button className="btn primary" onClick={() => nav('/')}>Get started</button>
      </div>
    )
  }

  const p = user.progress
  // KwizCoins wallet (server-sent only; absent while rewards are disabled
  // or for guest accounts, which cannot earn in the first wallet stage).
  const wallet = walletBalance(p?.rewards)
  const firstCorrect = firstCorrectProgress(p?.rewards)
  // Daily/weekly missions (server-generated, server-progressed).
  const missions = sanitizeMissions(p?.rewards)
  // Stage 3 trophies: server achievements are the source of truth when
  // present; the localStorage list above is a legacy fallback only.
  const serverBadges = serverBadgeIds(p?.rewards)
  const displayEarned = serverBadges ?? earned
  // welcome_back is server-only (21+ day break); in legacy local mode it
  // can never be earned, so exclude it from the catalogue there to keep
  // totals from shifting when rewards are toggled.
  const badgeCatalogue = serverBadges ? BADGES : BADGES.filter((b) => b.id !== 'welcome_back')
  const dailyMissions = missions.filter((m) => m.period_kind === 'daily')
  const weeklyMissions = missions.filter((m) => m.period_kind === 'weekly')

  const nextMission = missions.find(m => m.status === 'active' && m.subject)
    ?? dailyMissions.find(m => m.status === 'active')

  // Stage 4 shop: catalogue, ownership and equipped theme are server-sent.
  const shop = shopThemes(p?.rewards)

  const sections = [
    { id: 'overview', label: 'Overview', icon: 'chart' },
    { id: 'rewards', label: missions.length || firstCorrect ? 'Rewards' : 'Badges', icon: 'gold' },
    { id: 'avatar', label: 'Avatar', icon: 'palette' },
  ]
  if (isAuthed && shop?.catalog.length > 0) {
    sections.push({ id: 'theme-shop', label: 'Shop', icon: 'shop' })
  }
  // A link to an unavailable shop falls back to the learner's own overview.
  const view = sections.find(section => '#' + section.id === hash)?.id || 'overview'

  const AVATAR_SKINS = [
    { value: 'warm',  label: 'Warm',  color: '#a86b3c' },
    { value: 'deep',  label: 'Deep',  color: '#6b3a1f' },
    { value: 'light', label: 'Light', color: '#e8c9a0' },
    { value: 'cool',  label: 'Cool',  color: '#c9a88c' },
  ]
  const AVATAR_HATS = [
    { value: 'none',        label: 'None' },
    { value: 'kente_cap',   label: 'Kente cap' },
    { value: 'school_cap',  label: 'School cap' },
    { value: 'beanie',      label: 'Beanie' },
    { value: 'sun_hat',     label: 'Sun hat' },
  ]
  const AVATAR_ACCESSORIES = [
    { value: 'none',        label: 'None' },
    { value: 'glasses',     label: 'Glasses' },
    { value: 'watch',       label: 'Watch' },
    { value: 'necklace',    label: 'Necklace' },
    { value: 'school_bag',  label: 'School bag' },
    { value: 'bow_tie',     label: 'Bow tie' },
  ]

  // PATCH the avatar and refresh the auth context. The NEXT avatar object is
  // passed in explicitly: reading `avatar` here would save the previous
  // choice (setAvatar doesn't land until the next render), and calling the
  // useAuth() hook inside this handler — as the old code did — is an invalid
  // hook call that throws before the request is ever sent.
  async function saveAvatar(next) {
    setSaving(true); setSaveErr('')
    try {
      await updateAvatar(next)
      playSound('equip')
    } catch (e) {
      setSaveErr(e.message || 'Could not save your look — check your connection')
      playSound('error')
    } finally { setSaving(false) }
  }

  const pickSkin = (s) => { const next = { ...avatar, skin: s }; setAvatar(next); saveAvatar(next) }
  const pickHat  = (h) => { const next = { ...avatar, hat: h }; setAvatar(next); saveAvatar(next) }
  const pickAcc  = (ac)=> { const next = { ...avatar, accessory: ac }; setAvatar(next); saveAvatar(next) }
  const pickGender = (g) => { const next = { ...avatar, gender: g }; setAvatar(next); saveAvatar(next) }

  return (
    <motion.div className="screen profile"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>

      <button className="back" onClick={() => nav('/')}>‹ Back</button>
      {progressError && <div role="alert">
        <p className="err">{progressError}</p>
        <button className="btn small" onClick={() => setProgressRetry((n) => n + 1)}>Retry progress refresh</button>
      </div>}

      {/* ---- Header card ---- */}
      <motion.div className="profile-header" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <Campus compact />
        <div className="profile-avatar-ring">
          <MascotStage />
          <Mascot avatar={avatar} size={130} classLevel={user.class_level} />
        </div>
        <div className="profile-identity">
          <h1 className="progress-title">My Progress</h1>
          <h2 className="profile-name">{user.nickname}</h2>
          <div className="profile-meta-row">
            {user.class_level && <span className="profile-chip">Class {classLabel(user.class_level)}</span>}
            {user.school_code && <span className="profile-chip">School {user.school_code}</span>}
            {!isAuthed && <span className="profile-chip">Guest</span>}
            {wallet != null && <span className="profile-chip profile-chip-gold"><Icon name="coin" /> {coinsLabel(wallet)}</span>}
          </div>
        </div>
        {/* Settings gear icon — top right */}
        <motion.button
          className="settings-gear"
          onClick={() => nav('/settings')}
          whileHover={{ scale: 1.1, rotate: 30 }}
          whileTap={{ scale: 0.9 }}
          aria-label="Settings"
          title="Settings"
        ><Icon name="settings" /></motion.button>
      </motion.div>

      <nav className="progress-nav" aria-label="My Progress">
        {sections.map(section => (
          <Link key={section.id} data-view={section.id} replace
            to={section.id === 'overview' ? '/profile' : '/profile#' + section.id}
            aria-current={section.id === view ? 'page' : undefined}>
            <Icon name={section.icon} /> {section.label}
          </Link>
        ))}
      </nav>

      <div className="progress-view" key={view}>
        {view === 'overview' && <ProgressOverview user={user} />}
        {view === 'theme-shop' && <ThemeShop key={user.id} shop={shop} wallet={wallet} />}
        {view === 'rewards' && (
          <div className="progress-rewards">
            {(missions.length > 0 || firstCorrect) && (
              <section className="subjects progress-missions">
                <h2 className="section-title"><Icon name="target" /> {missions.length ? 'Missions' : 'Daily coins'}</h2>
                {firstCorrect && (
                  <div className="first-correct">
                    <strong><Icon name="coin" /> {firstCorrect.today}/{firstCorrect.cap} today</strong>
                    <span>Earn 1 KwizCoin for each first correct answer, up to {firstCorrect.cap} a day.</span>
                  </div>
                )}
                {[
                  { label: 'Today', items: dailyMissions },
                  { label: 'This week', items: weeklyMissions },
                ].filter((g) => g.items.length > 0).map((group) => (
                  <div key={group.label} className="mission-group">
                    <span className="mission-group-label">{group.label}</span>
                    {group.items.map((m, i) => (
                      <div key={m.id ?? `${m.period_kind}-${m.mission_kind}-${i}`} className={`mission-row${m.status === 'completed' ? ' mission-done' : ''}`}>
                        <div className="mission-info">
                          <span className="mission-title">
                            {m.status === 'completed' && <Icon name="correct" label="Completed" />} {m.title}
                          </span>
                          {m.description && <span className="mission-desc">{m.description}</span>}
                        </div>
                        <div className="mission-bar-wrap">
                          <div className="mission-bar" role="progressbar"
                            aria-valuenow={m.progress} aria-valuemin={0} aria-valuemax={m.target}
                            aria-label={`${m.title}: ${m.progress} of ${m.target}`}>
                            <div className="mission-bar-fill" style={{ width: `${Math.round(missionFraction(m) * 100)}%` }} />
                          </div>
                          <span className="mission-count">{m.progress}/{m.target}</span>
                        </div>
                        <span className="mission-reward"><Icon name="coin" label="KwizCoins" /> {m.reward_coins}</span>
                        {m === nextMission && user.class_level && (
                          <Link className="mission-practice" to={'/learning?' + new URLSearchParams({
                            class_level: user.class_level,
                            ...(m.subject ? { view: 'journey', subject: m.subject } : { view: 'today' }),
                          })}>
                            <Icon name="books" /> {m.subject ? 'Explore ' + subjectLabel(m.subject, user.class_level) : 'Open today’s plan'} ›
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </section>
            )}
            <Badges key={user.id} catalogue={badgeCatalogue} earned={displayEarned} theme={accountTheme(user)} />
          </div>
        )}
        {view === 'avatar' && (
          <section className="subjects progress-avatar">
            <div className="section-header">
              <h2 className="section-title"><Icon name="palette" /> My Avatar</h2>
              <span className="section-hint">Changes save automatically</span>
            </div>

            <div className="avatar-preview-card">
              <div className="avatar-preview-inner">
                <MascotStage />
                <Mascot avatar={avatar} size={130} classLevel={user.class_level} />
                <AnimatePresence>
                  {saving && (
                    <motion.span className="saving-dot"
                      initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 14 }}
                    >
                      <Icon name="download" /> Saving
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              {saveErr && (
                <p className="avatar-save-err" role="alert"><Icon name="alert" /> {saveErr}</p>
              )}
            </div>

            <div className="avatar-group">
              <span className="avatar-group-label">Choose your 3D mascot</span>
              <div className="avatar-group-options">
                {[
                  { value: 'male', label: 'Boy' },
                  { value: 'female', label: 'Girl' },
                ].map((g) => (
                  <button key={g.value}
                    aria-pressed={avatar.gender === g.value}
                    className={`avatar-text-btn${avatar.gender === g.value ? ' selected' : ''}`}
                    onClick={() => pickGender(g.value)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <details>
              <summary>Saved avatar details</summary>
              <p className="hint">These preferences stay on your account. The 3D models have fixed skin tones, uniforms and accessories.</p>
              <div className="avatar-group">
                <span className="avatar-group-label">Skin tone</span>
                <div className="avatar-group-options">
                  {AVATAR_SKINS.map(s => (
                    <button key={s.value}
                      aria-pressed={avatar.skin === s.value}
                      className={`avatar-swatch-btn${avatar.skin === s.value ? ' selected' : ''}`}
                      onClick={() => pickSkin(s.value)}
                      title={s.label}
                      style={{ '--swatch': s.color }}
                    >
                      <span className="avatar-swatch-dot" />
                      <span className="avatar-swatch-label">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="avatar-group">
                <span className="avatar-group-label">Hat</span>
                <div className="avatar-group-options">
                  {AVATAR_HATS.map(h => (
                    <button key={h.value}
                      aria-pressed={avatar.hat === h.value}
                      className={`avatar-text-btn${avatar.hat === h.value ? ' selected' : ''}`}
                      onClick={() => pickHat(h.value)}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="avatar-group">
                <span className="avatar-group-label">Accessory</span>
                <div className="avatar-group-options">
                  {AVATAR_ACCESSORIES.map(a => (
                    <button key={a.value}
                      aria-pressed={avatar.accessory === a.value}
                      className={`avatar-text-btn${avatar.accessory === a.value ? ' selected' : ''}`}
                      onClick={() => pickAcc(a.value)}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </details>
          </section>
        )}
      </div>

      {/* ---- Guest nudge ---- */}
      {!isAuthed && (
        <div className="guest-nudge"><GuestProgressNotice /></div>
      )}

      {/* ---- Action buttons ---- */}
      <div className="row progress-footer">
        <motion.button className="btn" onClick={() => nav('/leaderboard')} whileTap={{ scale: 0.96 }}><Icon name="trophy" /> Leaderboard</motion.button>
        {isAuthed && <button className="link" disabled={loggingOut}
          onClick={() => logout().then(() => nav('/')).catch(() => {})}>{loggingOut ? 'Logging out…' : 'Log out'}</button>}
      </div>
      {logoutError && <p className="err" role="alert">{logoutError}</p>}

      <AnimatePresence>
        {toast && <BadgeToast badge={toast} onDone={() => setToast(null)} />}
      </AnimatePresence>
    </motion.div>
  )
}
