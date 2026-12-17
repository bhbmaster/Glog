import assert from 'node:assert/strict'
import test from 'node:test'
import { blank, volume, type Movement } from '../src/model'
import { exerciseChoices, prepareMovement, recentMovements, renamedMovement } from '../src/picker'
import { parse, stringify } from '../src/yaml'

const curl: Movement = {
  name: 'Dumbbell curl',
  unit: 'kg',
  load: 'each',
  step: 1,
  group: 'A',
  note: 'private',
  sets: [
    { id: 'a', weight: 12, reps: 10 },
    { id: 'b', weight: 10, reps: 12 },
    { id: 'c', weight: 5, reps: 20, type: 'warmup' },
  ],
}
function recent(...exercises: Movement[]) {
  const log = blank()
  log.workouts = [
    { id: 'last', name: 'Test', date: '2025-04-20', exercises },
    {
      id: 'earlier',
      name: 'Test',
      date: '2025-04-19',
      exercises: [{ ...curl, sets: curl.sets.slice(0, 1) }],
    },
    {
      id: 'active',
      name: 'Test',
      active: true,
      date: '2025-05-20',
      exercises: [{ ...curl, sets: curl.sets.slice(0, 1) }],
    },
  ]
  return recentMovements(parse(stringify(log)))
}

test('recent lift starts fresh using the latest working set and rounded converted units', () => {
  const history = recent(curl)
  const options = exerciseChoices('db curls', 'Arms', history)
  assert.equal(options[0].name, 'Dumbbell curl')
  assert.equal(options.filter((c) => c.name === 'Dumbbell curl').length, 1)
  assert.equal(options[0].recent, true)
  assert.deepEqual(prepareMovement(options[0], 'kg', history), {
    name: 'Dumbbell curl',
    unit: 'kg',
    reps: 12,
    target: 3,
    weight: 10,
    load: 'each',
    step: 1,
    sets: [],
  })
  const converted = prepareMovement(options[0], 'lb', history)
  assert.equal(converted.weight, 22.046)
  assert.equal(converted.step, 5)
  assert.equal(volume(curl, curl.sets[1]), 240)
})

test('assistance and bodyweight never share defaults or erase other variants', () => {
  const name = 'Wide-grip pull-up'
  const history = recent({ ...curl, name, load: 'assisted' })
  const options = exerciseChoices('pull ups wide', 'Back', history)
  assert.deepEqual(
    options.map((c) => c.load),
    ['assisted', 'bodyweight'],
  )
  assert.equal(prepareMovement(options[0], 'kg', history).weight, 10)
  assert.equal(prepareMovement(options[1], 'kg', history).weight, 0)
  assert.equal(prepareMovement({ name, load: 'added' }, 'kg', history).weight, undefined)
  assert.equal(
    prepareMovement({ name: 'Narrow-grip pull-up', load: 'assisted' }, 'kg', history).weight,
    undefined,
  )
})

test('exact name beats a recent alias and custom names remain searchable', () => {
  const history = recent(
    { ...curl, name: 'Assisted dip', load: 'assisted' },
    { ...curl, name: 'Gym blue machine', sets: [{ id: 'custom', reps: 9, weight: 15 }] },
  )
  assert.equal(exerciseChoices('machine dips', '', history)[0].name, 'Machine dip')
  assert.equal(exerciseChoices('blue gym', '', history)[0].name, 'Gym blue machine')
  assert.equal(exerciseChoices('blue gym', 'Chest', history).length, 0)
})

test('load searches modify grip and angle variations without fragmenting their names', () => {
  const history = recent({ ...curl, name: 'Wide-grip pull-up', load: 'assisted' })
  for (const [query, name, load] of [
    ['assisted wide pull ups', 'Wide-grip pull-up', 'assisted'],
    ['weighted narrow pull-ups', 'Narrow-grip pull-up', 'added'],
    ['added weight decline crunches', 'Decline crunch', 'added'],
    ['assisted dips', 'Assisted dip', 'assisted'],
  ]) {
    const found = exerciseChoices(query, '', history)
    assert.equal(found[0].name, name)
    assert.equal(found[0].load, load)
    assert.equal(found.filter((e) => e.name === name).length, 1)
  }
  assert.equal(exerciseChoices('assisted wide pull ups', '', history)[0].recent, true)
  assert.equal(
    exerciseChoices('abs', '', history).some((e) => e.name === 'Hip abduction'),
    false,
  )
})

test('renaming an empty movement drops stale weight and switching an existing set cannot reinterpret it', () => {
  const empty = { ...curl, sets: [], weight: 40 }
  const renamed = renamedMovement(empty, 'Pull-ups')
  assert.equal(renamed.load, 'bodyweight')
  assert.equal(renamed.weight, undefined)
  assert.deepEqual(renamedMovement(curl, 'Pull-ups'), { name: 'Pull-ups' })
})
