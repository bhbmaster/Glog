import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Movement, type Routine, type Session, blank } from '../src/model'
import { arrange, nextExercise, saveRoutine } from '../src/queue'
import { session, template } from '../src/training'
import { parse, stringify } from '../src/yaml'
import { readTransfer, partialYaml } from '../src/transfer'
import { routineExample } from '../src/routinePrompt'
import { publicWorkouts } from '../src/sample'

const row = (name = 'Row'): Movement => ({ name, unit: 'lb', target: 3, reps: 8, sets: [] })
const ride = (): Movement => ({ name: 'Cycling', unit: 'lb', targetSeconds: 480, sets: [] })

test('remove one duplicate at a time, keeping the selected row and original order for undo', () => {
  const first = { ...row(), reps: 6 }
  const last = { ...row(), reps: 9 }
  const original = { exercises: [first, ride(), last], current: 2 }
  const removed = arrange(original, 0, 0)
  assert.equal(removed.exercises.length, 2)
  assert.equal(removed.current, 1)
  assert.equal(removed.exercises[1], last)
  assert.equal(original.exercises[0], first)
  assert.equal(original.exercises.length, 3)
  const moved = arrange(original, 2, -1)
  assert.equal(moved.current, 1)
  assert.equal(moved.exercises[1], last)
  assert.equal(arrange(moved, 0, 1).current, 0)
  assert.equal(arrange(original, 2, 0).current, 1)
  assert.deepEqual(arrange({ exercises: [first], current: 0 }, 0, 0), { exercises: [], current: 0 })
})

test('the quick removal control cannot erase measured, counted, warm-up or timed work', () => {
  const exercises: Movement[] = [
    { ...row(), sets: [{ id: '1', weight: 30, reps: 8 }] },
    { ...row(), sets: [{ id: '2', type: 'warmup', weight: 15, reps: 8 }] },
    { ...row(), unmeasured: 1 },
    { ...ride(), completedSeconds: 130 },
  ]
  for (let i = 0; i < exercises.length; i++)
    assert.throws(() => arrange({ exercises, current: i }, i, 0), /review logged/)
  assert.equal(arrange({ exercises, current: 1 }, 1, 1).current, 2)
})

test('next stays in order, wraps past completed work and respects timed rows', () => {
  const exercises = [row(), { ...row(), unmeasured: 3 }, ride(), row()]
  assert.equal(nextExercise(exercises, 1), 2)
  assert.equal(nextExercise(exercises, 3), 0)
  exercises[2].completedSeconds = 300
  assert.equal(nextExercise(exercises, 1), 3)
  exercises[0].unmeasured = 3
  exercises[3].unmeasured = 3
  assert.equal(nextExercise(exercises, 1), -1)
})

test('duplicate rows use their own measured loads even after a partial workout', () => {
  const log = blank()
  const routine: Routine = { name: 'Test', id: 'r1', exercises: [row(), ride(), row()] }
  const measured = (weight: number) => ({ ...row(), sets: [{ id: 'id' + weight, reps: 4, weight }] })
  log.workouts = [
    { ...routine, id: 'old', date: '2026-01-01', exercises: [measured(50), measured(55)] },
    { ...routine, id: 'new', date: '2026-01-02', exercises: [measured(60), ride(), row()] },
  ]
  const plan = template(routine, log)
  assert.deepEqual(
    plan.map((m) => m.weight),
    [60, undefined, 55],
  )
  assert.deepEqual(
    plan.map((m) => m.reps),
    [8, undefined, 8],
  )
  assert.deepEqual(
    plan.map((m) => m.target),
    [3, undefined, 3],
  )
  routine.exercises[0].weight = 40
  assert.equal(template(routine, log)[0].weight, 40)
})

test('pin, replace, copy and reload a routine without carrying over logged work', () => {
  const log = blank()
  const workout: Session = {
    id: 'one',
    name: 'Day',
    date: '2026-01-01',
    block: 'A',
    exercises: [
      { ...row(), unmeasured: 1, sets: [{ id: 'set', weight: 60, reps: 8 }] },
      { ...ride(), completedSeconds: 500 },
    ],
  }
  log.workouts.push(workout)
  const first = saveRoutine(log, workout, 'Saved', true)
  first.note = 'Preserve'
  assert.equal(log.settings.pinnedRoutine, first.id)
  assert.equal(first.exercises[0].sets.length, 0)
  assert.equal(first.exercises[0].unmeasured, undefined)
  assert.equal(first.exercises[1].completedSeconds, undefined)
  const changed = saveRoutine(log, workout, 'Renamed', true, first)
  assert.equal(changed.id, first.id)
  assert.equal(changed.note, 'Preserve')
  assert.equal(changed.block, 'A')
  assert.equal(log.routines.length, 1)
  const copy = saveRoutine(log, workout, 'Second', false)
  assert.notEqual(copy.id, changed.id)
  assert.equal(log.routines.length, 2)
  const back = parse(stringify(log))
  assert.equal(back.settings.pinnedRoutine, changed.id)
  assert.equal(session(back.routines[0], back).exercises[1].targetSeconds, 480)
  assert.equal(back.workouts[0].exercises[1].completedSeconds, 500)
  assert.equal(back.workouts[0].exercises[0].sets.length, 1)
})

test('a routine-only export imports as targets and cannot restore a personal database', () => {
  const log = parse(routineExample)
  log.entries.push({ id: 'e', kind: 'note', name: 'private', date: '2026-01-01' })
  log.settings.prefer = ['Barbell row']
  log.settings.weeklyGoal = 5
  log.settings.pinnedRoutine = log.routines[0].id
  const full = parse(stringify(log))
  assert.deepEqual(full.settings, log.settings)
  const transfer = partialYaml(log, 'routines')
  assert.doesNotMatch(transfer, /private|weeklyGoal|pinnedRoutine|entries|workouts|deleted|prefer/)
  const review = readTransfer(transfer)
  assert.equal(review.full, false)
  assert.deepEqual(review.incoming.routines, log.routines)
  assert.equal(review.incoming.workouts.length, 0)
})

test('shorthand, timed targets and completed time round trip without fake sets', () => {
  const log = parse(
    'glog: 1\nroutines: [{name: A, exercises: [{name: Pull-up, target: 3, reps: 8}, {name: Walking, targetSeconds: 60}]}]\nworkouts: [{date: "2026-05-01", exercises: [{name: Walking, completedSeconds: 35}]}]',
  )
  assert.equal(log.routines[0].exercises[0].load, 'bodyweight')
  assert.equal(log.routines[0].exercises[1].weight, undefined)
  const history = publicWorkouts(log).workouts[0].exercises[0]
  assert.equal(history.completedSeconds, 35)
  assert.deepEqual(history.sets, [])
  const roundTrip = parse(partialYaml(log, 'workouts'))
  assert.equal(roundTrip.workouts[0].exercises[0].completedSeconds, 35)
  for (const fields of [
    'completedSeconds: 3',
    'targetSeconds: 10, target: 4',
    'targetSeconds: 50, weight: 20, unit: lb',
    'targetSeconds: 0',
    'targetSeconds: 86401',
    'targetSeconds: 10, unmeasured: 1',
  ]) {
    assert.throws(() => parse('glog: 1\nroutines: [{name: A, exercises: [{name: Walking, ' + fields + '}]}]'))
  }
})
