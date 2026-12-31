import assert from 'node:assert/strict'
import test from 'node:test'
import { canReport, reportReasons, reviewDecision } from '../src/questionReports.js'

test('a completed online round needs the matching player and issued attempt', () => {
  const result = { session_id: 14, _owner_id: 1 }
  const attempt = 'a'.repeat(64)
  for (const is_guest of [true, false]) {
    const player = { id: 1, is_guest }
    assert.equal(canReport(result, player, attempt), true)
    assert.equal(canReport({ ...result, daily: true }, player, attempt), true)
    for (const change of [{ session_id: null }, { _owner_id: 3 }, { _owner_id: null },
      { challenge: { code: 'BGS345' } }, { offline: true }, { unofficial: true }]) {
      assert.equal(canReport({ ...result, ...change }, player, attempt), false)
    }
    for (const bad of [null, undefined, '123', 'z'.repeat(64)]) {
      assert.equal(canReport(result, player, bad), false)
    }
  }
  assert.equal(canReport(result, null, attempt), false)
  assert.equal(canReport(undefined, { id: 1 }, attempt), false)
  assert.deepEqual(Object.keys(reportReasons), ['answer', 'explanation', 'wording', 'level', 'media'])
})

test('review requires an explicit check and keeps the displayed revision', () => {
  const item = { status: 'open', revision: 2 }
  for (const status of ['verified', 'needs_fix']) {
    assert.equal(reviewDecision(item, status, false), null)
    assert.deepEqual(reviewDecision(item, status, true), { status, revision: 2, checked: true })
  }
  for (const status of ['open', 'publish', 'retested']) {
    assert.equal(reviewDecision(item, status, true, '123'), null)
  }
})

test('a correction needs a positive PR number and a confirmed retest', () => {
  const fix = { status: 'needs_fix', revision: 1 }
  for (const invalid of ['', '0', '-5', '1.5', '5e2', '2147483648', 'large']) {
    assert.equal(reviewDecision(fix, 'retested', true, invalid), null)
  }
  assert.equal(reviewDecision(fix, 'retested', false, '12'), null)
  assert.deepEqual(reviewDecision(fix, 'retested', true, '12'), {
    status: 'retested', revision: 1, checked: true, correction_pr: 12,
  })
  for (const status of ['needs_fix', 'retested', 'verified']) {
    const item = { status, revision: 3 }
    assert.equal(reviewDecision(item, 'verified', true), null)
    assert.deepEqual(reviewDecision(item, 'open', false), { status: 'open', revision: 3, checked: false })
  }
})
