import test from 'node:test'
import assert from 'node:assert/strict'
import { highlights, timelineDates, trendPoints } from '../src/overlays'
import type { Entry } from '../src/model'
import { threeYearDemo } from '../src/threeYearDemo'

const today = '2026-02-06'
function item(date: string, change: Partial<Entry> = {}): Entry {
  return { id: date, date, kind: 'supplement', name: 'A', ...change }
}
test('timeline counts calendar days and skips future or unobserved measurements', () => {
  const dates = timelineDates(
    [
      item('2026-02-04', { status: 'skipped', kind: 'lab' }),
      item('2026-02-01', { status: 'skipped' }),
      item('2026-02-03', { status: 'planned', kind: 'cycle' }),
      item('2026-02-05', { status: 'planned' }),
      item('2027-01-01'),
    ],
    [{ date: '2026-02-02' }, { date: '2026-02-01' }, { date: '2026-12-31' }],
    today,
  )
  assert.deepEqual(
    dates.map((d) => d.date),
    ['2026-02-01', '2026-02-02'],
  )
})
test('cycle and PCT colors apply only to user-named records and preserve overlaps', () => {
  const phase = (date: string, name: string, endDate?: string) => item(date, { kind: 'cycle', name, endDate })
  const options = highlights(
    [
      phase('2026-01-30', 'On cycle', '2026-02-03'),
      phase('2026-02-02', 'PCT', '2026-02-04'),
      phase('2026-02-05', 'Post-cycle', '2026-02-12'),
      phase('2026-02-09', 'Next cycle'),
      item(today, { kind: 'cycle', status: 'planned' }),
      item(today, { kind: 'cycle', status: 'skipped' }),
      item(today, { name: 'PCT' }),
    ],
    today,
  )
  const phases = options.get('phases')!.bands
  assert.equal(phases.length, 3)
  assert.equal(phases[0].endDate, '2026-02-03')
  assert.notEqual(phases[0].color, phases[1].color)
  assert.equal(phases[1].color, phases[2].color)
  assert.equal(phases[2].endDate, today)
  assert.notEqual(options.get('item:pct')!.bands[0].color, phases[1].color)
})
test('supplement bands combine adjacent days only and never span a skip, plan or missing date', () => {
  const options = highlights(
    [
      item('2026-02-02'),
      item('2026-02-02', { name: ' a ' }),
      item('2026-02-01'),
      item('2026-02-03', { status: 'skipped' }),
      item('2026-02-04', { status: 'planned' }),
      item(today),
      item('2027-01-01'),
      item(today, { name: 'B', status: 'skipped' }),
    ],
    today,
  )
  assert.deepEqual([...options.keys()], ['item:a'])
  assert.deepEqual(
    options.get('item:a')!.bands.map((b) => [b.date, b.endDate]),
    [
      ['2026-02-01', '2026-02-02'],
      [today, today],
    ],
  )
})
test('rolling means use calendar boundaries and reported values, preserving real zeroes', () => {
  const dates = ['2024-02-25', '2024-02-29', '2024-03-02', '2024-03-03', '2024-03-09'].map((date) => ({
    date,
  }))
  const values = new Map([
    ['2024-02-25', 4],
    ['2024-02-29', 0],
  ])
  assert.deepEqual(
    trendPoints(dates, values, 7).map((p) => [p.val, p.count]),
    [
      [4, 1],
      [2, 2],
      [2, 2],
      [0, 1],
      [undefined, 0],
    ],
  )
  assert.deepEqual(
    trendPoints(dates, values, 1).map((p) => p.val),
    [4, 0, undefined, undefined, undefined],
  )
})
test('the three-year demo presents all logged phases and no private controls in public mode', () => {
  const log = threeYearDemo('2026-12-15')
  const chart = highlights(log.entries, '2026-12-15')
  assert.equal(chart.size, 3)
  assert.equal(chart.get('phases')!.bands.length, log.entries.filter((e) => e.kind === 'cycle').length)
  assert.equal(
    highlights(
      log.entries.filter((e) => e.kind === 'meal' || e.kind === 'activity'),
      '2026-12-15',
    ).size,
    0,
  )
})
