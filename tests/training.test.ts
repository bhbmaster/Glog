import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, volume } from '../src/model'
import { session, starter, sum, addSet, elapsed, sample } from '../src/training'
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
