import test from 'node:test'
import assert from 'node:assert/strict'
import { createNativeTransport, publicMediaFetch } from '../src/nativeTransport.js'

const tick = () => new Promise(resolve => setImmediate(resolve))

test('native HTTP preserves status, JSON and attempt header without a browser retry', async () => {
  let input
  const client = createNativeTransport({
    async request(value) {
      input = value
      return { status: 200, headers: { 'x-quiz-attempt-id': 'opaque-attempt' }, body: '[{"id":1}]' }
    },
  })
  const result = await client.request('https://kwizbox-gh.fly.dev/quiz/pack', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"limit":12}',
  })
  assert.equal(input.method, 'POST')
  assert.equal(input.body, '{"limit":12}')
  assert.equal(input.headers['content-type'], 'application/json')
  assert.equal(result.headers.get('X-Quiz-Attempt-Id'), 'opaque-attempt')
  assert.deepEqual(await result.json(), [{ id: 1 }])
  const failure = createNativeTransport({ async request() { throw new Error('Native request failed') } })
  await assert.rejects(failure.request(input.url), /Native request failed/)
})

test('native HTTP keeps 401/204 semantics and text exports', async () => {
  for (const response of [
    { status: 401, headers: {}, body: '{"detail":"Session expired"}' },
    { status: 204, headers: {}, body: '' },
    { status: 200, headers: { 'content-type': 'text/csv' }, body: 'nickname,score\nTest,10\n' },
  ]) {
    const client = createNativeTransport({ request: async () => response })
    const result = await client.request('https://kwizbox-gh.fly.dev/auth/me')
    assert.equal(result.status, response.status)
    assert.equal(await result.text(), response.body)
  }
})

test('aborted requests call native cancellation and ignore a late response', async () => {
  let complete
  let requestId
  const cancelled = []
  const client = createNativeTransport({
    request({ id }) { requestId = id; return new Promise(resolve => { complete = resolve }) },
    async cancelRequest({ id }) { cancelled.push(id) },
  })
  const controller = new AbortController()
  const result = client.request('https://kwizbox-gh.fly.dev/quiz/pack', { signal: controller.signal })
  controller.abort()
  await assert.rejects(result, { name: 'AbortError' })
  assert.deepEqual(cancelled, [requestId])
  complete({ status: 200, headers: {}, body: '[]' })
  await tick()
  await assert.rejects(client.request('https://kwizbox-gh.fly.dev/auth/me', { signal: controller.signal }), { name: 'AbortError' })
  assert.equal(cancelled.length, 1)
})

function socketFixture() {
  let listener
  let connected
  const removed = []
  const sent = []
  const closed = []
  const bridge = {
    async addListener(name, handler) {
      assert.equal(name, 'socketEvent')
      listener = handler
      return { async remove() { removed.push(true) } }
    },
    async connectSocket(options) { assert.ok(listener); connected = options },
    async sendSocket(data) { sent.push(data) },
    async closeSocket(data) { closed.push(data) },
  }
  return { client: createNativeTransport(bridge), bridge, removed, sent, closed,
    event: (type, values = {}) => listener({ id: connected.id, type, ...values }),
    foreignEvent: () => listener({ id: 'another-socket', type: 'message', data: 'wrong' }),
  }
}

test('native socket listener precedes connection and filters other sockets', async () => {
  const f = socketFixture()
  const ws = f.client.socket('wss://kwizbox-gh.fly.dev/ws/duel/ABC123?nickname=Player')
  const messages = []
  let opens = 0
  ws.onopen = () => { opens++ }
  ws.onmessage = event => messages.push(event.data)
  assert.throws(() => ws.send('early'), /not connected/)
  await tick()
  f.event('open')
  f.foreignEvent()
  f.event('message', { data: '{"type":"joined"}' })
  ws.send('{"type":"progress","index":1}')
  assert.equal(opens, 1)
  assert.equal(ws.readyState, 1)
  assert.deepEqual(messages, ['{"type":"joined"}'])
  assert.equal(f.sent[0].data, '{"type":"progress","index":1}')
  f.event('close', { code: 1001, reason: 'App paused' })
  assert.equal(ws.readyState, 3)
  assert.equal(f.removed.length, 1)
  ws.close()
  assert.equal(f.removed.length, 1)
})

test('closing before listener registration prevents a leaked native socket', async () => {
  const f = socketFixture()
  const ws = f.client.socket('wss://kwizbox-gh.fly.dev/ws/duel/ABC123')
  let closes = 0
  ws.onclose = () => { closes++ }
  ws.close()
  await tick()
  assert.equal(ws.readyState, 3)
  assert.equal(closes, 1)
  assert.equal(f.removed.length, 1)
  assert.equal(f.closed.length, 1)
})

test('native connection failure closes once and releases listener', async () => {
  const f = socketFixture()
  f.bridge.connectSocket = async () => { throw new Error('TLS unavailable') }
  const ws = f.client.socket('wss://kwizbox-gh.fly.dev/ws/duel/ABC123')
  let errors = 0
  let closes = 0
  ws.onerror = () => { errors++ }
  ws.onclose = () => { closes++ }
  await tick()
  assert.equal(errors, 1)
  assert.equal(closes, 1)
  assert.equal(f.removed.length, 1)
})

const mediaUrl = 'https://kwizbox-gh.fly.dev/media/questions/pixel.png'
const mediaResult = (bytes, headers = {}) => ({
  status: 200,
  headers: { 'content-type': 'image/png', 'content-length': String(bytes.length), ...headers },
  base64: Buffer.from(bytes).toString('base64'),
})

test('public native media preserves exact binary bytes and excludes all credential metadata', async () => {
  const bytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00, 0x80, 0x0a])
  let input
  const client = createNativeTransport({
    async getPublicMedia(value) {
      input = value
      return mediaResult(bytes, { 'set-cookie': 'kwizbox_access=secret', authorization: 'Bearer secret' })
    },
  })
  const response = await client.publicMedia(mediaUrl, {
    method: 'GET', credentials: 'omit', mode: 'cors', redirect: 'error',
  })
  assert.deepEqual(Object.keys(input).sort(), ['id', 'url'])
  assert.equal(input.url, mediaUrl)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.equal(response.headers.get('content-length'), String(bytes.length))
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal(response.headers.get('authorization'), null)
  const blob = await response.blob()
  assert.equal(blob.type, 'image/png')
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), bytes)
})

test('native public media rejects caller credentials, headers, body, methods and redirects', async () => {
  let calls = 0
  const client = createNativeTransport({ async getPublicMedia() { calls++; return mediaResult([1]) } })
  for (const options of [
    { method: 'POST' }, { body: '' }, { body: null }, { credentials: 'include' },
    { headers: { Authorization: 'Bearer secret' } }, { headers: { Cookie: 'secret' } },
    { headers: { Accept: 'image/png' } }, { redirect: 'follow' },
  ]) {
    await assert.rejects(client.publicMedia(mediaUrl, options), /anonymous GET/)
  }
  assert.equal(calls, 0)
})

test('native public media rejects malformed, oversized and unsupported responses', async () => {
  const limit = 5 * 1024 * 1024
  const responses = [
    { ...mediaResult([1]), status: 302 },
    mediaResult([1], { 'content-type': 'text/html' }),
    { ...mediaResult([1]), base64: '****' },
    { ...mediaResult([1]), base64: 'AA=A' },
    { ...mediaResult([1]), base64: 'A'.repeat(4 * Math.ceil(limit / 3) + 4) },
    mediaResult([]),
    mediaResult([1, 2], { 'content-length': '1' }),
    mediaResult(new Uint8Array(limit + 1)),
  ]
  for (const result of responses) {
    const client = createNativeTransport({ async getPublicMedia() { return result } })
    await assert.rejects(client.publicMedia(mediaUrl), /Native image/)
  }
})

test('aborted native media cancels its call and ignores late binary responses', async () => {
  let complete
  let requestId
  const cancelled = []
  const client = createNativeTransport({
    getPublicMedia({ id }) { requestId = id; return new Promise(resolve => { complete = resolve }) },
    async cancelRequest({ id }) { cancelled.push(id) },
  })
  const controller = new AbortController()
  const pending = client.publicMedia(mediaUrl, { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.deepEqual(cancelled, [requestId])
  complete(mediaResult([0x89, 0xff]))
  await tick()
  await assert.rejects(client.publicMedia(mediaUrl, { signal: controller.signal }), { name: 'AbortError' })
  assert.equal(cancelled.length, 1)
})

test('ordinary browser public media keeps the caller strict CORS and omit policy', async () => {
  const originalFetch = globalThis.fetch
  const options = { method: 'GET', credentials: 'omit', mode: 'cors', redirect: 'error' }
  try {
    globalThis.fetch = async (url, received) => {
      assert.equal(url, mediaUrl)
      assert.strictEqual(received, options)
      return new Response('image', { headers: { 'content-type': 'image/svg+xml' } })
    }
    assert.equal(await (await publicMediaFetch(mediaUrl, options)).text(), 'image')
  } finally { globalThis.fetch = originalFetch }
})

test('native public media failure never retries through browser fetch', async () => {
  const originalFetch = globalThis.fetch
  let browserCalls = 0
  try {
    globalThis.fetch = async () => { browserCalls++; throw new Error('Unexpected browser retry') }
    const client = createNativeTransport({ async getPublicMedia() { throw new Error('Native media TLS failure') } })
    await assert.rejects(client.publicMedia(mediaUrl), /Native media TLS failure/)
    assert.equal(browserCalls, 0)
  } finally { globalThis.fetch = originalFetch }
})
