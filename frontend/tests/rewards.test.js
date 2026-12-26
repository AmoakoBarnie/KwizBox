import test from 'node:test'
import assert from 'node:assert/strict'
import {
  coinsLabel,
  earnedCoins,
  firstCorrectProgress,
  walletBalance,
} from '../src/rewards.js'

test('coinsLabel pluralizes and sanitizes', () => {
  assert.equal(coinsLabel(1), '1 KwizCoin')
  assert.equal(coinsLabel(0), '0 KwizCoins')
  assert.equal(coinsLabel(7), '7 KwizCoins')
  assert.equal(coinsLabel(2.9), '2 KwizCoins')
  assert.equal(coinsLabel(-3), '0 KwizCoins')
  assert.equal(coinsLabel('nope'), '0 KwizCoins')
  assert.equal(coinsLabel(undefined), '0 KwizCoins')
})

test('earnedCoins reads only the server submit block', () => {
  assert.equal(earnedCoins({ coins_earned: 3 }), 3)
  assert.equal(earnedCoins({ coins_earned: 0 }), 0)
  assert.equal(earnedCoins({ balance: 9 }), 0)
  assert.equal(earnedCoins(null), 0)
  assert.equal(earnedCoins(undefined), 0)
})

test('walletBalance returns null when the server sent no wallet', () => {
  assert.equal(walletBalance({ balance: 12 }), 12)
  assert.equal(walletBalance({ balance: 0 }), 0)
  assert.equal(walletBalance({ coins_earned: 1 }), null)
  assert.equal(walletBalance(null), null)
  assert.equal(walletBalance({ balance: 'rich' }), null)
  assert.equal(walletBalance({ balance: -4 }), 0)
})

test('firstCorrectProgress clamps today to the daily cap', () => {
  assert.deepEqual(
    firstCorrectProgress({ first_correct_today: 4, first_correct_daily_cap: 10 }),
    { today: 4, cap: 10 },
  )
  assert.deepEqual(
    firstCorrectProgress({ first_correct_today: 99, first_correct_daily_cap: 10 }),
    { today: 10, cap: 10 },
  )
  assert.equal(firstCorrectProgress({ first_correct_today: 1 }), null)
  assert.equal(firstCorrectProgress(null), null)
})
