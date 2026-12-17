import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyzeMeal,
  editedNutrient,
  estimateMeal,
  mealPrompt,
  photoCapability,
  portionNutrients,
  readMeal,
  readPortions,
} from '../src/food'
import { foods } from '../src/foods'
import { blank, type Entry } from '../src/model'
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

test('the photo prompt example can be pasted and accounts for the labeled portion once', () => {
  assert.match(mealPrompt, /calories in kcal/)
  assert.match(mealPrompt, /protein, carbs, fat and fiber in grams/)
  assert.match(mealPrompt, /source: estimate/)
  const example = mealPrompt.slice(mealPrompt.indexOf('\nmeal:\n'))
  const { items, meal } = readMeal('```yaml' + example + '\n```')
  const result = estimateMeal(items, meal)!
  assert.deepEqual(portionNutrients(items[0]), { calories: 190, protein: 18, carbs: 17, fat: 6, fiber: 3 })
  assert.equal(result.amount, 50)
  assert.equal(result.name, 'Protein bar')
  assert.equal(result.calories, 190)
  assert.equal(result.nutritionSources?.fiber, 'label')
  assert.equal(result.estimated, false)
  assert.match(result.note!, /One bar/)
})

test('label values including zero win per field, followed by USDA and then an AI estimate', () => {
  const [labeled, estimated] = readPortions(
    [
      'ingredients:',
      '  - {name: Banana, grams: 100, source: label, calories: 101, protein: 0}',
      '  - {name: Banana, grams: 100, source: estimate, calories: 500, fiber: 0}',
    ].join('\n'),
  )
  const result = estimateMeal([labeled])!
  assert.equal(result.calories, 101)
  assert.equal(result.protein, 0)
  assert.equal(result.fiber, 2.6)
  assert.deepEqual(result.nutritionSources, {
    calories: 'label',
    protein: 'label',
    carbs: 'USDA',
    fat: 'USDA',
    fiber: 'USDA',
  })
  assert.equal(estimateMeal([estimated])?.calories, 89)
  assert.equal(estimateMeal([estimated])?.fiber, 2.6)
  const both = estimateMeal([labeled, estimated])!
  assert.equal(both.calories, 190)
  assert.equal(both.nutritionSources?.calories, 'mixed')
  assert.match(both.source!, /label/)
  assert.match(both.source!, /USDA/)
  assert.equal(both.estimated, true)
})

test('unknown branded items scale from the original serving and clear nutrition when swapped', () => {
  const [item] = readPortions(
    'ingredients: [{name: Brand shake, source: label, grams: 250, calories: 160, protein: 22, fat: 0}]',
  )
  item.grams = '125'
  assert.deepEqual(portionNutrients(item), { calories: 80, protein: 11, fat: 0 })
  item.grams = '375'
  const meal = estimateMeal([item])!
  assert.equal(meal.amount, 375)
  assert.equal(meal.calories, 240)
  assert.equal(meal.protein, 33)
  assert.equal(meal.carbs, undefined)
  assert.equal(meal.nutritionSources?.fat, 'label')
  item.name = 'Banana'
  assert.equal(estimateMeal([item])?.calories, 334)
})

test('whole meal estimates fill only missing totals and preserve optional weights', () => {
  const draft = readMeal(
    [
      'meal: {name: Breakfast, source: estimate, calories: 400, protein: 12}',
      'ingredients:',
      '  - {name: Banana, grams: 100, gramsEstimated: true}',
      '  - {name: Special muffin, calories: 180, source: estimate, fat: 3}',
    ].join('\n'),
  )
  const partial = estimateMeal(draft.items)!
  assert.equal(partial.calories, 269)
  assert.equal(partial.fat, 3.3)
  assert.equal(partial.amount, undefined)
  assert.equal(partial.unit, undefined)
  assert.equal(partial.protein, undefined)
  assert.equal(partial.nutritionSources?.protein, undefined)
  const full = estimateMeal(draft.items, draft.meal)!
  assert.equal(full.name, 'Breakfast')
  assert.equal(full.calories, 269)
  assert.equal(full.nutritionSources?.calories, 'mixed')
  assert.equal(full.protein, 12)
  assert.equal(full.nutritionSources?.protein, 'estimate')
  assert.equal(full.estimated, true)
  assert.match(full.note!, /≈100 g Banana/)
  assert.equal(full.fiber, undefined)
  const log = blank()
  log.entries.push({ ...full, date: '2026-01-12', id: 'breakfast', kind: 'meal', name: full.name! })
  assert.deepEqual(parse(stringify(log)).entries, log.entries)
})

test('a meal can have optional totals without ingredients or any portion size', () => {
  const { items, meal } = readMeal('meal: {name: Snack, source: label, protein: 8, carbs: 0}')
  const result = estimateMeal(items, meal)!
  assert.equal(result.protein, 8)
  assert.equal(result.carbs, 0)
  assert.equal(result.calories, undefined)
  assert.equal(result.amount, undefined)
  assert.equal(result.estimated, false)
  const foods = readPortions('ingredients: [{name: Bun, protein: 5}, {name: Jam, carbs: 12}]')
  const partial = estimateMeal(foods)!
  assert.equal(partial.name, 'Bun + Jam')
  assert.equal(partial.protein, undefined)
  assert.equal(partial.carbs, undefined)
})

test('a single named meal with grams and no ingredient list uses the same source priorities', () => {
  const draft = readMeal('meal: {name: Banana, grams: 100, source: estimate, calories: 115}')
  const result = estimateMeal(draft.items, draft.meal)!
  assert.equal(result.calories, 89)
  assert.equal(result.nutritionSources?.protein, 'USDA')
  const label = readMeal('meal: {name: Banana, grams: 100, source: Label, calories: 110}')
  const labeled = estimateMeal(label.items, label.meal)!
  assert.equal(labeled.calories, 110)
  assert.equal(labeled.nutritionSources?.calories, 'label')
  assert.equal(labeled.nutritionSources?.protein, 'USDA')
})

test('whole-meal labels override estimates but respect a manually entered value', () => {
  const { items, meal } = readMeal(
    'meal: {source: label, calories: 900, protein: 32}\ningredients: [{name: Banana, grams: 100, source: manual, protein: 4}]',
  )
  assert.equal(items[0].nutrition?.source, 'estimate')
  assert.equal(estimateMeal(items, meal)?.protein, 32)
  items[0].nutrition!.source = 'manual'
  const estimated = estimateMeal(items, meal)!
  assert.equal(estimated.calories, 900)
  assert.equal(estimated.protein, 4)
  assert.equal(estimated.nutritionSources?.protein, 'manual')
})

test('pasted numbers cannot impersonate manual values and gram precision fits the editor', () => {
  const { items, meal } = readMeal(
    'meal: {source: manual, calories: 490}\ningredients: [{name: Banana, grams: 100.154, source: manual, calories: 120}]',
  )
  assert.equal(items[0].grams, '100.15')
  assert.equal(items[0].nutrition?.source, 'estimate')
  assert.equal(meal?.source, 'estimate')
  assert.equal(estimateMeal(items, meal)?.nutritionSources?.calories, 'USDA')
})

test('negative, nonnumeric or nonfinite nutrient amounts cannot hide behind a catalog match', () => {
  for (const key of ['calories', 'protein', 'fat', 'fiber', 'carbs']) {
    for (const n of ['-1', '.nan', '.inf', '12 g', '"5"', 'false']) {
      assert.throws(() => readMeal('meal: {' + key + ': ' + n + '}'), /nonnegative/)
      assert.throws(
        () => readPortions('ingredients: [{name: Banana, grams: 10, ' + key + ': ' + n + '}]'),
        /nonnegative/,
      )
    }
  }
})

test('a conflicting meal size cannot overwrite complete ingredient totals or fill unknown values', () => {
  const { items, meal } = readMeal(
    [
      'meal: {name: Bowl, grams: 500, source: label, calories: 900, fiber: 12}',
      'ingredients:',
      '  - {name: Banana, grams: 100}',
      '  - {name: Cereal, grams: 50, source: label, calories: 200}',
    ].join('\n'),
  )
  const result = estimateMeal(items, meal)!
  assert.equal(result.amount, 150)
  assert.equal(result.calories, 289)
  assert.equal(result.fiber, undefined)
  assert.equal(result.nutritionSources?.calories, 'mixed')
  assert.match(result.note!, /500 g/)
  items[1].grams = ''
  assert.equal(estimateMeal(items, meal)?.fiber, 12)
  const impossible = estimateMeal(items, { ...meal, amount: 80 })!
  assert.equal(impossible.amount, undefined)
  assert.equal(impossible.calories, 289)
  assert.equal(impossible.fiber, undefined)
})

test('matching gram totals respect two decimals and allow a whole-meal label', () => {
  const { items, meal } = readMeal(
    'meal: {grams: 0.35, source: label, calories: 1}\ningredients: [{name: Banana, grams: 0.2}, {name: Banana, grams: 0.15}]',
  )
  const result = estimateMeal(items, meal)!
  assert.equal(result.amount, 0.35)
  assert.equal(result.nutritionSources?.calories, 'label')
  assert.doesNotMatch(result.note!, /skipped/)
})

test('nonzero values that underflow and nonboolean estimate flags fail review', () => {
  for (const input of [
    'calories: 1e-999',
    'protein: -2.5e-450',
    'gramsEstimated: "false"',
    'gramsEstimated: 1',
  ]) {
    assert.throws(() => readMeal('meal: {name: Snack, ' + input + '}'))
    assert.throws(() => readMeal('ingredients: [{name: Test, grams: 120, ' + input + '}]'))
  }
  assert.equal(readMeal('meal: {calories: 0e-999, gramsEstimated: false}').meal?.calories, 0)
})

const snack: Entry = { kind: 'meal', date: '2026-01-02', id: 'snack', name: 'Snack' }

test('manual nutrition edits leave personal entries alone and update legacy USDA sources', () => {
  assert.deepEqual(editedNutrient(snack, 'carbs', 0), { carbs: 0 })
  const legacy = { ...snack, source: 'USDA SR Legacy (2018)', estimated: true, calories: 84, protein: 2 }
  const changed = { ...legacy, ...editedNutrient(legacy, 'calories', 91) }
  assert.equal(changed.calories, 91)
  assert.equal(changed.estimated, true)
  assert.match(changed.source!, /USDA/)
  assert.deepEqual(changed.nutritionSources, { calories: 'manual', protein: 'USDA' })
  const cleared = { ...changed, ...editedNutrient(changed, 'protein', undefined) }
  assert.equal(cleared.protein, undefined)
  assert.deepEqual(cleared.nutritionSources, { calories: 'manual' })
  assert.equal(cleared.source, undefined)
  assert.ok(!cleared.estimated)
  assert.equal(editedNutrient(cleared, 'calories', undefined).nutritionSources, undefined)
})

test('editing an estimated nutrient removes stale attribution while retaining other mixed values', () => {
  const original: Entry = {
    ...snack,
    calories: 250,
    protein: 18,
    carbs: 20,
    estimated: true,
    source: 'AI estimate + Nutrition label + USDA SR Legacy (2018)',
    nutritionSources: { calories: 'mixed', protein: 'estimate', carbs: 'label' },
  }
  const edited = { ...original, ...editedNutrient(original, 'protein', 0) }
  assert.equal(edited.estimated, true)
  assert.equal(edited.protein, 0)
  assert.match(edited.source!, /Mixed/)
  assert.doesNotMatch(edited.source!, /AI estimate/)
  assert.deepEqual(edited.nutritionSources, { protein: 'manual', calories: 'mixed', carbs: 'label' })
  const manual = { ...edited, ...editedNutrient(edited, 'calories', 190) }
  assert.match(manual.source!, /Nutrition label/)
  assert.doesNotMatch(manual.source!, /USDA|AI|Mixed/)
  assert.ok(!manual.estimated)
  assert.equal(original.nutritionSources?.protein, 'estimate')
})

test('editing a label value leaves an estimated portion visibly estimated', () => {
  const rows = readPortions(
    'ingredients: [{name: Cereal, grams: 100, gramsEstimated: true, source: label, protein: 8, carbs: 62}]',
  )
  const result = { ...snack, ...estimateMeal(rows)! }
  const changed = editedNutrient(result, 'protein', 9)
  assert.equal(changed.estimated, true)
  assert.deepEqual(changed.nutritionSources, { protein: 'manual', carbs: 'label' })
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
