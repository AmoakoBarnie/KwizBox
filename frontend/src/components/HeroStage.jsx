import { motion, useAnimationFrame, useMotionValue } from 'framer-motion'
import { useState, useRef, useEffect } from 'react'
import Mascot, { useStillMascots } from './Mascot.jsx'

const TITLE = 'KwizBox'
const SIZE = 220

// Keep the two characters in separate lanes. Turn the rig in depth when
// the walk reverses, so the character never collapses into a flat line.
function Walker({ gender, classLevel, onPass }) {
  const still = useStillMascots()
  const center = gender === 'male' ? 25 : 75
  const left = useMotionValue(`${center}%`)
  const facing = useRef(-Math.PI / 2)
  const lastLetter = useRef(-1)

  useAnimationFrame((time) => {
    if (still) return
    const phase = time / 1250 + (gender === 'male' ? 0 : 2.4)
    const position = center + 8 * Math.sin(phase)
    left.set(`${position}%`)
    facing.current = -Math.PI / 2 + 0.95 * Math.tanh(3 * Math.cos(phase))
    const letter = Math.floor(position * TITLE.length / 100)
    if (letter !== lastLetter.current) {
      lastLetter.current = letter
      onPass(letter)
    }
  })

  return (
    <motion.div className="hero-walker" style={{ left: still ? `${center}%` : left, x: '-50%' }}>
      <Mascot gender={gender} classLevel={classLevel} walking={!still} facing={facing}
        size={SIZE} fill={0.88} />
    </motion.div>
  )
}

function TitleLetter({ ch, index, hopSignal }) {
  const [hop, setHop] = useState(0)
  useEffect(() => { if (hopSignal === index) setHop((h) => h + 1) }, [hopSignal, index])
  return (
    <motion.span
      className="hero-letter"
      initial={{ opacity: 0, y: 24, rotate: -12, scale: 0.6 }}
      animate={hop > 0 ? { opacity: 1, y: [24, -12, 0], scale: [0.6, 1.12, 1], rotate: [-12, 6, 0] } : { opacity: 1, y: 0, scale: 1, rotate: 0 }}
      transition={{ opacity: { delay: index * 0.045, duration: 0.3 }, y: { delay: index * 0.045, type: 'spring', stiffness: 280, damping: 14 }, default: { duration: 0.35, ease: 'easeOut' } }}
      style={{ display: 'inline-block', whiteSpace: 'pre' }}
    >
      {ch === ' ' ? ' ' : ch}
    </motion.span>
  )
}

export default function HeroStage({ user }) {
  const [hop, setHop] = useState(-1)
  return (
    <div className="hero-stage">
      <h1 className="title kente-title hero-title-anim">
        {TITLE.split('').map((ch, i) => <TitleLetter key={i} ch={ch} index={i} hopSignal={hop} />)}
      </h1>
      <div className="mascot-track">
        <Walker gender="male" classLevel={user?.class_level} onPass={setHop} />
        <Walker gender="female" classLevel={user?.class_level} onPass={setHop} />
      </div>
    </div>
  )
}
