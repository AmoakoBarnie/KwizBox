import { createContext, useContext, useLayoutEffect, useState } from 'react'
import { initSound, resetSoundPreferences, setMuted } from '../sound.js'
import { useSoundPreferences } from '../useSoundPreferences.js'

// The header and Settings control the same device, including when storage
// is disabled. Persist explicit choices only so a reset leaves no keys.
const Preferences = createContext(null)

function read(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

function save(key, value) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch { return false }
}

export function DevicePreferences({ children }) {
  const { muted } = useSoundPreferences()
  const [dark, setDark] = useState(() => read('stem_mode') !== 'light')

  useLayoutEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light'
  }, [dark])

  const preferences = {
    muted, dark,
    toggleSound() {
      const saved = setMuted(!muted)
      if (muted) void initSound()
      return saved
    },
    toggleMode() {
      setDark(!dark)
      return save('stem_mode', dark ? 'light' : 'dark')
    },
    reset() {
      resetSoundPreferences()
      setDark(true)
    },
  }
  return <Preferences.Provider value={preferences}>{children}</Preferences.Provider>
}

export function useDevicePreferences() {
  return useContext(Preferences)
}
