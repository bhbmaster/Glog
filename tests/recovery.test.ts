import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../src/exercises'
import { blank, type Log } from '../src/model'
import { parse } from '../src/yaml'
import { exerciseReadiness, involved, muscles, recovery, type Muscle } from '../src/recovery'
import { shift } from '../src/stats'

const today = '2026-03-10'
const row = (log: Log, muscle: Muscle, date = today) =>
  recovery(log, date).find((r) => r.muscle === muscle)!
function importWork(text: string) {
  return parse('glog: 1\nworkouts:\n' + text)
}

test('every lift has explicit, distinct primary and supporting groups', () => {
  const primary = new Set<Muscle>()
  for (const exercise of catalog) {
    const m = involved(exercise.name)
    assert.ok(m.primary.length, exercise.name)
    const all = [...m.primary, ...m.secondary]
    assert.equal(new Set(all).size, all.length, exercise.name)
    assert.ok(all.every((name) => muscles.includes(name)))
    m.primary.forEach((name) => primary.add(name))
  }
  assert.deepEqual(primary, new Set(muscles))
  assert.deepEqual(involved(' wide GRIP pull-UP ').primary, ['Lats'])
  assert.deepEqual(involved('hip adduction').primary, ['Adductors'])
  assert.deepEqual(involved('leg curl').primary, ['Hamstrings'])
  assert.deepEqual(involved('barbell curl').primary, ['Biceps'])
  assert.deepEqual(involved('Arms'), { primary: [], secondary: [] })
  assert.deepEqual(involved('Bench press practice idea'), { primary: [], secondary: [] })
})

test('measured, count-only and confirmed batch sets count separately, with half effect for supporting roles', () => {
  const log = importWork(`  - date: 2026-03-10
    exercises:
      - name: Bench press
        unit: lb
        unmeasured: 2
        sets:
          - {weight: 30, reps: 5, type: warmup}
          - {weight: 60, reps: 8}
          - {weight: 60, reps: 8, planned: true}
`)
  const snapshot = structuredClone(log)
  const rows = recovery(log, today)
  assert.deepEqual(row(log, 'Chest'), {
    muscle: 'Chest',
    score: 52,
    daysAgo: 0,
    sets: 4,
    sources: ['Bench press'],
  })
  assert.equal(row(log, 'Triceps').score, 76)
  assert.equal(row(log, 'Shoulders').sets, 4)
  assert.equal(row(log, 'Forearms').daysAgo, undefined)
  assert.equal(exerciseReadiness('Bench press', rows), 52)
  assert.equal(exerciseReadiness('Triceps pushdown', rows), 76)
  assert.equal(exerciseReadiness('Leg extension', rows), 100)
  assert.equal(exerciseReadiness('Custom', rows), 100)
  assert.deepEqual(log, snapshot)
})

test('freshness decreases for fewer reps left and stays in range', () => {
  const get = (rir?: number) => {
    const log = blank()
    log.workouts.push({
      id: 'log',
      name: 'Gym',
      date: today,
      exercises: [
        { name: 'Crunch', unit: 'kg', load: 'bodyweight', sets: [{ id: 'a', weight: 0, reps: 10, rir }] },
      ],
    })
    return row(log, 'Abs').score
  }
  assert.equal(get(0), 86)
  assert.equal(get(), 88)
  assert.equal(get(2), 88)
  assert.equal(get(4), 90)
  assert.equal(
    row(importWork('  - {date: 2026-03-10, exercises: [{name: Crunch, unmeasured: 18}]}'), 'Abs').score,
    0,
  )
})

test('recency uses seven calendar days including today and crosses daylight saving changes', () => {
  const log = importWork('  - {date: 2026-03-04, exercises: [{name: Leg curl, unmeasured: 5}]}')
  for (let i = 0; i < 7; i++) {
    const r = row(log, 'Hamstrings', shift('2026-03-04', i))
    assert.equal(r.daysAgo, i)
    assert.equal(r.score, Math.round(100 - 60 * 0.65 ** i))
    assert.equal(r.sets, 5)
  }
  assert.equal(row(log, 'Hamstrings', '2026-03-11').daysAgo, undefined)
  assert.equal(row(log, 'Hamstrings', '2026-03-11').sets, 0)
})

test('active or future workouts, unperformed targets, warmups, unrelated notes and unknowns leave no evidence', () => {
  const log = importWork(`  - date: 2026-03-10
    exercises:
      - {name: Bench press, target: 3, reps: 8}
      - {name: Stair machine, targetSeconds: 3600}
      - {name: Seated leg press, unit: kg, sets: [{weight: 80, reps: 4, type: warmup}]}
      - {name: Mystery squat, unmeasured: 4}
  - {date: 2026-03-10, active: true, exercises: [{name: Pull-up, unmeasured: 2}]}
  - {date: 2026-03-11, exercises: [Push-up]}
  - {date: 2026-03-10, name: Sports, activity: {category: sport, mode: practice}}
  - {date: 2026-03-10}
routines:
  - {name: Monday, exercises: [{name: Leg press, target: 4}]}
entries:
  - {date: 2026-03-10, kind: activity, name: Jogging, status: planned}
  - {date: 2026-03-10, kind: activity, name: Hockey, status: skipped}
  - {date: 2026-03-10, kind: note, name: Tennis}
reports:
  - {source: Gym, year: 2026, workouts: 20, muscles: [{name: Biceps, score: 80}]}`)
  assert.deepEqual(recovery(log, today), recovery(blank(), today))
})

test('name-only visits give one modest signal without inventing sets, source list distinct and recent first', () => {
  const log = importWork(`  - {date: 2026-03-07, exercises: [Bench press, Bench press]}
  - {date: 2026-03-10, exercises: [Push-up, Push-up, {name: Crunch, reps: 12}]}
  - {date: 2026-03-09, exercises: [Push-up]}`)
  const chest = row(log, 'Chest')
  assert.equal(chest.score, Math.round(100 - 6 * (1 + 0.65 + 0.65 ** 3)))
  assert.equal(chest.daysAgo, 0)
  assert.equal(chest.sets, 0)
  assert.deepEqual(chest.sources, ['Push-up', 'Bench press'])
  assert.equal(row(log, 'Abs').score, 94)
  const detailed = importWork('  - {date: 2026-03-10, exercises: [Crunch, {name: Crunch, unmeasured: 3}]}')
  assert.equal(row(detailed, 'Abs').score, 64)
})

test('timed stairs, standalone sport and daily cardio contribute duration without lifting sets', () => {
  const log = importWork(`  - date: 2026-03-10
    seconds: 5400
    exercises:
      - {name: Stairs, completedSeconds: 1800}
      - {name: Dumbbell curl, unmeasured: 2}
  - {date: 2026-03-10, name: Basketball, activity: {category: sport, mode: practice}}
entries:
  - {date: 2026-03-10, kind: activity, name: Swimming, amount: 2, unit: hours}`)
  assert.equal(row(log, 'Quads').score, 70)
  assert.equal(row(log, 'Glutes').score, 73)
  assert.equal(row(log, 'Quads').sets, 0)
  assert.deepEqual(row(log, 'Quads').sources, ['Basketball', 'Stair machine'])
  assert.equal(row(log, 'Lats').score, 52)
  assert.equal(row(log, 'Biceps').sets, 2)
  assert.equal(exerciseReadiness('Leg press', recovery(log, today)), 70)
  assert.deepEqual(involved('basketball practice'), involved('Basketball'))
  assert.deepEqual(involved('stairmaster'), involved('Stair machine'))
})
