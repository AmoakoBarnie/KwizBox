import { useState } from 'react'
import Mascot from './Mascot.jsx'
import { DressIcon, ItemArt, UniformArt } from './AvatarArt.jsx'
import { canWear, defaultLook, styles, uniformFor, uniforms } from '../avatarStyles.js'
import './AvatarStudio.css'

const tabs = { outfit: 'Uniform', hair: 'Hair', hat: 'Hats', accessory: 'Extras', skin: 'Skin' }
const random = list => list[Math.floor(Math.random() * list.length)]

export default function AvatarStudio({ avatar, classLevel, shop, onChange, onShop, busy, error, saved = true }) {
  const [panel, setPanel] = useState('outfit')
  const [turn, setTurn] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [trial, setTrial] = useState(null)
  const [undo, setUndo] = useState(null)
  const look = { ...defaultLook, ...avatar }
  const tryOn = trial && uniformFor(trial)
  const selection = tryOn ? { ...look, outfit: tryOn.id } : look
  const current = uniformFor(selection.outfit)
  const entry = shop?.catalog.find(t => t.id === current.id)
  const available = uniforms.filter(item => canWear(item, shop))
  const items = panel === 'outfit'
    ? uniforms.filter(item => !item.theme || shop?.catalog.some(t => t.id === item.id) || item.id === look.outfit)
      .map(item => [item.id, item.name, item])
    : styles[panel]
  function change(patch) {
    if (busy) return
    setUndo(look)
    setTrial(null)
    onChange({ ...avatar, ...patch })
  }
  function select(id, item) {
    if (panel === 'outfit' && !canWear(item, shop) && id !== look.outfit) {
      setTrial(id)
      return
    }
    if (id === look[panel]) setTrial(null)
    else change({ [panel]: id })
  }
  function mix() {
    const patch = { outfit: random(available).id }
    for (const [key, list] of Object.entries(styles)) patch[key] = random(list)[0]
    change(patch)
  }
  return (
    <section className="dress" aria-label="Avatar studio">
      <header className="dress-bar">
        <h2>My Avatar</h2>
        <span role="status" className="dress-save">
          {busy ? 'Saving…' : trial ? 'Preview only' : error ? 'Couldn’t save' : <><DressIcon name="check" /> {saved ? 'Auto-saved' : 'Demo only'}</>}
        </span>
      </header>
      <div className="dress-layout">
        <div className="dress-stage" style={{ '--cloth': current.fabric, '--shirt': current.shirt }}>
          <div className="dress-stage-top">
            <div role="group" aria-label="Choose your 3D mascot" className="dress-people">
              {['male','female'].map(g => <button key={g} type="button" disabled={busy}
                aria-pressed={look.gender === g} onClick={() => change({ gender: g })}>{g === 'male' ? 'Boy' : 'Girl'}</button>)}
            </div>
            <button type="button" className="dress-round" aria-label={zoom ? 'Show full outfit' : 'Zoom in'}
              onClick={() => setZoom(!zoom)}><DressIcon name={zoom ? 'full' : 'zoom'} /></button>
          </div>
          <div className="dress-scene" data-zoom={zoom}>
            <svg aria-hidden="true" className="dress-sky" viewBox="0 0 350 320" preserveAspectRatio="none">
              <path d="M0 111Q0 35 72 0H0ZM350 180Q325 244 238 250L350 320Z" fill="#ffffff21"/>
              <g fill="white"><path d="m63 101 4 14 12 4-12 3-4 14-4-14-12-3 12-4Z"/>
                <path d="m279 43 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/>
                <circle cx="242" cy="94" r="3"/><circle cx="93" cy="82" r="3.5"/><circle cx="82" cy="207" r="3"/>
                <path d="m267 189 3 11 11 3-11 3-3 11-3-11-11-3 11-3Z"/></g>
            </svg>
            <div className="dress-plinth" />
            <div className="dress-model">
              <Mascot avatar={selection} classLevel={classLevel} size={372} fill={0.805} turn={turn * Math.PI / 6} />
            </div>
            {[-1,1].map(dir => <button type="button" key={dir} className="dress-round dress-spin"
              aria-label={dir > 0 ? 'Turn right' : 'Turn left'} onClick={() => setTurn(t => (t + dir) % 12)}>
              <DressIcon name={dir > 0 ? 'right' : 'left'} /></button>)}
          </div>
          <div className="dress-actions">
            <button type="button" onClick={mix} disabled={busy}><DressIcon name="shuffle" /> Shuffle</button>
            <button type="button" disabled={busy || (!undo && !trial)} onClick={() => trial ? setTrial(null) : change(undo)}>
              <DressIcon name="back" /> {trial ? 'Cancel' : 'Undo'}
            </button>
          </div>
        </div>
        <div className="dress-closet">
          <div className="dress-tabs" role="group" aria-label="Customise avatar">
            {Object.entries(tabs).map(([key, label]) => <button type="button" key={key}
              aria-pressed={panel === key} onClick={() => { setPanel(key); setTrial(null) }}>{label}</button>)}
          </div>
          <div className="dress-options" role="group" aria-label={tabs[panel]}>
            {items.map(([id, label, data]) => {
              const locked = panel === 'outfit' && !canWear(data, shop) && id !== look.outfit
              const selected = selection[panel] === id
              return <button key={panel + id} type="button" className="dress-item" disabled={busy}
                title={label} aria-pressed={selected} aria-label={label + (locked ? ', try on' : '')}
                onClick={() => select(id, data)}>
                {panel === 'outfit' ? <UniformArt item={data} /> : <ItemArt id={id} tone={data} kind={panel} />}
                <strong>{label}</strong>
                {(locked || selected) && <span className={locked ? 'dress-locked' : 'dress-picked'}>
                  <DressIcon name={locked ? 'lock' : 'check'} /></span>}
              </button>
            })}
          </div>
          <div className="dress-foot">
            {error && <p role="alert">{error}</p>}
            {tryOn && entry && !entry.owned ? <>
              <p>{current.name} comes with the {current.theme} theme.</p>
              <button className="dress-buy" type="button" onClick={() => onShop(trial)}>
                <DressIcon name="bag" /> View in Shop · {entry.price} KwizCoins
              </button>
            </> : tryOn && entry?.owned ?
              <button className="dress-buy" type="button" onClick={() => change({ outfit: trial })}>Wear {current.name}</button> :
              panel === 'outfit' && shop ? <p>Each theme includes a uniform. Tap a locked one to try it on.</p> :
              <p>{panel === 'outfit' ? 'Sign in to unlock more uniforms in the Theme Shop.' :
                'Use the arrows to turn your avatar and see the details.'}</p>}
          </div>
        </div>
      </div>
    </section>
  )
}
