import { createContext, useContext, useLayoutEffect, useState } from 'react'
import { initSound, setMuted } from '../sound.js'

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
  const [muted, mute] = useState(() => read('stem_mute') === '1')
  const [dark, setDark] = useState(() => read('stem_mode') !== 'light')

  useLayoutEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light'
    setMuted(muted)
  }, [dark, muted])

  const preferences = {
    muted, dark,
    toggleSound() {
      if (window.AudioContext || window.webkitAudioContext) initSound()
      mute(!muted)
      return save('stem_mute', muted ? '0' : '1')
    },
    toggleMode() {
      setDark(!dark)
      return save('stem_mode', dark ? 'light' : 'dark')
    },
    reset() {
      mute(false)
      setDark(true)
    },
  }
  return <Preferences.Provider value={preferences}>{children}</Preferences.Provider>
}

export function useDevicePreferences() {
  return useContext(Preferences)
}
