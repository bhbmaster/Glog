import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areas, catalog, loadFor, matchesExercise, names, sameTitle, searchExercises } from '../src/exercises'
import { activities } from '../src/activities'
import { availableAt, presetGear } from '../src/equipment'
import { movementGuide } from '../src/liftGuideData'
import { match, volume } from '../src/model'
import { involved, muscles } from '../src/recovery'
import { threeYearDemo } from '../src/threeYearDemo'
import { lift } from '../src/training'

const results = (query: string, area?: string) => searchExercises(query, area).map((e) => e.name)

test('every exercise has one body area, a unique searchable name and an explicit load', () => {
  assert.deepEqual(results(''), names)
  assert.equal(new Set(names).size, names.length)
  assert.deepEqual(areas.flatMap((a) => results('', a)).sort(), [...names].sort())
  for (const { name, load } of catalog) {
    assert.equal(results(' ' + name.toUpperCase() + ' ')[0], name)
    assert.equal(loadFor(name.toUpperCase()), load)
  }
  assert.equal(loadFor('Custom sled'), 'total')
})

test('each map label finds its primary lifts with home, weighted and guided choices', () => {
  const home = presetGear('Home gym')
  for (const muscle of muscles) {
    const hits = new Set(results(muscle))
    const options = catalog.filter((e) => involved(e.name).primary.includes(muscle))
    assert.ok(options.length >= 3, muscle)
    for (const e of options) assert.ok(hits.has(e.name), muscle + ' · ' + e.name)
    assert.ok(
      options.some((e) => availableAt(e.name, home)),
      muscle,
    )
    assert.ok(
      options.some((e) => ['total', 'added', 'each'].includes(e.load)),
      muscle,
    )
    assert.ok(
      options.some((e) => movementGuide(e.name).cue),
      muscle,
    )
  }
  assert.deepEqual(involved('Standing cable hip adduction').primary, ['Adductors'])
  assert.deepEqual(involved('Weighted hyperextension').primary, ['Lower back'])
  assert.deepEqual(involved('Wrist curl').primary, ['Forearms'])
  assert.deepEqual(involved('Inner thigh').primary, [])
})

test('the three-year demo maps every movement and includes a guide for every lift', () => {
  const { workouts } = threeYearDemo('2026-12-15')
  const movements = new Set(workouts.flatMap((w) => (w.activity ? [w.name] : w.exercises.map((m) => m.name))))
  for (const name of movements) {
    assert.ok(involved(name).primary.length, name)
    if (!activities.some((a) => a.name === name)) assert.ok(movementGuide(name).cue, name)
  }
})

test('quick search handles alternate spelling, plurals, punctuation and token order', () => {
  for (const [query, name] of [
    ['bench', 'Bench press'],
    ['DB curls', 'Dumbbell curl'],
    ['dumbells lateral raises', 'Lateral raise'],
    ['triceps', 'Triceps pushdown'],
    ['squats', 'Squat'],
    ['45 degree leg presses', '45° leg press'],
    ['press leg horizontal', 'Seated leg press'],
    ['pull ups wide', 'Wide-grip pull-up'],
    ['close grip pullups', 'Narrow-grip pull-up'],
    ['narrow pull-ups', 'Narrow-grip pull-up'],
    ['pullups underhand', 'Chin-up'],
    ['decline situps', 'Decline sit-up'],
    ['decline bicycle crunches', 'Decline bicycle crunch'],
    ['decline crunches', 'Decline crunch'],
    ['shoulder arm verticle raises', 'Front raise'],
    ['shoulder arm lateral raises', 'Lateral raise'],
    ['machine dips', 'Machine dip'],
    ['wrist extension', 'Reverse dumbbell wrist curl'],
    ['inner thigh lift', 'Side-lying hip adduction'],
    ['weighted hyperextension', 'Weighted back extension'],
  ])
    assert.equal(results(query)[0], name, query)
})

test('ambiguous shoulder terms surface alternatives by motion and equipment', () => {
  const vertical = results('vertical raise', 'Shoulders')
  for (const name of [
    'Front raise',
    'Upright row',
    'Machine shoulder press',
    'Seated dumbbell shoulder press',
  ])
    assert.ok(vertical.includes(name))
  assert.ok(results('bench front raises').includes('Seated front raise'))
  assert.ok(results('machine side raises').includes('Machine lateral raise'))
  assert.ok(results('seated db ohp').includes('Seated dumbbell shoulder press'))
  assert.ok(results('barbell curls', 'Arms').includes('Barbell curl'))
  assert.ok(!results('curls', 'Arms').includes('Leg curl'))
  assert.ok(results('abs').includes('Bicycle crunch'))
})

test('search aids also match recent and custom names without conflating records', () => {
  assert.ok(matchesExercise('Wide-grip pull-up', 'pullups wide'))
  assert.ok(matchesExercise('Rope pushdown', 'triceps'))
  assert.ok(matchesExercise('Garage DB flyes', 'dumbbell fly'))
  assert.ok(matchesExercise('Гиря жим', 'жим'))
  assert.ok(!matchesExercise('Weighted dip', 'assisted'))
  assert.ok(sameTitle(' DB bench presses ', 'Dumbbell bench press'))
  assert.ok(!sameTitle('Machine dip', 'Assisted dip'))
  assert.ok(!match(lift('Wide-grip pull-up', 'lb'), lift('Narrow-grip pull-up', 'lb')))
})

test('weight defaults distinguish bodyweight, assistance, extra weight, a pair and one implement', () => {
  for (const name of [
    'Pull-up',
    'Wide-grip pull-up',
    'Narrow-grip pull-up',
    'Neutral-grip pull-up',
    'Decline sit-up',
    'Decline bicycle crunch',
    'Side-lying hip adduction',
  ])
    assert.equal(loadFor(name), 'bodyweight')
  assert.equal(loadFor('Weighted pull-up'), 'added')
  assert.equal(loadFor('Weighted back extension'), 'added')
  assert.equal(loadFor('Cable hip adduction'), 'total')
  assert.equal(loadFor('Dumbbell wrist curl'), 'each')
  assert.equal(loadFor('Reverse dumbbell wrist curl'), 'each')
  assert.equal(loadFor('Assisted pull-up'), 'assisted')
  const set = { id: 'test', weight: 10, reps: 5 }
  for (const name of ['Dumbbell curl', 'Lateral raise', 'Front raise', 'Seated dumbbell shoulder press'])
    assert.equal(volume(lift(name, 'lb'), set), 100)
  for (const name of [
    'Concentration curl',
    'Goblet squat',
    'Machine dip',
    'Overhead dumbbell triceps extension',
  ])
    assert.equal(volume(lift(name, 'lb'), set), 50)
  assert.equal(volume(lift('Assisted dip', 'lb'), set), 0)
})
