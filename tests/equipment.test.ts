import { test } from 'node:test'
import assert from 'node:assert/strict'
import { availableAt, equipmentGroups, presetGear } from '../src/equipment'
import { catalog, names } from '../src/exercises'

test('the full checklist covers every lift, has unique labels and leaves custom names alone', () => {
  const list = equipmentGroups.flatMap((group) => group.items)
  assert.equal(new Set(list).size, list.length)
  assert.deepEqual(presetGear('Full gym'), list)
  assert.deepEqual(
    names.filter((name) => !availableAt(name, list)),
    [],
  )
  assert.equal(availableAt('Custom movement', list), false)
  assert.equal(availableAt('toString', []), false)
  presetGear('Full gym').pop()
  assert.deepEqual(presetGear('Full gym'), list)
})

test('no gear or an unknown preset allows only floor work, even among bodyweight exercises', () => {
  const floor = presetGear('Bodyweight')
  assert.deepEqual(floor, [])
  assert.deepEqual(presetGear('Unknown'), floor)
  assert.ok(availableAt('Push-up', floor))
  assert.ok(availableAt('Side-lying hip adduction', floor))
  assert.ok(availableAt('  Sit up  ', floor))
  for (const name of ['Pull-up', 'Dip', 'Decline push-up', 'Decline sit-up', 'Ab wheel rollout']) {
    assert.equal(availableAt(name, floor), false, name)
  }
  const exercises = catalog.filter((e) => availableAt(e.name, floor))
  assert.equal(exercises.length, 19)
  assert.ok(exercises.every((e) => e.load === 'bodyweight'))
})

test('dumbbell-only and home setups respect the required bench angle and rack', () => {
  const weights = presetGear('Dumbbells')
  const home = presetGear('Home gym')
  assert.ok(availableAt('Dumbbell floor press', weights))
  assert.ok(availableAt('Dumbbell curl', weights))
  assert.equal(availableAt('Dumbbell bench press', weights), false)
  assert.ok(availableAt('Dumbbell bench press', [...weights, 'Flat bench']))
  assert.equal(availableAt('Incline dumbbell press', [...weights, 'Flat bench']), false)
  assert.ok(availableAt('Incline dumbbell press', home))
  assert.ok(availableAt('Incline bench press', home))
  for (const missing of ['Barbell', 'Rack', 'Incline bench']) {
    assert.equal(
      availableAt(
        'Incline bench press',
        home.filter((item) => item !== missing),
      ),
      false,
    )
  }
  assert.ok(availableAt('Decline push-up', home))
  assert.equal(availableAt('Decline crunch', home), false)
  assert.ok(availableAt('Decline crunch', ['Decline bench']))
})

test('single stations and weighted variations require their own gear', () => {
  assert.equal(availableAt('Weighted back extension', ['Back extension']), false)
  assert.ok(availableAt('Weighted back extension', ['Back extension', 'Weight plates']))
  assert.ok(availableAt('Weighted back extension', ['Back extension', 'Dumbbells']))
  assert.ok(availableAt('Cable hip adduction', ['Cable machine']))
  assert.equal(availableAt('Cable hip adduction', ['Hip adduction']), false)
  assert.equal(availableAt('Dumbbell wrist curl', ['Dumbbells']), false)
  assert.ok(availableAt('Reverse dumbbell wrist curl', ['Dumbbells', 'Flat bench']))
  assert.ok(availableAt('Narrow-grip pull-up', ['Pull-up bar']))
  assert.equal(availableAt('Weighted pull-up', ['Pull-up bar']), false)
  assert.ok(availableAt('Weighted pull-up', ['Pull-up bar', 'Weighted vest']))
  assert.equal(availableAt('Assisted pull-up', ['Pull-up bar']), false)
  assert.ok(availableAt('Assisted pull-up', ['Assisted dip & pull-up']))
  assert.ok(availableAt('Machine shoulder press', ['Shoulder press']))
  assert.equal(availableAt('Dumbbell shoulder press', ['Shoulder press']), false)
  assert.ok(availableAt('Cable curl', ['Cable machine']))
  assert.equal(availableAt('Machine biceps curl', ['Cable machine']), false)
  assert.ok(availableAt('45° leg press', ['45° leg press']))
  assert.equal(availableAt('45° leg press', ['Leg press']), false)
  assert.equal(availableAt('Leg extension', ['Leg press']), false)
})

test('either complete setup works without allowing partial combinations', () => {
  assert.ok(availableAt('Goblet squat', ['Kettlebell']))
  assert.ok(availableAt('Goblet squat', ['Dumbbells']))
  assert.ok(availableAt('Inverted row', ['Rings']))
  assert.ok(availableAt('Inverted row', ['Rack', 'Barbell']))
  assert.equal(availableAt('Inverted row', ['Barbell']), false)
  assert.ok(availableAt('Preacher curl', ['Preacher bench', 'EZ bar']))
  assert.ok(availableAt('Preacher curl', ['Preacher bench', 'Barbell']))
  assert.equal(availableAt('Preacher curl', ['Barbell', 'EZ bar']), false)
})
