import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank, type Movement } from '../src/model'
import { muscleLoad, muscleTrend, muscleExercises } from '../src/muscleLoad'
import { muscles } from '../src/recovery'
import { threeYearDemo } from '../src/threeYearDemo'
import { workingSets } from '../src/stats'

const end = '2026-12-15'
const movement = (name: string, opts: Partial<Movement> = {}): Movement => ({
  name,
  unit: 'lb',
  sets: [{ id: 's', weight: 20, reps: 10 }],
  ...opts,
})

test('primary shares conserve external working volume across units and keep count-only and unloaded sets', () => {
  const log = blank()
  log.settings.unit = 'kg'
  log.workouts.push({
    id: 'a',
    name: 'Workout',
    date: end,
    exercises: [
      movement('Squat', { unit: 'kg', unmeasured: 2 }),
      movement('Dumbbell curl', { load: 'each' }),
      movement('Pull-up', { load: 'bodyweight' }),
      movement('Pull-up', { load: 'added', unit: 'kg' }),
      movement('Pull-up', { load: 'assisted' }),
      movement('Bench press', { sets: [{ id: 'w', weight: 200, reps: 10, type: 'warmup' }] }),
      movement('Shrug custom', { unit: 'kg' }),
      movement('Crunch', { sets: [] }),
      movement('Stair machine', { sets: [], completedSeconds: 300 }),
    ],
  })
  const { rows, unmapped } = muscleLoad(log, end, '7d')
  const row = (m: string) => rows.find((r) => r.muscle === m)!
  for (const name of ['Glutes', 'Quads']) {
    assert.equal(row(name).volume, 100)
    assert.equal(row(name).sets, 3)
  }
  assert.ok(Math.abs(row('Biceps').volume - 400 * 0.45359237) < 1e-9)
  assert.equal(row('Biceps').sets, 1)
  assert.equal(row('Lats').volume, 200)
  assert.equal(row('Lats').sets, 3)
  assert.equal(row('Lats').sources.size, 3)
  assert.equal(row('Abs').sets, 0)
  assert.equal(row('Chest').sets, 0)
  assert.deepEqual(unmapped, { volume: 200, sets: 1 })
})

test('working days aggregate multiple sessions and skip future, active and out-of-range records', () => {
  const log = blank()
  log.workouts = ['2026-12-08', '2026-12-09', end, end, end, '2026-12-16'].map((date, i) => ({
    date,
    id: String(i),
    name: 'Workout',
    active: i === 3,
    exercises: [movement('Bench press')],
  }))
  const report = muscleLoad(log, end, '7d')
  const chest = report.rows.find((r) => r.muscle === 'Chest')!
  assert.equal(chest.days.size, 2)
  assert.equal(chest.sets, 3)
  const { points } = muscleTrend(chest, 'volume', report)
  assert.equal(points.length, 7)
  assert.equal(points[0].val, 200)
  assert.equal(points[1].val, undefined)
  assert.equal(points[6].val, 400)
  assert.equal(muscleLoad(log, '2024-02-29', '1yr').start, '2023-03-01')
})

test('the full three-year demo reconciles with workout volume and its detailed trends', () => {
  const demo = threeYearDemo('2026-12-16')
  const report = muscleLoad(demo, end, '3yr')
  const volume = demo.workouts
    .flatMap((s) => workingSets(s, demo.settings.unit))
    .reduce((a, b) => a + b.volume, 0)
  assert.equal(report.start, '2023-12-16')
  assert.equal(report.unmapped.sets, 0)
  assert.equal(
    report.rows.reduce((sum, r) => sum + r.volume, 0),
    volume,
  )
  for (const row of report.rows) {
    for (const metric of ['sets', 'volume'] as const) {
      const { points } = muscleTrend(row, metric, report)
      assert.equal(points[0].from, report.start)
      assert.equal(points.at(-1)?.date, end)
      assert.equal(
        points.reduce((sum, p) => sum + (p.val ?? 0), 0),
        row[metric],
      )
    }
  }
  const abs = report.rows.find((r) => r.muscle === 'Abs')!
  assert.ok(abs.sets > 0)
  assert.equal(abs.volume, 0)
})

test('all muscle groups have primary exercise guides, respecting gym and excluded movements', () => {
  const log = blank()
  for (const m of muscles) assert.ok(muscleExercises(log, m).exercises.length > 0, m)
  log.settings.gymId = 'home'
  log.settings.gyms = [{ id: 'home', name: 'Home', gear: ['Dumbbells'] }]
  log.settings.exclude = ['Dumbbell curl']
  log.settings.skipSquats = true
  const { gym, exercises } = muscleExercises(log, 'Biceps')
  assert.equal(gym, 'Home')
  assert.ok(exercises.some((e) => e.name === 'Hammer curl'))
  assert.ok(!exercises.some((e) => e.name === 'Dumbbell curl' || e.name === 'Barbell curl'))
  assert.ok(!muscleExercises(log, 'Quads').exercises.some((e) => /squat/i.test(e.name)))
})
