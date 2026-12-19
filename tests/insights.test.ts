import assert from 'node:assert/strict'
import test from 'node:test'
import { blank, type Entry, type Movement, type Session } from '../src/model'
import { balance, correlation, projection, recordTimeline, sleepHours, sleepVolume } from '../src/insights'

const move = (name: string, sets: [number, number][], extra: Partial<Movement> = {}): Movement => ({
  name,
  unit: 'lb',
  sets: sets.map(([weight, reps], i) => ({ id: name + i, weight, reps })),
  ...extra,
})
const session = (date: string, exercises: Movement[], extra: Partial<Session> = {}): Session => ({
  id: date + exercises.map((m) => m.name).join(),
  date,
  name: 'Workout',
  exercises,
  ...extra,
})

test('balance splits each set across primary muscles so compound lifts count once', () => {
  const log = blank()
  log.workouts.push(
    session('2026-12-01', [
      move('Bench press', [
        [100, 5],
        [100, 5],
      ]),
      move('Barbell row', [[80, 8]]),
      move('Squat', [[150, 5]], { unmeasured: 1 }),
    ]),
    session('2026-12-02', [move('Bench press', [[100, 5]])], { active: true }),
    session('2026-10-01', [move('Bench press', [[100, 5]])]),
  )
  const b = balance(log, '2026-11-01', '2026-12-31')
  assert.equal(b.sets, 5)
  assert.ok(Math.abs(b.upper + b.lower + b.core - 5) < 1e-9)
  assert.ok(b.push > 1.9 && b.push <= 2)
  assert.ok(b.pull > 0 && b.pull <= 1)
  assert.ok(Math.abs(b.lower - 2) < 1e-9)
})

test('sleep readings convert minutes and pair with same-day volume only', () => {
  const entries: Entry[] = [
    { id: 'a', date: '2026-01-01', kind: 'sleep', name: 'Sleep', amount: 480, unit: 'min' },
    { id: 'b', date: '2026-01-02', kind: 'sleep', name: 'Sleep', amount: 6, unit: 'h' },
    { id: 'c', date: '2026-01-03', kind: 'sleep', name: 'Sleep', amount: 7.5, unit: 'hours' },
    { id: 'd', date: '2026-01-04', kind: 'sleep', name: 'Sleep', amount: 3, unit: 'score' },
  ]
  assert.deepEqual(
    [...sleepHours(entries)],
    [
      ['2026-01-01', 8],
      ['2026-01-02', 6],
      ['2026-01-03', 7.5],
    ],
  )
  const data = sleepVolume(
    [
      session('2026-01-01', [move('Squat', [[100, 10]])]),
      session('2026-01-02', [move('Squat', [[100, 5]])]),
      session('2026-01-05', [move('Squat', [[100, 5]])]),
    ],
    entries,
    'lb',
    '2026-01-01',
    '2026-01-31',
  )
  assert.deepEqual(
    data.pairs.map((p) => [p.date, p.sleep, p.volume]),
    [
      ['2026-01-01', 8, 1000],
      ['2026-01-02', 6, 500],
    ],
  )
  assert.equal(data.rested, 1000)
  assert.equal(data.short, 500)
})

test('sleep totals combine naps with overnight hours and skip unlogged or impossible days', () => {
  const sleep: Entry = { id: 'night', date: '2026-01-01', kind: 'sleep', name: 'Sleep', amount: 6.5, unit: 'h' }
  const entries: Entry[] = [
    sleep,
    { ...sleep, id: 'nap', amount: 45, unit: 'min' },
    { ...sleep, id: 'skip', status: 'skipped' },
    { ...sleep, id: 'plan', status: 'planned' },
    { ...sleep, id: 'bad', date: '2026-01-02', amount: 1500, unit: 'minutes' },
  ]
  assert.deepEqual([...sleepHours(entries)], [['2026-01-01', 7.25]])
})

test('correlation reports a perfect line and refuses flat data', () => {
  const fit = correlation([1, 2, 3, 4], [2, 4, 6, 8])!
  assert.ok(Math.abs(fit.r - 1) < 1e-9)
  assert.ok(Math.abs(fit.slope - 2) < 1e-9)
  assert.equal(correlation([1, 1, 1], [1, 2, 3]), undefined)
})

test('records skip the first workout and new rep counts, and keep the biggest gain per lift', () => {
  const records = recordTimeline(
    [
      session('2026-01-01', [move('Bench press', [[100, 5]])]),
      session('2026-01-08', [
        move('Bench press', [
          [105, 5],
          [95, 8],
        ]),
      ]),
      session('2026-01-15', [
        move('Bench press', [
          [110, 5],
          [100, 8],
          [90, 10],
        ]),
      ]),
      session('2026-01-15', [move('Pull-up', [[10, 5]], { load: 'bodyweight' })], { id: 'bw' }),
      session('2026-01-01', [move('Assisted dip', [[50, 8]], { load: 'assisted' })], { id: 'a1' }),
      session('2026-01-08', [move('Assisted dip', [[40, 8]], { load: 'assisted' })], { id: 'a2' }),
    ],
    'lb',
  )
  assert.deepEqual(
    records.map((r) => [r.session.date, r.name, r.reps, r.weight, r.previous]),
    [
      ['2026-01-08', 'Bench press', 5, 105, 100],
      ['2026-01-08', 'Assisted dip', 8, 40, 50],
      ['2026-01-15', 'Bench press', 5, 110, 105],
    ],
  )
})

test('a workout compares its strongest set per rep count with earlier workouts only', () => {
  const sessions = [
    session('2026-01-01', [move('Bench press', [[100, 5]])]),
    session('2026-01-08', [move('Bench press', [[105, 5], [125, 5], [60, 8], [110, 8]])]),
    session('2026-01-15', [move('Bench press', [[115, 8]])]),
  ]
  assert.deepEqual(recordTimeline(sessions, 'lb').map(r => [r.reps, r.weight, r.previous]), [
    [5, 125, 100],
    [8, 115, 110],
  ])
})

test('assisted records use the least help and honor start times for same-day sessions', () => {
  const date = '2026-01-01'
  const lift = (start: string, ...weights: number[]) =>
    session(date, [move('Dip', weights.map(w => [w, 8]), { load: 'assisted' })], { id: start, start })
  const records = recordTimeline([lift(date + 'T14:00:00Z', 45, 30), lift(date + 'T08:00:00Z', 50)], 'lb')
  assert.deepEqual(records.map(r => [r.weight, r.previous]), [[30, 50]])
})

test('projection extends a steady trend and needs enough history', () => {
  const pts = [0, 14, 28, 42].map((d, i) => ({
    date: new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10),
    val: 200 + i * 7,
  }))
  const p = projection(pts)!
  assert.ok(Math.abs(p.now - 221) < 1e-6)
  assert.ok(Math.abs(p.future - (221 + 28)) < 1e-6)
  assert.ok(p.sd < 1e-6)
  assert.equal(projection(pts.slice(0, 3)), undefined)
  assert.equal(projection(pts.map((q, i) => ({ ...q, date: '2026-01-0' + (i + 1) }))), undefined)
})

test('projections exclude a day outside the last twelve weeks and refuse negative loads', () => {
  const points = ['01', '08', '15', '22'].map((d, i) => ({ date: '2026-04-' + d, val: 100 - i * 20 }))
  assert.equal(projection(points), undefined)
  const normal = points.map((q) => ({ ...q, val: 110 }))
  assert.equal(projection([{ date: '2026-01-28', val: 10 }, ...normal])?.recent.length, 4)
})
