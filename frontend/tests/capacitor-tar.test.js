import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'

const require = createRequire(import.meta.url)
const cliPackage = require.resolve('@capacitor/cli/package.json')
const cliRequire = createRequire(cliPackage)
const { extractTemplate } = cliRequire('./dist/util/template.js')

test('the reviewed Capacitor template adapter uses the pinned patched tar', async () => {
  assert.equal(cliRequire('./package.json').version, '6.2.2')
  assert.equal(cliRequire('tar/package.json').version, '8.0.2')
})

test('Capacitor extracts its real Android templates through tar 8', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kwizbox-capacitor-tar-'))
  try {
    const assets = join(dirname(cliPackage), 'assets')
    const android = join(directory, 'android')
    const cordova = join(directory, 'cordova')
    await extractTemplate(join(assets, 'android-template.tar.gz'), android)
    await extractTemplate(join(assets, 'capacitor-cordova-android-plugins.tar.gz'), cordova)
    assert.match(await readFile(join(android, 'app', 'build.gradle'), 'utf8'), /com\.android\.application/)
    assert.match(await readFile(join(cordova, 'build.gradle'), 'utf8'), /com\.android\.library/)
    assert.ok((await readFile(join(android, 'gradlew'))).length > 0)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('Capacitor cleanup preserves literal paths and explicit glob matching', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kwizbox-capacitor-cleanup-'))
  const rimraf = cliRequire('rimraf').default
  try {
    const literal = join(directory, 'build{debug}')
    const survivor = join(directory, 'builddebug')
    await mkdir(literal)
    await mkdir(survivor)
    await writeFile(join(literal, 'old.txt'), 'remove only this directory')
    assert.equal(rimraf.sync(literal), true)
    await assert.rejects(access(literal), { code: 'ENOENT' })
    await access(survivor)

    const first = join(directory, 'first.tmp')
    const second = join(directory, 'second.tmp')
    const keep = join(directory, 'keep.txt')
    await Promise.all([first, second, keep].map(file => writeFile(file, 'fixture')))
    assert.equal(rimraf.sync(join(directory, '*.tmp'), { glob: true }), true)
    await assert.rejects(access(first), { code: 'ENOENT' })
    await assert.rejects(access(second), { code: 'ENOENT' })
    await access(keep)

    await writeFile(first, 'async fixture')
    assert.equal(await rimraf(join(directory, '*.tmp'), { glob: true }), true)
    await assert.rejects(access(first), { code: 'ENOENT' })
    await access(keep)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
