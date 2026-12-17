import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Movement, Session } from '../src/model'
import {
  detailLevel,
  elapsedSeconds,
  loggedSeconds,
  recordedMovements,
  recordSets,
  timedSummary,
  yearStats,
} from '../src/stats'
import { activityDays, activityRows, activityTotals } from '../src/activityMetrics'
import { localReports } from '../src/recapStats'

const lift: Movement = {
  name: 'Barbell row',
  unit: 'lb',
  sets: [{ id: 'set', weight: 80, reps: 10 }],
}
function cardio(name: string, completedSeconds?: number): Movement {
  return { name, unit: 'lb', targetSeconds: 600, completedSeconds, sets: [] }
}
function workout(...exercises: Movement[]): Session {
  return { id: 'visit', date: '2026-06-10', name: 'Morning training', exercises }
}

test('a mixed workout counts once and displays only recorded cardio in its activity trend', () => {
  const bike = cardio('Cycling', 450)
  const s = { ...workout(lift, bike, cardio('Running')), seconds: 3600 }
  const year = yearStats([s], 'lb')!
  assert.equal(year.list.length, 1)
  assert.equal(year.days, 1)
  assert.equal(year.levels.sets, 1)
  assert.equal(year.levels.activity, 0)
  assert.equal(year.seconds, 3600)
  assert.equal(year.timed, 1)
  assert.equal(year.sets, 1)
  assert.equal(year.reps, 10)
  assert.equal(year.volume, 800)
  assert.equal(recordSets([s], bike, 'lb').length, 0)
  assert.deepEqual(
    year.movements.map((m) => [m.name, m.namesOnly]),
    [
      ['Barbell row', 0],
      ['Cycling', 0],
    ],
  )
  const rows = activityRows([s], 'lb')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].session.id, s.id)
  assert.equal(rows[0].session.name, 'Cycling')
  assert.equal(rows[0].workoutName, s.name)
  assert.equal(rows[0].seconds, 450)
  assert.equal(timedSummary(s), 'Cycling · 7.5 min')
  const report = localReports([s], 'lb')[0]
  assert.equal(report.hours, 1)
  assert.equal(report.workouts, 1)
  assert.deepEqual(report.topExercise, { name: 'Barbell row', sets: 1 })
})

test('unknown or shorter elapsed time uses a floor from completed cardio without rewriting the timer', () => {
  const s = workout(lift, cardio('Walking', 180), cardio('Running', 420))
  assert.equal(elapsedSeconds(s), undefined)
  assert.equal(loggedSeconds(s), 600)
  const start = '2026-06-10T09:00:00Z'
  const end = '2026-06-10T09:00:06Z'
  assert.equal(loggedSeconds({ ...s, start, end }), 600)
  assert.equal(elapsedSeconds({ ...s, start, end }), 6)
  assert.equal(loggedSeconds({ ...s, seconds: 4 }), 600)
  assert.equal(loggedSeconds({ ...s, seconds: 1200 }), 1200)
  const active = { ...s, active: true, start }
  assert.equal(loggedSeconds(active, Date.parse(end)), 6)
  assert.equal(activityRows([active], 'lb').length, 0)
})

test('multiple cardio types and repeats share attendance and preserve separate type histories', () => {
  const s = workout(cardio('Walking', 180), cardio('Running', 420), cardio('walking', 60))
  const other: Session = {
    ...workout(),
    id: 'second',
    name: 'Walking',
    activity: { category: 'cardio', distance: 1, distanceUnit: 'km' },
    seconds: 900,
  }
  const rows = activityRows([s, other], 'kg')
  assert.equal(rows.length, 3)
  const all = activityTotals(rows)
  assert.equal(all.count, 2)
  assert.equal(all.timed, 2)
  assert.equal(all.days, 1)
  assert.equal(all.seconds, 1560)
  assert.equal(activityDays(rows)[0].weekly, 2)
  const walks = activityTotals(rows.filter((r) => r.key === 'cardio/walking'))
  assert.equal(walks.count, 2)
  assert.equal(walks.seconds, 1140)
  assert.equal(walks.pace, 900)
  assert.equal(yearStats([s], 'lb')!.movements.find((m) => m.name === 'Walking')?.count, 1)
})

test('planned slots stay out of history after skipping or removing the only completed exercise', () => {
  const slots = [{ ...lift, target: 2, reps: 10, sets: [] }, cardio('Running')]
  const empty = workout(...slots)
  assert.equal(detailLevel(empty), 'visit')
  assert.equal(loggedSeconds(empty), undefined)
  assert.deepEqual(recordedMovements(empty), [])
  assert.deepEqual(activityRows([empty], 'lb'), [])
  const timed = workout(...slots, cardio('Walking', 180))
  assert.equal(detailLevel(timed), 'activity')
  assert.deepEqual(
    recordedMovements(timed).map((m) => m.name),
    ['Walking'],
  )
  assert.equal(yearStats([timed], 'lb')!.sets, 0)
  const namesOnly = workout(...slots, { name: 'Pull-up', unit: 'lb', sets: [] })
  assert.equal(detailLevel(namesOnly), 'exercises')
  assert.deepEqual(
    recordedMovements(namesOnly).map((m) => m.name),
    ['Pull-up'],
  )
})
