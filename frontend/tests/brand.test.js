import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path, encoding) => readFile(new URL('../' + path, import.meta.url), encoding)

function checkPng(bytes, size) {
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [size, size])
}

test('the browser, installed app and result artwork share the quiz book', async () => {
  const index = await read('dist/index.html', 'utf8')
  const book = await read('dist/favicon.svg', 'utf8')
  const logo = await read('dist/kwizbox-logo.svg', 'utf8')
  assert.ok(index.includes('href="/favicon.svg?v=quiz-book"'))
  assert.ok(index.includes('href="/favicon.ico"'))
  assert.ok(index.includes('href="/apple-touch-icon.png"'))
  const artwork = book.slice(book.indexOf('<defs>'), book.lastIndexOf('</g>') + 4)
  assert.match(artwork, /<g id="quiz-book">/)
  assert.ok(logo.includes(artwork))
  const modes = await read('src/components/PlayModes.css', 'utf8')
  for (const color of ['#ffbf41', '#48dcb2', '#347dd7', '#10233f']) {
    assert.ok(modes.includes(color) && artwork.toLowerCase().includes(color), color)
  }
  const mono = await read('android/app/src/main/res/drawable/ic_launcher_monochrome.xml', 'utf8')
  assert.match(mono, /android:fillType="evenOdd"/)
  // A uniform tint should still leave both the letter and the question mark visible.
  for (const start of ['M38.8 24.4', 'M82.3 70']) {
    const path = artwork.split(' d="').find(d => d.startsWith(start))
    assert.ok(path && mono.includes(path.split('"')[0]))
  }
  const { icons } = JSON.parse(await read('dist/manifest.webmanifest'))
  assert.ok(icons.some(icon => icon.src === '/favicon.svg'))
  for (const [size, purpose] of [[192, 'any'], [512, 'any'], [512, 'maskable']]) {
    const icon = icons.find(item => item.sizes === size + 'x' + size && item.purpose === purpose)
    assert.equal(icon.type, 'image/png')
    checkPng(await read('dist' + icon.src), size)
  }
  checkPng(await read('dist/apple-touch-icon.png'), 180)
})

test('desktop fallback carries the three declared icon sizes', async () => {
  const bytes = await read('dist/favicon.ico')
  assert.equal(bytes.readUInt16LE(2), 1)
  assert.equal(bytes.readUInt16LE(4), 3)
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + index * 16
    assert.deepEqual([bytes[entry], bytes[entry + 1]], [size, size])
    const offset = bytes.readUInt32LE(entry + 12)
    checkPng(bytes.subarray(offset, offset + bytes.readUInt32LE(entry + 8)), size)
  }
})

test('Android launcher and splash artwork covers every density', async () => {
  const res = 'android/app/src/main/res/'
  assert.match(await read(res + 'drawable/splash.xml', 'utf8'), /@mipmap\/ic_launcher_foreground/)
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    const layers = await read(res + 'mipmap-anydpi-v26/' + name + '.xml', 'utf8')
    assert.ok(layers.includes('@mipmap/ic_launcher_foreground'))
    assert.ok(layers.includes('@drawable/ic_launcher_monochrome'))
  }
  assert.match(await read(res + 'drawable/ic_launcher_monochrome.xml', 'utf8'), /<vector /)
  for (const [density, scale] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const dir = res + 'mipmap-' + density + '/'
    checkPng(await read(dir + 'ic_launcher.png'), 48 * scale)
    checkPng(await read(dir + 'ic_launcher_round.png'), 48 * scale)
    checkPng(await read(dir + 'ic_launcher_foreground.png'), 108 * scale)
  }
})

test('link previews carry public app information and no private game state', async () => {
  const html = await read('dist/index.html', 'utf8')
  assert.ok(html.includes('property="og:url" content="https://kwizbox-gh.fly.dev/"'))
  for (const property of ['og:image', 'twitter:image']) {
    assert.ok(html.includes('"' + property + '" content="https://kwizbox-gh.fly.dev/kwizbox-quiz-book.png"'))
  }
  assert.match(html, /property="og:image:alt" content="[^"]*Basic 4 to SHS 3/)
  assert.match(html, /name="twitter:card" content="summary_large_image"/)
  const bytes = await read('dist/kwizbox-quiz-book.png')
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200, 630])
  const worker = await read('dist/sw.js', 'utf8')
  assert.ok(!worker.includes('/kwizbox-quiz-book.png'))
  assert.match(worker, /\/assets\/share-campus-[\w-]+\.js/)
})
