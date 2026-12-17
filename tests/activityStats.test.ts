import assert from 'node:assert/strict'
import test from 'node:test'
import type { ActivityDetails, Session } from '../src/model'
import {
  activityDays,
  activityRows,
  activityTotals,
  distanceIn,
  paceText,
  speedText,
} from '../src/activityMetrics'

const mile: ActivityDetails = { category: 'cardio', distance: 1, distanceUnit: 'mi' }
function logged(id: string, fields: Partial<Session> = {}): Session {
  return { id, date: '2026-03-12', name: 'Running', activity: mile, exercises: [], ...fields }
}

test('pace and speed use paired measurements and the correct units for yards and meters', () => {
  const pool: ActivityDetails = { ...mile, distance: 1760, distanceUnit: 'yd' }
  const track: ActivityDetails = { ...mile, distance: 400, distanceUnit: 'm' }
  assert.equal(paceText(mile, 510), '8:30 /mi')
  assert.equal(paceText(pool, 479.9), '8:00 /mi')
  assert.equal(paceText(track, 120), '5:00 /km')
  assert.equal(speedText(track, 120), '12 km/h')
  assert.equal(speedText(pool, 600), '6 mph')
  assert.equal(distanceIn(pool, 'km'), 1.609344)
  assert.equal(paceText({ ...mile, distanceUnit: undefined }, 1), '')
  assert.equal(paceText(mile), '')
  assert.equal(speedText(mile, 0), '')
  assert.equal(paceText({ ...mile, distance: 0 }, 10), '')
})

test('attendance retains visits without measurements and groups separate workouts on the same day', () => {
  const game: ActivityDetails = { category: 'sport', mode: 'game' }
  const rows = activityRows(
    [
      logged('active', { active: true }),
      logged('strength', { activity: undefined }),
      logged('2', { name: 'Basketball', activity: game }),
      logged('3', { name: 'Basketball', activity: { ...game, mode: 'practice' } }),
      logged('1', { name: 'Basketball', activity: game, date: '2026-03-11' }),
    ],
    'lb',
  )
  const summary = activityTotals(rows)
  assert.equal(summary.count, 3)
  assert.equal(summary.days, 2)
  assert.equal(summary.modes.get('game'), 2)
  assert.equal(summary.modes.get('practice'), 1)
  assert.equal(summary.seconds, undefined)
  assert.equal(summary.distance, undefined)
  assert.equal(summary.pace, undefined)
  assert.deepEqual(
    activityDays(rows).map((d) => d.list.map((r) => r.session.id)),
    [['1'], ['2', '3']],
  )
})

test('pace weights by matched distance only and keeps missing observations separate', () => {
  const list = [
    logged('time', { seconds: 400, activity: { category: 'cardio' } }),
    logged('distance'),
    logged('short', { seconds: 600 }),
    logged('long', { seconds: 900, activity: { ...mile, distance: 2 } }),
  ]
  const summary = activityTotals(activityRows(list, 'lb'))
  assert.equal(summary.timed, 3)
  assert.equal(summary.seconds, 1900)
  assert.equal(summary.measured, 3)
  assert.equal(summary.distance, 4)
  assert.equal(summary.paired, 2)
  assert.equal(summary.pace, 500)
  assert.equal(summary.speed, 7.2)
  assert.equal(activityTotals(activityRows(list.slice(0, 2), 'lb')).pace, undefined)
  assert.equal(activityTotals(activityRows(list, 'kg')).distance, 4 * 1.609344)
})

test('a mixed activity selection never pools running and cycling rates', () => {
  const rows = activityRows(
    [
      logged('run', { seconds: 450 }),
      logged('bike', {
        name: 'Cycling',
        start: '2026-03-12T08:00:00Z',
        end: '2026-03-12T08:04:00Z',
        pausedSeconds: 40,
      }),
    ],
    'lb',
  )
  const summary = activityTotals(rows)
  assert.equal(summary.seconds, 650)
  assert.equal(summary.distance, 2)
  assert.equal(summary.pace, undefined)
  assert.equal(summary.speed, undefined)
  assert.equal(activityTotals(rows.filter((r) => r.session.id === 'bike')).speed, 18)
})

test('seven-day attendance includes repeat visits and rolls off the eighth day', () => {
  const rows = activityRows(
    [
      logged('a', { date: '2026-01-01', activity: { category: 'cardio', floors: 10, steps: 200 } }),
      logged('b', { date: '2026-01-01', activity: { category: 'cardio', floors: 5 } }),
      logged('c', { date: '2026-01-07', activity: { category: 'cardio', calories: 0 } }),
      logged('d', { date: '2026-01-08', activity: { category: 'cardio' } }),
    ],
    'lb',
  )
  const days = activityDays(rows)
  assert.deepEqual(
    days.map((d) => d.weekly),
    [2, 3, 2],
  )
  assert.equal(days[0].floors, 15)
  assert.equal(days[0].observations.steps, 1)
  assert.equal(days[1].calories, 0)
  assert.equal(days[2].calories, undefined)
})
