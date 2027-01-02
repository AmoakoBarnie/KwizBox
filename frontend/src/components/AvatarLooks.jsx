import { useEffect, useState } from 'react'
import { clearLooks, limit, preset, readLooks, samePreset, updateLooks } from '../avatarWardrobe.js'
import { styles, uniformFor } from '../avatarStyles.js'
import { UniformArt } from './AvatarArt.jsx'
import Campus from './Campus.jsx'

export const sceneNames = {
  classic: 'Campus', mono: 'Peaks', ocean: 'Reef',
  sunset: 'Sunset', royal: 'Palace', neon: 'City',
}

const label = (key, value) => styles[key].find(([id]) => id === value)[1]

function description({ look, scene }) {
  return [look.gender === 'female' ? 'Girl' : 'Boy', label('hair', look.hair),
    label('skin', look.skin), look.hat !== 'none' && label('hat', look.hat),
    look.accessory !== 'none' && label('accessory', look.accessory), sceneNames[scene]].filter(Boolean).join(' · ')
}

export default function AvatarLooks({ owner, selection, scene, busy, onTry }) {
  const [looks, setLooks] = useState([])
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState(null)
  const [unreadable, setUnreadable] = useState(false)
  const current = preset(selection, scene)
  const saved = current && looks.some(item => samePreset(item, current))

  useEffect(() => {
    function load() {
      setConfirm(null)
      setNotice('')
      try {
        setLooks(readLooks(owner))
        setUnreadable(false)
      } catch {
        setLooks([])
        setUnreadable(true)
      }
    }
    load()
    window.addEventListener('storage', load)
    return () => window.removeEventListener('storage', load)
  }, [owner])

  function update(item, remove = false) {
    setConfirm(null)
    try {
      const next = updateLooks(owner, item, remove)
      if (!next) {
        setLooks(readLooks(owner))
        setNotice('Six looks saved. Remove one to make space.')
        return
      }
      setLooks(next)
      setNotice(remove ? 'Look removed.' : 'Look saved on this device.')
    } catch {
      setNotice('Couldn’t change saved looks. Check browser storage and try again.')
    }
  }

  function resetStorage() {
    try {
      clearLooks(owner)
      setUnreadable(false)
      setConfirm(null)
      setNotice('Local looks cleared.')
    } catch {
      setNotice('Check browser storage and try again.')
    }
  }

  return (
    <div className="dress-looks">
      <p className="dress-hint">Keep up to {limit} looks here until you sign out. Previewing a look won’t buy or equip anything.</p>
      {unreadable ?
        <><p role="alert">Couldn’t read your looks. Check browser storage or clear this wardrobe.</p>
          <button type="button" onClick={() => confirm === 'clear' ? resetStorage() : setConfirm('clear')}>
            {confirm === 'clear' ? 'Confirm clear all local looks' : 'Clear local looks'}
          </button></> :
        <button type="button" disabled={busy || !current || saved} onClick={() => update(current)}>
          {saved ? 'Saved on this device' : 'Save on this device'} · {looks.length}/{limit}
        </button>}
      <p role="status" className="dress-hint">{notice}</p>
      {looks.map((item, index) => {
        const uniform = uniformFor(item.look.outfit)
        const name = uniform.name + ' look ' + (index + 1)
        return (
          <div className="dress-entry" key={JSON.stringify(item)}>
            <button type="button" disabled={busy} onClick={() => {
              setConfirm(null)
              setNotice('Previewing ' + name + '.')
              onTry(item)
            }}>
              <span className="dress-thumb"><Campus preview={item.scene} /><UniformArt item={uniform} /></span>
              <span><strong>{uniform.name}</strong><small>{description(item)}</small></span>
            </button>
            <button type="button" disabled={busy} aria-label={(confirm === item ? 'Confirm removal of ' : 'Remove ') + name}
              onClick={() => confirm === item ? update(item, true) : setConfirm(item)}>
              {confirm === item ? 'Remove?' : 'Remove'}
            </button>
          </div>
        )
      })}
    </div>
  )
}
