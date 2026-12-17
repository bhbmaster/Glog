import test from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { readApple } from '../src/health'
import type { HealthOptions } from '../src/health'
import { parse, merge, stringify } from '../src/yaml'

const opts: HealthOptions = { from: '', to: '', workouts: true, sleep: true, weight: true }
const xml = (inner: string) =>
  '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE HealthData [<!ELEMENT HealthData ANY>]><HealthData locale="en_US">' +
  inner +
  '</HealthData>'
const workout =
  '<Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" sourceName="Demo watch" startDate="2025-05-02 23:30:00 -0700" endDate="2025-05-03 00:25:00 -0700" duration="53.5" durationUnit="min"><WorkoutStatistics type="Demo" /></Workout>'
const weight =
  '<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="154.7" startDate="2025-05-02 19:00:00 -0700" />'
const stage = (s: string, e: string, stage: string) =>
  '<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysis' +
  stage +
  '" startDate="' +
  s +
  ':00 -0700" endDate="' +
  e +
  ':00 -0700" />'
const sleep = [
  stage('2025-05-03 00:30', '2025-05-03 01:15', 'AsleepDeep'),
  stage('2025-05-02 21:45', '2025-05-03 05:00', 'InBed'),
  stage('2025-05-02 22:00', '2025-05-02 23:30', 'AsleepCore'),
  stage('2025-05-03 00:00', '2025-05-03 01:00', 'Asleep'),
  stage('2025-05-03 01:15', '2025-05-03 01:30', 'Awake'),
  stage('2025-05-03 03:15', '2025-05-03 04:15', 'AsleepREM'),
  stage('2025-05-03 14:00', '2025-05-03 14:30', 'AsleepUnspecified'),
].join('')
const sample = xml(workout + weight + sleep)
const apple = (s: string = sample, o: HealthOptions = opts) => readApple(new Blob([s]), false, o)
test('keeps activity, active duration, localized date, no invented sets or source device names', async () => {
  const { log, skipped } = await apple(xml(workout + weight))
  assert.equal(skipped, 0)
  assert.equal(log.workouts.length, 1)
  const s = log.workouts[0]
  assert.equal(s.seconds, 3210)
  assert.equal(s.start, '2025-05-02T23:30:00-07:00')
  assert.equal(s.end, '2025-05-03T00:25:00-07:00')
  assert.equal(s.date, '2025-05-02')
  assert.equal(s.name, 'Traditional Strength Training')
  assert.deepEqual(s.exercises, [])
  assert(!JSON.stringify(log).includes('Demo watch'))
  const w = log.entries[0]
  assert.equal(w.amount, 154.7)
  assert.equal(w.unit, 'lb')
  assert.equal(w.date, '2025-05-02')
})
test('sleep skips awake and in-bed intervals, overlaps count once and naps sum on wake date', async () => {
  const { log } = await apple(xml(sleep), { ...opts, from: '2025-05-03' })
  assert.equal(log.entries.length, 1)
  assert.equal(log.entries[0].amount, 4.25)
  assert.equal(log.entries[0].date, '2025-05-03')
  assert.equal(log.entries[0].unit, 'h')
  assert.equal(log.entries[0].kind, 'sleep')
})
test('filters by inclusive local date and categories, ignores unrelated XML records', async () => {
  const { log } = await apple(sample, { ...opts, from: '2025-05-02', to: '2025-05-02', weight: false })
  assert.equal(log.entries.length, 0)
  assert.equal(log.workouts.length, 1)
  const { log: onlyWeight } = await apple(sample, { ...opts, sleep: false, workouts: false })
  assert.equal(onlyWeight.workouts.length, 0)
  assert.equal(onlyWeight.entries.length, 1)
})
test('ZIP import streams only export.xml across file chunks and yields stable identifiers', async () => {
  const bytes = new Uint8Array(360000)
  const archive = zipSync({
    'junk.dat': [bytes, { level: 0 }],
    'apple_health_export/export_cda.xml': strToU8('<Other/>'),
    'apple_health_export/export.xml': strToU8(
      xml('<!--' + 'N'.repeat(300000) + '-->' + workout + weight + sleep),
    ),
  })
  const zipped = await readApple(new Blob([new Uint8Array(archive)]), true, opts)
  assert.deepEqual(zipped, await apple())
})
test('bad dates, invalid amounts, repeated records do not count', async () => {
  const { log, skipped } = await apple(
    xml(weight + weight + weight.replace('154.7', 'oops') + workout.replace('2025-05-02', '2025-02-30')),
  )
  assert.equal(log.entries.length, 1)
  assert.equal(log.workouts.length, 0)
  assert.equal(skipped, 3)
})
test('rejects corrupt XML, invalid root, malformed or unrelated archive', async () => {
  await assert.rejects(apple('<HealthData>'))
  await assert.rejects(apple('<Whatever/>'))
  await assert.rejects(readApple(new Blob(['junk']), true, opts))
  await assert.rejects(
    apple('<!DOCTYPE HealthData [<!ENTITY test SYSTEM "file:///unused">]><HealthData>&test;</HealthData>'),
  )
})
test('exporting health data and reimporting does not double the workout, weight or sleep', async () => {
  const { log } = await apple()
  const restored = parse(stringify(log))
  assert.deepEqual(restored, log)
  const again = merge(restored, (await apple()).log)
  assert.equal(again.added, 0)
  assert.equal(again.duplicates, 3)
  const correction = merge(restored, (await apple(sample.replace('154.7', '154.8'))).log)
  assert.equal(correction.conflicts, 1)
  assert.equal(correction.added, 0)
})

test('Apple height and weight at the same instant remain independent, optional and repeatable', async () => {
  const height = weight
    .replace('BodyMass', 'Height')
    .replace('154.7', '71')
    .replace('unit="lb"', 'unit="in"')
  const data = xml(weight + height + height.replace('unit="in"', 'unit="kg"'))
  const { log, skipped } = await apple(data, { ...opts, height: true })
  assert.equal(skipped, 1)
  assert.deepEqual(
    log.entries.map(({ name, unit, amount }) => [name, unit, amount]),
    [
      ['Body weight', 'lb', 154.7],
      ['Height', 'in', 71],
    ],
  )
  assert.equal(merge(parse(stringify(log)), log).duplicates, 2)
  assert.equal((await apple(data, { ...opts, height: false })).log.entries.length, 1)
  assert.equal((await apple(data, { ...opts, weight: false, height: true })).log.entries[0].name, 'Height')
})

function activityXml(type: string, attrs = '') {
  return workout.replace('TraditionalStrengthTraining', type).replace('sourceName=', attrs + ' sourceName=')
}

test('Apple activity names and categories match the library without changing source IDs', async () => {
  const cases = [
    ['Running', 'Running', 'cardio'],
    ['Walking', 'Walking', 'cardio'],
    ['Cycling', 'Cycling', 'cardio'],
    ['Basketball', 'Basketball', 'sport'],
    ['StairClimbing', 'Stair machine', 'cardio'],
    ['CrossCountrySkiing', 'Cross-country skiing', 'cardio'],
    ['TableTennis', 'Table tennis', 'sport'],
    ['HighIntensityIntervalTraining', 'HIIT', 'cardio'],
    ['AmericanFootball', 'Football', 'sport'],
  ]
  const { log } = await apple(xml(cases.map(([type]) => activityXml(type)).join('')))
  assert.equal(log.workouts.length, cases.length)
  for (const [index, [type, name, category]] of cases.entries()) {
    const session = log.workouts[index]
    assert.equal(session.id, 'apple-workout-' + Date.parse(session.start!) + '-' + type)
    assert.equal(session.name, name)
    assert.deepEqual(session.activity, { category })
    assert.deepEqual(session.exercises, [])
  }
  assert.equal(merge(parse(stringify(log)), log).duplicates, cases.length)
})

test('Apple workout metrics require a supported explicit unit and positive numeric value', async () => {
  for (const unit of ['mi', 'km', 'm', 'yd']) {
    const attrs =
      'totalDistance="3.75" totalDistanceUnit="' +
      unit +
      '" totalEnergyBurned="211.5" totalEnergyBurnedUnit="kcal"'
    const { log } = await apple(xml(activityXml('Running', attrs)))
    assert.deepEqual(parse(stringify(log)).workouts[0].activity, {
      category: 'cardio',
      distance: 3.75,
      distanceUnit: unit,
      calories: 211.5,
    })
  }
  const { log } = await apple(
    xml(
      activityXml(
        'Swimming',
        'totalDistance="200" totalDistanceUnit="ft" totalEnergyBurned="411" totalEnergyBurnedUnit="kJ"',
      ) +
        activityXml(
          'Rowing',
          'totalDistance="-1" totalDistanceUnit="m" totalEnergyBurned="NaN" totalEnergyBurnedUnit="kcal"',
        ) +
        activityXml('Walking', 'totalDistance="2" totalEnergyBurned="320"') +
        activityXml('UnknownWalkingSport', 'totalDistance="3" totalDistanceUnit="mi"') +
        workout,
    ),
  )
  for (const session of log.workouts.slice(0, 3)) assert.deepEqual(session.activity, { category: 'cardio' })
  assert.equal(log.workouts[3].name, 'Unknown Walking Sport')
  assert.equal(log.workouts[3].activity, undefined)
  assert.equal(log.workouts[4].activity, undefined)
})
