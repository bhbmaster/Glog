import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeMeal, estimateMeal, photoCapability, readPortions } from '../src/food'
import { foods } from '../src/foods'
import { blank } from '../src/model'
import { parse, stringify } from '../src/yaml'

test('scales USDA values from 100 g and rounds at the end', () => {
  const rows = readPortions(
    [
      '```yaml',
      'ingredients:',
      '  - name: Chicken breast, roasted',
      '    grams: 150',
      '  - name: White rice, cooked',
      '    grams: 200',
      '```',
    ].join('\n'),
  )
  const meal = estimateMeal(rows)!
  assert.equal(meal.calories, 508)
  assert.equal(meal.protein, 51.9)
  assert.equal(meal.fiber, 0.8)
  assert.equal(meal.carbs, 56.3)
  assert.equal(meal.fat, 5.9)
  assert.equal(meal.amount, 350)
  assert.equal(meal.estimated, true)
  const log = blank()
  log.entries.push({ ...meal, date: '2025-04-01', id: 'reviewed-meal', kind: 'meal', name: meal.name! })
  assert.deepEqual(parse(stringify(log)).entries, log.entries)
})

test('the catalog has unique records, editable portions and source IDs', () => {
  assert.equal(new Set(foods.map((f) => f.fdc)).size, foods.length)
  for (const f of foods) {
    const portion = estimateMeal([{ name: f.name, grams: '100' }])!
    assert.equal(portion.calories, f.calories)
    assert.equal(portion.protein, Math.round(f.protein * 10) / 10)
    assert.ok(f.grams > 0)
  }
})

test('user needs to match unknown items before the estimate is available', () => {
  const rows = readPortions(
    '{"ingredients":[{"name":"Banana","grams":100},{"name":"Unknown sauce","grams":14}]}',
  )
  assert.equal(estimateMeal(rows), undefined)
  rows[1].name = 'Olive oil'
  assert.equal(estimateMeal(rows)?.calories, 213)
  rows[1].grams = '14,5'
  assert.equal(estimateMeal(rows)?.calories, 217)
  rows[0].grams = ''
  assert.equal(estimateMeal(rows), undefined)
})

test('rejects malformed, cyclic and unbounded photo drafts', () => {
  for (const response of [
    'ingredients: [{name: Banana, grams: -130}]',
    'ingredients: [{name: Banana, grams: .nan}]',
    'ingredients: [{name: Banana, grams: 5001}]',
    'ingredients: [{name: Banana, grams: 15g}]',
    'ingredients: []',
    'ingredients: &root [*root]',
    'food: &one {name: Banana, grams: 20}\ningredients: [*one]',
    'a'.repeat(12001),
  ])
    assert.throws(() => readPortions(response))
})

test('passes the chosen photo to the browser model and releases the session', async () => {
  const picture = new File([], 'meal.jpg', { type: 'image/jpeg' })
  let closed = false
  const original = Object.getOwnPropertyDescriptor(globalThis, 'LanguageModel')
  try {
    Object.defineProperty(globalThis, 'LanguageModel', {
      configurable: true,
      value: {
        availability: async () => 'available',
        create: async () => ({
          prompt: async (messages: Array<{ content: { value: unknown }[] }>) => {
            assert.equal(messages[0].content[1].value, picture)
            return '{"ingredients":[{"name":"banana","grams":118}]}'
          },
          destroy: () => {
            closed = true
          },
        }),
      },
    })
    assert.equal(await photoCapability(), 'ready')
    const result = await analyzeMeal(picture, new AbortController().signal, () => {})
    assert.deepEqual(result, [{ name: 'Banana', grams: '118' }])
    assert.ok(closed)
  } finally {
    if (original) Object.defineProperty(globalThis, 'LanguageModel', original)
    else Reflect.deleteProperty(globalThis, 'LanguageModel')
  }
})
