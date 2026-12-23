import { useLayoutEffect, useMemo, useRef } from 'react'
import Mascot, { useStillMascots } from './Mascot.jsx'
import { advance, makeTrack } from '../walkMotion.js'

export default function WalkingMascot({
  gender = 'male', type = 'youth', size = 64, speed = 1, y = 0,
  walking = true, onPass, avatar, classLevel, lane = 0, clock, fill = 0.82, reaction, interaction,
}) {
  const still = useStillMascots() || !walking
  const element = useRef(null)
  const shadows = useRef([])
  const localClock = useRef({ time: 0 })
  const route = useRef(null)
  const lastLetter = useRef(-1)
  const timer = clock || localClock
  const walk = useMemo(() => ({
    interactive: Boolean(interaction),
    frame(now) {
      const track = route.current
      if (!track || !element.current) return
      const time = advance(timer.current, now, speed, lane)
      const body = track.at(time)
      const x = track.center + body.x * track.scale
      element.current.style.transform = `translate3d(${x - size / 2}px, 0, 0)`
      const letter = Math.floor(x / track.width * 7)
      if (onPass && letter !== lastLetter.current) {
        lastLetter.current = letter
        onPass(letter)
      }
      const attention = interaction?.sample(lane, time, now, x, 0.18 * size, track.steps)
      return { time, body, track, attention, lead: lane === 1 ? -1 : 1, greeting: lane !== 0, reaction }
    },
    contact(index, x, lift, length) {
      const shadow = shadows.current[index]
      if (!shadow) return
      const scale = route.current.scale
      shadow.style.transform = `translate3d(${x * scale}px,0,0) scaleX(${length})`
      shadow.style.opacity = String(0.52 - 2 * lift)
    },
  }), [timer, speed, size, lane, onPass, reaction, interaction])

  useLayoutEffect(() => {
    const node = element.current
    const parent = node.parentElement
    function resize() {
      const track = makeTrack(parent.clientWidth, size, fill, lane)
      route.current = track
      const x = still ? track.center : track.center + track.at(timer.current.time).x * track.scale
      node.style.transform = `translate3d(${x - size / 2}px, 0, 0)`
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [timer, size, fill, lane, still])

  return (
    <div ref={element} className="mascot-walker"
      style={{ width: size, height: size, bottom: y, '--ground': `${(1 - fill) * 50}%` }}>
      {!still && [0, 1].map(i => <span key={i} aria-hidden="true" className="sole-shadow"
        ref={node => { shadows.current[i] = node }} />)}
      <Mascot type={type} size={size} gender={gender} classLevel={classLevel}
        avatar={avatar} fill={fill} walk={still ? null : walk} />
      {interaction && !still && (
        <button type="button" className="mascot-greet"
          aria-label={gender === 'female' ? 'Wave to the girl' : 'Wave to the boy'}
          onClick={() => interaction.greet(lane, timer.current.time)} />
      )}
    </div>
  )
}
