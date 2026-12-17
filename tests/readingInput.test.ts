import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank } from '../src/model'
import { localReadings } from '../src/readingInput'
import { measurementExample } from '../src/measurementImport'
import { readTransfer } from '../src/transfer'
import { parse, stringify } from '../src/yaml'
import { isJournalText } from '../src/aiRequest'

const date = '2025-03-10'
const weight = '"Date","Weight (kg)"\n"2025-03-10","72.4"'
const lab = '"Date","Marker","Result","Unit"\n"2025-03-10","Example marker","<0.4","mg/dL"'

test('a pasted scale display takes the chosen day, a file retains its own', () => {
  const [row] = localReadings('72,4kg', 'weight', date).records
  assert.equal(row.date, date)
  assert.equal(row.amount, 72.4)
  assert.equal(row.unit, 'kg')
  assert.throws(() => localReadings('72.4', 'weight', date))
  assert.throws(() => localReadings('72.4kg', 'weight', '2099-01-01'))
  const imported = localReadings(weight, 'weight', '2025-04-15').records
  assert.equal(imported[0].date, date)
  assert.equal(imported[0].amount, 72.4)
})

test('measurement shortcuts accept quoted headers, Markdown fences and YAML', () => {
  const fence = String.fromCharCode(96).repeat(3)
  const records = localReadings(fence + 'csv\n' + lab + '\n' + fence, 'lab', date).records
  assert.equal(records[0].qualifier, '<')
  assert.equal(records[0].unit, 'mg/dL')
  assert.equal(records[0].amount, 0.4)
  assert.equal(
    localReadings(
      '"glog": 1\nentries: [{date: "2025-03-10", kind: lab, name: Marker, amount: 0}]',
      'lab',
      date,
    ).records[0].amount,
    0,
  )
  for (const kind of ['weight', 'lab'] as const) {
    const example = measurementExample(kind)
    assert.equal(localReadings(example, kind, date).records.length, 1)
    assert.equal(localReadings(fence + 'yaml\n' + example + '\n' + fence, kind, date).records.length, 1)
  }
  assert.throws(() =>
    localReadings(measurementExample('weight') + '\n    time: "2025-01-01T12:00:00Z"', 'weight', date),
  )
  assert.throws(() => localReadings(measurementExample('lab').replace('0.4', '1e-999'), 'lab', date))
})

test('Data screens imported scale and lab readings across sources and preserves explicit ID conflicts', () => {
  for (const kind of ['weight', 'lab'] as const) {
    const csv = kind === 'lab' ? lab : weight
    const example = measurementExample(kind)
    const local = blank()
    const [row] = parse(example).entries
    local.entries.push({ ...row, id: 'earlier', source: 'AI transcription' })
    for (const raw of [csv, example]) {
      const next = readTransfer(raw, undefined, local)
      assert.equal(next.incoming.entries.length, 0)
      assert.match(next.warnings?.[0] || '', /duplicate reading/)
    }
    const full = readTransfer(stringify(parse(example)), undefined, local)
    assert.equal(full.full, true)
    assert.equal(full.incoming.entries.length, 1)
    const sameId = readTransfer(csv).incoming.entries[0]
    local.entries = [{ ...sameId, amount: 42 }]
    assert.equal(readTransfer(csv, undefined, local).incoming.entries[0].id, sameId.id)
  }
})

test('private journal formats stay on the local path', () => {
  for (const text of [
    stringify(blank()),
    JSON.stringify(blank()),
    'glog_backup: 1\ndata: abc',
    '{"entries":[{}]}',
    '---\nglog: 1\nentries: []',
  ])
    assert.equal(isJournalText(text), true)
  for (const text of [weight, lab, 'Collected on 2025-03-10. Weight: 72 kg'])
    assert.equal(isJournalText(text), false)
})
