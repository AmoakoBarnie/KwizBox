import { Icon, LeagueIcon, LevelIcon } from '../components/Icon.jsx'
import { classLabel } from '../classLevels.js'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../auth.jsx'
import { BADGES, loadBadges, saveBadges, evaluateBadges } from '../badges.js'
import {
  applyEquippedTheme,
  coinsLabel,
  firstCorrectProgress,
  missionFraction,
  personalRecordsOf,
  rankEntryForSubject,
  sanitizeMissions,
  serverBadgeIds,
  shopThemes,
  walletBalance,
} from '../rewards.js'
import { api } from '../api.js'
import { levelUp } from '../sound.js'
import Mascot from '../components/Mascot.jsx'

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.05 * i, duration: 0.35, ease: 'easeOut' } }),
}

const pop = {
  hidden: { opacity: 0, scale: 0.7 },
  show: (i = 0) => ({ opacity: 1, scale: 1, transition: { delay: 0.04 * i, type: 'spring', stiffness: 280, damping: 16 } }),
}

// Display names/icons for the cosmetic shop themes (ids mirror the server
// catalogue; prices and ownership always come from the server).
const THEME_META = {
  classic: { icon: 'plant', label: 'Classic' },
  mono: { icon: 'mono', label: 'Mono' },
  ocean: { icon: 'waves', label: 'Ocean' },
  sunset: { icon: 'sunset', label: 'Sunset' },
  royal: { icon: 'crown', label: 'Royal' },
  neon: { icon: 'bolt', label: 'Neon' },
}

function BadgeToast({ badge, onDone }) {
  return (
    <motion.div
      className="badge-toast"
      initial={{ opacity: 0, y: 30, scale: 0.8 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -20, scale: 0.8 }}
      transition={{ type: 'spring', stiffness: 280, damping: 20 }}
      style={{
        position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)',
        zIndex: 60, background: 'var(--glass-strong)', backdropFilter: 'blur(18px)',
        border: '1px solid var(--gold)', borderRadius: 18, padding: '14px 22px',
        display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
      }}
    >
      <span style={{ fontSize: 32 }}><Icon name={badge.icon} /></span>
      <div>
        <div style={{ fontWeight: 800, color: 'var(--gold)', fontSize: 15 }}>{badge.name}</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{badge.desc}</div>
      </div>
      <button className="btn small" onClick={onDone} style={{ width: 'auto', marginLeft: 8 }}>Nice!</button>
    </motion.div>
  )
}

export default function Profile() {
  const nav = useNavigate()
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
  const [shopBusy, setShopBusy] = useState('')
  const [shopMsg, setShopMsg] = useState('')
  const [progressError, setProgressError] = useState('')
  const [progressRetry, setProgressRetry] = useState(0)

  // Pull the server's saved avatar in once the session loads (or after a save).
  useEffect(() => {
    if (user?.avatar) setAvatar(user.avatar)
  }, [user?.avatar?.skin, user?.avatar?.hat, user?.avatar?.accessory, user?.avatar?.gender])

  // Keep this device dressed in the account's equipped shop theme.
  useEffect(() => {
    applyEquippedTheme(user?.progress?.rewards)
  }, [user?.progress])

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
    if (newlyAwarded.length) levelUp()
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
  const overall = p?.overall
  const subjects = p?.subjects || []
  const masteredCount = p?.topics_mastered || 0
  // Engagement payload (backend/src/progress.py): XP level from lifetime
  // points, weekly league, and daily activity for the streak calendar.
  const xp = p?.xp || null
  const league = p?.league || null
  const activity = p?.activity || []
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
  const records = personalRecordsOf(p?.rewards)
  const dailyMissions = missions.filter((m) => m.period_kind === 'daily')
  const weeklyMissions = missions.filter((m) => m.period_kind === 'weekly')

  // Stage 4 shop: catalogue, ownership and equipped theme are server-sent.
  const shop = shopThemes(p?.rewards)

  const shopErrorText = (err, fallback) => {
    const msg = String(err?.message || '')
    if (msg.includes('KwizCoins')) return 'Not enough KwizCoins yet — finish missions and daily quizzes to earn more.'
    if (msg.includes('registered account')) return 'The shop needs a registered account.'
    return fallback
  }

  const buyTheme = async (theme) => {
    const meta = THEME_META[theme.id] || { label: theme.id }
    setShopBusy(theme.id)
    setShopMsg('')
    try {
      const key = window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `buy-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      const res = await api.purchaseTheme({ theme_id: theme.id, idempotency_key: key })
      setShopMsg(res?.status === 'already_owned' ? `${meta.label} is already yours!` : `${meta.label} unlocked — tap Equip to wear it!`)
      setProgressRetry((n) => n + 1)
    } catch (err) {
      setShopMsg(shopErrorText(err, `Could not buy ${meta.label}. Please try again.`))
    } finally {
      setShopBusy('')
    }
  }

  const equipShopTheme = async (theme) => {
    const meta = THEME_META[theme.id] || { label: theme.id }
    setShopBusy(theme.id)
    setShopMsg('')
    try {
      await api.equipTheme({ theme_id: theme.id })
      setShopMsg(`${meta.label} equipped!`)
      setProgressRetry((n) => n + 1)
    } catch (err) {
      setShopMsg(shopErrorText(err, `Could not equip ${meta.label}. Please try again.`))
    } finally {
      setShopBusy('')
    }
  }

  // Streak-calendar cells: the last 56 days (8 weeks), keyed by UTC date to
  // match the backend's func.date(created_at) aggregation. Each cell is one
  // day; intensity buckets by points scored that day.
  const actMap = {}
  activity.forEach((a) => { if (a && a.day) actMap[a.day] = a })
  const heatCells = []
  for (let i = 55; i >= 0; i--) {
    const d = new Date()
    d.setUTCDate(d.getUTCDate() - i)
    const day = d.toISOString().slice(0, 10)
    const a = actMap[day]
    const score = a ? a.score || 0 : 0
    const level = score === 0 ? 0 : score < 40 ? 1 : score < 100 ? 2 : 3
    heatCells.push({ day, score, level })
  }

  const statCards = [
    {v: overall?.lifetime_score ?? user.lifetime_score,          l: 'Total points',        icon: 'star'},
    {v: overall?.questions_answered ?? user.total_questions,    l: 'Questions done',      icon: 'notes'},
    {v: <span style={{ color: 'var(--gold)', fontWeight: 800 }}>{Math.round((overall?.accuracy ?? 0) * 100)}%</span>, l: 'Overall accuracy', icon: 'target'},
    {v: overall?.current_streak ?? user.current_streak,   l: 'Current streak',      icon: 'flame'},
    {v: overall?.longest_streak ?? user.longest_streak,   l: 'Best streak',         icon: 'trophy'},
    {v: overall?.correct ?? user.total_correct,                  l: 'Correct answers',     icon: 'correct'},
    {v: masteredCount,                                            l: 'Topics mastered',      icon: 'gold'},
    ...(wallet != null ? [{v: wallet, l: 'KwizCoins', icon: 'coin'}] : []),
  ]

  const earnedCount = displayEarned.length
  const totalCount = badgeCatalogue.length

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
    } catch (e) {
      setSaveErr(e.message || 'Could not save your look — check your connection')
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

      <button className="btn primary" onClick={() => nav('/learning')}>My Learning</button>
      {/* ---- Header card ---- */}
      <motion.div className="profile-header" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <div className="profile-avatar-ring">
          <Mascot avatar={avatar} size={130} classLevel={user.class_level} />
        </div>
        <div className="profile-identity">
          <h2 className="profile-name">{user.nickname}</h2>
          <div className="profile-meta-row">
            {user.class_level && <span className="profile-chip">Class {classLabel(user.class_level)}</span>}
            {user.school_code && <span className="profile-chip">School: {user.school_code}</span>}
            {isAuthed ? <span className="profile-chip profile-chip-gold">Signed in</span> : <span className="profile-chip profile-chip-outline">Guest</span>}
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

      {/* ---- Level & league (engagement) ---- */}
      {xp && (
        <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
          <div className="section-header">
            <h3 className="section-title"><LevelIcon level={xp.level} /> Level {xp.level} — {xp.name}</h3>
            <span className="section-hint">
              {league && <><LeagueIcon league={league.name} /> {league.name} league</>}
            </span>
          </div>
          <div className="xp-bar-wrap">
            <div className="xp-bar" role="progressbar"
              aria-valuenow={Math.round((xp.progress || 0) * 100)} aria-valuemin={0} aria-valuemax={100}
              aria-label={`Level ${xp.level} progress`}>
              <div className="xp-bar-fill" style={{ width: `${Math.round((xp.progress || 0) * 100)}%` }} />
            </div>
            <span className="xp-bar-label">
              {xp.next_threshold != null
                ? `${xp.points} / ${xp.next_threshold} pts → Level ${xp.level + 1}`
                : `${xp.points} pts — max level!`}
            </span>
          </div>
          {league && (
            <div className="league-row">
              <span className="league-chip"><LeagueIcon league={league.name} /> {league.name}</span>
              <span className="league-sub">
                {league.next_name
                  ? `${league.weekly_points} pts this week · ${league.points_to_next} more to ${league.next_name}`
                  : `${league.weekly_points} pts this week — top league!`}
              </span>
            </div>
          )}
          {firstCorrect && (
            <div className="league-row">
              <span className="league-chip"><Icon name="coin" /> {firstCorrect.today}/{firstCorrect.cap} today</span>
              <span className="league-sub">
                First correct answers earn 1 KwizCoin each, up to {firstCorrect.cap} a day.
              </span>
            </div>
          )}
          {records && records.sessions_completed > 0 && (
            <div className="league-row">
              <span className="league-chip"><Icon name="trophy" /> Best score {records.best_score}</span>
              <span className="league-sub">
                Best accuracy {records.best_accuracy_percent == null ? `— (needs a ${records.comparable_min_questions}+ question round)` : `${records.best_accuracy_percent}%`} · Perfect runs {records.perfect_runs} · Longest streak {records.longest_quiz_streak} · Best day {records.best_day_score} pts
              </span>
            </div>
          )}
        </motion.div>
      )}

      {/* ---- Daily & weekly missions (Reward System Stage 2) ---- */}
      {missions.length > 0 && (
        <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }}>
          <div className="section-header">
            <h3 className="section-title"><Icon name="target" /> Missions</h3>
            <span className="section-hint">Finish missions to earn KwizCoins</span>
          </div>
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
                    <span className="mission-desc">{m.description}</span>
                  </div>
                  <div className="mission-bar-wrap">
                    <div className="mission-bar" role="progressbar"
                      aria-valuenow={m.progress} aria-valuemin={0} aria-valuemax={m.target}
                      aria-label={`${m.title}: ${m.progress} of ${m.target}`}>
                      <div className="mission-bar-fill" style={{ width: `${Math.round(missionFraction(m) * 100)}%` }} />
                    </div>
                    <span className="mission-count">{m.progress}/{m.target}</span>
                  </div>
                  <span className="mission-reward"><Icon name="coin" /> {m.reward_coins}</span>
                </div>
              ))}
            </div>
          ))}
        </motion.div>
      )}

      {/* ---- Cosmetic theme shop (Reward System Stage 4) ---- */}
      {shop && shop.catalog.length > 0 && (
        <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.245 }}>
          <div className="section-header">
            <h3 className="section-title"><Icon name="shop" /> Theme Shop</h3>
            <span className="section-hint">KwizCoins buy looks only — never scores</span>
          </div>
          <div className="shop-list">
            {shop.catalog.map((theme) => {
              const meta = THEME_META[theme.id] || { icon: 'palette', label: theme.id }
              const equipped = shop.equippedTheme === theme.id
              const busy = shopBusy === theme.id
              const canAfford = wallet == null || wallet >= theme.price
              return (
                <div key={theme.id} className={`shop-row${equipped ? ' shop-row-equipped' : ''}`}>
                  <span className="shop-row-icon" aria-hidden="true"><Icon name={meta.icon} /></span>
                  <div className="shop-row-info">
                    <span className="shop-row-name">{meta.label}</span>
                    <span className="shop-row-sub">
                      {theme.price === 0 ? 'Free for everyone' : <><Icon name="coin" /> {theme.price} KwizCoins</>}
                    </span>
                  </div>
                  {equipped ? (
                    <button className="btn small shop-btn" disabled>Equipped <Icon name="check" /></button>
                  ) : theme.owned ? (
                    <button className="btn small shop-btn" disabled={busy} onClick={() => equipShopTheme(theme)}>
                      {busy ? '…' : 'Equip'}
                    </button>
                  ) : (
                    <button className="btn small primary shop-btn" disabled={busy || !canAfford} onClick={() => buyTheme(theme)}>
                      {busy ? '…' : 'Buy'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          {shopMsg && <p className="shop-msg" role="status">{shopMsg}</p>}
        </motion.div>
      )}

      {/* ---- Avatar customization (Upgrade 8) ---- */}
      <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
        <div className="section-header">
          <h3 className="section-title"><Icon name="palette" /> My Avatar</h3>
          <span className="section-hint">Pick your look — saved to your account</span>
        </div>

        <div className="avatar-preview-card">
          <div className="avatar-preview-inner">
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
          <p className="hint" style={{ textAlign: 'center', margin: '6px 0 0' }}>
            Choose your 3D mascot
          </p>
          {saveErr && (
            <p className="avatar-save-err" role="alert"><Icon name="alert" /> {saveErr}</p>
          )}
        </div>

        <div className="avatar-group">
          <span className="avatar-group-label">Mascot gender</span>
          <div className="avatar-group-options">
            {[
              { value: 'male', label: 'Boy' },
              { value: 'female', label: 'Girl' },
            ].map((g) => (
              <button key={g.value}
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
                  className={`avatar-text-btn${avatar.accessory === a.value ? ' selected' : ''}`}
                  onClick={() => pickAcc(a.value)}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>
        </details>
      </motion.div>

      {/* ---- Stats ---- */}
      <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <div className="section-header">
          <h3 className="section-title">Your stats</h3>
          <span className="section-hint">All-time progress</span>
        </div>
        <div className="stat-cards">
          {statCards.map((s, i) => (
            <motion.div key={s.l + i} className="stat-card"
              variants={pop} custom={i} initial="hidden" animate="show">
              <div className="stat-card-icon"><Icon name={s.icon} /></div>
              <div className="stat-card-body">
                <b className="stat-card-value">{s.v}</b>
                <span className="stat-card-label">{s.l}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* ---- Streak calendar (engagement): last 8 weeks ---- */}
      {activity.length > 0 && (
        <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.33 }}>
          <div className="section-header">
            <h3 className="section-title"><Icon name="calendar" /> Daily streak</h3>
            <span className="section-hint">
              {overall?.current_streak ?? user.current_streak ?? 0} day streak · last 8 weeks
            </span>
          </div>
          <div className="heat-grid" aria-label="Days played in the last 8 weeks">
            {heatCells.map((c) => (
              <span key={c.day} className={`heat-cell h${c.level}`}
                title={c.score ? `${c.day}: ${c.score} pts` : c.day} />
            ))}
          </div>
          <p className="hint">Every square is a day — the brighter it glows, the more points you scored</p>
        </motion.div>
      )}

      {/* ---- Badges section ---- */}
      <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
        <div className="section-header">
          <h3 className="section-title"><Icon name="gold" /> Badges</h3>
          <span className="section-hint">{earnedCount} / {totalCount} earned</span>
        </div>
        <div className="badge-grid">
          {badgeCatalogue.map((b, i) => {
            const isEarned = displayEarned.includes(b.id)
            return (
              <motion.div key={b.id} className={`badge-item ${isEarned ? 'earned' : 'locked'}`}
                initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.05 * (i + 1) }}>
                <span className="badge-icon"><Icon name={isEarned ? b.icon : 'lock'} label={isEarned ? 'Earned' : 'Locked'} /></span>
                <span className="badge-name">{b.name}</span>
                <span className="badge-desc">{b.desc}</span>
              </motion.div>
            )
          })}
        </div>
      </motion.div>

      {/* ---- Accuracy by subject ---- */}
      {subjects.length > 0 && (
        <motion.div className="subjects" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <div className="section-header">
            <h3 className="section-title">Accuracy by subject</h3>
            <span className="section-hint">{subjects.length} subjects</span>
          </div>
          {subjects.map((s) => (
            <div key={s.class_level + s.subject} className="subject-block">
              <div className="subject-head">
                <b>{s.subject}</b>
                <span className="muted">{classLabel(s.class_level)} · <span style={{ color: 'var(--gold)', fontWeight: 700 }}>{Math.round((s.accuracy ?? 0) * 100)}%</span> · {s.questions_answered} Qs</span>
                {(() => { const entry = rankEntryForSubject(p?.rewards, s.class_level, s.subject); if (!entry) return null; if (entry.rank) return <span className="rank-chip"><Icon name="chart" /> {entry.rank}</span>; const next = entry.next_rank; return next ? <span className="rank-next" title={`${next.name}: ${next.min_distinct_seen} seen, ${next.min_distinct_correct} distinct correct of ${entry.pool_size} in pool, ${next.min_adjusted_accuracy_percent}% adjusted accuracy, ${next.min_mastered_topics} mastered topics`}>No rank yet · {next.name} needs {next.min_distinct_correct}/{entry.pool_size} correct</span> : null })()}
              </div>
              <div className="topics">
                {s.topics.map((t) => (
                  <motion.span key={t.topic} className={t.mastered ? 'topic-chip mastered' : 'topic-chip'}
                    initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
                    {t.topic} {t.mastered ? <Icon name="gold" label="Mastered" /> : `· ${Math.round((t.accuracy ?? 0) * 100)}%`}
                  </motion.span>
                ))}
              </div>
            </div>
          ))}
        </motion.div>
      )}

      {/* ---- Guest nudge ---- */}
      {!isAuthed && (
        <motion.div className="guest-nudge"
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
          <p className="gn-title">This is a guest session — progress is stored only on this device.</p>
          <p className="gn-sub">Sign up to keep your progress forever and join leaderboards.</p>
        </motion.div>
      )}

      {/* ---- Action buttons ---- */}
      <div className="row">
        <motion.button className="btn primary" onClick={() => nav('/play')} whileTap={{ scale: 0.96 }}>Play <Icon name="play" /></motion.button>
        <motion.button className="btn" onClick={() => nav('/leaderboard')} whileTap={{ scale: 0.96 }}>Leaderboard</motion.button>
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
