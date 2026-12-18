import assert from 'node:assert/strict'
import test from 'node:test'
import { formatHeight, heightCm, latestBody, relativeLoad, weightIn, weightWeeks } from '../src/body'
import { blank, type Entry, type Movement, type Session } from '../src/model'
import { stringify, parse, merge } from '../src/yaml'

const sample = (fields: Partial<Entry> = {}): Entry => ({
  id: 'a',
  date: '2022-03-03',
  name: 'Body weight',
  kind: 'body',
  amount: 80,
  unit: 'kg',
  ...fields,
})

test('body weight accepts common labels, normalizes units and excludes other readings', () => {
  assert.equal(weightIn(sample(), 'kg'), 80)
  assert.equal(weightIn(sample({ name: ' BW ', amount: 100, unit: 'Lbs.' }), 'kg'), 100 * 0.45359237)
  assert.equal(weightIn(sample({ name: 'Body mass', amount: 80000, unit: 'g' }), 'kg'), 80)
  assert.equal(weightIn(sample({ name: 'Weight', amount: 10, unit: 'stone' }), 'lb'), 140)
  assert.equal(weightIn(sample({ name: 'Scale weight', unit: 'kilograms' }), 'lb'), 80 / 0.45359237)
  for (const fields of [
    { name: 'Waist' },
    { unit: 'in' },
    { amount: 0 },
    { amount: -1 },
    { amount: undefined },
    { amount: NaN },
    { unit: undefined },
    { qualifier: '<' },
  ])
    assert.equal(weightIn(sample(fields), 'lb'), undefined)
  assert.equal(weightIn(sample({ kind: 'lab' }), 'lb'), undefined)
  assert.equal(weightIn(sample({ status: 'skipped' }), 'lb'), undefined)
  assert.equal(weightIn(sample({ status: 'planned' }), 'lb'), undefined)
})

test('height supports metric and imperial units without confusing waist or other length measurements', () => {
  const read = (amount: number, unit: string) => heightCm(sample({ name: 'Height', amount, unit }))!
  assert.equal(read(180, 'cm'), 180)
  assert.equal(read(1.8, 'm'), 180)
  assert.equal(read(1800, 'mm'), 180)
  assert.equal(read(72, 'inches'), 72 * 2.54)
  assert.equal(formatHeight(read(72, 'in'), 'kg'), '182.9 cm')
  assert.equal(formatHeight(read(5.5, 'ft'), 'lb'), '5 ft 6 in')
  assert.equal(formatHeight(read(71.99, 'in'), 'lb'), '6 ft 0 in')
  assert.equal(heightCm(sample({ name: 'Waist', unit: 'cm' })), undefined)
  assert.equal(heightCm(sample({ name: 'Height', unit: 'kg' })), undefined)
})

test('latest body data comes from independent dated readings ordered by instant and ignoring future entries', () => {
  const earlier = sample({ id: 'b', date: '2022-03-02' })
  const height = sample({ id: 'c', date: '2022-02-01', name: 'Height', amount: 170, unit: 'cm' })
  const later = sample({ id: 'd', time: '2022-03-03T08:00:00-07:00', amount: 78 })
  const readings = [
    sample({ date: '2099-12-01' }),
    later,
    earlier,
    height,
    sample({ id: 'e', time: '2022-03-03T13:00:00Z', amount: 81 }),
    sample({ id: 'f', date: '2022-04-03', status: 'planned' }),
    sample({ id: 'g', date: '2022-03-03' }),
  ]
  assert.equal(latestBody(readings).weight, later)
  assert.equal(latestBody(readings).height, height)
  assert.equal(latestBody(readings, earlier.date).weight, earlier)
  assert.deepEqual(latestBody(readings, '2022-01-31'), {})
})

test('profile history merges and round-trips as regular YAML body entries with no separate profile fields', () => {
  const log = blank()
  log.entries.push(sample())
  const source = parse(`glog: 1
entries:
  - {date: "2022-03-02", kind: body, name: Height, amount: 72, unit: in}
  - {date: "2022-03-04", kind: body, name: Weight, amount: 90, unit: kg}
`)
  const merged = merge(log, source).log
  const restored = parse(stringify(merged))
  assert.equal(restored.entries.length, 3)
  assert.equal(latestBody(restored.entries).weight?.amount, 90)
  assert.equal(latestBody(restored.entries).height?.amount, 72)
  assert.equal(latestBody(restored.entries, '2022-03-03').weight?.amount, 80)
})

test('strength comparison uses the most recent known body weight at workout time and includes both hands', () => {
  const session: Session = {
    id: 'upper',
    name: 'Upper',
    date: '2022-03-03',
    start: '2022-03-03T13:00:00Z',
    exercises: [],
  }
  const bench: Movement = { name: 'Bench press', unit: 'kg', sets: [] }
  const measurements = [
    sample({ time: '2022-03-03T05:00:00-07:00' }),
    sample({ time: '2022-03-03T17:00:00Z', amount: 70 }),
    sample({ date: '2022-03-04', amount: 86 }),
  ]
  assert.deepEqual(relativeLoad(measurements, session, bench, 100, 'kg'), {
    load: 100,
    weight: 80,
    date: session.date,
    ratio: 1.25,
  })
  assert.equal(relativeLoad(measurements, session, { ...bench, load: 'each' }, 40, 'kg')?.ratio, 1)
  for (const load of ['bodyweight', 'added', 'assisted'] as const)
    assert.equal(relativeLoad(measurements, session, { ...bench, load }, 40, 'kg'), undefined)
  assert.equal(relativeLoad(measurements, session, bench, 0, 'kg'), undefined)
  assert.equal(relativeLoad([], session, bench, 40, 'kg'), undefined)
  assert.equal(relativeLoad(measurements.slice(1), session, bench, 40, 'kg'), undefined)
})

test('weight weeks use the final reading per day and two adjoining seven-day windows', () => {
  const entries = [
    sample({ date: '2024-03-06', amount: 78, time: '2024-03-06T09:00:00-07:00' }),
    sample({ date: '2024-03-06', amount: 65, time: '2024-03-06T14:30:00Z' }),
    sample({ date: '2024-03-06', amount: 67 }),
    sample({ date: '2024-02-29', amount: 82000, unit: 'grams' }),
    sample({ date: '2024-02-28', amount: 90 }),
    sample({ date: '2024-02-22', amount: 92 }),
    sample({ date: '2024-02-21', amount: 120 }),
  ]
  assert.deepEqual(weightWeeks(entries, 'kg'), {
    current: { days: 2, mean: 80 },
    previous: { days: 2, mean: 91 },
  })
  const lb = weightWeeks(entries, 'lb')
  assert.ok(Math.abs(lb.current.mean! - 80 / 0.45359237) < 1e-8)
  assert.ok(Math.abs(lb.previous.mean! - 91 / 0.45359237) < 1e-8)
})

test('weight weeks exclude planned, skipped, non-weight, qualified and future readings', () => {
  const excluded = [
    sample({ date: '2099-01-01' }),
    sample({ time: '2099-01-01T00:00:00Z' }),
    sample({ date: '2022-03-15', status: 'planned' }),
    sample({ date: '2022-03-16', status: 'skipped' }),
    sample({ date: '2022-04-01', name: 'Height', unit: 'cm' }),
    sample({ date: '2022-04-02', kind: 'lab' }),
    sample({ date: '2022-04-03', qualifier: '<' }),
    sample({ date: '2022-04-04', amount: 0 }),
  ]
  assert.deepEqual(weightWeeks(excluded, 'kg'), { current: { days: 0 }, previous: { days: 0 } })
  assert.deepEqual(weightWeeks([sample({ unit: 'stone', amount: 11 }), ...excluded], 'lb'), {
    current: { days: 1, mean: 154 },
    previous: { days: 0 },
  })
})
