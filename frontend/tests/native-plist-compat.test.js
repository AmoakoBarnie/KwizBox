import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const capacitor = dirname(require.resolve('@capacitor/cli/package.json'))
const nativeRun = dirname(createRequire(join(capacitor, 'package.json')).resolve('native-run/package.json'))

test('Capacitor Cordova reads ordinary Info.plist values on Node', async () => {
  const fixture = await mkdtemp(join(tmpdir(), 'kwizbox-plist-'))
  try {
    await writeFile(join(fixture, 'Info.plist'), '<?xml version="1.0"?><plist version="1.0"><dict><key>Example</key><array><string>existing</string></array></dict></plist>')
    const { logCordovaManualSteps } = require(join(capacitor, 'dist/cordova.js'))
    const { logger } = require(join(capacitor, 'dist/log.js'))
    const foundWarning = Promise.withResolvers()
    const mock = test.mock.method(logger, 'warn', foundWarning.resolve)
    const plugin = { id: 'test-fixture', xml: { platform: [{
      $: { name: 'ios' },
      'config-file': [{ $: { target: 'Info.plist', parent: 'Example' }, array: [{ string: ['existing', 'new-value'] }] }],
    }] } }
    const timer = setTimeout(() => foundWarning.reject(new Error('No Cordova Info.plist result')), 3000)
    try {
      await logCordovaManualSteps([plugin], { ios: { name: 'ios', nativeTargetDirAbs: fixture }, app: { extConfig: {} } }, 'ios')
      const warning = await foundWarning.promise
      assert.match(warning, /<string>new-value<\/string>/)
      assert.doesNotMatch(warning, /<string>existing<\/string>/)
    } finally {
      clearTimeout(timer)
      mock.mock.restore()
    }
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test('native-run writes and reads an ordinary XML plist without devices', () => {
  const { UsbmuxProtocolReader, UsbmuxProtocolWriter } = require(join(nativeRun, 'dist/ios/lib/protocol/usbmux.js'))
  const parts = []
  const writer = new UsbmuxProtocolWriter()
  writer.write({ write: part => parts.push(Buffer.from(part)) }, { messageType: 'ListDevices' })
  const reader = new UsbmuxProtocolReader(() => {})
  assert.equal(reader.parseHeader(parts[0]), parts[1].length)
  assert.equal(reader.parseBody(parts[1]).MessageType, 'ListDevices')
})
