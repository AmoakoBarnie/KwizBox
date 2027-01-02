import { useEffect, useRef, useState } from 'react'
import { DressIcon, ItemArt, UniformArt } from './AvatarArt.jsx'
import { canWear, defaultLook, styles, uniformFor, uniforms } from '../avatarStyles.js'
import { ThemePreview } from './ThemeShop.jsx'
import AvatarLooks, { sceneNames } from './AvatarLooks.jsx'
import Campus from './Campus.jsx'
import { useStillMascots } from './Mascot.jsx'
import OutfitStage from './OutfitStage.jsx'
import './AvatarStudio.css'

const tabs = { outfit: 'Uniform', hair: 'Hair', hat: 'Hats', accessory: 'Extras', skin: 'Skin',
  scene: 'Scene', pose: 'Pose', looks: 'My looks' }
const sameLook = (a, b) => Object.keys(defaultLook).every(key => a[key] === b[key])
const random = list => list[Math.floor(Math.random() * list.length)]
const emptyHistory = { past: [], future: [] }
const remember = (list, look) => [...list.slice(-19), look]

function record({ past, future }, look, action) {
  if (action === 'undo') return { past: past.slice(0, -1), future: remember(future, look) }
  if (action === 'redo') return { past: remember(past, look), future: future.slice(0, -1) }
  return { past: remember(past, look), future: [] }
}

export default function AvatarStudio({ owner, avatar, classLevel, shop, wallet, onChange, onClearError, busy, error }) {
  const tryButton = useRef(null)
  const restoreFocus = useRef(false)
  const [panel, setPanel] = useState('outfit')
  const [history, setHistory] = useState(emptyHistory)
  const [trial, setTrial] = useState(null)
  const [preview, setPreview] = useState(null)
  const [backdrop, setBackdrop] = useState(null)
  const [pose, setPose] = useState('idle')
  const [paused, setPaused] = useState(false)
  const [camera, setCamera] = useState(0)
  const still = useStillMascots()
  const look = { ...defaultLook, ...avatar }
  const selection = trial?.look || look
  const { past, future } = trial || history
  const current = uniformFor(selection.outfit)
  const entry = shop?.catalog.find(t => t.id === current.id)
  const locked = item => item.id !== look.outfit && !canWear(item, shop)
  const override = trial ? trial.scene : backdrop
  const scene = override || (locked(current) && entry ? current.id : shop?.equippedTheme) || 'classic'
  const changed = !sameLook(selection, look)
  const items = panel === 'outfit'
    ? uniforms.filter(item => !item.theme || shop?.catalog.some(t => t.id === item.id) || item.id === look.outfit)
      .map(item => [item.id, item.name, item])
    : styles[panel]

  // Save removes its own button, including when the shop is open.
  useEffect(() => {
    if (!trial && restoreFocus.current) {
      tryButton.current?.focus()
      restoreFocus.current = false
    }
  }, [trial])

  // A rejected save must leave both the previous history and any trial intact.
  async function save(next, action, nextScene = override) {
    if (busy || locked(uniformFor(next.outfit))) return
    if (await onChange(next)) {
      restoreFocus.current = !!trial
      setHistory(record(history, { look, scene: backdrop }, action))
      setBackdrop(nextScene)
      setTrial(null)
      setPreview(null)
    }
  }

  // Scene overrides live only in the studio. Trial history keeps them
  // alongside the six account fields, never inside the API payload.
  function previewLook(next, action) {
    if (busy) return
    onClearError()
    const previous = { look: selection, scene: override }
    setTrial({ ...next, ...record(trial || emptyHistory, previous, action) })
  }

  function showPreset(item) {
    setCamera(value => value + 1)
    setPose('idle')
    previewLook(item)
  }

  function chooseScene(id, action) {
    if (trial) return previewLook({ look: selection, scene: id }, action)
    setHistory(record(history, { look, scene: backdrop }, action))
    setBackdrop(id)
  }

  function change(patch, action) {
    if (busy || !patch) return
    if (action) {
      if (trial || locked(uniformFor(patch.look.outfit))) return previewLook(patch, trial ? action : undefined)
      if (sameLook(patch.look, look)) return chooseScene(patch.scene, action)
      return save(patch.look, action, patch.scene)
    }
    const next = { ...selection, ...patch }
    if (trial || locked(uniformFor(next.outfit))) {
      previewLook({ look: next, scene: override })
    } else {
      // Preserve omitted legacy fields when applying a single edit.
      save({ ...avatar, ...patch }, action)
    }
  }

  function mix() {
    const patch = { outfit: random(uniforms.filter(item => canWear(item, shop))).id }
    for (const [key, list] of Object.entries(styles)) patch[key] = random(list)[0]
    change(patch)
  }

  return (
    <>
      <section className="dress" aria-label="Avatar studio">
        <header className="dress-bar">
          <h2>My Avatar</h2>
          <button className="dress-reset" type="button" disabled={busy}
            onClick={() => showPreset({ look: { ...defaultLook, gender: selection.gender }, scene: 'classic' })}>
            Reset
          </button>
          <span role="status" className="dress-save">
            {busy ? 'Saving…' : error ? 'Couldn’t save' : trial || panel === 'scene' || panel === 'pose' ? 'Preview only' : <><DressIcon name="check" /> Auto-saved</>}
          </span>
        </header>
        <div className="dress-layout" data-fitting={!!trial}>
          <div className="dress-stage">
            <OutfitStage key={camera} avatar={selection} classLevel={classLevel}
              pose={pose} paused={paused} theme={scene}>
              <div role="group" aria-label="Choose your 3D mascot" className="dress-people">
                {['male', 'female'].map(g => (
                  <button key={g} type="button" disabled={busy} aria-pressed={selection.gender === g}
                    onClick={() => { if (selection.gender !== g) change({ gender: g }) }}>
                    {g === 'male' ? 'Boy' : 'Girl'}
                  </button>
                ))}
              </div>
            </OutfitStage>
            <div className="dress-actions">
              <button type="button" disabled={busy} onClick={mix}><DressIcon name="shuffle" /> Shuffle</button>
              <button type="button" disabled={busy || !past.length} aria-label="Undo" title="Undo"
                onClick={() => change(past.at(-1), 'undo')}><DressIcon name="back" /></button>
              <button type="button" disabled={busy || !future.length} aria-label="Redo" title="Redo"
                onClick={() => change(future.at(-1), 'redo')}><DressIcon name="back" /></button>
              <button ref={tryButton} type="button" className="dress-try" disabled={busy} aria-pressed={!!trial} onClick={() => {
                onClearError()
                setTrial(trial ? null : { look, scene: backdrop, ...emptyHistory })
              }}>{trial ? 'Cancel' : 'Try a look'}</button>
            </div>
            {trial && (locked(current) && entry ?
              <button className="dress-buy" type="button" disabled={busy} aria-haspopup="dialog"
                onClick={() => setPreview({ id: current.id, view: 'Outfit' })}>
                <DressIcon name="bag" /> View in Shop · {entry.price} KwizCoins
              </button> :
              <button className="dress-buy" type="button" disabled={busy || !changed || locked(current)}
                onClick={() => save(selection)}><DressIcon name="check" /> Save look</button>)}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="dress-closet">
            <div className="dress-tabs" role="group" aria-label="Customise avatar">
              {Object.entries(tabs).map(([key, label]) => (
                <button type="button" key={key} aria-pressed={panel === key} onClick={() => setPanel(key)}>
                  {label}
                </button>
              ))}
            </div>
            {panel === 'looks' && <AvatarLooks owner={owner} selection={selection} scene={scene}
              busy={busy} onTry={showPreset} />}
            {panel === 'scene' && <>
              <div className="dress-options" role="group" aria-label="Stage background">
                {Object.entries(sceneNames).map(([id, label]) => (
                  <button key={id} type="button" className="dress-item" disabled={busy} aria-pressed={scene === id}
                    onClick={() => { if (id !== scene) chooseScene(id) }}>
                    <span className="dress-thumb"><Campus preview={id} /></span>
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
              <p className="dress-hint">Preview any background here. Save it on this device in My looks. Your equipped theme stays the same.</p>
            </>}
            {panel === 'pose' && <>
              <div className="dress-poses" role="group" aria-label="Preview a pose">
                {['Idle', 'Walk', 'Nod', 'Jump'].map(name => (
                  <button key={name} type="button" aria-pressed={pose === name.toLowerCase()}
                    onClick={() => setPose(name.toLowerCase())}>{name}</button>
                ))}
              </div>
              {still ? <p className="dress-hint">Reduced motion is on. Each pose shows one frame.</p> :
                <button type="button" className="dress-motion" onClick={() => setPaused(!paused)}>
                  {paused ? 'Play animation' : 'Pause animation'}
                </button>}
            </>}
            {items && <div className="dress-options" data-panel={panel} role="group" aria-label={tabs[panel]}>
              {items.map(([id, label, data]) => {
                const paid = panel === 'outfit' && locked(data)
                const selected = selection[panel] === id
                return (
                  <button key={panel + id} type="button" className="dress-item" disabled={busy}
                    title={label} aria-pressed={selected} aria-label={label + (paid ? ', try on' : '')}
                    onClick={() => { if (!selected) change({ [panel]: id }) }}>
                    {panel === 'outfit' ? <UniformArt item={data} /> : <ItemArt id={id} tone={data} kind={panel} />}
                    <strong>{label}</strong>
                    {(paid || selected) && <span className={paid ? 'dress-locked' : 'dress-picked'}>
                      <DressIcon name={paid ? 'lock' : 'check'} /></span>}
                  </button>
                )
              })}
            </div>}
            <p className="dress-hint">
              {locked(current) ? `${current.name} comes with the ${current.theme} theme. Choose an unlocked uniform to save for free.`
                : trial ? (changed ? 'Save look updates your avatar. Cancel goes back to your current look.' : 'Try a change to save a new avatar. Use My looks to keep a background.')
                : items ? 'Clothing and appearance save as you go. Choose Try a look to experiment first.' : null}
            </p>
          </div>
        </div>
      </section>
      {shop && <ThemePreview shop={shop} wallet={wallet} selection={preview} onSelect={setPreview}
        fitting={selection} saving={busy} error={error} onWear={outfit => save({ ...selection, outfit })} />}
    </>
  )
}
