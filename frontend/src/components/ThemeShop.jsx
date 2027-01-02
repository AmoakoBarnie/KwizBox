import { useEffect, useRef, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { coinsLabel } from '../rewards.js'
import TopicTrail from './TopicTrail.jsx'
import Campus from './Campus.jsx'
import Confetti from './Confetti.jsx'
import { useStillMascots } from './Mascot.jsx'
import { ThemeMark, ThemeProgress, ThemeSeal, ThemeTrophy } from './ThemeArt.jsx'
import { Icon } from './Icon.jsx'
import { playSound } from '../sound.js'
import { defaultLook, uniformFor } from '../avatarStyles.js'
import { useDevicePreferences } from './DevicePreferences.jsx'
import { UniformArt } from './AvatarArt.jsx'
import OutfitStage from './OutfitStage.jsx'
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

export default function ThemeShop({ shop, wallet, onWear, saving, error }) {
  const [selection, setSelection] = useState(null)
  const { catalog, equippedTheme } = shop
  return (
    <section id="theme-shop" className="subjects theme-shop" aria-labelledby="shop-heading">
      <div className="shop-header">
        <h2 className="section-title" id="shop-heading"><Icon name="shop" /> Theme Shop</h2>
        <span className="section-hint">{catalog.filter(item => item.owned).length} of {catalog.length} owned</span>
      </div>
      <p className="shop-hint">Tap a scene to explore it or a shirt to try it on for free.</p>
      <div className="shop-grid">
        {catalog.map(item => {
          const active = item.id === equippedTheme
          const label = scenes[item.id][0]
          const uniform = uniformFor(item.id)
          const status = active ? 'Equipped' : item.owned ? 'Owned' : coinsLabel(item.price)
          return (
            <div key={item.id} className="theme-tile" data-palette={item.id}>
              <button type="button" className="theme-card" data-palette={item.id} data-sound="open"
                aria-current={active ? 'true' : undefined} aria-haspopup="dialog"
                aria-label={`Preview ${label}, ${status}`}
                onClick={() => setSelection({ id: item.id, view: 'Scene' })}>
                <span className="shop-landscape"><Campus preview={item.id} /></span>
                <span className="theme-status">
                  <Icon name={active ? 'check' : item.owned ? 'shop' : 'coin'} />
                  {item.owned || active ? status : item.price}
                </span>
                <strong><ThemeMark theme={item.id} /> {label}</strong>
                <span className="theme-uniform">{uniform.name}</span>
              </button>
              <button type="button" className="theme-shirt" aria-label={`Try ${uniform.name} uniform`}
                title={`Try ${uniform.name} uniform`} data-sound="open" aria-haspopup="dialog"
                onClick={() => setSelection({ id: item.id, view: 'Outfit' })}>
                <UniformArt item={uniform} />
              </button>
            </div>
          )
        })}
      </div>
      <p className="shop-note">You can wear a uniform and keep your current theme.</p>
      <ThemePreview shop={shop} wallet={wallet} selection={selection} onSelect={setSelection}
        onWear={onWear} saving={saving} error={error} />
    </section>
  )
}

// The wardrobe opens this same dialog in place, so trying or buying a
// uniform cannot erase a hairstyle, hat or other unsaved choices.
export function ThemePreview({ shop, wallet, selection, onSelect, onWear, saving, error, fitting }) {
  const { user, refreshUser } = useAuth()
  const { dark } = useDevicePreferences()
  const dialog = useRef(null)
  const [mode, setMode] = useState(null)
  const light = mode ? mode === 'light' : !dark
  const { id, view } = selection || {}
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const { catalog, equippedTheme } = shop
  const index = catalog.findIndex(t => t.id === id)
  const theme = catalog[index]
  const open = Boolean(theme)
  const includesChanges = fitting && ['gender', 'hair', 'hat', 'accessory', 'skin'].some(
    key => fitting[key] !== (user?.avatar?.[key] ?? defaultLook[key]))
  const equipped = theme?.id === equippedTheme
  const [name, description] = scenes[id] || []
  const shortfall = theme && !theme.owned && wallet != null ? theme.price - wallet : 0

  useEffect(() => {
    if (open) {
      dialog.current.showModal()
    } else {
      // Wear can finish the trial and unmount the dialog without a close event.
      setMode(null)
      setMessage('')
    }
  }, [open])

  function step(delta) {
    if (busy || saving) return
    const next = catalog[(index + delta + catalog.length) % catalog.length]
    setMessage('')
    onSelect({ id: next.id, view })
  }

  async function updateTheme() {
    if (busy || saving || !theme) return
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

  if (!theme) return null
  return (
    <dialog ref={dialog} className="theme-dialog" data-palette={theme.id}
      data-preview-mode={light ? 'light' : 'dark'}
      aria-labelledby="preview-heading" aria-describedby="preview-description"
      onClose={() => onSelect(null)}
      onCancel={event => { if (busy || saving) event.preventDefault() }}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft') step(-1)
        if (e.key === 'ArrowRight') step(1)
      }}>
      <div className="shop-header">
        <strong>Theme preview</strong>
        <button type="button" className="preview-control preview-mode"
          aria-label={light ? 'Preview dark mode' : 'Preview light mode'}
          onClick={() => setMode(light ? 'dark' : 'light')}>
          <Icon name={light ? 'moon' : 'sun'} />{light ? 'Dark' : 'Light'}
        </button>
        <button className="preview-control" disabled={busy || saving} aria-label="Close preview" data-sound="close"
          onClick={() => dialog.current.close()}><Icon name="close" /></button>
      </div>
      <div className="sample-tabs" role="group" aria-label="Preview type">
        {['Scene', 'Outfit', 'Trail', 'Quiz', 'Victory'].map(tab => (
          <button type="button" key={tab} data-sound={tab === 'Victory' ? 'complete' : 'select'}
            aria-pressed={view === tab} onClick={() => onSelect({ id, view: tab })}>{tab}</button>
        ))}
      </div>
      <div className="sample-stage" key={theme.id}>
        {view === 'Outfit' && <div className="shop-outfit">
          <OutfitStage theme={theme.id} classLevel={user?.class_level}
            avatar={{ ...(fitting || user?.avatar), outfit: theme.id }} />
        </div>}
        {view === 'Scene' && <div className="shop-landscape"><Campus preview={theme.id} /></div>}
        {view === 'Trail' && <TopicTrail theme={theme.id} total={5} completed={2} selected={2} />}
        {view === 'Quiz' && <SampleQuiz theme={theme.id} />}
        {view === 'Victory' && <SampleVictory theme={theme.id} />}
      </div>
      <div className="preview-controls">
        <button className="preview-control" aria-label="Previous theme"
          disabled={busy || saving || catalog.length < 2} onClick={() => step(-1)}>‹</button>
        <div aria-live="polite" aria-atomic="true">
          <h3 id="preview-heading"><ThemeMark theme={id} /> {name}</h3>
          <span>{index + 1} of {catalog.length}</span>
        </div>
        <button className="preview-control" aria-label="Next theme"
          disabled={busy || saving || catalog.length < 2} onClick={() => step(1)}>›</button>
      </div>
      <p id="preview-description">{view === 'Outfit'
        ? uniformFor(theme.id).name + ' uniform · ' + (theme.owned ? 'In your wardrobe' : 'Included with this theme')
        : view === 'Trail' ? 'Sample journey · 2 of 5 topics mastered'
        : view === 'Quiz' ? 'Try a practice question. Your score stays the same.'
        : view === 'Victory' ? 'See how a perfect round ends.' : description}</p>
      <div className="preview-wallet">
        {wallet != null && <>You have <Coins count={wallet} /></>}
        {wallet == null && 'Balance unavailable'}
      </div>
      {view === 'Outfit' && theme.owned && onWear && !needsRefresh &&
        <button type="button" className="theme-action wear-outfit" disabled={saving || busy}
          onClick={() => onWear(theme.id)}>
          {saving ? 'Saving…' : (includesChanges ? 'Save look with ' : 'Wear ') + uniformFor(theme.id).name}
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
  )
}
