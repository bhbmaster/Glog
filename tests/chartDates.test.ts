import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chartBands, chartTicks, dateText } from '../src/chartDates'
import { dayNumber } from '../src/stats'
import { threeYearDemo } from '../src/threeYearDemo'

const ticks = (from: string, to: string, width = 316) =>
  chartTicks(dayNumber(from), dayNumber(to), width < 410 ? 49 : 61, width - 12)

test('day labels and year labels cannot be confused, including across New Year', () => {
  assert.equal(dateText('2025-03-12', true), 'Mar 12, 2025')
  assert.equal(dateText('2024-02-29'), 'Feb 29')
  assert.equal(ticks('2024-02-29', '2024-02-29')[0].label, 'Feb 29, 2024')
  assert.deepEqual(
    ticks('2024-12-31', '2025-01-01').map((t) => t.label),
    ['Dec 31, ’24', 'Jan 1, ’25'],
  )
  assert.equal(ticks('2026-02-04', '2026-04-27')[0].label, 'Feb 4')
  assert.equal(ticks('2025-03-12', '2026-03-12')[0].label, 'Mar ’25')
})

test('phone and desktop chart ticks fit without overlap as span and label lengths change', () => {
  for (const width of [160, 224, 245, 280, 320, 410, 520, 720, 1000]) {
    for (const n of [1, 2, 3, 5, 10, 14, 84, 128, 149, 150, 151, 245, 365, 1095]) {
      const first = dayNumber('2023-12-20')
      const marks = chartTicks(first, first + n, width < 410 ? 49 : 61, width - 12)
      assert.ok(marks.length >= 2)
      assert.equal(marks[0].day, first)
      assert.equal(marks.at(-1)?.day, first + n)
      assert.equal(new Set(marks.map((t) => t.label)).size, marks.length)
      let edge = -8
      for (const { center, half } of marks) {
        assert.ok(center - half >= edge + 8)
        edge = center + half
        assert.ok(edge <= width)
      }
    }
  }
})

test('3-year workout dates use explicit years on every phone tick', () => {
  const { workouts } = threeYearDemo('2026-12-15')
  const order = workouts.map((w) => w.date).sort()
  const marks = ticks(order[0], order.at(-1)!)
  assert.ok(marks.length >= 3)
  assert.equal(marks[0].label, 'Dec ’23')
  assert.equal(marks.at(-1)!.label, 'Dec ’26')
  for (const { label } of marks) assert.match(label, /^[A-Z][a-z]{2} ’\d{2}$/)
})

test('overlays clip at the axes, include both days, and retain the true single-day width', () => {
  const start = dayNumber('2024-02-26')
  const range = [
    { name: 'First', date: '2024-02-19', endDate: '2024-02-26' },
    { name: 'Second', date: '2024-02-29', endDate: '2024-02-29' },
    { name: 'Third', date: '2024-03-01', color: '#00f', opacity: 0.2 },
    { name: 'Future', date: '2024-04-01', endDate: '2024-04-05' },
  ]
  const mapped = chartBands(range, '2024-03-15', start, start + 10, 1, 11, 2, 20)
  assert.deepEqual(mapped, [
    { color: 'var(--amber)', opacity: 0.13, path: 'M1,2H1.5V20H1ZM3.5,2H4.5V20H3.5Z' },
    { color: '#00f', opacity: 0.2, path: 'M4.5,2H11V20H4.5Z' },
  ])
  const one = chartBands(range, '2024-03-15', start + 3, start + 3, 49, 307, 12, 90)
  assert.equal(one.length, 1)
  assert.equal(one[0].path, 'M49,12H307V90H49Z')
})
