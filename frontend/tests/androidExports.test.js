import test from 'node:test'
import assert from 'node:assert/strict'

// Isolated Node process with the Capacitor Android bridge contract.
const calls = []
globalThis.androidBridge = {}
globalThis.Capacitor = {
  PluginHeaders: [{ name: 'KwizBoxExports', methods: ['save', 'share'].map(name => ({ name, rtype: 'promise' })) }],
  nativePromise(plugin, method, options) {
    calls.push({ plugin, method, options })
    return Promise.resolve({ cancelled: options.filename === 'cancel.png' })
  },
}
globalThis.FileReader = class {
  async readAsDataURL(blob) {
    this.result = 'data:;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64')
    this.onload()
  }
}
const { nativeExports, downloadBlob, shareResult } = await import('../src/exports.js')

test('Android exports send exact file bytes to the picker and share sheet', async () => {
  assert.equal(nativeExports, true)
  for (const filename of ['scores.csv', 'profile.json', 'result.png']) {
    await downloadBlob(new Blob(['KwizBox']), filename)
    assert.deepEqual(calls.pop(), {
      plugin: 'KwizBoxExports', method: 'save', options: { filename, data: 'S3dpekJveA==' },
    })
  }
  await shareResult('Score', new Blob(['KwizBox']))
  assert.deepEqual(calls.pop().options, { text: 'Score', png: 'S3dpekJveA==' })
  await shareResult('Score')
  assert.deepEqual(calls.pop().options, { text: 'Score' })
})

test('cancelled and oversized files never report save success', async () => {
  await assert.rejects(downloadBlob(new Blob(['x']), 'cancel.png'), { name: 'AbortError' })
  const count = calls.length
  await assert.rejects(downloadBlob({ size: 8388609 }, 'result.png'), /8 MB/)
  assert.equal(calls.length, count)
})
