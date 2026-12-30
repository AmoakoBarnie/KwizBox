// One public recording, with three mixes. Keep it optional so downloads,
// codec support and storage quotas cannot block offline practice or startup.
export const themeUrl = '/audio/kwizbox-theme-v1.mp3'
export const themeIntegrity = 'sha256-FSb/2aedRG5AxI3vf3bXd5EIzet6XwC/NnD4JDplvnY='
const cacheName = 'kwizbox-game-music-v1'

const mixes = {
  lobby: { level: 1, cutoff: 12500, rate: 1 },
  focus: { level: .49, cutoff: 1450, rate: .8909 },
  duel: { level: .84, cutoff: 9400, rate: 1.05946 },
}

export function validScene(scene) {
  return Object.hasOwn(mixes, scene)
}

async function loadTheme(context, browser, fetchFile, signal) {
  let cache
  try {
    if (browser?.caches) {
      cache = await browser.caches.open(cacheName)
      const cached = await cache.match(themeUrl)
      if (cached?.status === 200) return await context.decodeAudioData(await cached.arrayBuffer())
    }
  } catch {
    // An evicted or unreadable file can be replaced by a verified download.
  }
  if (signal.aborted || browser?.navigator?.onLine === false) return null
  const response = await fetchFile(themeUrl, {
    credentials: 'omit', redirect: 'error', integrity: themeIntegrity, signal,
  })
  if (response.status !== 200 || response.redirected) return null
  const copy = cache && response.clone()
  const decoded = await context.decodeAudioData(await response.arrayBuffer())
  if (copy && !signal.aborted) cache.put(themeUrl, copy).catch(() => {})
  return decoded
}

export function createSoundtrack(context, output, browser, fetchFile, now) {
  const controller = new AbortController()
  let buffer, loading, playing
  let requested = null
  let offset = 0
  let retryAfter = 0
  const voices = new Set()

  function stop(voice, fade) {
    const time = context.currentTime
    voice.gain.gain.cancelScheduledValues(time)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, time)
    voice.gain.gain.linearRampToValueAtTime(0, time + fade)
    voice.source.stop(time + fade)
    if (!fade) voice.source.disconnect()
  }

  function pause(immediate = false) {
    if (playing) {
      offset = (offset + (context.currentTime - playing.start) * playing.rate) % buffer.duration
      if (!immediate) stop(playing, .22)
      playing = null
    }
    if (immediate) for (const voice of voices) stop(voice, 0)
  }

  function play() {
    if (!buffer || !requested || controller.signal.aborted || context.state !== 'running'
        || playing?.scene === requested) return
    pause()
    const { level, cutoff, rate } = mixes[requested]
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = rate
    filter.type = 'lowpass'
    filter.Q.value = -.8
    filter.frequency.value = cutoff
    const start = context.currentTime
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(level, start + .35)
    source.connect(filter).connect(gain).connect(output)
    const voice = { source, gain, start, rate, scene: requested }
    source.onended = () => {
      voices.delete(voice)
      source.disconnect()
      filter.disconnect()
      gain.disconnect()
    }
    source.start(start, offset)
    voices.add(voice)
    playing = voice
  }

  function sync(scene) {
    requested = scene
    if (!requested) { pause(true); return }
    if (buffer) { play(); return }
    if (loading || now() < retryAfter) return
    loading = loadTheme(context, browser, fetchFile, controller.signal)
      .then(decoded => {
        if (!decoded || controller.signal.aborted) return
        buffer = decoded
        // Always consult the current scene. A late response must never
        // revive music after mute, narration, a route change or page hide.
        play()
      })
      .catch(() => { retryAfter = now() + 15000 })
      .finally(() => { loading = null })
  }

  function dispose() {
    requested = null
    controller.abort()
    pause(true)
    buffer = null
  }
  return { sync, dispose }
}
