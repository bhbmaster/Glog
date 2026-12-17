import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../src/exercises'
import { blank, convert, type Log, type Movement } from '../src/model'
import { liftHistory, movementGuide } from '../src/liftGuideData'
import { parse } from '../src/yaml'

test('exercise history retains partial reports without inventing measurements or records', () => {
  const data = parse(`glog: 1
workouts:
 - date: 2025-01-01
   exercises: [Bench press]
 - date: 2025-01-02
   exercises: [{name: Bench press, unmeasured: 3}]
 - date: 2025-01-03
   exercises: [{name: Bench press, unit: kg, sets: [{type: warmup, weight: 40, reps: 5}]}]
 - date: 2025-01-04
   exercises: [{name: Bench press, unit: kg, target: 3}, {name: Deadlift, unmeasured: 2}]
 - date: 2025-01-05
   active: true
   exercises: [{name: Bench press, unit: kg, sets: [{weight: 100, reps: 5}]}]`)
  const { visits, points, best, suggestion } = liftHistory(data, data.workouts[0].exercises[0])
  assert.equal(visits.length, 3)
  assert.equal(visits[0].warmups, 1)
  assert.equal(visits[1].counted, 3)
  assert.equal(visits[2].rows.length, 0)
  assert.equal(points.length, 0)
  assert.equal(best, undefined)
  assert.equal(suggestion, undefined)
})

test('paired loads show per-hand best, combine multiple visits into one daily peak and respect units', () => {
  const log = parse(`glog: 1
workouts:
 - date: 2025-02-01
   exercises: [{name: Dumbbell curl, load: each, unit: lb, sets: [{weight: 20, reps: 8}]}]
 - date: 2025-02-02
   exercises: [{name: Dumbbell curl, load: each, unit: kg, sets: [{weight: 12, reps: 7}]}]
 - date: 2025-02-02
   exercises: [{name: Dumbbell curl, load: each, unit: kg, sets: [{weight: 12, reps: 9}]}]
 - date: 2025-02-03
   exercises: [{name: Dumbbell curl, load: total, unit: kg, sets: [{weight: 26, reps: 9}]}]`)
  const info = liftHistory(log, { name: 'Dumbbell curl', load: 'each', unit: 'kg', sets: [] })
  assert.equal(info.visits.length, 3)
  assert.equal(info.visits[0].volume, 216)
  assert.equal(info.visits[2].rows[0].weight, convert(20, 'lb', 'kg'))
  assert.equal(info.points.length, 2)
  assert.deepEqual(info.best, { date: '2025-02-02', val: 12, reps: 9 })
  assert.equal(info.suggestion?.next.weight, 12)
})

function twoVisits(m: Movement): Log {
  const log = blank()
  for (const i of [1, 2])
    log.workouts.push({
      date: '2025-03-0' + i,
      id: String(i),
      name: 'Morning',
      exercises: [{ ...m, sets: [{ weight: 10 * i, reps: 4 + i, id: 'set' + i }] }],
    })
  return log
}

test('bodyweight records use reps and assisted records use the least help', () => {
  const m: Movement = { name: 'Pull-up', unit: 'lb', load: 'bodyweight', sets: [] }
  assert.equal(liftHistory(twoVisits(m), m).best?.val, 6)
  m.load = 'assisted'
  assert.equal(liftHistory(twoVisits(m), m).best?.val, 10)
})

test('guide follows exact exercise names and avoids guessing at custom variations', () => {
  assert.equal(movementGuide('  BENCH PRESS ').area, 'Chest')
  assert.equal(movementGuide('My special bench press').cue, undefined)
  for (const name of [
    'Pull-up',
    'Bench press',
    'Barbell row',
    'Shoulder press',
    'Lat pulldown',
    'Dumbbell curl',
    'Leg press',
    'Squat',
    'Dip',
    'Bicycle crunch',
    'Triceps pushdown',
    'Lateral raise',
    'Front raise',
  ])
    assert.ok(movementGuide(name).cue, name)
  for (const m of catalog) {
    const { cue, area } = movementGuide(m.name)
    assert.equal(area, m.area)
    if (cue)
      assert.match(cue.link, /^https:\/\/www\.(acefitness|mayoclinic|muscleandstrength)\.(org|com)\//)
  }
})
