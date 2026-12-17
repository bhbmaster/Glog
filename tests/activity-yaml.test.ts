import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { stringify as exportYAML } from 'yaml'
import { activities } from '../src/activities'
import { paceText, speedText } from '../src/activityMetrics'
import { conversionPrompt, publicWorkouts } from '../src/sample'
import { merge, parse, stringify } from '../src/yaml'

const docs = readFileSync(new URL('../docs/yaml.md', import.meta.url), 'utf8')
const example = (section: string) =>
  parse(
    docs
      .split('## ' + section)[1]
      .split('```yaml\n')[1]
      .split('```')[0],
  )

test('activity examples work with or without measurements and keep v1 daily activity imports', () => {
  const log = example('Cardio and sports')
  const [sport, run] = log.workouts
  assert.equal(sport.name, 'Basketball')
  assert.deepEqual(sport.exercises, [])
  assert.equal(sport.seconds, undefined)
  assert.deepEqual(sport.activity, { category: 'sport', mode: 'game' })
  assert.equal(run.seconds, 1680)
  assert.equal(run.activity?.distance, 5)
  assert.equal(run.activity?.distanceUnit, 'km')
  const minimal = parse(`glog: 1
workouts:
  - date: 2026-04-03
    name: Tennis
    activity: {category: sport, distance: null, mode: ""}
entries:
  - {date: 2026-04-02, kind: activity, name: Walk, amount: 15, unit: min}
`)
  assert.deepEqual(minimal.workouts[0].activity, { category: 'sport' })
  assert.equal(minimal.entries[0].amount, 15)
  assert.deepEqual(parse(stringify(minimal)), minimal)
  assert.deepEqual(parse(stringify(log)), log)
  for (const { name } of activities) assert.ok(conversionPrompt.includes(name))
})

test('a distance or elevation without a unit survives import without inventing pace or speed', () => {
  const log = parse(`glog: 1
workouts:
  - date: 2026-04-03
    name: Cycling
    seconds: 1800
    activity: {category: cardio, distance: 12, elevation: 150}
`)
  const { activity, seconds } = log.workouts[0]
  assert.deepEqual(activity, { category: 'cardio', distance: 12, elevation: 150 })
  assert.equal(paceText(activity!, seconds), '')
  assert.equal(speedText(activity!, seconds), '')
  assert.deepEqual(parse(stringify(log)), log)
})

test('count-only sets and confirmed batches keep distinct meanings without invented times', () => {
  const log = example('Completed set counts')
  const [curls, bench] = log.workouts[0].exercises
  assert.deepEqual(curls, { name: 'Dumbbell curl', unit: 'lb', load: 'each', unmeasured: 3, sets: [] })
  assert.equal(bench.unmeasured, 1)
  assert.equal(bench.sets.length, 2)
  for (const set of bench.sets) {
    assert.equal(set.planned, true)
    assert.equal(set.time, undefined)
    assert.equal(set.seconds, undefined)
  }
  assert.deepEqual(parse(stringify(log)), log)
  assert.equal(merge(log, example('Completed set counts')).duplicates, 1)
  for (const field of ['planned: true', 'unmeasured: 3', 'category: "sport"', 'category: "cardio"'])
    assert.ok(conversionPrompt.includes(field))
})

test('shared YAML preserves activity readings and completed sets but omits private fields', () => {
  const log = example('Completed set counts')
  const strength = log.workouts[0]
  strength.exercises[0].target = 3
  strength.exercises[0].note = 'private movement'
  strength.exercises[1].sets[0].note = 'private set'
  const activity = {
    category: 'cardio',
    mode: 'race',
    distance: 6.2,
    distanceUnit: 'mi',
    elevation: 202,
    elevationUnit: 'ft',
    effort: 7.5,
    avgHeartRate: 153,
    calories: 380,
    steps: 0,
    floors: 15,
    level: 3.5,
    intervals: 7,
    watts: 196,
  } as const
  log.workouts.push({
    id: 'run',
    date: '2026-03-23',
    name: 'Running',
    exercises: [],
    note: 'private location',
    seconds: 2150,
    activity,
  })
  const full = stringify(log)
  assert.deepEqual(parse(full), log)
  assert.match(full, /private location/)
  const transfer = exportYAML(publicWorkouts(log))
  assert.doesNotMatch(transfer, /private|note:|target:/)
  const shared = parse(transfer)
  assert.deepEqual(shared.workouts[1].activity, activity)
  assert.equal(shared.workouts[0].exercises[0].unmeasured, 3)
  assert.equal(shared.workouts[0].exercises[1].sets[0].planned, true)
  const again = merge(log, shared, 'incoming')
  assert.equal(again.duplicates, 2)
  assert.deepEqual(again.log, log)
})

test('invalid activity values and set counts are identified by field', () => {
  function read(item: string) {
    return parse('glog: 1\nworkouts: [{date: 2026-03-03, ' + item + '}]')
  }
  assert.throws(() => read('activity: {}'), /activity.category/)
  assert.throws(() => read('activity: {category: other}'), /activity.category/)
  assert.throws(() => read('activity: {category: sport}, active: true'), /completed workout/)
  assert.throws(() => read('activity: {category: cardio}, exercises: [Dip]'), /separate workout/)
  for (const field of [
    'distance: -1',
    'distanceUnit: lbs',
    'elevationUnit: km',
    'mode: pregame',
    'steps: 0.3',
    'floors: -4',
    'intervals: 2.5',
    'effort: 11',
    'avgHeartRate: 0',
    'watts: .inf',
    'note: unexpected',
  ]) {
    assert.throws(
      () => read('activity: {category: sport, ' + field + '}'),
      new RegExp('activity\\.' + field.split(':')[0]),
    )
  }
  for (const amount of ['0', '-1', '1.2', '"3"', 'true', '.nan']) {
    assert.throws(() => read('exercises: [{name: Pull-up, unmeasured: ' + amount + '}]'), /unmeasured/)
  }
  assert.throws(
    () => read('exercises: [{name: Dip, load: bodyweight, sets: [{reps: 4, planned: 1}]}]'),
    /planned/,
  )
})
