import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyBatch, batchPlan, batchSummary, reviewRows, selectBatch } from '../src/batch'
import { blank, type Session } from '../src/model'
import { parse, stringify } from '../src/yaml'

function mixed(): Session {
  return {
    id: 'mixed',
    date: '2026-01-01',
    name: 'Mixed workout',
    seconds: 2700,
    restAt: '2026-01-01T14:00:00Z',
    exercises: [
      { name: 'Row', unit: 'kg', weight: 30, target: 2, sets: [] },
      { name: 'Cycling', unit: 'kg', targetSeconds: 300, sets: [] },
      { name: 'Dips', unit: 'kg', load: 'bodyweight', target: 1, reps: 12, sets: [] },
      { name: 'Cycling', unit: 'kg', targetSeconds: 450, completedSeconds: 402, sets: [] },
      { name: 'Cycling', unit: 'kg', targetSeconds: 60, sets: [] },
    ],
  }
}

test('log day interleaves cardio and lifts and honors skipped rows and changed minutes', () => {
  const w = mixed()
  const plan = batchPlan(w, 'day')
  assert.equal(batchSummary(plan), '3 sets · 6 min')
  const items = reviewRows(plan)
  assert.deepEqual(
    items.map((r) => r.index),
    [0, 1, 2, 4],
  )
  const ride = items[1]
  assert.ok('minutes' in ride)
  assert.equal(ride.minutes, '5')
  ride.minutes = '4.499'
  const selected = selectBatch(items, [0, 4], false)
  assert.equal(batchSummary(selected), '1 set · 4:30')
  applyBatch(w, selected)
  assert.equal(w.seconds, 2700)
  assert.equal(w.restAt, undefined)
  assert.deepEqual(
    w.exercises.map((e) => e.sets.length),
    [0, 0, 1, 0, 0],
  )
  assert.equal(w.exercises[1].targetSeconds, 300)
  assert.equal(w.exercises[1].completedSeconds, 270)
  assert.equal(w.exercises[3].completedSeconds, 402)
  assert.equal(w.exercises[4].completedSeconds, undefined)
  assert.equal(batchSummary(batchPlan(w, 'day')), '2 sets · 1 min')
})

test('partial strength details count missing weights only when explicitly chosen', () => {
  const w = mixed()
  w.exercises.push({ name: 'Pulldown', unit: 'kg', target: 4, unmeasured: 1, sets: [] })
  const before = structuredClone(w)
  const items = reviewRows(batchPlan(w, 'day'))
  assert.throws(() => applyBatch(w, selectBatch(items, [], false)))
  assert.deepEqual(w, before)
  const selected = selectBatch(items, [], true)
  assert.equal(batchSummary(selected), '6 sets · 6 min')
  applyBatch(w, selected)
  assert.equal(w.exercises[0].sets[0].weight, 30)
  assert.equal(w.exercises[2].sets[0].reps, 12)
  assert.equal(w.exercises[5].unmeasured, 4)
  assert.deepEqual(w.exercises[5].sets, [])
  assert.equal(w.exercises[1].completedSeconds, 300)
  assert.deepEqual(batchPlan(w, 'day'), { rows: [], total: 0 })
  assert.deepEqual(parse(stringify({ ...blank(), workouts: [w] })).workouts, [w])
})

test('timed-only confirmations need no set count and round-trip to the second', () => {
  for (const seconds of [1, 29, 59, 60, 61, 86_399, 86_400]) {
    const w = mixed()
    delete w.seconds
    w.exercises = [{ name: 'Walking', unit: 'lb', targetSeconds: seconds, sets: [] }]
    const items = reviewRows(batchPlan(w, 0, { weight: 0, reps: 8 }))
    const plan = selectBatch(items, [], false)
    assert.equal(plan.total, 0)
    assert.deepEqual(plan.rows, [])
    assert.equal(plan.timed?.[0].seconds, seconds)
    assert.equal(batchSummary(plan).includes('set'), false)
    applyBatch(w, plan)
    assert.equal(w.exercises[0].completedSeconds, seconds)
    assert.equal(w.seconds, undefined)
    assert.deepEqual(w.exercises[0].sets, [])
    assert.deepEqual(batchPlan(w, 'day'), { rows: [], total: 0 })
    assert.throws(() => applyBatch(w, plan))
  }
})

test('invalid, duplicate and stale timed reviews reject the entire batch before any sets are written', () => {
  for (const seconds of [NaN, 0, -5, 2.5, 86_401, Infinity]) {
    const w = mixed()
    const before = structuredClone(w)
    const plan = batchPlan(w, 'day')
    plan.timed![1].seconds = seconds
    assert.throws(() => applyBatch(w, plan))
    assert.deepEqual(w, before)
  }
  const w = mixed()
  const before = structuredClone(w)
  const plan = batchPlan(w, 'day')
  assert.throws(() => applyBatch(w, { ...plan, timed: [...plan.timed!, plan.timed![0]] }))
  assert.deepEqual(w, before)
  w.exercises[4].targetSeconds = 120
  const changed = structuredClone(w)
  assert.throws(() => applyBatch(w, plan))
  assert.deepEqual(w, changed)
})
