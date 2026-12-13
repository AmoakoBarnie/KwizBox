import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { verifyAndroidConfig } from '../scripts/verify-android-config.mjs'

const source = JSON.parse(readFileSync(new URL('../capacitor.config.json', import.meta.url)))

test('Android uses packaged assets with a fixed secure local origin', () => {
  assert.doesNotThrow(() => verifyAndroidConfig(source))
})

test('Android rejects remote, unresolved, cleartext and mixed-content configurations', () => {
  for (const server of [
    { url: '${VITE_API_URL}' }, { url: 'https://kwizbox-gh.fly.dev' },
    { androidScheme: 'http' }, { hostname: 'api.example.test' },
    { cleartext: true }, { allowNavigation: ['*'] }, { scheme: 'https' }
  ]) {
    assert.throws(() => verifyAndroidConfig({ ...source, server: { ...source.server, ...server } }))
  }
  assert.throws(() => verifyAndroidConfig({ ...source, android: { allowMixedContent: true } }))
})

test('Android keeps automatic HTTP and cookie patching disabled', () => {
  for (const name of ['CapacitorHttp', 'CapacitorCookies']) {
    assert.throws(() => verifyAndroidConfig({ ...source, plugins: { ...source.plugins, [name]: { enabled: true } } }))
  }
})
