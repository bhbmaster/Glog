import assert from 'node:assert/strict'
import test from 'node:test'
import type { Entry } from '../src/model'
import { nutritionSeries } from '../src/nutritionSeries'
import { threeYearDemo } from '../src/threeYearDemo'

const first = '2024-02-28'
const end = '2024-03-01'
const meal = (fields: Partial<Entry> = {}): Entry => ({
  id: 'a',
  date: first,
  name: 'Lunch',
  kind: 'meal',
  ...fields,
})

test('averages daily totals for recorded days, preserving a zero and a leap-day gap', () => {
  const series = nutritionSeries(
    [
      meal({ protein: 16 }),
      meal({ protein: 24 }),
      meal({ date: end, protein: 0 }),
      meal({ date: end, status: 'planned', protein: 4 }),
      meal({ date: end, status: 'skipped', protein: 5 }),
      meal({ date: '2024-03-02', protein: 18 }),
      meal({ kind: 'activity', calories: 650 }),
    ],
    first,
    end,
  )!
  assert.deepEqual(series.available, ['protein'])
  assert.equal(series.metric, 'protein')
  assert.equal(series.overall.days, 2)
  assert.equal(series.overall.span, 3)
  assert.equal(series.overall.meals, 3)
  assert.equal(series.overall.total, 20)
  assert.equal(series.bars[1].first, '2024-02-29')
  assert.deepEqual(
    series.bars.map((b) => b.total),
    [40, undefined, 0],
  )
})

test('macro mix uses comparable meals and respects nutrient-specific estimate flags', () => {
  const meals = [
    meal({
      protein: 15,
      carbs: 42,
      fat: 5,
      estimated: true,
      nutritionSources: { protein: 'label', fat: 'estimate' },
    }),
    meal({ protein: 7 }),
    meal({ date: end, fat: 3, nutritionSources: { fat: 'USDA' } }),
  ]
  const mix = nutritionSeries(meals, first, end)!.overall
  assert.deepEqual(mix.values, [15, 42, 5])
  assert.equal(mix.used, 1)
  assert.equal(mix.meals, 3)
  assert.equal(mix.days, 1)
  assert.equal(mix.estimated, 1)
  const protein = nutritionSeries(meals, first, end, 'protein')!.overall
  assert.equal(protein.total, 22)
  assert.equal(protein.estimated, 0)
  assert.equal(nutritionSeries(meals, first, end, 'fat')!.overall.estimated, 2)
})

test('empty logs and meals with no details do not invent nutrients', () => {
  assert.equal(nutritionSeries([], first, end), undefined)
  assert.deepEqual(nutritionSeries([meal()], first, end)!.available, [])
})

test('calendar months include partial endpoints and weight the overall average by measured days', () => {
  const series = nutritionSeries(
    [
      meal({ date: '2023-11-26', calories: 1500 }),
      meal({ date: '2023-11-27', calories: 1500 }),
      meal({ date: '2024-03-01', calories: 3000 }),
    ],
    '2023-11-26',
    end,
  )!
  assert.equal(series.period, 'month')
  assert.equal(series.bars[0].first, '2023-11-26')
  assert.equal(series.bars[3].end, '2024-02-29')
  assert.deepEqual(
    series.bars.map((b) => b.total),
    [1500, undefined, undefined, undefined, 3000],
  )
  assert.equal(series.overall.total, 2000)
})

test('three years of demo meals fit in 13 calendar quarters with no overlap or loss', () => {
  const { entries } = threeYearDemo('2026-12-15')
  const series = nutritionSeries(entries, '2023-12-15', '2026-12-14')!
  assert.equal(series.period, 'quarter')
  assert.equal(series.bars.length, 13)
  assert.deepEqual(series.available, ['macros', 'calories', 'protein', 'carbs', 'fat', 'fiber'])
  const meals = entries.filter((e) => e.kind === 'meal')
  assert.equal(series.overall.meals, meals.length)
  assert.equal(
    series.bars.reduce((s, bar) => s + bar.days, 0),
    new Set(meals.map((e) => e.date)).size,
  )
  assert.equal(
    series.bars.reduce((s, bar) => s + bar.meals, 0),
    meals.length,
  )
})
