import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dailyPlan, learningPath, masteryMap, percentage, practiceUrl, revisionTopics, topicKey, weeklyReport,
} from '../src/learning.js'

function topic(name, answered = 0, correct = 0, subject = 'Mathematics') {
  return { topic: name, subject, questions_answered: answered, correct, mastered: false,
    today: 0, today_correct: 0, mastery_score: 0, available: 3 }
}

test('the journey honours server mastery, separates subjects and identifies exactly one next step', () => {
  const topics = [topic('Number'), topic('Patterns', 4, 4), topic('Shapes', 10, 3),
    { ...topic('Data', 10, 9), mastered: true }, topic('Data', 6, 0, 'Computing')]
  assert.deepEqual(learningPath(topics, 'Mathematics').map(t => [t.topic, t.status]), [
    ['Data', 'Completed'], ['Shapes', 'Current'], ['Patterns', 'In progress'], ['Number', 'Upcoming'],
  ])
  assert.deepEqual(learningPath([topics[3]], 'Mathematics').map(t => t.status), ['Completed'])
  assert.equal(learningPath(topics, 'Computing')[0].status, 'Current')
})

test('revision favours repeated difficulty, then recent unresolved errors, and skips untouched topics', () => {
  const topics = [topic('Number'), topic('Data', 1, 0), topic('Shapes', 10, 2),
    topic('Data', 10, 9, 'Computing'), topic('Patterns', 5, 4)]
  const results = revisionTopics(topics, [{ question: topics[3] }])
  assert.deepEqual(results.map(t => [t.subject, t.topic, t.misses]), [
    ['Mathematics', 'Shapes', 0], ['Mathematics', 'Data', 0], ['Computing', 'Data', 1],
  ])
})

test('daily activities remain stable as graded answers arrive and cover several subjects', () => {
  const topics = [topic('Shapes', 15, 9), topic('Data', 1, 1), topic('Patterns', 10, 2),
    topic('Plants', 0, 0, 'Science'), topic('Reading', 0, 0, 'English')]
  const input = { topics, today: '2026-12-26' }
  const before = dailyPlan(input)
  assert.equal(before[0].goal, 'Revise')
  assert.equal(before[0].topic, 'Patterns')
  assert.equal(before[1].goal, 'Explore')
  assert.equal(new Set(before.map(t => t.subject)).size, 3)
  const changed = topics.map(t => t.topic === before[0].topic
    ? { ...t, today: 5, today_correct: 4, correct: t.correct + 4, questions_answered: t.questions_answered + 5 }
    : t)
  const after = dailyPlan({ ...input, topics: changed })
  assert.deepEqual(before.map(topicKey), after.map(topicKey))
  assert.deepEqual(after.map(t => t.done), [true, false, false])
  assert.deepEqual(dailyPlan({ ...input, topics: [] }), [])
  assert.equal(dailyPlan({ ...input, topics: [topics[0]] }).length, 1)
})

test('new and strong topics rotate daily even when there is no weak topic', () => {
  for (const n of [0, 10]) {
    const topics = ['Number', 'Data', 'Shapes', 'Patterns'].map(t => topic(t, n, n))
    const plans = ['2026-12-31', '2027-01-01'].map(today => dailyPlan({ today, topics }))
    assert.notEqual(plans[0][0].topic, plans[1][0].topic)
    assert.equal(new Set(plans[0].map(topicKey)).size, 3)
  }
})

test('mastery map distinguishes insufficient data from a weakness or strength', () => {
  const subjects = [topic('Data', 3, 0), topic('Reading', 10, 9, 'English'), topic('Plants', 8, 1, 'Science')]
  const map = masteryMap({ subjects, topics: [...subjects, topic('Code', 0, 0, 'Computing')] })
  assert.deepEqual(map.map(row => row.label), ['Strength', 'Revise', 'Getting started', 'New'])
  assert.equal(percentage(0, 0), '—')
  assert.equal(percentage(0, 4), '0%')
})

test('rolling UTC weeks weight short rounds correctly, crossing years without inventing improvements', () => {
  const input = [
    { day: '2025-12-19', sessions: 1, correct: 0, total: 100 },
    { day: '2025-12-20', sessions: 2, correct: 1, total: 4 },
    { day: '2025-12-27', sessions: 1, correct: 1, total: 1 },
    { day: '2026-01-02', sessions: 2, correct: 3, total: 9 },
    { day: '2026-01-03', sessions: 1, correct: 12, total: 12 },
  ]
  const { current, previous, change } = weeklyReport('2026-01-02', input)
  assert.equal(current.accuracy, 0.4)
  assert.equal(current.active, 2)
  assert.equal(current.sessions, 3)
  assert.equal(current.days.length, 7)
  assert.equal(previous.accuracy, 0.25)
  assert.equal(change, 15)
  assert.equal(weeklyReport('2026-01-02', input.slice(2)).change, null)
  assert.equal(weeklyReport('2026-01-02', []).current.accuracy, null)
})

test('practice links preserve filters, including punctuation, without competition flags', () => {
  const row = topic('Trade & exchange + taxes?', 3, 1, 'Social Studies')
  const link = new URL(practiceUrl('S1', row), 'https://example.test')
  assert.equal(link.pathname, '/quiz')
  assert.deepEqual(Object.fromEntries(link.searchParams), {
    class_level: 'S1', subject: row.subject, topic: row.topic, practice: 'short',
  })
})
