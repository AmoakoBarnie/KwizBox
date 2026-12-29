import { celebrations, cues, decorations, quietCues, renderCue } from './soundCues.js'
import { createSoundtrack, validScene } from './soundtrack.js'

const key = 'kwizbox_audio_v1'
const legacyKey = 'stem_mute'
const defaults = Object.freeze({
  muted: false, musicEnabled: true, effectsEnabled: true, quietMode: false,
  masterVolume: .8, musicVolume: .22, effectsVolume: .7,
})

function validated(values, base) {
  const next = { ...base }
  for (const name of Object.keys(defaults)) {
    const value = values?.[name]
    if (typeof defaults[name] === 'number') {
      if (Number.isFinite(value)) next[name] = Math.min(1, Math.max(0, value))
    } else if (typeof value === 'boolean') next[name] = value
  }
  return Object.freeze(next)
}

function readPreferences(storage) {
  let base = defaults
  try {
    if (storage?.getItem(legacyKey) === '1') base = Object.freeze({ ...defaults, muted: true })
    return validated(JSON.parse(storage?.getItem(key) ?? 'null'), base)
  } catch { return base }
}

function adjust(node, value, time, duration = .025) {
  const param = node.gain
  param.cancelScheduledValues(time)
  param.setValueAtTime(param.value, time)
  param.linearRampToValueAtTime(value, time + duration)
}

// One instance per document. Only a user action can construct the context.
// Game logic never waits for a decode, an AudioContext transition or storage.
export function createSoundEngine(options = {}) {
  const browser = options.window ?? globalThis.window
  const page = options.document ?? globalThis.document
  const fetchFile = options.fetch ?? browser?.fetch?.bind(browser)
  const now = options.now ?? (() => performance.now())
  let storage = options.storage
  try { storage ??= browser?.localStorage } catch { /* Session preferences only. */ }
  let preferences = readPreferences(storage)
  const listeners = new Set()
  const voices = new Set()
  const recent = new Map()
  const heard = new Set()
  let context, master, music, effects, soundtrack, check
  let disposed = false
  let active = !page?.hidden
  let narrator = null
  let scene = null

  function stopEffects() {
    for (const source of voices) {
      try {
        source.disconnect()
        source.stop()
      } catch { /* A device interruption can finish a voice early. */ }
    }
    voices.clear()
  }

  function canPlay() {
    return !disposed && active && !page?.hidden && !narrator && !check
      && !preferences.muted && preferences.masterVolume > 0
  }

  function effectsOn() {
    return canPlay() && preferences.effectsEnabled && preferences.effectsVolume > 0
  }

  function mix() {
    if (!context || disposed) return
    const running = context.state === 'running'
    const time = context.currentTime
    const musicOn = canPlay() && preferences.musicEnabled && !preferences.quietMode && preferences.musicVolume > 0
    if (!running || !effectsOn()) stopEffects()
    adjust(master, canPlay() ? preferences.masterVolume : 0, time)
    adjust(effects, effectsOn() ? preferences.effectsVolume : 0, time)
    adjust(music, musicOn ? preferences.musicVolume : 0, time)
    soundtrack.sync(running && musicOn ? scene : null)
  }

  function stateChanged() {
    try { mix() } catch { /* An audio device can disappear mid-transition. */ }
  }

  function apply(next) {
    if (Object.keys(defaults).every(field => preferences[field] === next[field])) return
    const enteringQuiet = next.quietMode && !preferences.quietMode
    preferences = next
    if (enteringQuiet) stopEffects()
    stateChanged()
    listeners.forEach(listener => listener())
  }

  function stored(event) {
    if (!event.key || event.key === key || event.key === legacyKey) apply(readPreferences(storage))
  }
  browser?.addEventListener?.('storage', stored)

  function updateSoundPreferences(patch) {
    const next = validated(patch, preferences)
    let saved = false
    try {
      storage?.setItem(key, JSON.stringify(next))
      storage?.setItem(legacyKey, next.muted ? '1' : '0')
      saved = Boolean(storage)
    } catch { /* In-memory controls remain available. */ }
    apply(next)
    return saved
  }

  function resetSoundPreferences() {
    try {
      storage?.removeItem(key)
      storage?.removeItem(legacyKey)
    } catch { /* In-memory controls remain available. */ }
    apply(defaults)
  }

  function subscribeSoundPreferences(listener) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  function createGraph() {
    const Audio = browser?.AudioContext ?? browser?.webkitAudioContext
    if (!Audio) return false
    const next = new Audio()
    master = next.createGain()
    music = next.createGain()
    effects = next.createGain()
    master.gain.value = preferences.masterVolume
    effects.gain.value = preferences.effectsVolume
    music.gain.value = preferences.musicVolume
    music.connect(master)
    effects.connect(master)
    master.connect(next.destination)
    context = next
    soundtrack = createSoundtrack(next, music, browser, fetchFile, now)
    context.addEventListener('statechange', stateChanged)
    return true
  }

  async function initSound(headphoneCheck = false) {
    if (disposed || !active || page?.hidden || (!headphoneCheck && !canPlay())) return false
    try {
      if (context?.state === 'closed') releaseGraph()
      // Repeated taps must not cancel the quieter music under an award.
      if (context?.state === 'running') {
        if (!headphoneCheck && preferences.musicEnabled && preferences.musicVolume > 0 && !preferences.quietMode) {
          soundtrack.sync(scene)
        }
        return true
      }
      if (!context && !createGraph()) return false
      const current = context
      // Safari may report "interrupted" instead of "suspended". Retry on
      // the next gesture if the OS or autoplay policy denies this resume.
      if (current.state !== 'running') await current.resume()
      if (disposed || context !== current || current.state !== 'running' || !active) return false
      if (!headphoneCheck) stateChanged()
      return true
    } catch { return false }
  }

  function track(source, voice) {
    voices.add(source)
    source.onended = () => {
      voices.delete(source)
      source.disconnect()
      voice.disconnect()
    }
  }

  function playSound(name, options = {}) {
    if (context?.state !== 'running' || !effectsOn() || !Object.hasOwn(cues, name)) return false
    if (preferences.quietMode) {
      if (name === 'streak' || name === 'combo') name = 'correct'
      if (!quietCues.has(name)) return false
    }
    const eventId = options.key
    const time = now()
    const small = decorations.has(name)
    const category = small ? 'ui' : name
    if (eventId && heard.has(eventId)) return false
    if (time - (recent.get(category) ?? -Infinity) < (small ? 60 : 115)) return false
    if (voices.size + 2 * cues[name].length > 24) {
      if (small) return false
      stopEffects()
    }
    try {
      if (celebrations.has(name)) {
        // Leave space for the award, then restore the player's own mix.
        const at = context.currentTime
        adjust(music, preferences.musicVolume * .35, at, .04)
        music.gain.setValueAtTime(preferences.musicVolume * .35, at + .36)
        music.gain.linearRampToValueAtTime(preferences.musicVolume, at + .85)
      }
      renderCue(context, effects, name, track)
      recent.set(category, time)
      if (eventId) {
        heard.add(eventId)
        if (heard.size > 128) heard.delete(heard.values().next().value)
      }
      return true
    } catch { return false }
  }

  function setPageActive(value) {
    active = Boolean(value)
    if (disposed) return
    if (!active) {
      check?.()
      narrator?.pause()
      stateChanged()
      if (context?.state === 'running') {
        const current = context
        current.suspend().then(() => {
          if (active && current === context) void initSound()
        }).catch(() => {})
      }
    } else if (context) {
      stateChanged()
      if (context.state !== 'running') void initSound()
    }
  }

  function setScene(value) {
    const next = validScene(value) ? value : null
    if (scene === next) return
    scene = next
    if (context && context.state === 'running' && canPlay() && preferences.musicEnabled
        && !preferences.quietMode && preferences.musicVolume > 0) soundtrack.sync(scene)
  }

  function startNarration(element) {
    if (narrator === element) return
    const previous = narrator
    narrator = element
    previous?.pause()
    check?.()
    stateChanged()
  }

  function endNarration(element) {
    if (narrator !== element) return
    narrator = null
    stateChanged()
  }

  // Headphone checks are explicitly requested lesson audio. Like recordings,
  // they work even when game audio is muted, with no competing music or cues.
  function testHeadphones() {
    check?.()
    const ready = initSound(true)
    if (!context || !active || page?.hidden) throw new Error('Sound check unavailable')
    const osc = context.createOscillator()
    const gain = context.createGain()
    const at = context.currentTime
    const finish = () => {
      if (check !== finish) return
      check = null
      osc.disconnect()
      gain.disconnect()
      stateChanged()
    }
    check = finish
    ready.then(ok => { if (!ok) finish() })
    stateChanged()
    osc.frequency.value = 500
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(.07, at + .04)
    gain.gain.linearRampToValueAtTime(0, at + .65)
    osc.connect(gain).connect(context.destination)
    osc.onended = finish
    osc.start(at)
    osc.stop(at + .65)
    return finish
  }

  function releaseGraph() {
    if (!context) return
    context.removeEventListener('statechange', stateChanged)
    check?.()
    stopEffects()
    soundtrack.dispose()
    master.disconnect()
    if (context.state !== 'closed') context.close().catch(() => {})
    context = null
  }

  function dispose() {
    disposed = true
    browser?.removeEventListener?.('storage', stored)
    listeners.clear()
    releaseGraph()
  }

  return {
    initSound, playSound, setScene, setPageActive, dispose, startNarration, endNarration, testHeadphones,
    subscribeSoundPreferences, getSoundPreferences: () => preferences, updateSoundPreferences,
    resetSoundPreferences, isMuted: () => preferences.muted,
    setMuted: muted => updateSoundPreferences({ muted }),
    toggleMute: () => { updateSoundPreferences({ muted: !preferences.muted }); return preferences.muted },
  }
}
