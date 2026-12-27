import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('app-authored interface text and styles do not use emoji glyphs', () => {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const files = readdirSync(join(root, 'src'), { recursive: true })
    .filter(path => /\.(?:jsx?|css|svg)$/.test(path))
    .map(path => join('src', path))
  for (const file of ['index.html', 'public/favicon.svg', ...files]) {
    const source = readFileSync(join(root, file), 'utf8')
    assert.doesNotMatch(source, /[\p{Emoji_Presentation}\uFE0F\u20E3]/u, file)
  }
})
