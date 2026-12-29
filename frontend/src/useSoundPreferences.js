import { useSyncExternalStore } from 'react'
import { getSoundPreferences, subscribeSoundPreferences } from './sound.js'

// Every control reads the same snapshot, including changes from another tab.
export function useSoundPreferences() {
  return useSyncExternalStore(subscribeSoundPreferences, getSoundPreferences, getSoundPreferences)
}
