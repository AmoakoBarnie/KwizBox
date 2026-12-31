import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { coinsLabel } from '../rewards.js'
import TopicTrail from './TopicTrail.jsx'
import Campus from './Campus.jsx'
import Confetti from './Confetti.jsx'
import Mascot, { useStillMascots } from './Mascot.jsx'
import { ThemeMark, ThemeProgress, ThemeSeal, ThemeTrophy } from './ThemeArt.jsx'
import { Icon } from './Icon.jsx'
import { playSound } from '../sound.js'
import { uniformFor } from '../avatarStyles.js'
import './ThemeShop.css'

const scenes = {
  classic: ['Classic', 'Meet your classmates in the schoolyard.'],
  mono: ['Mono', 'Watch the mist drift over silver peaks.'],
  ocean: ['Ocean', 'Follow the fish through a coral reef.'],
  sunset: ['Sunset', 'Spot the birds above a golden shore.'],
  royal: ['Royal', 'Walk the red carpet under a golden moon.'],
  neon: ['Neon', 'Light up the city under an electric sky.'],
}

// These examples are local to the dialog. No quiz session, answers, points
// or rewards are created when a player tries a theme.
function SampleQuiz({ theme }) {
  const [choice, setChoice] = useState(null)
  return (
    <div className="sample-quiz" data-answers={theme}>
      <ThemeProgress theme={theme} value={3} total={5} />
      <strong>5 + 3 = ?</strong>
      <div className="options">
        {[6, 8].map((number, i) => (
          <button type="button" key={number} data-sound="none" onClick={() => {
            setChoice(number)
            playSound(number === 8 ? 'correct' : 'wrong')
          }}
            className={`option${choice === number ? number === 8 ? ' correct' : ' wrong' : ''}`}>
            <span className="opt-key">{i === 0 ? 'A' : 'B'}</span>{number}
          </button>
        ))}
      </div>
      <span aria-live="polite">{choice == null ? 'Try an answer' : choice === 8 ? 'Correct!' : 'Try again'}</span>
    </div>
  )
}

function SampleVictory({ theme }) {
  const still = useStillMascots()
  return (
    <div className="sample-win">
      {!still && <Confetti theme={theme} />}
      <ThemeTrophy theme={theme} />
      <ThemeSeal theme={theme}>Perfect score!</ThemeSeal>
    </div>
  )
}

function Coins({ count }) {
  return <span className="shop-coins"><Icon name="coin" /> {coinsLabel(count)}</span>
}

export default function ThemeShop({ shop, wallet, tryUniform, onWear, saving, error }) {
  const { user, refreshUser } = useAuth()
  const dialog = useRef(null)
  const [view, setView] = useState(tryUniform ? 'Outfit' : 'Scene')
  const [selection, setSelection] = useState(tryUniform || null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const { catalog, equippedTheme } = shop
  const index = catalog.findIndex(t => t.id === selection)
  const theme = catalog[index]
  const open = Boolean(theme)
  const equipped = theme?.id === equippedTheme
  const [name, description] = scenes[selection] || []
  const shortfall = theme && !theme.owned && wallet != null ? theme.price - wallet : 0

  useEffect(() => {
    if (open) dialog.current.showModal()
  }, [open])

  function preview(id) {
    setMessage('')
    setSelection(id)
  }

  function step(delta) {
    if (!busy) preview(catalog[(index + delta + catalog.length) % catalog.length].id)
  }

  async function updateTheme() {
    if (busy || !theme) return
    setBusy(true)
    setMessage('')
    let result = ''
    try {
      if (!needsRefresh) {
        if (equipped || shortfall > 0 || (!theme.owned && wallet == null)) return
        if (theme.owned) {
          await api.equipTheme({ theme_id: theme.id })
          result = `${name} equipped!`
          playSound('equip')
        } else {
          const key = window.crypto?.randomUUID?.() || `buy-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
          const res = await api.purchaseTheme({ theme_id: theme.id, idempotency_key: key })
          result = res?.status === 'already_owned' ? `${name} is already yours.` : `${name} unlocked! Equip it to play.`
          playSound(res?.status === 'already_owned' ? 'confirm' : 'purchase')
        }
      }
      // Only a fresh account response may replace the balance, ownership or
      // active scene. If that read fails, retry the read without a second POST.
      try {
        await refreshUser()
        setNeedsRefresh(false)
        setMessage(result)
      } catch {
        setNeedsRefresh(true)
        playSound('error')
      }
    } catch (err) {
      playSound('error')
      setMessage(err.status === 409 && !theme.owned
        ? 'Not enough KwizCoins. Finish missions to earn more.'
        : `Could not ${theme.owned ? 'equip' : 'buy'} ${name}. Please try again.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="theme-shop" className="subjects theme-shop" aria-labelledby="shop-heading">
      <div className="shop-header">
        <h2 className="section-title" id="shop-heading"><Icon name="shop" /> Theme Shop</h2>
        <span className="section-hint">{catalog.filter(item => item.owned).length} of {catalog.length} owned</span>
      </div>
      <p className="shop-hint">Preview a theme and its matching uniform for free.</p>
      <div className="shop-grid">
        {catalog.map(item => {
          const active = item.id === equippedTheme
          const label = scenes[item.id][0]
          const status = active ? 'Equipped' : item.owned ? 'Owned' : coinsLabel(item.price)
          return (
            <button type="button" className="theme-card" key={item.id} data-palette={item.id}
              data-sound="open"
              aria-current={active ? 'true' : undefined} aria-haspopup="dialog"
              aria-label={`Preview ${label}, ${status}`} disabled={busy}
              onClick={() => { setView('Scene'); preview(item.id) }}>
              <span className="shop-landscape"><Campus preview={item.id} /></span>
              <strong><ThemeMark theme={item.id} /> {label}</strong>
              <span className="theme-status">
                {active ? <Icon name="check" /> : !item.owned && <Icon name="coin" />}
                {item.owned || active ? status : item.price}
              </span>
            </button>
          )
        })}
      </div>
      <p className="shop-note">Themes change the look of the game. Your scores stay the same.</p>

      {theme && (
        <dialog ref={dialog} className="theme-dialog" data-palette={theme.id}
          aria-labelledby="preview-heading" aria-describedby="preview-description"
          onClose={() => setSelection(null)}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') step(-1)
            if (e.key === 'ArrowRight') step(1)
          }}>
          <div className="shop-header">
            <strong>Theme preview</strong>
            <button className="preview-control" aria-label="Close preview" data-sound="close"
              onClick={() => dialog.current.close()}><Icon name="close" /></button>
          </div>
          <div className="sample-tabs" role="group" aria-label="Preview type">
            {['Scene', 'Trail', 'Quiz', 'Victory', 'Outfit'].map(tab => (
              <button type="button" key={tab} data-sound={tab === 'Victory' ? 'complete' : 'select'}
                aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}</button>
            ))}
          </div>
          <div className="sample-stage" key={theme.id}>
            {view === 'Outfit' && <div className="shop-outfit">
              <Campus preview={theme.id} />
              <Mascot size={190} fill={0.80} classLevel={user?.class_level} avatar={{ ...user?.avatar, outfit: theme.id }} />
            </div>}
            {view === 'Scene' && <div className="shop-landscape"><Campus preview={theme.id} /></div>}
            {view === 'Trail' && <TopicTrail theme={theme.id} total={5} completed={2} selected={2} />}
            {view === 'Quiz' && <SampleQuiz theme={theme.id} />}
            {view === 'Victory' && <SampleVictory theme={theme.id} />}
          </div>
          <div className="preview-controls">
            <button className="preview-control" aria-label="Previous theme"
              disabled={busy || catalog.length < 2} onClick={() => step(-1)}>‹</button>
            <div aria-live="polite" aria-atomic="true">
              <h3 id="preview-heading">{name}</h3>
              <span>{index + 1} of {catalog.length}</span>
            </div>
            <button className="preview-control" aria-label="Next theme"
              disabled={busy || catalog.length < 2} onClick={() => step(1)}>›</button>
          </div>
          <p id="preview-description">{view === 'Outfit'
            ? uniformFor(theme.id).name + ' uniform · ' + (theme.owned ? 'In your wardrobe' : 'Included with this theme')
            : view === 'Trail' ? 'Sample journey · 2 of 5 topics mastered' : description}</p>
          <div className="preview-wallet">
            {wallet != null && <>You have <Coins count={wallet} /></>}
            {wallet == null && 'Balance unavailable'}
          </div>
          {view === 'Outfit' && theme.owned && onWear && !needsRefresh &&
            <button type="button" className="theme-action wear-outfit" disabled={saving || busy}
              onClick={() => onWear(theme.id)}>
              {saving ? 'Saving…' : 'Wear ' + uniformFor(theme.id).name}
            </button>}
          {view === 'Outfit' && error && <p role="alert">{error}</p>}
          <button className="theme-action" type="button" onClick={updateTheme}
            disabled={busy || saving || (!needsRefresh && (equipped || shortfall > 0 || (!theme.owned && wallet == null)))}>
            {busy ? 'Saving…' : needsRefresh ? 'Refresh shop' : equipped ? <><Icon name="check" /> Equipped</>
              : theme.owned ? `Equip ${name}` : <>Buy for <Coins count={theme.price} /></>}
          </button>
          <div role="status" className="shop-message">
            {needsRefresh ? 'Refresh to see your latest balance and themes.' : message ||
              (shortfall > 0 && `Earn ${coinsLabel(shortfall)} more to unlock ${name}.`)}
          </div>
        </dialog>
      )}
    </section>
  )
}
