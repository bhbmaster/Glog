import assert from 'node:assert/strict'
import test from 'node:test'
import { blank, type Session } from '../src/model'
import { weeklyProgress } from '../src/weekly'

const visit = (date: string, extra: Partial<Session> = {}): Session => ({
  id: date,
  date,
  name: 'Visit',
  exercises: [],
  ...extra,
})
const settings = blank().settings

test('visits and activities count once per day, excluding active and future workouts', () => {
  const result = weeklyProgress(
    [
      visit('2026-01-01'),
      visit('2026-01-01', { id: 'second', activity: { category: 'sport' } }),
      visit('2025-12-29', { source: 'Glog daily activity' }),
      visit('2026-01-02', { active: true }),
      visit('2026-01-03'),
    ],
    settings,
    '2026-01-02',
  )
  assert.equal(result.count, 2)
  assert.equal(result.goal, 3)
  assert.equal(result.streak, 0)
  assert.equal(result.days[0].date, '2025-12-29')
  assert.equal(result.days[6].date, '2026-01-04')
  assert.deepEqual(
    result.days.filter((d) => d.trained).map((d) => d.date),
    ['2025-12-29', '2026-01-01'],
  )
})

test('a goal streak extends as soon as the current target is met and resets after a missed week', () => {
  const sessions = [
    '2026-02-23',
    '2026-03-01',
    '2026-03-02',
    '2026-03-08',
    '2026-03-09',
    '2026-03-10',
  ].map((date) => visit(date))
  const goal = { ...settings, days: 2 }
  const on = (date: string) => weeklyProgress(sessions, goal, date)
  assert.equal(on('2026-03-08').streak, 2)
  assert.equal(on('2026-03-09').streak, 2)
  assert.equal(on('2026-03-10').streak, 3)
  assert.equal(on('2026-03-22').streak, 3)
  assert.equal(on('2026-03-23').streak, 0)
  assert.equal(weeklyProgress(sessions, { ...goal, weeklyGoal: 3 }, '2026-03-10').streak, 0)
})

test('demo follows its latest completed session while an old personal log follows today', () => {
  const sessions = [visit('2025-02-03'), visit('2025-02-02'), visit('2026-01-07', { active: true })]
  const goal = { ...settings, weeklyGoal: 1 }
  const demo = weeklyProgress(sessions, goal, '2026-01-08', true)
  assert.equal(demo.anchor, '2025-02-03')
  assert.equal(demo.streak, 2)
  assert.equal(weeklyProgress(sessions, goal, '2026-01-08').streak, 0)
  assert.equal(weeklyProgress([], { ...settings, days: 8 }, '2026-01-08').goal, 7)
  assert.equal(weeklyProgress([], { ...settings, days: 0 }, '2026-01-08').goal, 1)
})
