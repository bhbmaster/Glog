import assert from 'node:assert/strict'
import test from 'node:test'
import { parseLabCsv } from '../src/labcsv'
import {
  measurementDuplicate,
  measurementExample,
  measurementPrompt,
  readMeasurements,
  validateMeasurement,
} from '../src/measurementImport'
import { blank, type Entry } from '../src/model'
import { parseScaleCsv } from '../src/scaleCsv'
import { parse, stringify } from '../src/yaml'

const lab = { date: '2024-02-29', kind: 'lab', name: 'Example marker', amount: 0.4, unit: 'µg/dL' }
const weight = { date: '2024-02-29', kind: 'body', name: 'Body weight', amount: 150, unit: 'lbs' }
const document = (...entries: unknown[]) => JSON.stringify({ glog: 1, entries })
const fence = '\x60\x60\x60'

test('both prompt examples are usable Glog documents and round-trip in a normal backup', () => {
  for (const kind of ['weight', 'lab'] as const) {
    const yaml = measurementExample(kind)
    const prompt = measurementPrompt(kind)
    assert.ok(prompt.includes(yaml))
    assert.match(prompt, /birth dates/)
    assert.match(prompt, /No interpretation/)
    const entries = readMeasurements(yaml, kind)
    assert.deepEqual(entries, parse(yaml).entries)
    assert.deepEqual(parse(stringify({ ...blank(), entries })).entries, entries)
  }
})

test('a selected calendar date is only a fallback for a single undated scale photo', () => {
  const date = '2024-02-29'
  assert.match(measurementPrompt('weight', date), /single undated scale photo.*2024-02-29/)
  assert.match(measurementPrompt('weight'), /Skip all undated/)
  assert.doesNotMatch(measurementPrompt('weight', '2023-02-29'), /2023-02-29/)
  assert.doesNotMatch(measurementPrompt('weight', date + '\nMore text'), /More text/)
  assert.doesNotMatch(measurementPrompt('lab', date), /2024-02-29/)
  assert.match(measurementPrompt('lab', date), /collection date/)
})

test('accepts fenced YAML and JSON, preserving original values and generating IDs independent of source labels', () => {
  const rows = [
    {
      ...lab,
      time: '2024-02-29T14:15:00-05:00',
      qualifier: '≤',
      range: '0–1',
      flag: 'L',
      method: 'A',
      lab: 'B',
    },
    { ...lab, date: '2024-01-26', amount: -3, unit: undefined },
    { ...lab, date: '2024-01-25', amount: 0 },
  ]
  const raw = document(...rows)
  const entries = readMeasurements('\uFEFF' + fence + 'json\r\n' + raw + '\r\n' + fence, 'lab', ' Lab photo ')
  const second = readMeasurements(raw, 'lab', 'Report')
  assert.equal(entries.length, 3)
  assert.deepEqual(
    entries.map((e) => e.id),
    second.map((e) => e.id),
  )
  assert.equal(second[0].source, 'Report')
  assert.deepEqual(entries[0], { ...rows[0], source: 'Lab photo', id: second[0].id })
  assert.equal(entries[1].unit, undefined)
  assert.equal(entries[1].amount, -3)
  assert.equal(entries[2].amount, 0)
  for (const language of ['', 'yml', 'YAML']) {
    const yaml = measurementExample('weight')
    assert.deepEqual(
      readMeasurements([fence + language, yaml, fence].join('\n'), 'weight'),
      parse(yaml).entries,
    )
  }
})

test('rejects unrelated sections and supplied IDs or metadata even when empty', () => {
  for (const extra of [
    'deleted: {}',
    'deleted: {other: "2024-01-01T00:00:00Z"}',
    'settings: {}',
    'workouts: []',
    'routines: []',
    'reports: []',
  ])
    assert.throws(() => readMeasurements(measurementExample('lab') + '\n' + extra, 'lab'))
  for (const added of [
    { id: 'entries-stolen' },
    { id: '' },
    { id: null },
    { source: 'From AI' },
    { updated: '2024-02-29T14:15:00Z' },
    { estimated: false },
    { note: null },
    { calories: 0 },
  ])
    assert.throws(() => readMeasurements(document(lab, { ...lab, ...added }), 'lab', 'Local'), /Entry 2/)
  assert.throws(() => readMeasurements(document(), 'weight'))
  assert.throws(() => readMeasurements(document(weight, lab), 'weight'))
  assert.throws(() => readMeasurements(document(lab, weight), 'lab'))
  assert.throws(() => readMeasurements(document({ ...weight, lab: 'A' }), 'weight'))
  assert.throws(() => readMeasurements(measurementExample('lab') + '\n    amount: 3', 'lab'))
  assert.throws(() => readMeasurements(measurementExample('lab').replace('0.4', '1e-555'), 'lab'))
})

test('validates every reading and preserves the reported weight unit', () => {
  for (const invalid of [
    { date: undefined },
    { date: '0000-01-01' },
    { date: '2023-02-29' },
    { date: '2999-01-01' },
    { time: '36:00' },
    { time: '2999-01-01T14:15:00-05:00' },
    { name: '' },
    { name: 'Bad\nname' },
    { amount: null },
    { amount: '<0.4' },
    { qualifier: '~' },
    { kind: 'meal' },
  ])
    assert.throws(() => readMeasurements(document(lab, { ...lab, ...invalid }), 'lab'))
  for (const invalid of [
    { amount: 0 },
    { amount: -10 },
    { name: 'Height' },
    { unit: 'm' },
    { unit: undefined },
    { kind: 'lab' },
  ])
    assert.throws(() => readMeasurements(document({ ...weight, ...invalid }), 'weight'))
  assert.equal(readMeasurements(document(weight), 'weight')[0].unit, 'lbs')
  for (const q of ['=', '<', '>', '<=', '>=', '≤', '≥'])
    assert.equal(readMeasurements(document({ ...lab, qualifier: q }), 'lab')[0].qualifier, q)
})

test('CSV previews validate parsed measurements before saving any edited values', () => {
  const value = parseLabCsv('Date,Biomarker,Result\n2024-02-29,Example,0').entries[0]
  const scale = parseScaleCsv('Date,Weight (lb)\n2024-02-29,150').entries[0]
  validateMeasurement(value, 'lab')
  validateMeasurement(scale, 'weight')
  assert.throws(() => validateMeasurement(scale, 'lab'))
  assert.throws(() => validateMeasurement(value, 'weight'))
  assert.throws(() => validateMeasurement({ ...scale, unit: undefined }, 'weight'))
  for (const edit of [
    { amount: NaN },
    { amount: Infinity },
    { name: ' ' },
    { date: '2023-02-29' },
    { date: '2999-01-01' },
    { time: 'bad' },
    { time: '2999-01-01T23:59:00Z' },
  ]) {
    assert.throws(() => validateMeasurement({ ...value, ...edit }, 'lab'))
    assert.throws(() => validateMeasurement({ ...scale, ...edit }, 'weight'))
  }
})

test('photo and CSV lab results can match without combining differing readings', () => {
  const a = readMeasurements(document({ ...lab, qualifier: '≤', method: 'A', lab: 'B' }), 'lab', 'Photo')[0]
  const b = parseLabCsv('Date,Biomarker,Result,Unit\n2024-02-29,EXAMPLE MARKER,<=0.4,μg/dL').entries[0]
  assert.equal(measurementDuplicate(a, b), true)
  for (const diff of [
    { amount: 0.4001 },
    { name: 'Other' },
    { unit: 'μg/dl' },
    { unit: undefined },
    { qualifier: '<' },
    { qualifier: undefined },
    { date: '2024-02-28' },
    { lab: 'Other' },
    { method: 'Other' },
    { estimated: true },
  ])
    assert.equal(measurementDuplicate(a, { ...b, ...diff }), false)
})

test('same weight in equivalent units matches unless timestamps or values differ', () => {
  const a = readMeasurements(document({ ...weight, time: '2024-02-29T08:00:00-07:00' }), 'weight')[0]
  const b: Entry = { ...a, name: 'BW', id: 'b', amount: 68.0388555, unit: 'kg', time: '2024-02-29T15:00:00Z' }
  assert.equal(measurementDuplicate(a, b), true)
  assert.equal(measurementDuplicate(a, { ...b, time: undefined }), true)
  assert.equal(measurementDuplicate(a, { ...b, time: '2024-02-29T15:01:00Z' }), false)
  assert.equal(measurementDuplicate(a, { ...b, amount: 68.04 }), false)
  assert.equal(measurementDuplicate(a, { ...a, name: 'Height' }), false)
  assert.equal(measurementDuplicate(a, { ...a, status: 'planned' }), false)
})
