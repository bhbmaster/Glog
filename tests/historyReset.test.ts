import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearHistory, historyCount, restoreHistory } from '../src/historyReset'
import { blank, type Log } from '../src/model'
import { merge, parse, stringify } from '../src/yaml'

const sample = () =>
  parse(`glog: 1
workouts:
  - {id: visit, date: 2026-05-01, name: Gym visit}
  - id: current
    date: 2026-05-04
    active: true
    pausedAt: "10:15"
    exercises: [{name: Dip, load: bodyweight, sets: [{reps: 5}]}]
  - id: mixed
    date: 2026-05-02
    exercises:
      - {name: Running, completedSeconds: 420}
      - {name: Row, unit: kg, sets: [{weight: 28, reps: 8}]}
  - {id: run, date: 2026-05-03, name: Running, activity: {category: cardio}, seconds: 600}
entries:
  - {id: walk, date: 2026-05-01, kind: activity, name: Walk, amount: 20, unit: min}
  - {id: rest, date: 2026-05-01, kind: activity, name: " Rest day "}
  - {id: swim, date: 2026-05-02, kind: activity, name: Swim, status: taken}
  - {id: planned, date: 2026-05-01, kind: activity, name: Walk, status: planned}
  - {id: skipped, date: 2026-05-01, kind: activity, name: Walk, status: skipped}
  - {id: pause, date: 2026-05-03, kind: activity, name: REST}
  - {id: supplement, date: 2026-05-01, kind: supplement, name: Vitamin}
  - {id: body, date: 2026-05-01, kind: body, name: Height}
  - {id: meal, date: 2026-05-01, kind: meal, name: Apple}
  - {id: lab, date: 2026-05-01, kind: lab, name: Lab}
  - {id: note, date: 2026-05-01, kind: note, name: Personal}
  - {id: cycle, date: 2026-05-01, kind: cycle, name: Cycle}
  - {id: sleep, date: 2026-05-01, kind: sleep, name: Sleep}
routines: [{id: everyday, name: Everyday, exercises: [Dip]}]
settings: {pinnedRoutine: everyday, weeklyGoal: 4}
reports: [{source: Gym, year: 2026, workouts: 17}]
deleted: {older: "2026-04-30T00:00:00Z"}
`)

const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
const roundTrip = (log: Log) => parse(stringify(log))

test('clear removes only completed sessions and logged Daily activities and prevents silent reimport', () => {
  const before = sample()
  const log = structuredClone(before)
  assert.equal(historyCount(log), 5)
  const stamp = clearHistory(log)
  assert.equal(new Date(stamp).toISOString(), stamp)
  for (const key of ['mixed', 'run', 'swim', 'visit', 'walk']) assert.equal(log.deleted[key], stamp)
  assert.equal(historyCount(log), 0)
  assert.deepEqual(log.workouts, [before.workouts[1]])
  assert.deepEqual(
    log.entries,
    before.entries.filter((e) => !['walk', 'swim'].includes(e.id)),
  )
  assert.deepEqual(log.routines, before.routines)
  assert.deepEqual(log.settings, before.settings)
  assert.deepEqual(log.reports, before.reports)
  assert.deepEqual(Object.keys(log.deleted).sort(), ['mixed', 'older', 'run', 'swim', 'visit', 'walk'])
  assert.equal(log.deleted.older, before.deleted.older)
  assert.deepEqual(roundTrip(log), log)
  const imported = merge(log, before)
  assert.equal(imported.conflicts, 5)
  assert.deepEqual(imported.log, log)
})

test('restoring from a saved copy preserves order, belongs to a single clear, and is idempotent', () => {
  const before = sample()
  let log = structuredClone(before)
  const stamp = clearHistory(log)
  log = roundTrip(log)
  restoreHistory(log, before, stamp)
  assert.deepEqual(log, before)
  restoreHistory(log, before, stamp)
  assert.deepEqual(log, before)
  log.workouts[2].exercises[1].sets[0].weight = 18
  assert.equal(before.workouts[2].exercises[1].sets[0].weight, 28)
})

test('a reimport followed by an explicit deletion remains deleted after restoring history', () => {
  const before = sample()
  const cleared = structuredClone(before)
  const stamp = clearHistory(cleared)
  const selection = blank()
  selection.workouts = before.workouts.filter((w) => w.id === 'run')
  selection.entries = before.entries.filter((e) => e.id === 'swim')
  const log = merge(cleared, selection, 'incoming').log
  assert.equal(historyCount(log), 2)
  log.workouts = log.workouts.filter((w) => w.id !== 'run')
  log.entries = log.entries.filter((e) => e.id !== 'swim')
  const later = new Date(Date.parse(stamp) + 1000).toISOString()
  log.deleted.run = later
  log.deleted.swim = later

  const current = roundTrip(log)
  restoreHistory(current, before, stamp)
  assert.equal(historyCount(current), 3)
  assert.deepEqual(ids(current.workouts), ['visit', 'current', 'mixed'])
  assert.ok(!ids(current.entries).includes('swim'))
  assert.ok(ids(current.entries).includes('walk'))
  assert.deepEqual(current.deleted, { ...before.deleted, run: later, swim: later })
  assert.deepEqual(roundTrip(current), current)
})

test('a scoped restore ignores missing markers and markers from another clear', () => {
  const before = sample()
  const log = structuredClone(before)
  const stamp = clearHistory(log)
  delete log.deleted.visit
  delete log.deleted.walk
  const previous = structuredClone(log)
  restoreHistory(log, before, new Date(Date.parse(stamp) - 1000).toISOString())
  assert.deepEqual(log, previous)
  restoreHistory(log, before, stamp)
  assert.deepEqual(ids(log.workouts), ['current', 'mixed', 'run'])
  assert.ok(!ids(log.entries).includes('walk'))
  assert.ok(ids(log.entries).includes('swim'))
  assert.deepEqual(log.deleted, before.deleted)
})

test('restore leaves newer records, changed settings, later deletions and reused IDs intact', () => {
  const before = sample()
  const log = structuredClone(before)
  clearHistory(log)
  log.workouts[0].name = 'Still training'
  log.workouts.push({ id: 'new', name: 'New workout', date: '2026-05-05', exercises: [] })
  log.workouts.push({ id: 'run', name: 'Edited run', date: '2026-05-03', exercises: [] })
  delete log.deleted.run
  log.entries = log.entries.filter((e) => e.id !== 'meal')
  log.deleted.meal = '2026-05-06T00:00:00Z'
  log.routines = [{ id: 'walk', name: 'Replacement', exercises: [] }]
  delete log.deleted.walk
  log.settings = { ...log.settings, weeklyGoal: 2, pinnedRoutine: 'walk' }
  log.reports = []
  restoreHistory(log, before)
  assert.deepEqual(ids(log.workouts), ['visit', 'current', 'mixed', 'new', 'run'])
  assert.equal(log.workouts[1].name, 'Still training')
  assert.equal(log.workouts.at(-1)?.name, 'Edited run')
  assert.ok(ids(log.entries).includes('swim'))
  assert.ok(!ids(log.entries).includes('walk'))
  assert.ok(!ids(log.entries).includes('meal'))
  assert.deepEqual(ids(log.routines), ['walk'])
  assert.equal(log.settings.pinnedRoutine, 'walk')
  assert.equal(log.settings.weeklyGoal, 2)
  assert.deepEqual(log.reports, [])
  assert.deepEqual(Object.keys(log.deleted).sort(), ['meal', 'older'])
  assert.deepEqual(roundTrip(log), log)
})

test('empty histories and an old active session never become completed workouts', () => {
  const empty = blank()
  clearHistory(empty)
  restoreHistory(empty, blank())
  assert.deepEqual(empty, blank())
  restoreHistory(empty, sample())
  assert.equal(historyCount(empty), 5)
  assert.deepEqual(ids(empty.workouts), ['visit', 'mixed', 'run'])
  assert.deepEqual(ids(empty.entries), ['walk', 'swim'])
  assert.deepEqual(empty.settings, blank().settings)
})
