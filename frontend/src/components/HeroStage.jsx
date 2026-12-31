import { useState, useRef, useLayoutEffect, useMemo } from 'react'
import WalkingMascot from './WalkingMascot.jsx'
import { createHeroMotion } from '../heroMotion.js'
import { useStillMascots } from './Mascot.jsx'
import Campus from './Campus.jsx'
import Wordmark from './Wordmark.jsx'
import './HeroStage.css'

export default function HeroStage({ classLevel, avatar }) {
  const clock = useRef({ time: 0.35 })
  const still = useStillMascots()
  const track = useRef(null)
  const [size, setSize] = useState(200)
  const interaction = useMemo(() => still ? null : createHeroMotion(), [still, classLevel])

  // Size the actual rig to the track, keeping its footprints and tap targets
  // in the same coordinate system as the camera, even on a rotated phone.
  useLayoutEffect(() => {
    const node = track.current
    function resize() { setSize(node.clientHeight) }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  function follow(event) {
    if (!interaction || !event.isPrimary) return
    const box = track.current.getBoundingClientRect()
    const until = event.pointerType === 'touch' ? performance.now() + 850 : Infinity
    interaction.point(event.clientX - box.left, event.clientY - box.top, until)
  }

  return (
    <div className="hero-stage" onPointerMove={follow} onPointerDown={follow}
      onPointerLeave={e => { if (e.pointerType !== 'touch') interaction?.clear() }}
      onPointerCancel={() => interaction?.clear()} onBlur={() => interaction?.clear()}>
      <Campus />
      <Wordmark />
      <div ref={track} className="mascot-track" data-sound="mascot">
        <WalkingMascot lane={-1} clock={clock} interaction={interaction} size={size} fill={0.88}
          gender="male" classLevel={classLevel} avatar={avatar?.gender === 'male' ? avatar : undefined} />
        <WalkingMascot lane={1} clock={clock} interaction={interaction} size={size} fill={0.88}
          gender="female" classLevel={classLevel} avatar={avatar?.gender === 'female' ? avatar : undefined} />
      </div>
    </div>
  )
}
