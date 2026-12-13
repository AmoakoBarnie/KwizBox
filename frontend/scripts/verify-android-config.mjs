import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export function verifyAndroidConfig(config) {
  assert.equal(config.appId, 'com.kwizbox.app', 'The installed application identity must remain stable')
  assert.equal(config.webDir, 'dist', 'Android must contain the production web build')
  assert.equal(config.loggingBehavior, 'none', 'Bridge calls may contain passwords; never log their arguments')
  assert.equal(config.android?.loggingBehavior ?? 'none', 'none')
  assert.equal(config.server?.hostname, 'localhost')
  assert.equal(config.server?.androidScheme, 'https')
  assert.equal(config.server?.cleartext, false)
  for (const option of ['url', 'scheme', 'allowNavigation']) {
    assert.equal(Object.hasOwn(config.server, option), false, `Do not ship server.${option}`)
  }
  assert.notEqual(config.android?.allowMixedContent, true)
  assert.equal(config.plugins?.CapacitorHttp?.enabled, false, 'Keep automatic native HTTP patching disabled')
  assert.equal(config.plugins?.CapacitorCookies?.enabled, false, 'Keep automatic document.cookie patching disabled')
  assert.equal(JSON.stringify(config).includes('${'), false, 'Capacitor JSON does not interpolate environment variables')
}

async function main() {
  const frontend = fileURLToPath(new URL('../', import.meta.url))
  const source = JSON.parse(await readFile(path.join(frontend, 'capacitor.config.json'), 'utf8'))
  verifyAndroidConfig(source)
  const index = await readFile(path.join(frontend, 'dist/index.html'), 'utf8')
  assert.match(index, /<script[^>]+src=["']\/assets\//, 'Build the application before syncing Android')
  assert.match(index, /Content-Security-Policy/, 'The Android bundle must contain its reviewed security policy')
  const metadata = JSON.parse(await readFile(path.join(frontend, 'dist/kwizbox-build.json'), 'utf8'))
  assert.equal(metadata.schemaVersion, 1)
  assert.equal(metadata.platform, 'android')
  assert.equal(metadata.apiOrigin, 'https://kwizbox-gh.fly.dev')
  assert.equal(metadata.serviceWorker, false,
    'The bundled Android shell must never emit a service worker')
  assert.doesNotMatch(index, /serviceWorker\.register|navigator\.serviceWorker\.register/,
    'The Android shell must not register a web service worker')
  if (process.argv.includes('--synced')) {
    const copied = JSON.parse(await readFile(path.join(frontend, 'android/app/src/main/assets/capacitor.config.json'), 'utf8'))
    verifyAndroidConfig(copied)
    assert.deepEqual(copied, source, 'Run npx cap sync android after changing Capacitor configuration')
    assert.equal(await readFile(path.join(frontend, 'android/app/src/main/assets/public/index.html'), 'utf8'), index,
      'The native app must contain the current production build')
    assert.deepEqual(JSON.parse(await readFile(path.join(frontend, 'android/app/src/main/assets/public/kwizbox-build.json'), 'utf8')), metadata)
  }
  console.log(`Android bundled configuration verified${process.argv.includes('--synced') ? ' (including synced assets)' : ''}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
