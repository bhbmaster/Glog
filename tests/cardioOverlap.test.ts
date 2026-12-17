import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activityRows, activityTotals } from '../src/activityMetrics'
import { findOverlaps, mergeWithOverlaps, type OverlapAction } from '../src/overlap'
import { parse, stringify } from '../src/yaml'

const parseWorkout = (data: string, date = '2026-03-12') =>
  parse('glog: 1\nworkouts: [{date: ' + date + ', ' + data + '}]')
const mixed =
  'id: gym, name: Full body, exercises: [{name: Row, unit: kg, sets: [{weight: 30, reps: 8}]}, {name: Stair machine, completedSeconds: 120}, {name: Stair machine, completedSeconds: 180}]'
const cardio = 'id: cardio, name: STAIR-MACHINE, seconds: 300, activity: {category: cardio, floors: 18}'

test('standalone cardio and matching completed segments are checked in either import direction', () => {
  for (const [a, b] of [
    [mixed, cardio],
    [cardio, mixed],
  ]) {
    const current = parseWorkout(a)
    const incoming = parseWorkout(b)
    const found = findOverlaps(current, incoming)
    assert.equal(found.length, 1)
    const [o] = found
    assert.match(o.reason, /duplicate cardio.*stair machine/)
    assert.ok(o.canKeepBoth && !o.canMerge && !o.canReplace)
    const choose = (action?: OverlapAction) =>
      mergeWithOverlaps(
        current,
        incoming,
        found,
        new Map(action ? [[o.incoming.id, action]] : []),
        'incoming',
      )
    for (const action of [undefined, 'keep', 'merge', 'replace'] as const) {
      const result = choose(action)
      assert.equal(result.kept, 1)
      assert.deepEqual(result.log, current)
      assert.equal(activityTotals(activityRows(result.log.workouts, 'lb')).seconds, 300)
    }
    const both = choose('both').log
    assert.equal(both.workouts.length, 2)
    assert.deepEqual(parse(stringify(both)), both)
    assert.equal(mergeWithOverlaps(both, incoming, findOverlaps(both, incoming), new Map()).duplicates, 1)
  }
})

test('only matching completed cardio on the same date triggers cross-workout review', () => {
  const gym = parseWorkout(mixed)
  for (const unrelated of [
    parseWorkout(cardio.replace('STAIR-MACHINE', 'Elliptical')),
    parseWorkout(cardio, '2026-03-13'),
    parseWorkout(cardio.replace('category: cardio', 'category: sport')),
  ]) {
    assert.deepEqual(findOverlaps(gym, unrelated), [])
    assert.deepEqual(findOverlaps(unrelated, gym), [])
  }
  const planned = parseWorkout(mixed.replaceAll('completedSeconds', 'targetSeconds'))
  assert.deepEqual(findOverlaps(planned, parseWorkout(cardio)), [])
  assert.deepEqual(findOverlaps(parseWorkout(cardio), planned), [])
})

test('known non-overlapping times allow separate cardio workouts on the same date', () => {
  const gym = parseWorkout(mixed + ', start: "08:00", end: "09:00"')
  for (const [clock, count] of [
    ['07:55', 0],
    ['07:56', 1],
    ['08:59', 1],
    ['09:00', 0],
  ] as const) {
    const run = parseWorkout(cardio + ', start: "' + clock + '"')
    assert.equal(findOverlaps(gym, run).length, count)
    assert.equal(findOverlaps(run, gym).length, count)
  }
})

test('a reused cardio ID cannot replace an entire mixed workout', () => {
  const gym = parseWorkout(mixed)
  const incoming = parseWorkout(cardio.replace('id: cardio', 'id: gym'))
  const matches = findOverlaps(gym, incoming)
  const [o] = matches
  assert.ok(!o.canMerge && !o.canReplace && !o.canKeepBoth)
  assert.deepEqual(mergeWithOverlaps(gym, incoming, matches, new Map([['gym', 'replace']])).log, gym)
})
