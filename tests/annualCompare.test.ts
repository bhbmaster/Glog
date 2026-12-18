import assert from 'node:assert/strict'
import test from 'node:test'
import type { Entry, Movement, Session } from '../src/model'
import { compareYears } from '../src/annualSeries'
import { threeYearDemo } from '../src/threeYearDemo'

const workout = (date: string, ...exercises: Movement[]): Session => ({
  id: date,
  date,
  name: 'Gym',
  exercises,
})
const lift = (weight: number, load: Movement['load'] = 'total'): Movement => ({
  name: 'Curl',
  unit: 'kg',
  load,
  sets: [
    { id: 'a', reps: 8, weight },
    { id: 'b', reps: 8, weight: 200, type: 'warmup' },
  ],
})

test('a partial year uses the last completed visit for all cutoffs and handles leap day', () => {
  const sessions = [
    workout('2024-02-29'),
    workout('2023-03-01'),
    workout('2023-02-28'),
    workout('2022-01-01'),
    { ...workout('2026-07-01'), active: true },
  ]
  const result = compareYears(sessions, [], 'kg')!
  assert.deepEqual(result.years, [2024, 2023])
  assert.equal(result.first, '2022-01-01')
  assert.deepEqual(
    result.windows.map((w) => w.end),
    ['2024-02-29', '2023-02-28', '2022-02-28'],
  )
  assert.deepEqual(result.windows[1].totals, { days: 1 })
  assert.deepEqual(result.windows[1].months, [{}, { days: 1 }])
  const completed = compareYears(sessions, [], 'kg', 2023)!
  assert.deepEqual(
    completed.windows.map((w) => w.end),
    ['2023-12-31', '2022-12-31'],
  )
  assert.deepEqual(completed.windows[0].totals, { days: 2 })
  assert.equal(compareYears([workout('2024-01-06'), workout('2023-02-01')], [], 'kg'), undefined)
})

test('visits and count-only sets leave missing time and volume blank', () => {
  const sessions = [
    workout('2024-07-01', { ...lift(5), sets: [], unmeasured: 2 }),
    workout('2024-07-01', lift(0, 'bodyweight'), lift(0)),
    { ...workout('2023-07-01', lift(10, 'each')), seconds: 1800 },
  ]
  const result = compareYears(sessions, [], 'kg')!
  assert.deepEqual(result.windows[0].totals, { days: 1, sets: 4 })
  assert.deepEqual(result.windows[1].totals, { days: 1, sets: 1, hours: 0.5, volume: 160 })
})

test('protein and energy each average only days that report that field', () => {
  const food: Entry = { id: 'm', kind: 'meal', date: '2025-04-01', name: 'Food', protein: 20 }
  const result = compareYears(
    [workout('2025-05-01'), workout('2024-01-01')],
    [
      food,
      { ...food, protein: 30 },
      { ...food, date: '2025-04-02', protein: 0 },
      { ...food, date: '2025-04-03', protein: undefined, calories: 280 },
      { ...food, status: 'planned' },
      { ...food, status: 'skipped' },
      { ...food, date: '2025-05-02' },
    ],
    'kg',
  )!
  assert.deepEqual(result.windows[0].totals, { days: 1, protein: 25, calories: 280 })
  assert.deepEqual(result.windows[1].totals, { days: 1 })
})

test('matching reps use comparable loads, two different days per year, and consistent units', () => {
  const sessions = [
    workout('2025-01-01', lift(20), lift(30, 'each')),
    workout('2025-01-02', lift(18), lift(30, 'each')),
    workout('2024-01-01', lift(24), lift(28, 'each')),
    workout('2024-01-01', lift(28, 'each')),
    workout('2024-01-02', { ...lift(50), unit: 'lb' }),
  ]
  const { strength } = compareYears(sessions, [], 'kg')!
  assert.equal(strength.length, 1)
  assert.equal(strength[0].reps, 8)
  assert.equal(strength[0].change, -4)
})

test('three-year demo exposes monthly series and matched lifts', () => {
  const log = threeYearDemo('2026-12-15')
  const result = compareYears(log.workouts, log.entries, 'lb')!
  assert.deepEqual(
    result.windows.map((w) => w.year),
    [2026, 2025, 2024],
  )
  for (const w of result.windows) {
    assert.equal(w.months.length, 12)
    assert.ok(w.totals.protein)
    assert.ok(w.totals.volume)
    assert.equal(
      w.totals.days,
      w.months.reduce((n, m) => n + (m.days ?? 0), 0),
    )
  }
  assert.ok(result.strength.length > 2)
})
