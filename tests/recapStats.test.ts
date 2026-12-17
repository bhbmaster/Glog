import assert from 'node:assert/strict'
import test from 'node:test'
import { localReports } from '../src/recapStats'
import type { Movement, Session } from '../src/model'

const visit = (date: string, details: Partial<Session> = {}): Session => ({
  id: date,
  date,
  name: 'Gym',
  exercises: [],
  ...details,
})
function lift(name: string, weight: number, reps: number, details: Partial<Movement> = {}): Movement {
  return { name, unit: 'kg', sets: [{ id: name, reps, weight }], ...details }
}

test('calendar years keep separate sessions, Monday streaks and gaps, never count active records', () => {
  const sessions = [
    visit('2025-02-11', { active: true }),
    visit('2024-01-28'),
    visit('2024-01-07'), // Sunday
    visit('2024-01-08'), // Next Monday
    visit('2023-12-31'),
    visit('2024-01-08', { id: 'practice', activity: { category: 'sport', mode: 'practice' } }),
    visit('2024-01-02'),
    visit('2024-03-01'),
  ]
  const before = structuredClone(sessions)
  const reports = localReports(sessions, 'kg')
  assert.deepEqual(sessions, before)
  assert.deepEqual(localReports(sessions.reverse(), 'kg'), reports)
  assert.deepEqual(
    reports.map((r) => [r.id, r.source, r.year, r.workouts, r.streakWeeks]),
    [
      ['local:2024', 'Glog', 2024, 6, 2],
      ['local:2023', 'Glog', 2023, 1, 1],
    ],
  )
  assert.deepEqual(reports[0].months, [
    { month: 1, workouts: 5 },
    { month: 2, workouts: 0 },
    { month: 3, workouts: 1 },
  ])
  assert.equal(reports[1].months?.length, 12)
  for (const key of [
    'hours',
    'calories',
    'volume',
    'topExercise',
    'bestRep',
    'topEquipment',
    'gains',
    'muscles',
  ])
    assert.equal(Object.hasOwn(reports[0], key), false)
  assert.deepEqual(localReports([visit('2026-02-01', { active: true })], 'kg'), [])
})

test('known zeros, coverage and measured time stay distinct from missing readings', () => {
  const [r, zero] = localReports(
    [
      visit('2024-01-02', { seconds: 0, activity: { category: 'sport', calories: 0 } }),
      visit('2025-01-03', { seconds: 1800, activity: { category: 'cardio', calories: 234 } }),
      visit('2025-01-04', {
        start: '2025-01-04T23:40:00Z',
        end: '2025-01-05T00:15:00Z',
        pausedSeconds: 300,
      }),
      visit('2025-01-05', { start: '2025-01-05T12:30:00Z' }),
    ],
    'lb',
  )
  assert.equal(r.hours, 1)
  assert.equal(r.calories, 234)
  assert.equal(r.note, 'Time in 2/3 workouts. Calories in 1/3 workouts.')
  assert.equal(zero.hours, 0)
  assert.equal(zero.calories, 0)
})

test('count-only and named movements cannot contribute unrecorded weight, gains or muscle scores', () => {
  const [r] = localReports(
    [
      visit('2025-01-01', {
        exercises: [
          { name: 'Dumbbell curl', unit: 'lb', sets: [], unmeasured: 3 },
          { name: 'Dumbbell row', unit: 'lb', sets: [], weight: 200, target: 4 },
          { name: 'Bench press', unit: 'lb', sets: [] },
          { name: 'Dumbbell curl', unit: 'lb', sets: [{ id: 'w', weight: 100, reps: 5, type: 'warmup' }] },
          lift('Pull-up', 140, 3, { load: 'bodyweight' }),
          lift('Assisted dip', 60, 3, { load: 'assisted' }),
        ],
      }),
    ],
    'lb',
  )
  assert.deepEqual(r.topExercise, { name: 'Dumbbell curl', sets: 3 })
  assert.deepEqual(r.topEquipment, { name: 'Dumbbells', uses: 3 })
  assert.equal(r.volume, undefined)
  assert.equal(r.bestRep, undefined)
  assert.equal(r.gains, undefined)
  assert.equal(r.muscles, undefined)
})

test('volume by catalog area attributes each set once, with paired dumbbells and unit conversion', () => {
  const [r] = localReports(
    [
      visit('2023-02-01', {
        exercises: [
          lift('Dumbbell curl', 15, 10, { load: 'each', unmeasured: 2 }),
          lift('Unknown', 100, 1, { unit: 'lb' }),
        ],
      }),
      visit('2023-03-01', { exercises: [lift('Bench press', 20, 1)] }),
    ],
    'kg',
  )
  const volume = 300 + 100 * 0.45359237 + 20
  assert.equal(r.volume, volume)
  assert.equal(r.months?.[1].volume, volume - 20)
  assert.equal(r.months?.[2].volume, 20)
  assert.deepEqual(r.bestRep, { name: 'Unknown', weight: 100 * 0.45359237 })
  assert.deepEqual(
    r.muscles?.map((m) => [m.name, m.volume]),
    [
      ['Arms', 300],
      ['Uncategorized', 100 * 0.45359237],
      ['Chest', 20],
    ],
  )
  assert.ok(Math.abs(r.muscles!.reduce((sum, m) => sum + m.percent!, 0) - 100) < 1e-9)
  assert.equal(
    r.muscles?.some((x) => x.score != null),
    false,
  )
})

test('same-rep gains compare the most repeated rep count on distinct dates, never an estimated 1RM', () => {
  const bench = (weight: number, reps = 8) => lift('Bench press', weight, reps)
  const [r] = localReports(
    [
      visit('2024-02-01', { exercises: [bench(50), bench(5, 4)] }),
      visit('2024-02-01', { id: 'more', exercises: [bench(60)] }),
      visit('2024-05-03', { exercises: [bench(90)] }),
      visit('2024-11-11', { exercises: [bench(75), bench(70), bench(100, 4)] }),
      visit('2024-12-01', { exercises: [bench(95, 6)] }),
    ],
    'kg',
  )
  assert.deepEqual(r.gains, [{ name: 'Bench press · 8 reps', from: 60, to: 75, percent: 25 }])
  assert.deepEqual(r.bestRep, { name: 'Bench press', weight: 100 })
  assert.equal(r.topEquipment, undefined)
})

test('gains normalize units, separate load conventions and skip a zero baseline', () => {
  const [r] = localReports(
    [
      visit('2024-01-01', {
        exercises: [
          lift('Curl', 10, 8, { load: 'each' }),
          lift('Row', 0, 5),
          lift('Dip', 10, 1, { load: 'added' }),
        ],
      }),
      visit('2024-02-01', {
        exercises: [
          lift('Curl', 30, 8),
          lift('Row', 75, 5),
          lift('Dip', 30, 1, { load: 'added', unit: 'lb' }),
        ],
      }),
    ],
    'kg',
  )
  assert.deepEqual(r.gains, [{ name: 'Dip · added · 1 rep', from: 10, to: 30 * 0.45359237, percent: 36.1 }])
})
