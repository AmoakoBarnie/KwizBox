// Share a single audio graph and preference store across React routes.
import { createSoundEngine } from './soundEngine.js'

const engine = createSoundEngine()
export const {
  getSoundPreferences, subscribeSoundPreferences, updateSoundPreferences, resetSoundPreferences,
  initSound, playSound, setScene, setPageActive, toggleMute, isMuted, setMuted,
  startNarration, endNarration, testHeadphones,
} = engine

if (import.meta.hot) import.meta.hot.dispose(engine.dispose)
