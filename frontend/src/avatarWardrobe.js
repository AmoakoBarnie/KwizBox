import { defaultLook, styles, uniforms } from './avatarStyles.js'
import { KNOWN_THEMES } from './rewards.js'

export const limit = 6
const prefix = 'kwizbox_looks_v1:'
const keys = Object.keys(defaultLook)
const allowed = {
  gender: ['male', 'female'],
  outfit: uniforms.map(item => item.id),
  ...Object.fromEntries(Object.entries(styles).map(([key, list]) => [key, list.map(([id]) => id)])),
}

// Only cosmetic IDs belong in a preset. Never spread stored data into an
// account request or use it to determine class, ownership or wallet state.
export function preset(look, scene) {
  if (!KNOWN_THEMES.includes(scene) || !keys.every(key => allowed[key].includes(look?.[key]))) return null
  return { look: Object.fromEntries(keys.map(key => [key, look[key]])), scene }
}

export function samePreset(a, b) {
  return a.scene === b.scene && keys.every(key => a.look[key] === b.look[key])
}

function storageKey(owner) {
  if (!Number.isSafeInteger(owner) || owner < 1) throw new Error('Missing learner')
  return prefix + owner
}

export function readLooks(owner) {
  const raw = localStorage.getItem(storageKey(owner))
  if (!raw) return []
  const entries = JSON.parse(raw)
  if (!Array.isArray(entries)) throw new Error('Unreadable wardrobe')
  const valid = entries.slice(0, limit).map(item => preset(item?.look, item?.scene)).filter(Boolean)
  return valid.filter((item, i) => valid.findIndex(other => samePreset(other, item)) === i)
}

// Re-read before writes so an older tab cannot remove a different slot.
export function updateLooks(owner, item, remove = false) {
  const safe = preset(item?.look, item?.scene)
  if (!safe) throw new Error('Invalid look')
  const others = readLooks(owner).filter(entry => !samePreset(entry, safe))
  if (!remove && others.length >= limit) return null
  const next = remove ? others : [safe, ...others]
  if (next.length) localStorage.setItem(storageKey(owner), JSON.stringify(next))
  else localStorage.removeItem(storageKey(owner))
  return next
}

export function clearLooks(owner) {
  localStorage.removeItem(storageKey(owner))
}

export function clearDeviceLooks() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(prefix)) localStorage.removeItem(key)
  }
}
