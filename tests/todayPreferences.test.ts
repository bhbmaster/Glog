import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, names } from '../src/exercises'
import { blank, type Log } from '../src/model'
import { focuses, replacementOptions, suggestToday, todayDefaults, type TodayPrefs } from '../src/todayPlan'
import { parse, stringify } from '../src/yaml'

function pick(log: Log, prefs: Partial<TodayPrefs>) {
  return suggestToday(log, { ...todayDefaults(log), ...prefs }, '2026-01-11')
}

test('a saved favorite takes priority over a familiar variation without borrowing its weight', () => {
  const log = blank()
  log.workouts.push({
    id: 'session',
    name: 'Push',
    date: '2026-01-10',
    exercises: [{ name: 'Bench press', unit: 'lb', sets: [{ id: 'a', reps: 8, weight: 115 }] }],
  })
  log.settings.prefer = [' Incline BENCH press ']
  const restored = parse(stringify(log))
  const prefs = todayDefaults(restored)
  assert.deepEqual(prefs.prefer, log.settings.prefer)
  const { routine, minutes } = pick(restored, { focus: 'Push', minutes: 15 })
  assert.equal(routine.exercises[0].name, 'Incline bench press')
  assert.equal(routine.exercises[0].weight, undefined)
  assert.ok(minutes <= 15)
  const fresh = pick(restored, { focus: 'Fresh muscles' })
  assert.ok(!fresh.routine.exercises.some((m) => m.name === 'Incline bench press'))
  prefs.prefer.length = 0
  assert.deepEqual(restored, log)
})

test('equipment, focus, skip squats and exclusions take priority over favorites', () => {
  const log = blank()
  const prefer = ['45° leg press', 'Dumbbell squat', 'Back extension', 'Decline bench press']
  const lower = (edit: Partial<TodayPrefs>) =>
    pick(log, { focus: 'Lower', minutes: 90, prefer, ...edit }).routine.exercises.map((m) => m.name)
  assert.equal(lower({})[0], '45° leg press')
  assert.equal(lower({ equipment: 'Dumbbells' })[0], 'Dumbbell squat')
  for (const edit of [
    { equipment: 'Bodyweight' },
    { equipment: 'Dumbbells', skipSquats: true },
    { skipSquats: true, exclude: ['45° Leg Press'] },
  ]) {
    const exercises = lower(edit)
    assert.ok(exercises.length)
    assert.ok(exercises.every((name) => !prefer.includes(name)))
  }
  const arms = pick(log, { focus: 'Arms', prefer })
  assert.deepEqual(arms, pick(log, { focus: 'Arms' }))
})

test('swap choices prioritize matching favorites and reject excluded or used exercises', () => {
  const log = blank()
  const prefs = {
    ...todayDefaults(log),
    prefer: ['Incline dumbbell fly', 'Decline push up', 'Decline bench press', 'Push-up'],
    exclude: ['Decline bench press'],
  }
  const options = replacementOptions(log, { name: 'Bench press', unit: 'lb', sets: [] }, prefs, ['Push-up'])
  assert.equal(options[0].name, 'Decline push-up')
  assert.ok(!options.some((m) => prefs.exclude.includes(m.name) || m.name === 'Push-up'))
})

test('every lift in the preference picker fits at least one workout focus', () => {
  const log = blank()
  for (const name of names) {
    const eligible = focuses.some((focus) =>
      pick(log, { focus, minutes: 90, prefer: [name] }).routine.exercises.some((m) => m.name === name),
    )
    assert.ok(eligible, name)
  }
  for (const focus of focuses) {
    const { routine, minutes } = pick(log, { focus, minutes: 30, prefer: names })
    const selected = routine.exercises.map((m) => m.name)
    assert.equal(new Set(selected).size, selected.length)
    assert.ok(minutes <= 30)
    if (focus === 'Lower') {
      assert.ok(selected.every((name) => catalog.find((e) => e.name === name)?.area === 'Legs'))
    }
  }
})
