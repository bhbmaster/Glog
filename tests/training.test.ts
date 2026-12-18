import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, volume } from '../src/model'
import { session, starter, sum, addSet, elapsed, sample, visitPicks } from '../src/training'
import { batchPlan, applyBatch, reviewRows, selectBatch } from '../src/batch'
import { parse } from '../src/yaml'

test('starter loads are blank until the user sets or records them', () => {
  for (const unit of ['lb', 'kg'] as const) {
    const log = blank()
    const first = session(starter(unit), log)
    assert.ok(first.exercises.every((m) => m.weight == null))
    const plan = batchPlan(first, 'day')
    assert.ok(plan.rows.every((r) => r.error && r.weight == null))
    assert.throws(() => applyBatch(first, plan))
    addSet(first, 0, { id: 'bench', reps: 8, weight: 50 })
    delete first.active
    log.workouts.push(first)
    const next = session(starter(unit), log)
    assert.deepEqual(
      next.exercises.map((m) => m.weight),
      [50, undefined, undefined, undefined],
    )
    const counted = selectBatch(reviewRows(batchPlan(next, 'day')), [], true)
    applyBatch(next, counted)
    assert.equal(next.exercises[0].sets.length, 3)
    assert.ok(next.exercises.slice(1).every((m) => m.unmeasured === 3 && !m.sets.length))
  }
})

test('quick visit picks show actual lifts and preferences before generic suggestions', () => {
  const log = parse(`glog: 1
settings:
  unit: kg
  skipSquats: true
  prefer: [Squat, Wide-grip pull-up, Hammer curl]
  exclude: [wide grip pull up, Bench press]
  pinnedRoutine: mine
routines:
  - id: mine
    name: Favorites
    exercises: [{name: Stairs, targetSeconds: 300}, {name: Incline bench press, unit: kg, weight: 60}]
workouts:
  - date: 2025-01-02
    exercises: [{name: Dip}, {name: Squat}]
  - date: 2025-01-03
    exercises:
      - {name: Leg press, unit: kg, sets: [{weight: 175, reps: 7}]}
      - {name: Bench press, unmeasured: 3}
      - {name: Barbell row, target: 3}
  - date: 2025-01-04
    active: true
    exercises: [{name: Shrug, unmeasured: 1}]
  - date: 2025-01-05
    exercises: [{name: Deadlift}]
`)
  const picks = visitPicks(log, '2025-01-04')
  assert.deepEqual(
    picks.map((m) => m.name),
    ['Leg press', 'Dip', 'Hammer curl', 'Incline bench press'],
  )
  assert.ok(picks.every((m) => !m.sets.length && !m.weight && !m.unmeasured && !m.target && m.unit === 'kg'))
  assert.equal(picks[2].load, 'each')
  assert.ok(visitPicks(log, '2025-01-01').every((m) => m.name !== 'Bench press'))
  assert.deepEqual(
    visitPicks(blank()).map((m) => m.name),
    ['Bench press', 'Dumbbell curl', 'Pull-up', 'Leg press'],
  )
})
test('logging is explicit and volume respects per hand and assistance', () => {
  const w = session(starter('lb'), blank())
  assert.equal(sum(w, 'lb'), 0)
  for (const [i, reps] of [8, 8, 7].entries()) addSet(w, 0, { id: String(i), weight: 185, reps })
  assert.equal(sum(w, 'lb'), 4255)
  const m = w.exercises[0]
  assert.equal(volume({ ...m, load: 'each' }, { id: 'a', weight: 40, reps: 10 }), 800)
  assert.equal(volume({ ...m, load: 'assisted' }, m.sets[0]), 0)
  assert.equal(m.reps, 8)
})
test('supersets advance then rest after a round, with pause-aware time', () => {
  const w = session(starter('kg'), blank())
  w.exercises[0].group = w.exercises[1].group = 'a'
  w.start = '2025-01-01T11:10:00Z'
  addSet(w, 0, { id: 'a', weight: 40, reps: 9, time: '2025-01-01T11:12:00Z' })
  assert.equal(w.current, 1)
  assert.equal(w.restAt, undefined)
  addSet(w, 1, { id: 'b', weight: 40, reps: 9, time: '2025-01-01T11:13:00Z' })
  assert.equal(w.current, 0)
  assert.ok(w.restAt)
  w.pausedAt = '2025-01-01T11:14:00Z'
  w.pausedSeconds = 30
  assert.equal(elapsed(w), 210)
})
test('demo has no active workout', () => assert.ok(sample().workouts.every((w) => !w.active)))

test('same-day recency uses absolute timestamps and the same logic across planner and logger', async () => {
  const { history, lift } = await import('../src/training')
  const { recentMovements, prepareMovement } = await import('../src/picker')
  const { progress } = await import('../src/planner')
  const log = blank()
  const m = lift('Leg press', 'kg')
  for (const [start, weight] of [
    ['2025-05-16T09:00:00-07:00', 90],
    ['2025-05-16T13:00:00+03:00', 65],
  ] as const) {
    log.workouts.push({
      id: start,
      name: 'Leg day',
      start,
      date: '2025-05-16',
      exercises: [{ ...m, sets: [{ id: start, weight, reps: 9 }] }],
    })
  }
  assert.equal(history(log, m)[0].e.sets[0].weight, 90)
  assert.equal(prepareMovement(m, m.unit, recentMovements(log)).weight, 90)
  assert.equal(progress(log, m).next.weight, 90)
})
