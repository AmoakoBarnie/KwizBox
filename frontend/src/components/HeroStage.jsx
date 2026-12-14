import { motion } from 'framer-motion'
import { useState, useRef, useEffect } from 'react'
import WalkingMascot from './WalkingMascot.jsx'

const TITLE = 'KwizBox'
const SIZE = 220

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
  const clock = useRef({ time: 0.35 })
  return (
    <div className="hero-stage">
      <h1 className="title kente-title hero-title-anim">
        {TITLE.split('').map((ch, i) => <TitleLetter key={i} ch={ch} index={i} hopSignal={hop} />)}
      </h1>
      <div className="mascot-track">
        <WalkingMascot lane={-1} clock={clock} size={SIZE} fill={0.88}
          gender="male" classLevel={user?.class_level} onPass={setHop} />
        <WalkingMascot lane={1} clock={clock} size={SIZE} fill={0.88}
          gender="female" classLevel={user?.class_level} onPass={setHop} />
      </div>
    </div>
  )
}
