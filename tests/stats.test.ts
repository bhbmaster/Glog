import assert from 'node:assert/strict'
import test from 'node:test'
import type { Entry, LiftSet, Movement, Session } from '../src/model'
import { compare, labKey, recordSets, sessionSummary, liftSignals, workingSets } from '../src/stats'

const press: Movement = { name: 'Bench press', unit: 'lb', sets: [] }
const lift = (id: string, weight: number, reps: number, extra: Partial<LiftSet> = {}): LiftSet => ({
  id,
  weight,
  reps,
  ...extra,
})
const session = (id: string, ...exercises: Movement[]): Session => ({
  id,
  date: '2026-04-15',
  name: 'Upper body',
  exercises,
})

test('an unfinished bench session compares only matched working sets', () => {
  const previous = session('a', {
    ...press,
    sets: [
      lift('a0', 95, 12, { type: 'warmup' }),
      lift('a1', 185, 8),
      lift('a2', 185, 7),
      lift('a3', 185, 6),
    ],
  })
  const today = session(
    'b',
    { ...press, name: 'Incline bench press', sets: [lift('incline', 135, 8)] },
    { ...press, load: 'each', sets: [lift('dumbbell', 60, 8)] },
    { ...press, name: ' BENCH PRESS ', load: 'total', sets: [lift('b1', 185, 8), lift('b2', 185, 8)] },
  )
  assert.deepEqual(compare(today, previous, press, 'lb'), {
    n: 2,
    left: 2960,
    right: 2775,
    leftReps: 16,
    rightReps: 15,
  })
  today.exercises[2]!.sets.push(lift('b3', 185, 7, { type: 'work' }))
  assert.deepEqual(compare(today, previous, press, 'lb'), {
    n: 3,
    left: 4255,
    right: 3885,
    leftReps: 23,
    rightReps: 21,
  })
})

test('an empty comparison has no matched volume or reps', () => {
  const one = session('one', { ...press, sets: [lift('one-1', 185, 8)] })
  assert.deepEqual(compare(one, session('empty'), press, 'lb'), {
    n: 0,
    left: 0,
    right: 0,
    leftReps: 0,
    rightReps: 0,
  })
})

test('dumbbell volume counts both hands while exact-rep records use the weight per hand', () => {
  const db: Movement = { ...press, load: 'each' }
  const a = session('a', { ...db, sets: [lift('a1', 40, 10), lift('a2', 45, 8)] })
  const b = session('b', {
    ...db,
    unit: 'kg',
    sets: [lift('b0', 25, 10, { type: 'warmup' }), lift('b1', 20, 10), lift('b2', 20, 8)],
  })
  const result = compare(a, b, db, 'kg')
  assert.ok(Math.abs(result.left - 1520 * 0.45359237) < 1e-6)
  assert.equal(result.right, 720)
  const records = recordSets([a, b, session('other', { ...press, sets: [lift('bar', 175, 8)] })], db, 'kg')
  assert.equal(records.length, 2)
  const ten = records.find((r) => r.reps === 10)!
  assert.equal(ten.set.id, 'b1')
  assert.equal(ten.session.id, 'b')
  assert.equal(ten.weight, 20)
  const eight = records.find((r) => r.reps === 8)!
  assert.equal(eight.set.id, 'a2')
  assert.ok(Math.abs(eight.weight - 45 * 0.45359237) < 1e-6)
})

test('lower assistance wins an exact-rep record and assistance never adds external volume', () => {
  const pull: Movement = { name: 'Pull-up', unit: 'lb', load: 'assisted', sets: [] }
  const a = session('a', { ...pull, sets: [lift('a1', 40, 5)] })
  const b = session('b', { ...pull, sets: [lift('b1', 25, 5)] })
  assert.equal(recordSets([a, b], pull, 'lb')[0]?.set.id, 'b1')
  assert.deepEqual(compare(a, b, pull, 'lb'), {
    n: 1,
    left: 0,
    right: 0,
    leftReps: 5,
    rightReps: 5,
  })
})

test('summary excludes warm-ups, retains unloaded reps, and reports only actual power readings', () => {
  const s = session(
    'all',
    {
      ...press,
      sets: [lift('warm', 95, 8, { type: 'warmup', watts: 750 }), lift('work', 185, 5, { watts: 350 })],
    },
    { ...press, name: 'Curl', load: 'each', sets: [lift('curl', 30, 10, { watts: 175 })] },
    { ...press, name: 'Pull-up', load: 'bodyweight', sets: [lift('pull', 0, 5)] },
    { ...press, name: 'Dip', load: 'added', sets: [lift('dip', 20, 5)] },
  )
  const result = sessionSummary(s, 'lb')
  assert.equal(result.sets, 4)
  assert.equal(result.reps, 25)
  assert.equal(result.volume, 1625)
  assert.equal(result.watts, 350)
  const untimed = session('no-meter', { ...press, sets: [lift('work', 185, 5, { seconds: 12 })] })
  assert.equal(sessionSummary(untimed, 'lb').watts, undefined)
})

test('lab series retain method, lab, marker and units across dates and readings', () => {
  const entry: Entry = {
    id: '1',
    kind: 'lab',
    date: '2026-03-09',
    name: 'Example marker',
    lab: 'A',
    unit: 'g/L',
    method: 'M',
    amount: 1,
  }
  const key = labKey(entry)
  assert.equal(key, labKey({ ...entry, id: '2', date: '2026-03-20', amount: 2 }))
  for (const change of [{ name: 'Other marker' }, { lab: 'B' }, { unit: 'mg/L' }, { method: 'N' }]) {
    assert.notEqual(key, labKey({ ...entry, ...change }))
  }
  assert.notEqual(labKey({ ...entry, lab: undefined, source: 'Different lab' }), key)
})

test('one-rep estimates and ratings use only eligible working sets and keep records distinct', () => {
  const m = {
    ...press,
    sets: [
      lift('1', 999, 2, { type: 'warmup', rir: 9 }),
      lift('2', 120, 5, { rir: 2 }),
      lift('3', 90, 12, { rir: 0 }),
      lift('4', 135, 1),
    ],
  }
  const rows = workingSets(session('w', m), 'lb', m)
  assert.deepEqual(liftSignals(rows, m), { estimate: 140, rir: 1, rated: 2 })
  assert.equal(liftSignals([rows[2]], m).estimate, 135)
  assert.equal(liftSignals([rows[1]], m).estimate, undefined)
  assert.equal(liftSignals([rows[2]], m).rir, undefined)
  for (const load of ['assisted', 'added', 'bodyweight'] as const)
    assert.equal(liftSignals(rows, { ...m, load }).estimate, undefined)
  assert.equal(liftSignals(rows, { ...m, load: 'each' }).estimate, 140)
  assert.equal(recordSets([session('w', m)], m, 'lb')[0].weight, 135)
})
