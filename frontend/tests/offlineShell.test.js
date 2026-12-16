import test from 'node:test'
import assert from 'node:assert/strict'

let sequence = 0
async function fixture(options = {}) {
  const saved = new Map(['navigator', 'window', 'isSecureContext'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  const calls = []
  const events = new Map()
  const worker = {
    postMessage(data, ports) {
      assert.ok(['KWIZBOX_SHELL_STATUS', 'KWIZBOX_SHELL_REPAIR'].includes(data.type))
      calls.push(data.type)
      ports[0].postMessage({ type: 'KWIZBOX_SHELL_STATUS', ready: options.complete !== false })
      ports[0].close()
    },
  }
  const registration = {
    active: worker, waiting: null, installing: null,
    addEventListener(name, callback) { events.set(name, callback) },
    async update() { calls.push('update') },
    unregister() { assert.fail('Must preserve registration') },
  }
  Object.defineProperty(globalThis, 'isSecureContext', { configurable: true, value: options.secure !== false })
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    addEventListener(name, callback) { events.set(name, callback) },
    location: { reload() { assert.fail('Must not reload a quiz') } },
  } })
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: options.online !== false, serviceWorker: {
    async register(url, config) {
      calls.push({ url, config })
      if (options.offlineUpdate) throw new Error('offline update')
      return registration
    },
    async getRegistration(scope) { calls.push({ existingScope: scope }); return registration },
    getRegistrations() { assert.fail('Must not enumerate/remove unrelated workers') },
  } } })
  const client = await import(`../src/offlineShell.js?test=${++sequence}`)
  return {
    client, registration, calls, events,
    restore() {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor)
        else delete globalThis[key]
      }
    },
  }
}

test('development, native and insecure contexts never register a web worker', async () => {
  for (const [input, secure, expected] of [
    [{ production: false }, true, 'unsupported'],
    [{ production: true, native: true }, true, 'native'],
    [{ production: true }, false, 'unsupported'],
  ]) {
    const f = await fixture({ secure })
    try {
      await f.client.registerOfflineShell(input)
      assert.equal(f.client.getOfflineShellStatus(), expected)
      assert.deepEqual(f.calls, [])
    } finally { f.restore() }
  }
})

test('registration uses the stable root URL and readiness requires the worker cache response', async () => {
  const f = await fixture()
  try {
    await f.client.registerOfflineShell({ production: true })
    assert.equal(await f.client.refreshOfflineShellStatus(), 'ready')
    assert.deepEqual(f.calls[0], { url: '/sw.js', config: { scope: '/', updateViaCache: 'none' } })
    assert.equal(f.calls.filter((call) => call === 'KWIZBOX_SHELL_REPAIR').length, 0)
    assert.ok(f.events.has('online'))
  } finally { f.restore() }
})

test('an incomplete or evicted shell is never advertised as ready', async () => {
  const f = await fixture({ complete: false })
  try {
    await f.client.registerOfflineShell({ production: true })
    assert.equal(await f.client.refreshOfflineShellStatus(), 'unavailable')
    await f.client.refreshOfflineShellStatus()
    assert.equal(f.calls.filter((call) => call === 'KWIZBOX_SHELL_REPAIR').length, 1, 'No repair retry loop')
  } finally { f.restore() }
})

test('offline clients never attempt an evicted-shell network repair', async () => {
  const f = await fixture({ complete: false, online: false })
  try {
    await f.client.registerOfflineShell({ production: true })
    assert.equal(await f.client.refreshOfflineShellStatus(), 'unavailable')
    assert.equal(f.calls.filter((call) => call === 'KWIZBOX_SHELL_REPAIR').length, 0)
  } finally { f.restore() }
})

test('reconnect checks the installed shell even when the update request fails', { timeout: 2000 }, async () => {
  const f = await fixture({ complete: false })
  try {
    await f.client.registerOfflineShell({ production: true })
    await f.client.refreshOfflineShellStatus()
    assert.equal(f.calls.filter((call) => call === 'KWIZBOX_SHELL_REPAIR').length, 1)
    f.registration.update = async () => { throw new Error('worker update unavailable') }
    const refreshed = new Promise((resolve) => {
      const unsubscribe = f.client.subscribeOfflineShell(() => { unsubscribe(); resolve() })
    })
    f.events.get('online')()
    await refreshed
    assert.equal(f.calls.filter((call) => call === 'KWIZBOX_SHELL_REPAIR').length, 2)
    assert.equal(f.client.getOfflineShellStatus(), 'unavailable')
  } finally { f.restore() }
})

test('offline update failure still recognizes the previously installed complete shell', async () => {
  const f = await fixture({ offlineUpdate: true })
  try {
    await f.client.registerOfflineShell({ production: true })
    assert.equal(await f.client.refreshOfflineShellStatus(), 'ready')
    assert.deepEqual(f.calls[1], { existingScope: '/' })
  } finally { f.restore() }
})

test('late status responses cannot hide a newly waiting update or force its activation', async () => {
  const f = await fixture()
  try {
    await f.client.registerOfflineShell({ production: true })
    await f.client.refreshOfflineShellStatus()
    let respond
    f.registration.active.postMessage = (_, ports) => {
      respond = () => { ports[0].postMessage({ type: 'KWIZBOX_SHELL_STATUS', ready: true }); ports[0].close() }
    }
    const oldReply = f.client.refreshOfflineShellStatus()
    f.registration.waiting = { postMessage() { assert.fail('Must not force activation') } }
    assert.equal(await f.client.refreshOfflineShellStatus(), 'waiting')
    respond()
    await oldReply
    assert.equal(f.client.getOfflineShellStatus(), 'waiting')
  } finally { f.restore() }
})
