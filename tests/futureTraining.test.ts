import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recordHint } from '../src/lastSet'
import { liftHistory } from '../src/liftGuideData'
import { day, type Movement } from '../src/model'
import { prepareMovement, recentMovements } from '../src/picker'
import { buildPlan, estimate, routineProgress } from '../src/planner'
import { shift } from '../src/stats'
import { completedWorkouts, session } from '../src/training'
import { parse } from '../src/yaml'

test('future imports cannot set loads, pace or the next workout until their calendar day', () => {
  const today = day()
  const tomorrow = shift(today, 1)
  const log = parse(`glog: 1
workouts:
  - id: tomorrow
    date: "${tomorrow}"
    seconds: 640
    exercises: [{name: Bench press, unit: lb, sets: [{weight: 450, reps: 8}]}]
  - id: today
    date: "${today}"
    exercises: [{name: Bench press, unit: lb, sets: [{weight: 95, reps: 8}]}]
  - id: live
    date: "${today}"
    active: true
    exercises: [{name: Bench press, unit: lb, sets: [{weight: 125, reps: 6}]}]
`)
  const bench: Movement = { name: 'Bench press', unit: 'lb', target: 3, reps: 8, sets: [] }
  const routine = { id: 'r', name: 'Press', exercises: [bench] }
  const before = structuredClone(log)
  const completed = completedWorkouts(log.workouts)
  assert.deepEqual(
    completed.map((w) => w.id),
    ['today'],
  )
  assert.equal(completedWorkouts(log.workouts, tomorrow).length, 2)
  const attempt = { id: 'current', weight: 100, reps: 8 }
  assert.match(recordHint(log, { ...bench, sets: [attempt] }, attempt) ?? '', /8-rep best/)
  assert.equal(session(routine, log).exercises[0].weight, 95)
  assert.equal(prepareMovement(bench, 'lb', recentMovements(log)).weight, 95)
  assert.equal(liftHistory(log, bench).best?.val, 95)
  assert.equal(routineProgress(log, routine)[0].next.weight, 95)
  assert.equal(estimate(log, routine), estimate({ ...log, workouts: completed }, routine))
  const [plan] = buildPlan(log, {
    days: 1,
    minutes: 60,
    goal: 'Strength',
    equipment: 'Full gym',
    block: 'Week 1',
    exclude: [],
  })
  assert.equal(plan.exercises.find((m) => m.name === bench.name)?.weight, 95)
  assert.deepEqual(log, before)
})
