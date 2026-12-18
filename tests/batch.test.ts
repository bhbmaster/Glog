import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyBatch, batchPlan } from '../src/batch'
import { blank, type Session } from '../src/model'
import { parse, stringify } from '../src/yaml'

function session(): Session {
  return {
    id: 'session',
    date: '2026-12-16',
    name: 'Upper',
    active: true,
    restAt: '2026-12-16T17:00:00Z',
    current: 1,
    exercises: [
      {
        name: 'Bench press',
        unit: 'kg',
        weight: 85,
        reps: 6,
        group: 'A',
        target: 4,
        unmeasured: 1,
        sets: [
          { id: 'warm', type: 'warmup', weight: 45, reps: 10 },
          { id: 'measured', weight: 80, reps: 7, watts: 190, effort: 8, seconds: 28 },
        ],
      },
      { name: 'Pull-up', load: 'bodyweight', unit: 'lb', group: 'A', sets: [] },
      { name: 'Cable curl', unit: 'lb', unmeasured: 3, sets: [] },
    ],
  }
}

test('log day fills only outstanding work at each prescription and leaves measured records intact', () => {
  const w = session()
  const before = structuredClone(w)
  const plan = batchPlan(w, 'day', { weight: 130, reps: 12 })
  assert.deepEqual(w, before)
  assert.deepEqual(plan, {
    rows: [
      { index: 0, name: 'Bench press', count: 2, weight: 85, reps: 6 },
      { index: 1, name: 'Pull-up', count: 3, weight: 0, reps: 8 },
    ],
    total: 5,
  })
  applyBatch(w, plan)
  assert.equal(w.current, 1)
  assert.ok(!w.restAt && w.active && !w.end && !w.seconds)
  const [bench, pull, curl] = w.exercises
  assert.deepEqual({ ...bench, sets: bench.sets.slice(0, 2) }, before.exercises[0])
  assert.deepEqual(curl, before.exercises[2])
  const added = [...bench.sets.slice(2), ...pull.sets]
  assert.equal(added.length, 5)
  assert.equal(new Set(added.map((s) => s.id)).size, 5)
  for (const [i, s] of added.entries()) {
    assert.ok(s.id)
    assert.deepEqual(s, {
      id: s.id,
      type: 'work',
      weight: i < 2 ? 85 : 0,
      reps: i < 2 ? 6 : 8,
      planned: true,
    })
  }
  assert.deepEqual(batchPlan(w, 'day'), { rows: [], total: 0 })
  const saved = parse(stringify({ ...blank(), workouts: [w] }))
  assert.deepEqual(saved.workouts, [w])
})

test('log exercise respects the stepper without changing prescribed targets or other movements', () => {
  const w = session()
  const before = structuredClone(w)
  const plan = batchPlan(w, 0, { weight: 82.5, reps: 5 })
  applyBatch(w, plan)
  assert.deepEqual(w.exercises.slice(1), before.exercises.slice(1))
  const m = w.exercises[0]
  assert.equal(m.weight, 85)
  assert.equal(m.reps, 6)
  assert.equal(m.sets.length, 4)
  assert.ok(m.sets.slice(2).every((s) => s.weight === 82.5 && s.reps === 5))
  assert.equal(batchPlan(w, 0).total, 0)
  assert.equal(batchPlan(w, 'day').total, 3)
  assert.equal(batchPlan(w, 1, { weight: 42, reps: 12 }).rows[0].weight, 0)
})

test('cleared inputs cannot reuse a previous weight or reps in Log exercise', () => {
  const w = session()
  const before = structuredClone(w)
  for (const input of [
    { weight: undefined, reps: 8 },
    { weight: 80, reps: undefined },
  ]) {
    const plan = batchPlan(w, 0, input)
    assert.ok(plan.rows[0].error)
    assert.throws(() => applyBatch(w, plan))
  }
  assert.equal(batchPlan(w, 1, { reps: 9 }).rows[0].weight, 0)
  assert.deepEqual(w, before)
})

test('missing weight and invalid numbers block the full confirmation before any mutations', () => {
  for (const change of [
    { weight: undefined },
    { weight: Infinity },
    { weight: NaN },
    { weight: -5 },
    { weight: 100_001 },
    { reps: 0 },
    { reps: 10_001 },
    { reps: 2.4 },
    { target: -1 },
    { target: 2.5 },
    { unmeasured: -1 },
  ]) {
    const w = session()
    w.exercises.push({ name: 'Curl', unit: 'lb', weight: 15, reps: 10, sets: [], ...change })
    const before = structuredClone(w)
    const plan = batchPlan(w, 'day')
    assert.ok(plan.rows.at(-1)?.error)
    assert.throws(() => applyBatch(w, plan))
    assert.deepEqual(w, before)
  }
  const w = session()
  delete w.exercises[0].weight
  assert.ok(batchPlan(w, 0, { weight: 0, reps: 8 }).rows[0].error)
  assert.equal(batchPlan(w, 0, { weight: 55, reps: 8 }).rows[0].error, undefined)
})

test('duplicate or stale confirmations never overfill an exercise or partially log a day', () => {
  const w = session()
  const plan = batchPlan(w, 'day')
  const duplicate = { rows: [plan.rows[0], plan.rows[0]], total: 4 }
  assert.throws(() => applyBatch(w, duplicate))
  w.exercises[1].sets.push({ id: 'later', weight: 0, reps: 9 })
  const before = structuredClone(w)
  assert.throws(() => applyBatch(w, plan))
  assert.deepEqual(w, before)
  const fresh = batchPlan(w, 'day')
  applyBatch(w, fresh)
  const after = structuredClone(w)
  assert.throws(() => applyBatch(w, fresh))
  applyBatch(w, batchPlan(w, 'day'))
  assert.deepEqual(w, after)
})
