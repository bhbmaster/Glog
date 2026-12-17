import assert from 'node:assert/strict'
import { test } from 'node:test'
import { availableAt, presetGear } from '../src/equipment'
import { mixedDemo } from '../src/mixedDemo'
import { blank, type Log, type Movement } from '../src/model'
import { exerciseReadiness, involved } from '../src/recovery'
import {
  focuses,
  replacementOptions,
  suggestToday,
  todayDefaults,
  todayReason,
  type TodayPrefs,
} from '../src/todayPlan'

const today = '2026-03-11'
function atGym(gear: string[]) {
  const log = blank()
  log.settings.gyms = [{ id: 'gym', name: 'My gym', gear }]
  log.settings.gymId = 'gym'
  return log
}
const names = (log: Log, prefs: Partial<TodayPrefs>) =>
  suggestToday(log, { ...todayDefaults(log), ...prefs }, today).routine.exercises.map((m) => m.name)

test('each focus and swap respects the exact named gym, exclusions and squat choice', () => {
  for (const gear of [
    [],
    ['Pull-up bar'],
    ['Cable machine'],
    ['45° leg press', 'Barbell', 'Rack', 'Incline bench'],
    presetGear('Home gym'),
  ]) {
    const log = atGym(gear)
    assert.equal(todayDefaults(log).gymId, 'gym')
    for (const focus of focuses) {
      const prefs = {
        ...todayDefaults(log),
        focus,
        skipSquats: true,
        minutes: 45,
        prefer: ['Leg press', 'Bench press', 'Wide-grip pull-up', 'Squat'],
        exclude: ['wide grip pull up'],
      }
      const lifts = suggestToday(log, prefs, today).routine.exercises
      const used = lifts.map((m) => m.name)
      assert.ok(used.length > 0, focus)
      assert.equal(new Set(used).size, used.length)
      for (const lift of lifts) {
        const swaps = replacementOptions(log, lift, prefs, used, today)
        assert.ok(swaps.every((m) => !used.includes(m.name)))
        for (const m of [lift, ...swaps]) {
          assert.ok(availableAt(m.name, gear), m.name)
          assert.doesNotMatch(m.name, /squat|wide-grip pull-up/i)
        }
      }
    }
  }
})

test('specific setups enable variants without assuming any other stations or benches', () => {
  const gym = atGym(['45° leg press', 'Barbell', 'Rack', 'Incline bench'])
  assert.equal(names(gym, { focus: 'Lower', skipSquats: true })[0], '45° leg press')
  assert.equal(names(gym, { focus: 'Push' })[0], 'Incline bench press')
  assert.ok(
    !names(gym, { focus: 'Push', exclude: ['Incline bench press'] }).includes('Incline bench press'),
  )
  assert.ok(names(atGym(['Pull-up bar']), { focus: 'Full body' }).includes('Pull-up'))
  const home = names(atGym(presetGear('Home gym')), { focus: 'Full body', equipment: 'Bodyweight' })
  assert.ok(home.includes('Bench press') && home.includes('Barbell row'))
})

test('removing a selected gym cannot reopen access to a full gym through stale preferences', () => {
  const log = atGym(presetGear('Home gym'))
  const saved = todayDefaults(log)
  log.settings.gyms = []
  const reset = todayDefaults(log)
  assert.equal(reset.equipment, 'Bodyweight')
  assert.equal(reset.gymId, undefined)
  for (const prefs of [saved, reset]) {
    const lifts = suggestToday(log, prefs, today).routine.exercises
    assert.ok(lifts.length)
    for (const lift of lifts) {
      const swaps = replacementOptions(log, lift, prefs, [], today)
      assert.ok([lift, ...swaps].every((m) => availableAt(m.name, [])))
    }
  }
})

test('recent activity steers fresh choices without creating lifting sets', () => {
  const log = blank()
  const prefs = { ...todayDefaults(log), focus: 'Fresh muscles', prefer: ['Leg press'] }
  const baseline = suggestToday(log, prefs, today)
  assert.ok(baseline.routine.exercises.some((m) => m.name === 'Leg press'))
  log.workouts.push({
    id: 'run',
    date: today,
    name: 'Running',
    activity: { category: 'cardio' },
    seconds: 3600,
    exercises: [],
  })
  const after = suggestToday(log, prefs, today)
  const quads = after.recovery.find((r) => r.muscle === 'Quads')!
  assert.equal(quads.sets, 0)
  assert.deepEqual(quads.sources, ['Running'])
  const { primary, secondary } = involved('Running')
  const used = [...primary, ...secondary]
  assert.ok(after.routine.exercises.length > 0)
  for (const m of after.routine.exercises)
    assert.ok(involved(m.name).primary.every((muscle) => !used.includes(muscle)))
  log.workouts[0].date = '2026-03-04'
  assert.deepEqual(suggestToday(log, prefs, today), baseline)
})

test('count-only training ranks accessories and fresh swaps and explains a targeted choice', () => {
  const log = blank()
  const curl: Movement = { name: 'Dumbbell curl', unit: 'lb', load: 'each', sets: [], unmeasured: 4 }
  log.workouts.push({ id: 'curl', date: today, name: 'Gym', exercises: [curl] })
  const prefs = { ...todayDefaults(log), focus: 'Arms', minutes: 45 }
  const plan = suggestToday(log, prefs, today)
  assert.ok(involved(plan.routine.exercises[0].name).primary.includes('Triceps'))
  const i = plan.routine.exercises.findIndex((m) => m.name === curl.name)
  assert.ok(i > 0)
  assert.equal(plan.routine.exercises[i].weight, undefined)
  assert.equal(plan.reasons[i], todayReason(log, plan.routine.exercises[i], prefs, today))
  assert.ok(plan.reasons[i].includes(exerciseReadiness(curl.name, plan.recovery) + '/100'))
  const options = replacementOptions(log, curl, { ...prefs, focus: 'Fresh muscles' }, [], today)
  assert.ok(involved(options[0].name).primary.includes('Triceps'))
})

test('mixed-year suggestions vary patterns and muscle groups and use the available gear', () => {
  const log = mixedDemo(today)
  log.settings.gyms = [{ id: 'bells', name: 'Bells', gear: ['Dumbbells'] }]
  for (const setup of [
    { equipment: 'Full gym' },
    { equipment: 'Dumbbells' },
    { gymId: 'bells' },
    { equipment: 'Bodyweight' },
  ]) {
    const selected = names(log, { ...setup, focus: 'Fresh muscles', minutes: 45 })
    assert.ok(selected.length >= 4)
    assert.ok(selected.filter((name) => /crunch|sit-up/i.test(name)).length <= 1)
    assert.ok(selected.filter((name) => /lunge|split squat/i.test(name)).length <= 1)
    assert.ok(selected.filter((name) => involved(name).primary.includes('Abs')).length <= 2)
    assert.ok(new Set(selected.flatMap((name) => involved(name).primary)).size >= 4)
    if (setup.equipment === 'Dumbbells' || setup.gymId) {
      assert.ok(selected.includes('Dumbbell calf raise'))
      assert.ok(selected.some((name) => /dumbbell.*lunge/i.test(name)))
      assert.ok(selected.every((name) => availableAt(name, ['Dumbbells'])))
    }
  }
})

test('swaps respect push and pull even with a limited selection of equipment', () => {
  const log = blank()
  const swaps = (name: string, focus: string, equipment: string, used: string[] = []) =>
    replacementOptions(
      log,
      { name, unit: 'lb', sets: [] },
      { ...todayDefaults(log), focus, equipment },
      used,
      today,
    ).map((m) => m.name)
  assert.deepEqual(swaps('Dumbbell curl', 'Pull', 'Dumbbells'), ['Hammer curl'])
  assert.deepEqual(swaps('Dumbbell curl', 'Pull', 'Dumbbells', ['Hammer curl']), [])
  const curls = swaps('Dumbbell curl', 'Pull', 'Full gym')
  assert.ok(curls.length && curls.every((name) => /curl/i.test(name)))
  const extensions = swaps('Triceps pushdown', 'Push', 'Full gym')
  assert.ok(extensions.length && extensions.every((name) => involved(name).primary.includes('Triceps')))
  assert.ok(swaps('Shoulder press', 'Push', 'Full gym').every((name) => !/pull|row|reverse/i.test(name)))
  assert.ok(swaps('Dumbbell reverse fly', 'Pull', 'Full gym').every((name) => !/press|push/i.test(name)))
  assert.ok(!swaps('Dumbbell row', 'Upper', 'Full gym').includes('Back extension'))
})

test('short first visits prioritize an eligible favorite and still cover distinct muscles', () => {
  const log = blank()
  const prefs = { focus: 'Arms', minutes: 15, prefer: ['Hammer curl'] }
  const arms = names(log, prefs)
  assert.equal(arms[0], 'Hammer curl')
  assert.ok(arms.some((name) => involved(name).primary.includes('Triceps')))
  assert.ok(!names(log, { ...prefs, focus: 'Push' }).includes('Hammer curl'))
  assert.equal(names(log, { ...prefs, focus: 'Fresh muscles' })[0], 'Hammer curl')
  const single = 'Single-arm dumbbell triceps extension'
  const selected = names(log, { ...prefs, equipment: 'Dumbbells', prefer: [single] })
  assert.equal(selected[0], single)
  assert.ok(!selected.includes('Overhead dumbbell triceps extension'))
})
