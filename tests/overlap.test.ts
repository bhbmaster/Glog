import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stringify as yaml } from 'yaml'
import { blank, type Log } from '../src/model'
import { findOverlaps, mergeWithOverlaps, type OverlapAction } from '../src/overlap'
import { publicWorkouts } from '../src/sample'
import { sessionSummary, unmeasuredSets } from '../src/stats'
import { parse, stringify } from '../src/yaml'

function workouts(...rows: string[]) {
  return parse('glog: 1\nworkouts:\n' + rows.map((s) => '  - {date: 2026-03-15, ' + s + '}\n').join(''))
}

function apply(
  current: Log,
  incoming: Log,
  action?: OverlapAction,
  prefer: 'local' | 'incoming' = 'local',
) {
  const overlaps = findOverlaps(current, incoming)
  const choices = new Map<string, OverlapAction>()
  if (action) for (const o of overlaps) choices.set(o.incoming.id, action)
  const result = mergeWithOverlaps(current, incoming, overlaps, choices, prefer)
  assert.deepEqual(parse(stringify(result.log)), result.log)
  return result
}

const localRow = 'id: here, name: Gym visit, note: local, exercises: [Bench press]'
const incomingRow =
  'id: there, name: Chest, source: Gym, seconds: 2220, exercises: [{name: Bench press, unit: kg, sets: [{weight: 70, reps: 8}]}, Dip]'

test('overlaps default to keep even with a global incoming preference, and choices are independent', () => {
  const current = workouts(localRow)
  const incoming = workouts(incomingRow, 'id: other, exercises: [Squat]')
  const before = structuredClone({ current, incoming })
  const [o] = findOverlaps(current, incoming)
  assert.match(o.reason, /exercise/)
  assert.ok(o.canKeepBoth && o.canReplace && o.canMerge)
  const kept = apply(current, incoming, undefined, 'incoming')
  assert.deepEqual([kept.kept, kept.added, kept.changed, kept.conflicts], [1, 1, 0, 0])
  assert.deepEqual(kept.log.workouts, [current.workouts[0], incoming.workouts[1]])
  const both = apply(current, incoming, 'both')
  assert.deepEqual(
    both.log.workouts.map((w) => w.id),
    ['here', 'there', 'other'],
  )
  assert.equal(apply(both.log, incoming).duplicates, 2)
  const replaced = apply(current, incoming, 'replace')
  assert.equal(replaced.replaced, 1)
  assert.equal(replaced.changed, 1)
  assert.deepEqual(replaced.log.workouts[0], { ...incoming.workouts[0], id: 'here' })
  const repeat = apply(replaced.log, incoming, 'replace')
  assert.deepEqual([repeat.duplicates, repeat.changed, repeat.replaced], [2, 0, 0])
  const joined = apply(current, incoming, 'merge')
  const [w] = joined.log.workouts
  assert.equal(joined.merged, 1)
  assert.equal(joined.changed, 1)
  assert.equal(w.id, 'here')
  assert.equal(w.name, 'Gym visit')
  assert.equal(w.note, 'local')
  assert.equal(w.source, 'Gym')
  assert.equal(w.seconds, 2220)
  assert.equal(w.exercises.length, 2)
  assert.equal(w.exercises[0].unit, 'kg')
  assert.equal(sessionSummary(w, 'kg').volume, 560)
  for (const { log } of [replaced, joined]) {
    const again = apply(log, incoming, 'merge')
    assert.equal(again.changed, 0)
    assert.deepEqual(again.log, log)
  }
  assert.deepEqual({ current, incoming }, before)
})

test('same ID edits never become separate records, including changed dates or categories', () => {
  const current = workouts(localRow)
  const incoming = workouts(incomingRow.replace('there', 'here'))
  assert.equal(findOverlaps(current, incoming)[0].canKeepBoth, false)
  assert.deepEqual(apply(current, incoming, 'both').log, current)
  assert.equal(apply(current, incoming, 'merge').merged, 1)
  incoming.workouts[0].date = '2026-03-14'
  assert.equal(findOverlaps(current, incoming)[0].canMerge, false)
  assert.deepEqual(apply(current, incoming, 'replace').log, incoming)
  const run = workouts('id: here, name: Running, activity: {category: cardio}')
  assert.equal(findOverlaps(current, run)[0].canMerge, false)
})

test('distinct workouts stay separate even on the same date', () => {
  const current = workouts(
    'exercises: [Bench press], start: "08:00", seconds: 1200',
    'name: Basketball, activity: {category: sport, mode: game}',
  )
  const incoming = workouts(
    'exercises: [Squat]',
    'exercises: [Bench press], start: "08:20"',
    'name: Basketball, activity: {category: sport, mode: practice}',
    'name: Hockey, activity: {category: sport, mode: game}',
    'name: Running, activity: {category: cardio}, start: "08:00"',
  )
  assert.deepEqual(findOverlaps(current, incoming), [])
  assert.equal(apply(current, incoming).added, 5)
  assert.equal(findOverlaps(current, workouts('start: "08:19", exercises: [Squat]')).length, 1)
  assert.equal(findOverlaps(current, workouts('name: Gym visit')).length, 1)
  assert.equal(findOverlaps(blank(), workouts('name: Gym', 'name: Gym')).length, 0)
})

test('ambiguous targets cannot be replaced even when applying bulk choices', () => {
  const one = workouts('name: Gym')
  const many = workouts('exercises: [Squat]', 'exercises: [Bench press]')
  for (const [current, incoming] of [
    [one, many],
    [many, one],
  ]) {
    const found = findOverlaps(current, incoming)
    assert.equal(found.length, incoming.workouts.length)
    assert.ok(found.every((o) => !o.canReplace && !o.canMerge && o.canKeepBoth))
    assert.deepEqual(apply(current, incoming, 'replace').log, current)
    assert.equal(apply(current, incoming, 'both').log.workouts.length, 3)
  }
  const alsoPresent = workouts('name: Gym', 'exercises: [Squat]')
  assert.equal(findOverlaps(one, alsoPresent)[0].canReplace, false)
  assert.equal(apply(one, alsoPresent, 'merge').duplicates, 1)
})

test('count-only work reconciles against matching measured sets, excluding warmups', () => {
  const local = workouts('exercises: [{name: Bench press, unmeasured: 3}]')
  const detailed = workouts(
    'exercises: [{name: Bench press, unit: lb, sets: [{type: warmup, weight: 80, reps: 10}, {weight: 110, reps: 5}, {weight: 110, reps: 5}]}]',
  )
  for (const [current, incoming] of [
    [local, detailed],
    [detailed, local],
  ]) {
    const result = apply(current, incoming, 'merge')
    const [w] = result.log.workouts
    assert.equal(w.exercises[0].sets.length, 3)
    assert.equal(unmeasuredSets(w), 1)
    assert.deepEqual(sessionSummary(w, 'lb'), { sets: 2, reps: 10, volume: 1100 })
    assert.deepEqual(apply(result.log, incoming, 'merge').log, result.log)
  }
})

test('matching set prefixes add only missing readings or additional rows', () => {
  const current = workouts(
    'exercises: [{name: Curl, unit: lb, sets: [{id: old, weight: 20, reps: 5, effort: 0, note: local}]}]',
  )
  const incoming = workouts(
    'exercises: [{name: Curl, unit: lb, sets: [{weight: 20, reps: 5, watts: 90, effort: 3, note: remote}, {weight: 20, reps: 5}]}]',
  )
  const joined = apply(current, incoming, 'merge')
  const sets = joined.log.workouts[0].exercises[0].sets
  assert.equal(sets.length, 2)
  assert.deepEqual(sets[0], { id: 'old', weight: 20, reps: 5, effort: 0, note: 'local', watts: 90 })
  assert.equal(apply(joined.log, incoming, 'merge').changed, 0)
  incoming.workouts[0].exercises[0].sets[0].weight = 50
  assert.deepEqual(apply(current, incoming, 'merge').log, current)
  incoming.workouts[0].exercises[0].sets[0].weight = 20
  incoming.workouts[0].exercises[0].unit = 'kg'
  assert.deepEqual(apply(current, incoming, 'merge').log, current)
})

test('conflicting set identifiers cannot be duplicated under a renamed movement', () => {
  const current = workouts(
    'name: Upper, exercises: [{name: Bench, unit: lb, sets: [{id: set1, weight: 90, reps: 8}]}]',
  )
  const incoming = workouts(
    'name: Upper, exercises: [{name: Bench press, unit: lb, sets: [{id: set1, weight: 90, reps: 8}]}]',
  )
  assert.equal(findOverlaps(current, incoming)[0].canMerge, false)
  assert.deepEqual(apply(current, incoming, 'merge').log, current)
})

test('cardio metrics stay paired with their units, local durations and zeros are retained', () => {
  const current = workouts(
    'name: Running, start: "08:00", end: "08:30", activity: {category: cardio, distance: 5, distanceUnit: km, calories: 0}',
  )
  const incoming = workouts(
    'name: Running, seconds: 3600, activity: {category: cardio, distance: 3, distanceUnit: mi, elevation: 200, elevationUnit: ft, calories: 400, avgHeartRate: 140}',
  )
  const [w] = apply(current, incoming, 'merge').log.workouts
  assert.deepEqual(w.activity, {
    category: 'cardio',
    distance: 5,
    distanceUnit: 'km',
    elevation: 200,
    elevationUnit: 'ft',
    calories: 0,
    avgHeartRate: 140,
  })
  assert.equal(w.seconds, undefined)
  delete current.workouts[0].activity!.distanceUnit
  const [unknown] = apply(current, incoming, 'merge').log.workouts
  assert.equal(unknown.activity?.distanceUnit, undefined)
})

test('active workouts, deletion markers and exact public projections survive overlapping imports', () => {
  const current = workouts(
    localRow,
    'id: saved, name: Running, activity: {category: cardio}, note: private',
  )
  current.workouts[0].active = true
  const incoming = workouts(incomingRow)
  assert.equal(findOverlaps(current, incoming)[0].canReplace, false)
  assert.deepEqual(apply(current, incoming, 'replace').log, current)
  delete current.workouts[0].active
  const share = parse(yaml(publicWorkouts(current)))
  share.workouts[0] = incoming.workouts[0]
  const result = apply(current, share, 'merge', 'incoming')
  assert.equal(result.duplicates, 1)
  assert.equal(result.log.workouts[1].note, 'private')
  current.deleted.there = '2026-03-16T12:00:00Z'
  assert.equal(findOverlaps(current, incoming).length, 0)
  assert.equal(apply(current, incoming).conflicts, 1)
  assert.deepEqual(apply(current, incoming).log, current)
})

test('individual decisions preserve unrelated report, daily records, and device settings', () => {
  const current = workouts('id: first, exercises: [Bench press]', 'id: second, exercises: [Squat]')
  current.settings.unit = 'kg'
  const incoming = workouts(incomingRow, 'id: another, note: changed, exercises: [Squat]')
  incoming.reports = parse('glog: 1\nreports: [{year: 2026, source: Gym, workouts: 150}]').reports
  incoming.entries.push({ id: 'day', date: '2026-03-15', kind: 'note', name: 'Journal' })
  const result = mergeWithOverlaps(
    current,
    incoming,
    findOverlaps(current, incoming),
    new Map([
      ['there', 'merge'],
      ['another', 'keep'],
    ]),
  )
  assert.equal(result.kept, 1)
  assert.equal(result.merged, 1)
  assert.equal(result.added, 2)
  assert.equal(result.log.settings.unit, 'kg')
  assert.equal(result.log.workouts[1].note, undefined)
  assert.deepEqual(result.log.reports, incoming.reports)
  assert.deepEqual(result.log.entries, incoming.entries)
})

test('estimated bar power cannot silently become a measured or shared value', () => {
  const bare = 'exercises: [{name: Row, unit: kg, sets: [{weight: 60, reps: 8}]}]'
  const estimated = workouts(
    bare.replace('reps: 8', 'reps: 8, watts: 103, note: "Estimated mean bar power, test"'),
  )
  for (const field of ['note: Private', 'watts: 181']) {
    const local = workouts(bare.replace('reps: 8', 'reps: 8, ' + field))
    assert.deepEqual(apply(local, estimated, 'merge').log, local)
  }
  const { log } = apply(workouts(bare), estimated, 'merge')
  assert.equal(log.workouts[0].exercises[0].sets[0].watts, 103)
  assert.equal(publicWorkouts(log).workouts[0].exercises[0].sets[0].watts, undefined)
})

test('separate timestamps, plans and repeated rows cannot inflate completed work', () => {
  const initial = 'exercises: [{name: Curl, unit: lb, sets: [{weight: 30, reps: 8, time: "08:00"}]}]'
  const local = workouts(initial)
  const other = workouts(initial.replace('"08:00"', '"08:30", watts: 77'))
  assert.deepEqual(apply(local, other, 'merge').log, local)
  other.workouts[0].exercises.push({ name: 'Squat', target: 4, unit: 'lb', sets: [] })
  assert.deepEqual(apply(local, other, 'merge').log, local)
  other.workouts[0].exercises.push({
    name: 'Curl',
    unit: 'lb',
    sets: [{ id: 'another', weight: 30, reps: 8 }],
  })
  assert.deepEqual(apply(local, other, 'merge').log, local)
})
