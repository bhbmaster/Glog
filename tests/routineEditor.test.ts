import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank, type Movement, type Routine, type Session } from '../src/model'
import { estimate, plannedSets, routineProgress, shortVersion } from '../src/planner'
import {
  applyTargets,
  duplicateRoutine,
  editorRow,
  fromWorkout,
  savedMovement,
  swapRow,
} from '../src/routineEditor'
import { parse, stringify } from '../src/yaml'

const curl: Movement = { name: 'Curl', unit: 'lb', load: 'each', weight: 15, sets: [], target: 3, reps: 8 }
const run: Movement = { name: 'Running', unit: 'lb', sets: [], targetSeconds: 300 }
const starter: Routine = { id: 'full', name: 'Circuit', exercises: [curl, run] }

test('each occurrence has an independent editor key and bulk changes skip timed activities and weights', () => {
  const rows = [curl, run, { ...curl, weight: 10, reps: 12 }].map(editorRow)
  assert.equal(new Set(rows.map((row) => row.rowKey)).size, 3)
  const result = applyTargets(rows, rows[0])
  assert.equal(rows[2].reps, 12)
  assert.equal(result[2].reps, 8)
  assert.equal(result[2].weight, 10)
  assert.deepEqual(result[1], rows[1])
  assert.equal(result[1].reps, undefined)
  const copy = result.map(savedMovement)
  assert.equal(copy[2].name, copy[0].name)
  assert.ok(copy.every((m) => !('rowKey' in m) && !('minutes' in m)))
})

test('swaps to and from timed rows clear incompatible fields and preserve the old draft for undo', () => {
  const old = editorRow({ ...curl, target: 2, group: 'A' })
  const timed = swapRow(old, run)
  assert.equal(timed.targetSeconds, 300)
  assert.equal(timed.minutes, '5')
  assert.ok(!timed.group && !timed.target && !timed.weight && !timed.reps)
  const next = swapRow(timed, curl)
  assert.equal(next.targetSeconds, undefined)
  assert.equal(next.target, 3)
  assert.equal(swapRow(old, curl).target, 2)
  assert.equal(old.group, 'A')
})

test('time targets survive minute editing and YAML transfer without previous completion or private editor keys', () => {
  const log = blank()
  const session: Session = {
    ...starter,
    date: '2026-05-06',
    exercises: [
      { ...curl, sets: [{ id: 'a', weight: 20, reps: 12 }], unmeasured: 1 },
      { ...run, completedSeconds: 133 },
    ],
  }
  const routine = fromWorkout(session)
  assert.equal(routine.exercises[0].target, 2)
  assert.equal(routine.exercises[0].weight, 20)
  assert.equal(routine.exercises[1].targetSeconds, 300)
  assert.equal(routine.exercises[1].completedSeconds, undefined)
  for (const targetSeconds of [1, 47, 301, 4530, 86400]) {
    assert.equal(savedMovement(editorRow({ ...run, targetSeconds })).targetSeconds, targetSeconds)
  }
  const rows = routine.exercises.map(editorRow)
  rows[1].minutes = '4.5'
  routine.exercises = rows.map(savedMovement)
  log.settings.pinnedRoutine = routine.id
  log.routines.push(routine)
  const restored = parse(stringify(log))
  assert.equal(restored.settings.pinnedRoutine, routine.id)
  assert.equal(restored.routines[0].exercises[1].targetSeconds, 270)
  assert.equal(session.exercises[1].completedSeconds, 133)
})

test('duplicates get distinct names, IDs and independently editable exercises', () => {
  const copy = duplicateRoutine(starter, [starter])
  const next = duplicateRoutine(starter, [starter, copy])
  assert.equal(new Set([starter.id, copy.id, next.id]).size, 3)
  assert.equal(new Set([starter.name, copy.name, next.name]).size, 3)
  const rows = next.exercises.map(editorRow)
  rows[0].reps = 27
  assert.equal(starter.exercises[0].reps, 8)
})

test('mixed routines count minutes without fake sets or increasing the historical lifting pace', () => {
  const log = blank()
  const strength = { ...starter, exercises: [curl] }
  const cardio = { ...starter, exercises: [run] }
  assert.equal(plannedSets(starter), 3)
  assert.equal(plannedSets(cardio), 0)
  assert.equal(estimate(log, starter), estimate(log, strength) + 5)
  assert.equal(estimate(log, cardio), 5)
  assert.deepEqual(shortVersion(log, starter, estimate(log, strength)), strength)
  log.workouts.push({
    ...starter,
    date: '2026-06-01',
    seconds: 840,
    exercises: [
      { ...curl, sets: [{ id: 'a', weight: 12, reps: 12 }] },
      { ...run, completedSeconds: 300 },
    ],
  })
  assert.equal(estimate(log, strength), 19)
})

test('suggested targets distinguish repeated lifts and preserve timed rows', () => {
  const log = blank()
  log.workouts.push({
    ...starter,
    date: '2026-06-01',
    exercises: [
      { ...curl, sets: [{ id: 'a', weight: 22, reps: 8 }] },
      { ...run, completedSeconds: 250 },
      { ...curl, sets: [{ id: 'b', weight: 14, reps: 11 }] },
    ],
  })
  const adjusted = routineProgress(log, { ...starter, exercises: [curl, run, curl] })
  assert.equal(adjusted[0].next.weight, 22)
  assert.equal(adjusted[1].next.targetSeconds, 300)
  assert.equal(adjusted[1].next.completedSeconds, undefined)
  assert.equal(adjusted[1].next.target, undefined)
  assert.equal(adjusted[2].next.weight, 14)
})
