import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLabCsv } from '../src/labcsv'
import { readMeasurements } from '../src/measurementImport'
import { addMeasurements, editMeasurement, reviewMeasurements } from '../src/measurementSelection'
import { blank, type Entry } from '../src/model'
import { parse, stringify } from '../src/yaml'

const weight: Entry = {
  kind: 'body',
  id: 'weigh-in',
  name: 'Body weight',
  amount: 150,
  unit: 'lb',
  date: '2025-02-12',
}

test('reviews prior readings and all ID conflicts without replacing entries or restoring deletions', () => {
  const log = blank()
  log.entries.push(weight)
  log.routines.push({ id: 'routine', name: 'Plan', exercises: [] })
  log.workouts.push({ id: 'workout', name: 'Visit', date: weight.date, exercises: [] })
  log.reports.push({ id: 'report', year: 2025, source: 'Test' })
  log.deleted.removed = '2025-02-14T05:00:00Z'
  const rows = [
    { ...weight, id: 'metric', unit: 'kg', amount: 68.0388555 },
    ...['weigh-in', 'routine', 'workout', 'report', 'removed', 'new', 'new'].map((id, i) => ({
      ...weight,
      id,
      amount: 151 + i,
    })),
  ]
  const before = structuredClone(log)
  const { selected, skipped } = reviewMeasurements(log, 'weight', rows)
  assert.deepEqual([...selected], [6])
  assert.equal(skipped.get(0), 'Already saved')
  assert.equal(skipped.get(5), 'Previously deleted')
  assert.equal(skipped.get(7), 'Repeated in this import')
  assert.deepEqual(log, before)
  assert.equal(addMeasurements(log, 'weight', rows, selected), weight.date)
  assert.deepEqual(log, { ...before, entries: [weight, rows[6]] })
  assert.equal(reviewMeasurements(log, 'weight', rows).selected.size, 0)
})

test('equivalent lab readings across sources can be skipped or selected without adding a second copy', () => {
  const csv = parseLabCsv('Date,Test,Result,Unit,Note\n2024-03-01,Example Marker,<=2,μg/dL,Example')
    .entries[0]
  const ai = readMeasurements(
    JSON.stringify({
      glog: 1,
      entries: [
        {
          kind: 'lab',
          date: csv.date,
          name: 'example   marker',
          amount: 2,
          unit: 'µg/dL',
          qualifier: '≤',
        },
      ],
    }),
    'lab',
    'Photo',
  )[0]
  const rows = [csv, ai, { ...ai, id: 'different', unit: 'µg/dl' }]
  const log = blank()
  assert.deepEqual([...reviewMeasurements(log, 'lab', rows).selected], [0, 2])
  const picked = reviewMeasurements(log, 'lab', rows, new Set([1]))
  assert.deepEqual([...picked.selected], [1])
  assert.equal(picked.skipped.get(0), 'Repeated in this import')
  assert.equal(reviewMeasurements(log, 'lab', rows, new Set()).selected.size, 0)
  addMeasurements(log, 'lab', rows, picked.selected)
  assert.equal(reviewMeasurements(log, 'lab', [csv]).selected.size, 0)
  assert.deepEqual(log.entries, [ai])
})

test('invalid readings and stale confirmations fail atomically, the newest selected date opens', () => {
  const rows = [
    { ...weight, id: 'later', date: '2025-04-14' },
    weight,
    { ...weight, id: 'invalid', amount: -3 },
    { ...weight, id: 'future', date: '2999-01-01' },
  ]
  const log = blank()
  const { selected } = reviewMeasurements(log, 'weight', rows)
  assert.deepEqual([...selected], [0, 1])
  assert.throws(() => addMeasurements(log, 'weight', rows, new Set([0, 1, 2])))
  log.entries.push({ ...weight, id: 'different-source' })
  const before = structuredClone(log)
  assert.throws(() => addMeasurements(log, 'weight', rows, selected))
  assert.deepEqual(log, before)
  assert.equal(addMeasurements(blank(), 'weight', rows, selected), '2025-04-14')
})

test('applied edits validate dates and values while preserving CSV source identity and qualifiers', () => {
  const lab = parseLabCsv('Date,Test,Result,Unit,Note\n2024-03-01,Marker,<=2,mg/L,Example').entries[0]
  const fields = new FormData()
  fields.set('amount', '-1.5')
  fields.set('name', 'Marker B')
  fields.set('date', '2024-02-29')
  fields.set('time', '10:30')
  fields.set('unit', 'mg/L')
  fields.set('qualifier', '<')
  fields.set('range', '0–1')
  fields.set('lab', 'Test lab')
  const edited = editMeasurement(lab, 'lab', fields)
  assert.equal(edited.id, lab.id)
  assert.equal(edited.note, lab.note)
  assert.equal(edited.source, lab.source)
  assert.equal(edited.amount, -1.5)
  assert.equal(edited.qualifier, '<')
  assert.equal(edited.range, '0–1')
  assert.equal(edited.lab, 'Test lab')
  const log = blank()
  addMeasurements(log, 'lab', [edited], new Set([0]))
  assert.deepEqual(parse(stringify(log)).entries, [edited])
  assert.equal(reviewMeasurements(log, 'lab', [lab]).selected.size, 0)
  for (const amount of ['', ' ', '3.5.2', '0x40', '1e999', '1e-999', 'NaN', '4 mg']) {
    fields.set('amount', amount)
    assert.throws(() => editMeasurement(lab, 'lab', fields))
  }
  fields.set('amount', '0')
  assert.equal(editMeasurement(lab, 'lab', fields).amount, 0)
  fields.set('date', '2024-02-30')
  assert.throws(() => editMeasurement(lab, 'lab', fields))
  fields.set('date', '2024-02-28')
  fields.set('time', edited.time!)
  assert.throws(() => editMeasurement(edited, 'lab', fields))
})

test('scale edits preserve units, reject unsupported units and block future dates', () => {
  const fields = new FormData()
  fields.set('amount', '71.34')
  fields.set('unit', 'kg')
  fields.set('date', weight.date)
  assert.deepEqual(editMeasurement(weight, 'weight', fields), { ...weight, amount: 71.34, unit: 'kg' })
  fields.set('unit', 'm')
  assert.throws(() => editMeasurement(weight, 'weight', fields))
  fields.set('unit', 'lb')
  fields.set('date', '2999-01-01')
  assert.throws(() => editMeasurement(weight, 'weight', fields))
})

test('a large scale export matches instants, preserves distinct times, and handles date-only matches', () => {
  const rows = Array.from({ length: 20_000 }, (_, i) => ({
    ...weight,
    id: 'scale-' + i,
    time: new Date(Date.parse(weight.date) + i * 1000).toISOString(),
  }))
  const log = blank()
  assert.equal(reviewMeasurements(log, 'weight', rows).selected.size, rows.length)
  log.entries.push({ ...weight, time: '2025-02-11T17:00:05-07:00' })
  const { skipped } = reviewMeasurements(log, 'weight', rows)
  assert.deepEqual([...skipped.keys()], [5])
  assert.equal(reviewMeasurements(log, 'weight', [{ ...weight, id: 'undated' }]).selected.size, 0)
  log.entries = [weight]
  assert.equal(reviewMeasurements(log, 'weight', rows).selected.size, 0)
})
