import assert from 'node:assert/strict'
import { test } from 'node:test'
import { availableAt, presetGear } from '../src/equipment'
import { catalog } from '../src/exercises'
import { blank } from '../src/model'
import { buildPlan, equipmentTypes, type PlanPrefs } from '../src/planner'

const prefs: PlanPrefs = {
  days: 3,
  goal: 'Strength',
  equipment: 'Full gym',
  gymId: 'travel',
  minutes: 90,
  block: 'New',
  exclude: [],
}

function withGym(gear: string[]) {
  const log = blank()
  log.settings.gyms = [
    { id: 'travel', name: 'Travel', gear },
    { id: 'base', name: 'Base', gear: presetGear('Full gym') },
  ]
  log.settings.gymId = 'base'
  return log
}

test('gym preview respects the checklist and leaves the default gym and saved routines alone', () => {
  const log = withGym(['45° leg press', 'Chest press', 'Machine row'])
  log.routines = buildPlan(log, { ...prefs, gymId: 'base' })
  const initial = structuredClone(log)
  const [r] = buildPlan(log, { ...prefs, skipSquats: true })
  assert.deepEqual(
    r.exercises.slice(0, 3).map((m) => m.name),
    ['45° leg press', 'Chest press', 'Machine row'],
  )
  assert.equal(log.routines[0].exercises[0].name, 'Squat')
  assert.deepEqual(log, initial)
  const [floor] = buildPlan(log, { ...prefs, equipment: 'Bodyweight', gymId: undefined })
  assert.ok(floor.exercises.every((m) => availableAt(m.name, [])))
})

test('equipment, exclusions and skipping squats apply to every day and every substitute', () => {
  const setups = [
    [],
    ...presetGear('Full gym').map((item) => [item]),
    presetGear('Home gym'),
    ['Dumbbells', 'Flat bench'],
    ['Incline bench', 'Barbell', 'Rack'],
    ['Cable machine', 'Lat pulldown', 'Leg press'],
    presetGear('Full gym'),
  ]
  for (const gear of setups)
    for (const days of [3, 6]) {
      const log = withGym(gear)
      const result = buildPlan(log, { ...prefs, skipSquats: true, days, exclude: ['PUSH UP', 'leg Press'] })
      assert.equal(result.length, days)
      for (const r of result) {
        assert.ok(r.exercises.length > 0)
        assert.equal(r.exercises.length, new Set(r.exercises.map((m) => m.name)).size)
        for (const m of r.exercises) {
          assert.ok(availableAt(m.name, gear), [m.name, ...gear].join(', '))
          assert.doesNotMatch(m.name, /squat|^Push-up$|^Leg press$/i)
          assert.equal(m.weight, undefined)
        }
      }
    }
})

test('deleted gyms fall back to floor exercises and exhausted options never expand the equipment list', () => {
  const log = withGym(['Dumbbells'])
  const missing = buildPlan(log, { ...prefs, gymId: 'removed' })
  assert.ok(missing.every((r) => r.exercises.length && r.exercises.every((m) => availableAt(m.name, []))))
  const exclude = catalog.filter((e) => availableAt(e.name, ['Dumbbells'])).map((e) => e.name)
  const blocked = buildPlan(log, { ...prefs, exclude })
  assert.ok(blocked.every((r) => r.exercises.length === 0))
})

test('built-in weekly schedules use only their preset equipment', () => {
  for (const equipment of equipmentTypes) {
    const gear = presetGear(equipment)
    for (const days of [3, 6]) {
      const plans = buildPlan(blank(), { ...prefs, gymId: undefined, equipment, days })
      for (const exercise of plans.flatMap((p) => p.exercises)) {
        assert.ok(availableAt(exercise.name, gear), [equipment, exercise.name].join(' / '))
      }
    }
  }
})
