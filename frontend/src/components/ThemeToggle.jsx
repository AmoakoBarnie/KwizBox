import { motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { useDevicePreferences } from './DevicePreferences.jsx'

export default function ThemeToggle() {
  const { dark, toggleMode } = useDevicePreferences()

  return (
    <button
      className="theme-toggle"
      data-sound="toggle"
      onClick={toggleMode}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      <motion.span
        key={dark ? 'dark' : 'light'}
        initial={{ rotate: -30, scale: 0.6 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 12 }}
      >
        <Icon name={dark ? 'moon' : 'sun'} />
      </motion.span>
    </button>
  )
}
