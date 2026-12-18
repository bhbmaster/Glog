import assert from 'node:assert/strict'
import test from 'node:test'
import type { Movement, Session } from '../src/model'
import { workingSets } from '../src/stats'
import { blockRuns, setValue } from '../src/trainingComparison'

function session(id: string, block?: string): Session {
  return { id, name: 'Workout', date: '2025-04-01', block, exercises: [] }
}

test('a repeated block is a distinct run and untagged visits neither split nor enter runs', () => {
  const sessions = [
    session('first', 'Maintenance'),
    session('cardio'),
    session('second', ' Maintenance '),
    session('third', 'Strength'),
    session('fourth', 'Maintenance'),
    session('visit', '  '),
  ]
  const runs = blockRuns(sessions)
  assert.deepEqual(
    runs.map(({ id, repeated, sessions }) => [id, repeated, sessions.map((s) => s.id)]),
    [
      ['fourth', true, ['fourth']],
      ['third', false, ['third']],
      ['first', true, ['first', 'second']],
    ],
  )
  assert.deepEqual(blockRuns([session('untagged')]), [])
})

test('set comparison values use individual estimates and ratings, including zero reps left', () => {
  const press: Movement = {
    name: 'Dumbbell press',
    unit: 'lb',
    load: 'each',
    sets: [
      { id: 'a', weight: 60, reps: 5, rir: 0, watts: 225 },
      { id: 'b', weight: 45, reps: 12 },
    ],
  }
  const rows = workingSets({ ...session('day'), exercises: [press] }, 'lb', press)
  assert.equal(setValue(rows[0], press, 'estimate'), 70)
  assert.equal(setValue(rows[0], press, 'rir'), 0)
  assert.equal(setValue(rows[0], press, 'watts'), 225)
  assert.equal(setValue(rows[0], press, 'load'), 60)
  assert.equal(setValue(rows[0], press, 'reps'), 5)
  assert.equal(setValue(rows[0], press, 'volume'), 600)
  assert.equal(setValue(rows[1], press, 'estimate'), undefined)
  assert.equal(setValue(rows[1], press, 'rir'), undefined)
  assert.equal(setValue(rows[1], press, 'watts'), undefined)
  assert.equal(setValue(rows[2], press, 'reps'), undefined)
})
