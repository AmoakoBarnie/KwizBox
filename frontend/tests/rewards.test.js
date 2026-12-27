import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyShopTheme,
  coinsLabel,
  earnedCoins,
  firstCorrectProgress,
  missionCoins,
  missionFraction,
  personalRecordsOf,
  rankEntryForSubject,
  rankForSubject,
  sanitizeMissions,
  serverBadgeIds,
  syncShopThemeForSession,
  shopThemes,
  subjectRanksList,
  totalEarnedCoins,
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

test('missionCoins and totalEarnedCoins read the merged submit block', () => {
  assert.equal(missionCoins({ mission_coins: 5 }), 5)
  assert.equal(missionCoins({ coins_earned: 4 }), 0)
  assert.equal(missionCoins(null), 0)
  // Stage 2 merged block: server total wins.
  assert.equal(totalEarnedCoins({ coins_earned: 4, mission_coins: 5, total_coins_earned: 9 }), 9)
  // Stage 1-shaped payload without the merged fields still adds up.
  assert.equal(totalEarnedCoins({ coins_earned: 4 }), 4)
  assert.equal(totalEarnedCoins({ coins_earned: 4, mission_coins: 5 }), 9)
  assert.equal(totalEarnedCoins(null), 0)
})

test('sanitizeMissions drops malformed rows and clamps progress', () => {
  assert.deepEqual(sanitizeMissions(null), [])
  assert.deepEqual(sanitizeMissions({}), [])
  const missions = sanitizeMissions({
    missions: [
      {
        id: 3, period_kind: 'daily', mission_kind: 'distinct_answered',
        title: 'Answer 8 different questions', description: 'Every different question counts once per period.',
        subject: null, target: 8, progress: 5, status: 'active', reward_coins: 5,
      },
      {
        id: 4, period_kind: 'weekly', mission_kind: 'active_days',
        title: 'Play on 3 different days', subject: null, target: 3, progress: 99,
        status: 'completed', reward_coins: 20,
      },
      { nope: true },
      null,
      'junk',
      { id: 9, period_kind: 'daily', mission_kind: 'x', target: 0, progress: 0 },
    ],
  })
  assert.equal(missions.length, 2)
  assert.equal(missions[0].progress, 5)
  assert.equal(missions[0].status, 'active')
  assert.equal(missions[1].progress, 3, 'progress clamps to target')
  assert.equal(missions[1].period_kind, 'weekly')
  assert.equal(missionFraction(missions[0]), 5 / 8)
  assert.equal(missionFraction(missions[1]), 1)
  assert.equal(missionFraction(null), 0)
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

test('serverBadgeIds prefers the server list and ignores junk', () => {
  assert.equal(serverBadgeIds(null), null)
  assert.equal(serverBadgeIds({}), null)
  assert.equal(serverBadgeIds({ achievements: 'nope' }), null)
  assert.deepEqual(
    serverBadgeIds({ achievements: [{ badge_id: 'first_quiz', earned_at: 1 }, { bad: true }, null] }),
    ['first_quiz'],
  )
  assert.deepEqual(serverBadgeIds({ achievements: [] }), [])
})

test('subject ranks sanitize and look up by class and subject', () => {
  const rewards = {
    subject_ranks: [
      {
        class_level: 'B9', subject: 'Mathematics', rank: 'Explorer',
        distinct_correct: 35, distinct_seen: 40,
        adjusted_accuracy_percent: 75, mastered_topics: 3,
        pool_size: 46, topics_in_pool: 3,
        next_rank: {
          name: 'Scholar', min_distinct_seen: 20, min_distinct_correct: 12,
          min_adjusted_accuracy_percent: 65, min_mastered_topics: 1,
        },
      },
      { class_level: 'B9', subject: 'Science', rank: null, distinct_seen: 3 },
      'junk',
    ],
  }
  const ranks = subjectRanksList(rewards)
  assert.equal(ranks.length, 2)
  assert.equal(rankForSubject(rewards, 'B9', 'Mathematics'), 'Explorer')
  assert.equal(rankForSubject(rewards, 'B9', 'Science'), null)
  assert.equal(rankForSubject(rewards, 'B4', 'Mathematics'), null)
  assert.equal(rankForSubject(null, 'B9', 'Mathematics'), null)
  // Pool-scaled explanation fields pass through sanitized.
  assert.equal(ranks[0].pool_size, 46)
  assert.equal(ranks[0].topics_in_pool, 3)
  assert.equal(ranks[0].next_rank.name, 'Scholar')
  assert.equal(ranks[0].next_rank.min_distinct_correct, 12)
  assert.equal(ranks[1].next_rank, null)
  assert.equal(rankEntryForSubject(rewards, 'B9', 'Mathematics').pool_size, 46)
})

test('personalRecordsOf sanitizes the server record block', () => {
  assert.equal(personalRecordsOf(null), null)
  assert.equal(personalRecordsOf({}), null)
  const records = personalRecordsOf({
    personal_records: {
      sessions_completed: 4, best_score: 999, best_accuracy_percent: 100.0,
      perfect_runs: 1, longest_quiz_streak: 5, best_day_score: 1099,
    },
  })
  assert.equal(records.best_score, 999)
  assert.equal(records.perfect_runs, 1)
  assert.equal(records.best_accuracy_percent, 100)
  assert.equal(records.best_day_score, 1099)
  assert.equal(records.comparable_min_questions, 10)
})

test('personalRecordsOf keeps best accuracy empty until a qualifying round', () => {
  const records = personalRecordsOf({
    personal_records: {
      sessions_completed: 2, best_score: 120, best_accuracy_percent: null,
      perfect_runs: 0, longest_quiz_streak: 5, best_day_score: 120,
      comparable_min_questions: 10,
    },
  })
  assert.equal(records.best_accuracy_percent, null)
  assert.equal(records.comparable_min_questions, 10)
  assert.equal(records.best_day_score, 120)
})

test('shopThemes sanitizes the server catalogue and equipped theme', () => {
  assert.equal(shopThemes(null), null)
  assert.equal(shopThemes({}), null)
  assert.equal(shopThemes({ balance: 10 }), null)
  const shop = shopThemes({
    themes: {
      equipped_theme: 'ocean',
      balance: 160,
      themes: [
        { id: 'classic', price: 0, owned: true },
        { id: 'ocean', price: 40, owned: true },
        { id: 'neon', price: 120, owned: false },
        { id: 'galaxy', price: 10, owned: true },
        { id: 42, price: 5, owned: true },
        'junk',
      ],
    },
  })
  assert.equal(shop.equippedTheme, 'ocean')
  assert.deepEqual(shop.catalog.map((t) => t.id), ['classic', 'ocean', 'neon'])
  assert.equal(shop.catalog[1].price, 40)
  assert.equal(shop.catalog[1].owned, true)
  assert.equal(shop.catalog[2].owned, false)
  // Unknown equipped values fall back to the free default theme.
  const fallback = shopThemes({ themes: { equipped_theme: 'galaxy', themes: [] } })
  assert.equal(fallback.equippedTheme, 'classic')
  assert.deepEqual(fallback.catalog, [])
  const missing = shopThemes({ themes: { themes: [{ id: 'mono', price: '30' }] } })
  assert.equal(missing.equippedTheme, 'classic')
  assert.equal(missing.catalog[0].price, 30)
  assert.equal(missing.catalog[0].owned, false)
})

test('applyShopTheme validates ids and never throws without a DOM', () => {
  assert.equal(applyShopTheme('ocean'), 'ocean')
  assert.equal(applyShopTheme('galaxy'), 'classic')
  assert.equal(applyShopTheme(null), 'classic')
})

test('syncShopThemeForSession dresses the device in the session theme or Classic', () => {
  const attrs = {}
  const store = {}
  globalThis.document = {
    documentElement: {
      setAttribute: (k, v) => { attrs[k] = v },
      removeAttribute: (k) => { delete attrs[k] },
    },
  }
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v) },
    removeItem: (k) => { delete store[k] },
  }
  try {
    // Rewards account with Ocean equipped: attribute + stored pick set.
    const shop = syncShopThemeForSession({ themes: { equipped_theme: 'ocean', themes: [] } })
    assert.equal(shop.equippedTheme, 'ocean')
    assert.equal(attrs['data-shop-theme'], 'ocean')
    assert.equal(store.kwiz_shop_theme, 'ocean')
    // Guest / rewards-off session: reset to Classic, pick cleared so a
    // paid theme cannot follow the device into another account.
    assert.equal(syncShopThemeForSession(null), null)
    assert.equal(attrs['data-shop-theme'], undefined)
    assert.equal(store.kwiz_shop_theme, undefined)
    // Rewards account with Classic equipped: also Classic.
    syncShopThemeForSession({ themes: { equipped_theme: 'classic', themes: [] } })
    assert.equal(attrs['data-shop-theme'], undefined)
  } finally {
    delete globalThis.document
    delete globalThis.localStorage
  }
})
