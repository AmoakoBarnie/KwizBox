import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { canWear, defaultLook, uniformFor } from '../src/avatarStyles.js'
import { clearDeviceLooks, clearLooks, preset, readLooks, updateLooks } from '../src/avatarWardrobe.js'
import { KNOWN_THEMES } from '../src/rewards.js'

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
beforeEach(() => {
  const storage = {
    getItem(key) { return this[key] ?? null },
    setItem(key, value) { this[key] = value },
    removeItem(key) { delete this[key] },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
})
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else delete globalThis.localStorage
})

const first = preset(defaultLook, 'classic')
const extra = preset({ ...defaultLook, outfit: 'heritage' }, 'sunset')

test('six different scenes fit, a duplicate moves to the front and a seventh cannot evict a look', () => {
  for (const id of KNOWN_THEMES) updateLooks(1, preset(defaultLook, id))
  assert.equal(readLooks(1).length, 6)
  assert.deepEqual(updateLooks(1, first)[0], first)
  assert.equal(updateLooks(1, extra), null)
  assert.equal(readLooks(1).length, 6)
  assert.equal(updateLooks(1, first, true).length, 5)
  assert.equal(updateLooks(1, extra).length, 6)
  assert.equal(updateLooks(1, first, true).length, 6)
})

test('wardrobe isolation, sign-out and clearing local data leave other preferences alone', () => {
  localStorage.setItem('family', 'stay')
  updateLooks(41, first)
  assert.deepEqual(readLooks(42), [])
  updateLooks(42, extra)
  clearLooks(41)
  assert.deepEqual(readLooks(41), [])
  assert.deepEqual(readLooks(42), [extra])
  assert.throws(() => readLooks(undefined))
  clearDeviceLooks()
  assert.deepEqual(readLooks(42), [])
  assert.equal(localStorage.getItem('family'), 'stay')
})

test('stored input cannot add fields, inject invalid options or authorize a paid uniform', () => {
  const paid = { ...defaultLook, outfit: 'ocean', owned: true, class_level: 'S3' }
  localStorage.setItem('kwizbox_looks_v1:1', JSON.stringify([
    { look: paid, scene: 'classic', price: 0 }, { ...first, scene: 'unknown' },
    { ...first, look: { ...defaultLook, hat: 'invalid' } }, null, {}, { look: paid, scene: 'classic' },
  ]))
  assert.deepEqual(readLooks(1), [{ look: { ...defaultLook, outfit: 'ocean' }, scene: 'classic' }])
  assert.equal(canWear(uniformFor(readLooks(1)[0].look.outfit), null), false)
  assert.equal(uniformFor('heritage').id, 'heritage')
  assert.ok(canWear(uniformFor('heritage'), null))
})

test('broken, disabled or full storage never reports success or clears a previous look', () => {
  localStorage.setItem('kwizbox_looks_v1:1', '{')
  assert.throws(() => updateLooks(1, extra))
  clearLooks(1)
  updateLooks(1, first)
  localStorage.setItem = () => { throw new Error('full') }
  assert.throws(() => updateLooks(1, extra), /full/)
  assert.deepEqual(readLooks(1), [first])
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('blocked') } })
  assert.throws(() => readLooks(1), /blocked/)
})
