import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createHash } from 'node:crypto'

const source = fs.readFileSync(new URL('../../backend-rust/src/static_files.rs', import.meta.url), 'utf8')
const app = fs.readFileSync(new URL('../../backend-rust/src/app.rs', import.meta.url), 'utf8')
const script = source.match(/const SW_KILL: &str = r#"<script>([\s\S]*?)<\/script>"#;/)?.[1]
assert.ok(script, 'emitted recovery script exists')

test('emitted recovery JavaScript parses and matches its CSP hash', () => {
  new vm.Script(script)
  const hash = createHash('sha256').update(script).digest('base64')
  assert.ok(app.includes(`'sha256-${hash}'`), 'CSP must allow the exact emitted bytes')
})

test('recovery awaits unregister, preserves quiz parameters, and keeps offline media', async () => {
  const events = []
  let replaced
  const location = { href: 'https://example.test/quiz?challenge=ABCDEF&topic=Fractions#review', replace(url) { replaced = url; events.push('navigate') } }
  const context = vm.createContext({
    navigator: { serviceWorker: { controller: {}, getRegistrations: async () => [{ unregister: async () => { await Promise.resolve(); events.push('unregister') } }] } },
    caches: { keys: async () => ['workbox-precache-v1', 'kwizbox-offline-media', 'kwizbox-offline-media-generation'], delete: async key => { events.push(key); return true } },
    window: { location }, URL, Date: { now: () => 1234 },
  })
  new vm.Script(script).runInContext(context)
  await new Promise(resolve => setImmediate(resolve))
  const url = new URL(replaced)
  assert.equal(url.pathname, '/quiz')
  assert.equal(url.searchParams.get('challenge'), 'ABCDEF')
  assert.equal(url.searchParams.get('topic'), 'Fractions')
  assert.equal(url.searchParams.get('v'), '1234')
  assert.equal(url.hash, '#review')
  assert.ok(events.indexOf('unregister') < events.indexOf('navigate'))
  assert.ok(events.includes('workbox-precache-v1'))
  assert.ok(!events.includes('kwizbox-offline-media'))
  assert.ok(!events.includes('kwizbox-offline-media-generation'))
})

test('a failed worker cleanup does not enter a reload loop', async () => {
  let navigated = false
  new vm.Script(script).runInContext(vm.createContext({
    navigator: { serviceWorker: { controller: {}, getRegistrations: async () => { throw new Error('Unavailable') } } },
    window: { location: { href: 'https://example.test/', replace() { navigated = true } } }, URL,
  }))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(navigated, false)
})
