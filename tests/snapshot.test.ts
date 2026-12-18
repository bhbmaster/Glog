import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse, stringify } from '../src/yaml'
import { detailLevel, recordedMovements, yearStats } from '../src/stats'
import { applyBatch, batchPlan } from '../src/batch'
import { blank } from '../src/model'
import { session, starter, done } from '../src/training'

test('the saved demo opens as the original 181-workout YAML journal', () => {
  const yaml = readFileSync(new URL('./fixtures/glog-demo-year.yaml', import.meta.url), 'utf8')
  const log = parse(yaml)
  const report = yearStats(log.workouts, 'lb')!
  assert.equal(log.entries.length, 2476)
  assert.equal(report.end, '2026-12-15')
  assert.equal(report.days, 181)
  assert.equal(report.sets, 2395)
  assert.equal(report.volume, 2195515)
  assert.equal(report.reps, 23529)
  assert.deepEqual(report.levels, { sets: 148, exercises: 21, visit: 12, activity: 0 })
  assert.ok(!log.workouts.some((w) => w.active))
})

test('a counted set followed by confirmed sets repeats with the right target and no completed sets', () => {
  const log = blank()
  const w = session(starter('lb'), log)
  w.exercises[0].weight = 135
  w.exercises[0].unmeasured = 1
  applyBatch(w, batchPlan(w, 0))
  delete w.active
  log.workouts.push(w)
  const prior = parse(stringify(log)).workouts[0]
  assert.equal(done(prior.exercises[0]), 3)
  const next = session(prior, log)
  assert.equal(next.exercises[0].target, 3)
  assert.equal(next.exercises[0].unmeasured, undefined)
  assert.equal(done(next.exercises[0]), 0)
  assert.deepEqual(
    recordedMovements(prior).map((m) => m.name),
    ['Bench press'],
  )
  const data = yearStats([prior], 'lb')!
  assert.equal(data.unmeasured, 1)
  assert.equal(data.sets, 2)
  assert.equal(data.reps, 16)
  assert.equal(data.volume, 2160)
})

test('a skipped movement remains absent from frequency, volume and measured records', () => {
  const w = session(starter('lb'), blank())
  w.exercises[1].weight = 95
  w.exercises[2].weight = 65
  w.exercises[3].weight = 85
  const rows = batchPlan(w, 'day').rows.filter((row) => row.index !== 0)
  applyBatch(w, { rows, total: 9 })
  delete w.active
  const report = yearStats([w], 'lb')!
  assert.equal(report.movements.length, 3)
  assert.equal(
    report.movements.some((m) => m.name === 'Bench press'),
    false,
  )
  assert.equal(report.volume, 6780)
  assert.equal(report.timed, 0)
  assert.ok(w.exercises.flatMap((m) => m.sets).every((s) => s.planned && !s.time))
})
test('only recorded cardio and attendance contribute to the activity and attendance categories', () => {
  const log = parse(`glog: 1
workouts:
  - date: 2026-01-01
    name: Basketball
    activity: {category: sport, mode: practice}
  - date: 2026-01-01
    name: Running
    seconds: 1800
    activity: {category: cardio, distance: 3, distanceUnit: mi}
  - date: 2026-01-02
`)
  const data = yearStats(log.workouts, 'lb')!
  assert.equal(detailLevel(log.workouts[0]), 'activity')
  assert.equal(data.days, 2)
  assert.equal(data.levels.activity, 2)
  assert.equal(data.levels.visit, 1)
  assert.equal(data.timed, 1)
  assert.equal(data.volume, 0)
  assert.equal(data.hasWeightedSet, false)
  assert.equal(data.movements.length, 0)
})
