import test from 'node:test'
import assert from 'node:assert/strict'
import { createSessionQueue } from '../src/sessionQueue.js'

test('identity changes cannot overlap and late logout cannot clear a newer login', async () => {
  const queue = createSessionQueue()
  const events = []
  let finishLogout
  let cookie = 'old-user'
  const logout = queue(async () => {
    events.push('logout started')
    await new Promise(resolve => { finishLogout = resolve })
    cookie = null
    events.push('logout finished')
  })
  const login = queue(async () => {
    events.push('login started')
    cookie = 'new-user'
  })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(events, ['logout started'])
  finishLogout()
  await Promise.all([logout, login])
  assert.deepEqual(events, ['logout started', 'logout finished', 'login started'])
  assert.equal(cookie, 'new-user')
})

test('a failed session mutation reports its own error and does not deadlock the queue', async () => {
  const queue = createSessionQueue()
  const rejected = queue(async () => { throw new Error('Network unavailable') })
  const next = queue(async () => 'recovered')
  await assert.rejects(rejected, /Network unavailable/)
  assert.equal(await next, 'recovered')
})
