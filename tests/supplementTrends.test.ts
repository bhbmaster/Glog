import assert from 'node:assert/strict'
import test from 'node:test'
import type { Entry } from '../src/model'
import { supplementItems, supplementSeries } from '../src/supplementSeries'
import { threeYearDemo } from '../src/threeYearDemo'

const first = '2023-12-29'
const end = '2024-01-02'
const item = (fields: Partial<Entry> = {}): Entry => ({
  id: 'entry',
  name: 'Creatine',
  kind: 'supplement',
  date: first,
  ...fields,
})

test('one status per item per day regardless of entry order, blanks stay blank', () => {
  const entries = [
    item({ status: 'planned' }),
    item({ name: ' CREATINE ', status: 'taken' }),
    item({ status: 'skipped' }),
    item({ date: '2023-12-30', status: 'skipped' }),
    item({ date: '2023-12-30', status: 'planned' }),
    item({ date: '2023-12-31', status: 'planned' }),
    item({ date: end }), // Legacy records without a status count as taken.
    item({ date: '2023-12-28' }),
    item({ date: '2024-01-03' }),
    item({ kind: 'meal' }),
  ]
  for (const list of [entries, entries.toReversed()]) {
    const series = supplementSeries(list, first, end)!
    assert.equal(series.items.length, 1)
    assert.deepEqual(series.selected.taken, [first, end])
    assert.deepEqual(series.overall.values, [2, 1, 1])
    assert.equal(series.overall.span, 5)
    assert.equal(series.overall.total, 4)
    assert.deepEqual(
      series.bars.map((b) => b.values),
      [[1, 0, 0], [0, 1, 0], [0, 0, 1], [], [1, 0, 0]],
    )
    assert.equal(series.bars[3].total, undefined)
  }
})

test('quantities add only exact taken records within a unit, multiple doses still count one day', () => {
  const series = supplementSeries(
    [
      item({ amount: 2, unit: ' g ' }),
      item({ amount: 3, unit: 'g' }),
      item({ amount: 75, unit: 'mg' }),
      item({ amount: 2, unit: 'mg', qualifier: '<' }),
      item({ amount: 6 }),
      item({ unit: 'mg' }),
      item({ amount: 10, unit: 'mg', status: 'skipped' }),
      item({ amount: 2, unit: 'g', status: 'planned' }),
    ],
    first,
    end,
  )!
  assert.deepEqual(
    [...series.overall.totals],
    [
      ['g', 5],
      ['mg', 75],
    ],
  )
  assert.equal(series.overall.incomplete, 3)
  assert.deepEqual(series.overall.values, [1, 0, 0])
})

test('selected item and overlay key use the same normalized name, including empty and planned-only logs', () => {
  const entries = [
    item({ name: ' Protein Mix ', status: 'planned' }),
    item(),
    item({ date: end }),
    item({ name: '  ' }),
  ]
  const items = supplementItems(entries)
  assert.deepEqual(
    items.map((i) => i.key),
    ['creatine', 'protein mix'],
  )
  const series = supplementSeries(entries, first, end, 'protein mix')!
  assert.equal(series.selected.name, 'Protein Mix')
  assert.deepEqual(series.selected.taken, [])
  assert.deepEqual(series.overall.values, [0, 0, 1])
  assert.equal(supplementSeries(entries, '2025-01-01', '2025-03-15'), undefined)
})

test('weekly buckets preserve the short first week and all unknown days', () => {
  const series = supplementSeries(
    [item(), item({ date: '2024-01-15', status: 'planned' })],
    first,
    '2024-01-15',
  )!
  assert.equal(series.period, 'week')
  assert.deepEqual(
    series.bars.map((bar) => bar.span),
    [4, 7, 7],
  )
  assert.deepEqual(
    series.bars.map((bar) => bar.total),
    [1, undefined, 1],
  )
  assert.equal(series.overall.span, 18)
})

test('three-year demo bars match individual supplement dates and amounts', () => {
  const { entries } = threeYearDemo('2026-12-15')
  const series = supplementSeries(entries, '2023-12-15', '2026-12-14', 'creatine')!
  assert.equal(series.period, 'quarter')
  assert.equal(series.bars.length, 13)
  assert.equal(series.selected.key, 'creatine')
  const dates = new Set(
    entries
      .filter((e) => e.kind === 'supplement' && e.name === 'Creatine' && e.status === 'taken')
      .map((e) => e.date),
  )
  assert.deepEqual(series.selected.taken, [...dates].sort())
  assert.equal(series.overall.values[0], dates.size)
  assert.equal(
    series.bars.reduce((n, b) => n + (b.values[0] ?? 0), 0),
    dates.size,
  )
  assert.equal(series.overall.totals.get('g'), dates.size * 5)
})
