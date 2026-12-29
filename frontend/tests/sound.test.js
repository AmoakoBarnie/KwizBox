// Exercise the audio service's public contract without a real speaker or network.
// The fake graph records audible routes, so a passing mute test cannot merely
// reflect a preference flag while sources still reach the output.
import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { themeUrl, themeIntegrity } from '../src/soundtrack.js'
import { createSoundEngine } from '../src/soundEngine.js'

const preferenceKey = 'kwizbox_audio_v1'
const defaults = {
  muted: false, musicEnabled: true, effectsEnabled: true,
  masterVolume: 0.8, musicVolume: 0.22, effectsVolume: 0.7, quietMode: false,
}

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

function parameter(value = 1) {
  return {
    value,
    setValueAtTime(value) { this.value = value; return this },
    linearRampToValueAtTime(value) { this.value = value; return this },
    exponentialRampToValueAtTime(value) { this.value = value; return this },
    setTargetAtTime(value) { this.value = value; return this },
    cancelScheduledValues() { return this },
    cancelAndHoldAtTime() { return this },
  }
}

function environment({ initial = {}, supported = true, storageFailure = false, resumeFailure = false, delayedFetch = false } = {}) {
  const stored = new Map(Object.entries(initial))
  const contexts = []
  const requests = []
  const pending = []
  let clock = 1000
  const document = new EventTarget()
  document.hidden = false
  document.visibilityState = 'visible'
  const storage = {
    getItem(key) { if (storageFailure) throw new Error('Storage blocked'); return stored.get(key) ?? null },
    setItem(key, value) { if (storageFailure) throw new Error('Storage blocked'); stored.set(key, String(value)) },
    removeItem(key) { if (storageFailure) throw new Error('Storage blocked'); stored.delete(key) },
  }
  class Node {
    constructor(context, kind) {
      this.context = context
      this.kind = kind
      this.connections = new Set()
      this.gain = parameter()
      this.frequency = parameter(440)
      this.detune = parameter(0)
      this.playbackRate = parameter()
      this.threshold = parameter()
      this.knee = parameter()
      this.ratio = parameter()
      this.attack = parameter()
      this.release = parameter()
    }
    connect(node) { this.connections.add(node); return node }
    disconnect() { this.connections.clear() }
    start(time = this.context.currentTime) {
      assert.equal(this.started, undefined, 'A source node cannot be started twice')
      this.started = time
      this.context.started.push(this)
    }
    stop(time = this.context.currentTime) { this.stopped = time }
    addEventListener(name, callback) { if (name === 'ended') this.onended = callback }
    removeEventListener(name, callback) { if (name === 'ended' && this.onended === callback) this.onended = null }
  }
  class AudioContext extends EventTarget {
    constructor() {
      super()
      this.state = 'suspended'
      this.currentTime = clock / 1000
      this.sampleRate = 44100
      this.destination = new Node(this, 'destination')
      this.nodes = []
      this.started = []
      this.resumeCalls = 0
      contexts.push(this)
    }
    node(kind) { const node = new Node(this, kind); this.nodes.push(node); return node }
    createGain() { return this.node('gain') }
    createOscillator() { return this.node('oscillator') }
    createBufferSource() { return this.node('buffer') }
    createDynamicsCompressor() { return this.node('compressor') }
    createBiquadFilter() { const node = this.node('filter'); node.Q = parameter(); return node }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate,
        getChannelData(channel) { return data[channel] } }
    }
    async decodeAudioData(bytes) {
      const buffer = this.createBuffer(1, 44100, 44100)
      buffer.tag = bytes.tag
      return buffer
    }
    async resume() {
      this.resumeCalls++
      if (resumeFailure) throw new Error('Gesture denied')
      this.state = 'running'
      this.dispatchEvent(new Event('statechange'))
    }
    async suspend() { this.state = 'suspended'; this.dispatchEvent(new Event('statechange')) }
    async close() { this.state = 'closed'; this.dispatchEvent(new Event('statechange')) }
  }
  const window = new EventTarget()
  Object.assign(window, { localStorage: storage, performance: { now: () => clock }, setTimeout, clearTimeout })
  if (supported) window.AudioContext = AudioContext
  const response = (url) => ({
    ok: true, status: 200,
    headers: new Headers({ 'content-type': 'audio/mpeg' }),
    async arrayBuffer() { const bytes = new ArrayBuffer(8); bytes.tag = url; return bytes },
  })
  const fetch = (url, options) => {
    requests.push({ url, options })
    if (!delayedFetch) return Promise.resolve(response(url))
    const result = deferred()
    pending.push({ ...result, url, complete() { result.resolve(response(url)) } })
    return result.promise
  }
  const engine = createSoundEngine({ window, document, storage, fetch, now: () => clock })
  function graphGain(node, seen = new Set()) {
    if (node.kind === 'destination') return 1
    if (seen.has(node)) return 0
    const visited = new Set([...seen, node])
    const own = node.kind === 'gain' ? node.gain.value : 1
    return own * [...node.connections].reduce((sum, next) => sum + graphGain(next, visited), 0)
  }
  return {
    engine, stored, contexts, requests, pending, document, window,
    advance(ms = 1000) { clock += ms; for (const context of contexts) context.currentTime = clock / 1000 },
    started() { return contexts.flatMap(context => context.started) },
    audible() {
      return contexts.flatMap(context => context.started.filter(source =>
        context.state === 'running' && (source.stopped == null || source.stopped > context.currentTime)
          && graphGain(source) > 0))
    },
    graphGain,
  }
}

async function settle() {
  // Flush fetch, decode and playback continuations without wall-clock sleeps.
  for (let i = 0; i < 8; i++) await Promise.resolve()
}

test('preferences and scene selection never create an audio context before a gesture', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  assert.deepEqual(h.engine.getSoundPreferences(), defaults)
  h.engine.setScene('lobby')
  assert.equal(h.engine.playSound('correct'), false)
  await settle()
  assert.equal(h.contexts.length, 0)
  assert.equal(h.requests.length, 0)
  h.engine.initSound()
  await settle()
  assert.equal(h.contexts.length, 1)
  h.engine.initSound()
  assert.equal(h.contexts.length, 1, 'All scenes and cues share one context')
})

test('unavailable Web Audio and blocked storage remain safe for gameplay', async () => {
  for (const options of [{ supported: false }, { storageFailure: true }, { resumeFailure: true }]) {
    const h = environment(options)
    assert.doesNotThrow(() => {
      h.engine.initSound()
      h.engine.setScene('focus')
      h.engine.playSound('correct')
      h.engine.updateSoundPreferences({ muted: true })
      h.engine.setPageActive(false)
    })
    await settle()
    h.engine.dispose()
  }
})

test('legacy mute survives migration and malformed new preferences cannot unmute it', () => {
  for (const value of [undefined, '{broken', 'null', '[]']) {
    const h = environment({ initial: { stem_mute: '1', ...(value === undefined ? {} : { [preferenceKey]: value }) } })
    assert.equal(h.engine.getSoundPreferences().muted, true)
    h.engine.dispose()
  }
  const h = environment({ initial: { stem_mute: '1', [preferenceKey]: JSON.stringify({ ...defaults, muted: false }) } })
  assert.equal(h.engine.getSoundPreferences().muted, false, 'Valid new preferences take precedence')
  h.engine.dispose()
})

test('preference snapshots are stable and subscriptions stop after cleanup', () => {
  const h = environment()
  const initial = h.engine.getSoundPreferences()
  assert.strictEqual(h.engine.getSoundPreferences(), initial)
  let changes = 0
  const unsubscribe = h.engine.subscribeSoundPreferences(() => { changes++ })
  h.engine.updateSoundPreferences({ musicVolume: 0.15, muted: true })
  assert.notStrictEqual(h.engine.getSoundPreferences(), initial)
  assert.equal(h.engine.getSoundPreferences().musicVolume, 0.15)
  assert.equal(h.engine.getSoundPreferences().muted, true)
  assert.equal(changes, 1)
  assert.equal(JSON.parse(h.stored.get(preferenceKey)).muted, true)
  unsubscribe()
  h.engine.resetSoundPreferences()
  assert.deepEqual(h.engine.getSoundPreferences(), defaults)
  assert.equal(changes, 1)
  h.engine.dispose()
})

test('malformed values and out-of-range volume updates cannot corrupt audio preferences', () => {
  const h = environment()
  h.engine.updateSoundPreferences({ masterVolume: 9, musicVolume: -2, effectsVolume: Number.NaN, muted: 'false', surprise: true })
  const prefs = h.engine.getSoundPreferences()
  assert.equal(prefs.masterVolume, 1)
  assert.equal(prefs.musicVolume, 0)
  assert.equal(prefs.effectsVolume, defaults.effectsVolume)
  assert.equal(typeof prefs.muted, 'boolean')
  assert.ok(!('surprise' in prefs))
  h.engine.dispose()
})

test('mute and disabled or zero-volume effects reject new cues', async t => {
  for (const patch of [{ muted: true }, { effectsEnabled: false }, { effectsVolume: 0 }, { masterVolume: 0 }]) {
    const h = environment()
    t.after(() => h.engine.dispose())
    h.engine.initSound()
    await settle()
    h.engine.updateSoundPreferences(patch)
    const before = h.started().length
    assert.equal(h.engine.playSound('correct'), false, JSON.stringify(patch))
    await settle()
    assert.equal(h.started().length, before)
    assert.equal(h.audible().length, 0)
  }
})

test('unknown cues fail closed without throwing or starting sources', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.initSound()
  await settle()
  const before = h.started().length
  for (const name of ['missing', '__proto__', 'constructor', '', null]) assert.equal(h.engine.playSound(name), false)
  assert.equal(h.started().length, before)
})

test('hidden pages suppress cues and do not replay them on return', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.initSound()
  await settle()
  h.engine.setPageActive(false)
  const before = h.started().length
  assert.equal(h.engine.playSound('correct'), false)
  assert.equal(h.engine.playSound('wrong'), false)
  await settle()
  assert.equal(h.audible().length, 0)
  h.engine.setPageActive(true)
  h.engine.initSound()
  await settle()
  assert.equal(h.started().length, before, 'Old feedback is never queued across a background transition')
})

test('repeated events with the same key produce one cue, not duplicate rewards', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.initSound()
  await settle()
  assert.equal(h.engine.playSound('correct', { key: 'attempt-1-question-2' }), true)
  const first = h.started().length
  assert.ok(first > 0)
  h.advance(1500)
  assert.equal(h.engine.playSound('correct', { key: 'attempt-1-question-2' }), false)
  assert.equal(h.started().length, first)
})

test('a delayed music fetch cannot bypass mute or an abandoned scene', async t => {
  for (const cancel of ['mute', 'scene', 'background', 'dispose']) {
    const h = environment({ delayedFetch: true })
    t.after(() => h.engine.dispose())
    h.engine.setScene('lobby')
    h.engine.initSound()
    await settle()
    assert.ok(h.pending.length > 0, 'The selected music scene requests its asset after activation')
    if (cancel === 'mute') h.engine.updateSoundPreferences({ muted: true })
    if (cancel === 'scene') h.engine.setScene(null)
    if (cancel === 'background') h.engine.setPageActive(false)
    if (cancel === 'dispose') h.engine.dispose()
    const before = h.started().filter(source => source.loop).length
    for (const pending of h.pending) pending.complete()
    await settle()
    assert.equal(h.started().filter(source => source.loop).length, before, cancel)
    assert.equal(h.audible().filter(source => source.loop).length, 0, cancel)
  }
})

test('narration suppresses game effects and stale end events cannot release a newer narrator', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.initSound()
  await settle()
  const stopped = []
  const first = { pause() { stopped.push('first') } }
  const second = { pause() { stopped.push('second') } }
  h.engine.startNarration(first)
  h.engine.startNarration(first)
  h.engine.startNarration(second)
  assert.deepEqual(stopped, ['first'])
  h.engine.endNarration(first)
  assert.equal(h.engine.playSound('correct'), false)
  h.engine.updateSoundPreferences({ muted: true })
  h.engine.endNarration(second)
  assert.equal(h.engine.playSound('correct'), false, 'Ending narration must not reset master mute')
  h.engine.updateSoundPreferences({ muted: false })
  assert.equal(h.engine.playSound('correct'), true)
})

test('disposal silences active audio and rejects future cues', async () => {
  const h = environment()
  h.engine.initSound()
  await settle()
  h.engine.playSound('correct')
  h.engine.dispose()
  await settle()
  assert.equal(h.audible().length, 0)
  assert.equal(h.engine.playSound('correct'), false)
  assert.doesNotThrow(() => h.engine.dispose())
})

test('the shipped recording matches the anonymous download integrity check', async () => {
  const bytes = await readFile(new URL('../public' + themeUrl, import.meta.url))
  assert.equal('sha256-' + createHash('sha256').update(bytes).digest('base64'), themeIntegrity)
})

test('one recording follows the latest scene and resumes at the saved volume', async t => {
  const h = environment({ delayedFetch: true })
  t.after(() => h.engine.dispose())
  h.engine.setScene('lobby')
  await h.engine.initSound()
  h.engine.setScene('focus')
  assert.equal(h.requests.length, 1)
  assert.equal(h.requests[0].url, themeUrl)
  assert.equal(h.requests[0].options.integrity, themeIntegrity)
  assert.equal(h.requests[0].options.credentials, 'omit')
  h.pending[0].complete()
  await settle()
  assert.equal(h.audible().length, 1)
  assert.ok(h.audible()[0].playbackRate.value < 1)
  h.engine.setScene('duel')
  h.advance()
  assert.equal(h.audible().length, 1)
  assert.ok(h.audible()[0].playbackRate.value > 1)
  h.engine.setScene('lobby')
  h.advance()
  h.engine.updateSoundPreferences({ musicVolume: .25, masterVolume: .6 })
  assert.equal(h.graphGain(h.audible()[0]), .15)
  h.engine.setPageActive(false)
  assert.equal(h.audible().length, 0)
  h.engine.setPageActive(true)
  await settle()
  assert.equal(h.graphGain(h.audible()[0]), .15)
  assert.equal(h.requests.length, 1)
})

test('quiet mode keeps outcomes and errors, and leaves lessons in control', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.setScene('lobby')
  await h.engine.initSound()
  await settle()
  assert.equal(h.audible().length, 1)
  const lesson = { pause() {} }
  h.engine.startNarration(lesson)
  assert.equal(h.audible().length, 0)
  h.engine.updateSoundPreferences({ quietMode: true })
  h.engine.endNarration(lesson)
  assert.equal(h.audible().length, 0)
  for (const name of ['click', 'mascot', 'perfect', 'joined', 'message']) {
    assert.equal(h.engine.playSound(name), false)
  }
  for (const name of ['streak', 'wrong', 'error']) assert.equal(h.engine.playSound(name), true)
  h.engine.updateSoundPreferences({ quietMode: false })
  assert.equal(h.audible().filter(s => s.loop).length, 1)
})

test('headphone checks stop the soundtrack and still work when games are muted', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.setScene('lobby')
  await h.engine.initSound()
  await settle()
  const stop = h.engine.testHeadphones()
  assert.equal(h.audible().filter(s => s.loop).length, 0)
  assert.equal(h.engine.playSound('correct'), false)
  stop()
  assert.equal(h.audible().filter(s => s.loop).length, 1)
  h.engine.setMuted(true)
  const finish = h.engine.testHeadphones()
  assert.equal(h.started().at(-1).frequency.value, 500)
  finish()
  assert.equal(h.audible().length, 0)
})

test('a second tab can mute and reset an existing audio graph', async t => {
  const h = environment()
  t.after(() => h.engine.dispose())
  h.engine.setScene('focus')
  await h.engine.initSound()
  await settle()
  h.stored.set(preferenceKey, JSON.stringify({ muted: true }))
  h.window.dispatchEvent(Object.assign(new Event('storage'), { key: preferenceKey }))
  assert.equal(h.audible().length, 0)
  h.stored.clear()
  h.window.dispatchEvent(Object.assign(new Event('storage'), { key: null }))
  assert.equal(h.audible().length, 1)
  assert.equal(h.contexts.length, 1)
})
