import { motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { useDevicePreferences } from './DevicePreferences.jsx'

export default function SoundToggle() {
  const { muted, toggleSound } = useDevicePreferences()

  return (
    <button
      className="sound-toggle"
      onClick={toggleSound}
      aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
      title={muted ? 'Unmute' : 'Mute'}
    >
      <motion.span
        key={muted ? 'mute' : 'unmute'}
        initial={{ scale: 0.6, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 12 }}
      >
        <Icon name={muted ? 'mute' : 'sound'} />
      </motion.span>
    </button>
  )
}
