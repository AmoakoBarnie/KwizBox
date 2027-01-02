// Share the same camera, outfit and turn controls in the wardrobe and shop.
import { useRef, useState } from 'react'
import Campus from './Campus.jsx'
import Mascot from './Mascot.jsx'
import { DressIcon } from './AvatarArt.jsx'
import './OutfitStage.css'

export default function OutfitStage({ avatar, classLevel, theme, children, pose, paused }) {
  const [turn, setTurn] = useState(0)
  const [zoom, setZoom] = useState(false)
  const drag = useRef(null)

  function startTurn(event) {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, start: turn }
  }

  function rotate(event) {
    const origin = drag.current
    if (event.pointerId !== origin?.id) return
    // Snap to the same 30-degree steps as the buttons. Vertical drags
    // are left to the browser so the wardrobe still scrolls on a phone.
    const steps = Math.round((event.clientX - origin.x) / 26)
    setTurn((origin.start + steps) % 12)
  }

  return (
    <div className="outfit-stage" data-zoom={zoom} onPointerDown={startTurn}
      onPointerMove={rotate} onLostPointerCapture={() => { drag.current = null }}>
      <Campus preview={theme} />
      <div className="dress-plinth" />
      <div className="dress-model">
        <Mascot avatar={avatar} classLevel={classLevel} size={372} fill={pose === 'jump' ? 0.755 : 0.805}
          state={pose} paused={paused} turn={turn * Math.PI / 6} />
      </div>
      {children}
      <button type="button" className="dress-round dress-zoom" aria-label={zoom ? 'Show full outfit' : 'Zoom in'}
        onClick={() => setZoom(!zoom)}><DressIcon name={zoom ? 'full' : 'zoom'} /></button>
      {[-1, 1].map(dir => (
        <button type="button" key={dir} className="dress-round dress-spin"
          aria-label={dir > 0 ? 'Turn right' : 'Turn left'} onClick={() => setTurn(t => (t + dir) % 12)}>
          <DressIcon name={dir > 0 ? 'right' : 'left'} />
        </button>
      ))}
    </div>
  )
}
