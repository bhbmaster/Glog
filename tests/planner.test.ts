import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank, type Movement, type Routine, type Session } from '../src/model'
import { buildPlan, estimate, progress, refreshPlanDefaults, shortVersion } from '../src/planner'
import { parse, stringify } from '../src/yaml'

const bench: Movement = {
  name: 'Bench press',
  unit: 'lb',
  load: 'total',
  target: 3,
  reps: 8,
  step: 5,
  sets: [],
}

function workout(date: string, weight: number, reps: number[], overrides: Partial<Movement> = {}): Session {
  return {
    name: 'Upper',
    id: date,
    date,
    exercises: [
      {
        ...bench,
        sets: reps.map((n, i) => ({ id: date + '-' + i, weight, reps: n })),
        ...overrides,
      },
    ],
  }
}

test('one rep short keeps the same load and target, using only comparable working sets', () => {
  const log = blank()
  const last = workout('2026-01-08', 185, [8, 8, 7], { name: 'BENCH PRESS', load: undefined })
  last.exercises[0].sets.unshift({ id: 'warmup', type: 'warmup', weight: 45, reps: 12 })
  log.workouts = [
    workout('2026-01-10', 75, [10, 10, 10], { load: 'each' }),
    last,
    { ...workout('2026-01-12', 205, [3]), active: true },
    workout('2026-01-01', 180, [8, 8, 8]),
    workout('2026-01-11', 135, [8], { name: 'Incline bench press' }),
  ]
  const before = structuredClone(log)
  const { next, reason } = progress(log, bench)
  assert.equal(next.weight, 185)
  assert.equal(next.reps, 8)
  assert.equal(next.target, 3)
  assert.deepEqual(next.sets, [])
  assert.ok(reason.trim())
  assert.deepEqual(log, before)
})

test('a missing history or warm-ups alone cannot establish a starting load', () => {
  const log = blank()
  assert.equal(progress(log, bench).next.weight, undefined)
  log.workouts.push(
    workout('2026-01-06', 45, [], {
      sets: [{ id: 'wu', weight: 45, reps: 12, type: 'warmup' }],
    }),
  )
  assert.equal(progress(log, bench).next.weight, undefined)
})

test('only two successful sessions with recorded, manageable effort suggest a single load step', () => {
  const log = blank()
  log.workouts.push(workout('2026-01-01', 185, [8, 8, 8]), workout('2026-01-08', 185, [8, 8, 8]))
  assert.equal(progress(log, bench).next.weight, 185)
  for (const w of log.workouts) {
    for (const set of w.exercises[0].sets) set.effort = 8
  }
  const { next } = progress(log, bench)
  assert.equal(next.weight, 190)
  assert.equal(next.reps, 6)
  assert.equal(progress(log, { ...bench, step: 50 }).next.weight, 185)
  log.workouts[1].exercises[0].sets[2].effort = 10
  assert.equal(progress(log, bench).next.weight, 185)
})

test('history in pounds is converted when the requested movement is in kilograms', () => {
  const log = blank()
  log.workouts.push(workout('2026-01-08', 185, [8, 8, 7]))
  const { next } = progress(log, { ...bench, unit: 'kg', step: 2.5 })
  assert.equal(next.unit, 'kg')
  assert.ok(next.weight && Math.abs(next.weight - 83.9146) < 0.01)
  assert.equal(log.workouts[0].exercises[0].sets[0].weight, 185)
})

test('a mixed-load session picks the lighter bar or the greater level of assistance', () => {
  const log = blank()
  const w = workout('2026-01-08', 185, [8, 8, 7])
  log.workouts.push(w)
  w.exercises[0].sets[0].weight = 175
  assert.equal(progress(log, bench).next.weight, 175)
  const assisted: Movement = { ...bench, name: 'Assisted pull-up', load: 'assisted' }
  w.exercises[0] = { ...assisted, sets: w.exercises[0].sets }
  assert.equal(progress(log, assisted).next.weight, 185)
})

test('private diary entries do not influence target weights, reps or progression explanations', () => {
  const log = blank()
  log.workouts.push(workout('2026-01-08', 185, [8, 8, 7]))
  const before = progress(log, bench)
  log.entries.push(
    { id: 'c', date: '2026-01-01', kind: 'cycle', name: 'Example phase' },
    { id: 's', date: '2026-01-08', kind: 'supplement', name: 'Example item', status: 'taken' },
    { id: 'l', date: '2026-01-08', kind: 'lab', name: 'Example marker', amount: 42, flag: 'H' },
  )
  assert.deepEqual(progress(log, bench), before)
})

test('bodyweight variants use their own rep history, without a load recommendation', () => {
  const log = blank()
  const wide: Movement = { ...bench, name: 'Wide-grip pull-up', load: 'bodyweight' }
  log.workouts = [
    workout('2026-01-04', 0, [8, 8, 8], { name: wide.name, load: wide.load }),
    workout('2026-01-05', 0, [3, 2, 1], { name: 'Narrow-grip pull-up', load: wide.load }),
    workout('2026-01-06', 25, [5, 5], { name: wide.name, load: 'assisted' }),
  ]
  const { next, reason } = progress(log, wide)
  assert.equal(next.reps, 8)
  assert.equal(next.weight, 0)
  assert.doesNotMatch(reason, /load|weight|lb|kg/)
})

const defaults = {
  goal: 'Strength',
  equipment: 'Full gym',
  days: 3,
  minutes: 45,
  block: 'Winter',
  exclude: [],
}

test('plans have distinct, editable days and no completed sets for each schedule, goal, and equipment', () => {
  const log = blank()
  log.settings.unit = 'kg'
  for (const goal of ['Strength', 'Muscle', 'Consistency']) {
    for (const equipment of ['Full gym', 'Dumbbells', 'Bodyweight']) {
      for (const days of [1, 2, 3, 4, 5, 6]) {
        const plans = buildPlan(log, { ...defaults, goal, equipment, days, minutes: days === 1 ? 20 : 90 })
        assert.equal(plans.length, days)
        assert.equal(new Set(plans.map((plan) => plan.id)).size, days)
        for (const plan of plans) {
          assert.ok(plan.name && plan.id && plan.exercises.length)
          assert.equal(plan.block, defaults.block)
          assert.ok(Number.isFinite(estimate(log, plan)) && estimate(log, plan) > 0)
          for (const m of plan.exercises) {
            assert.ok(m.name && m.target && m.target > 0 && m.reps && m.reps > 0)
            assert.equal(m.unit, 'kg')
            assert.deepEqual(m.sets, [])
            if (equipment === 'Bodyweight') assert.equal(m.load, 'bodyweight')
            if (equipment === 'Dumbbells') assert.doesNotMatch(m.name, /barbell|cable|machine/i)
          }
        }
      }
    }
  }
  assert.equal(log.routines.length, 0)
})

test('an excluded movement is absent throughout the whole block regardless of case', () => {
  const log = blank()
  const excluded = buildPlan(log, defaults)[0].exercises[0].name.toUpperCase()
  const plans = buildPlan(log, { ...defaults, exclude: [excluded] })
  for (const plan of plans) {
    assert.ok(plan.exercises.length)
    assert.ok(plan.exercises.every((m) => m.name.toUpperCase() !== excluded))
  }
})

test('skip squats applies to every variant and keeps replacements distinct for all equipment', () => {
  const log = blank()
  for (const [equipment, replacement] of [
    ['Full gym', 'Leg press'],
    ['Dumbbells', 'Dumbbell lunge'],
    ['Bodyweight', 'Reverse lunge'],
  ]) {
    for (const days of [1, 2, 3, 4, 5, 6]) {
      const prefs = { ...defaults, equipment, days, minutes: 90, skipSquats: true }
      const plans = buildPlan(log, prefs)
      assert.equal(plans[days <= 3 ? 0 : 1].exercises[0].name, replacement)
      for (const r of plans) {
        const names = r.exercises.map((m) => m.name)
        assert.equal(new Set(names).size, names.length)
        assert.ok(names.length > 0 && names.every((n) => !/squat/i.test(n)))
        if (equipment === 'Bodyweight') assert.ok(r.exercises.every((m) => m.load === 'bodyweight'))
      }
      const exclude = [replacement.toUpperCase(), 'Squat']
      const edited = buildPlan(log, { ...prefs, exclude })
      for (const r of edited) {
        assert.ok(r.exercises.every((m) => m.name !== replacement && !/squat/i.test(m.name)))
      }
    }
  }
})

test('saved skip preference survives YAML and uses history for the replacement alone', () => {
  const log = blank()
  log.settings.skipSquats = true
  log.workouts = [
    workout('2026-01-01', 225, [6, 6], { name: 'Leg press' }),
    workout('2026-01-02', 155, [6, 6], { name: 'Squat' }),
  ]
  const restored = parse(stringify(log))
  const [first] = buildPlan(restored, { ...defaults, minutes: 20 })
  assert.equal(first.exercises[0].name, 'Leg press')
  assert.equal(first.exercises[0].weight, 225)
  assert.equal(buildPlan(restored, { ...defaults, skipSquats: false })[0].exercises[0].name, 'Squat')
  assert.equal(buildPlan(blank(), defaults)[0].exercises[0].name, 'Squat')
})

test('a short session keeps the priority lift and leaves the saved routine untouched', () => {
  const log = blank()
  const full: Routine = {
    name: 'Upper',
    id: 'upper',
    exercises: ['Bench press', 'Barbell row', 'Shoulder press', 'Lat pulldown', 'Biceps curl'].map(
      (name) => ({ ...bench, name, sets: [] }),
    ),
  }
  full.exercises[0].group = full.exercises[1].group = 'A'
  const saved = structuredClone(full)
  const short = shortVersion(log, full, 15)
  assert.equal(short.exercises[0].name, 'Bench press')
  assert.equal(short.exercises[0].group, undefined)
  assert.equal(short.exercises.length, 1)
  assert.ok(estimate(log, short) < estimate(log, full))
  assert.deepEqual(full, saved)
})

test('a twenty minute session fits two main lifts without a countdown after the last set', () => {
  const log = blank()
  const [r] = buildPlan(log, { ...defaults, minutes: 20 })
  assert.equal(r.exercises.length, 2)
  assert.ok(estimate(log, r) <= 20)
})

test('estimated duration adapts to slower completed sessions, ignoring an in-progress one', () => {
  const log = blank()
  const routine = { id: 'A', name: 'Bench', exercises: [bench] }
  const initial = estimate(log, routine)
  const session = workout('2026-01-01', 185, [8, 8, 7])
  session.seconds = 22 * 60
  session.active = true
  log.workouts.push(session)
  assert.equal(estimate(log, routine), initial)
  session.active = false
  assert.ok(estimate(log, routine) > initial)
})

test('reps in reserve guide the next target, but hard effort overrides any increase', () => {
  const log = blank()
  log.workouts = [workout('2026-01-05', 185, [8, 8, 8]), workout('2026-01-03', 185, [8, 8, 8])]
  for (const w of log.workouts) for (const s of w.exercises[0].sets) s.rir = 2
  log.settings = { ...log.settings, experience: 'Intermediate', focus: 'Arms', exclude: ['Lunge'] }
  const restored = parse(stringify(log))
  assert.equal(progress(restored, bench).next.weight, 190)
  const last = restored.workouts[0].exercises[0].sets[2]
  last.rir = 0
  assert.equal(progress(restored, bench).next.weight, 185)
  last.rir = 2
  last.effort = 9
  assert.equal(progress(restored, bench).next.weight, 185)
  last.rir = -1
  assert.throws(() => stringify(restored), /rir/)
})
test('personal bests require a previous matching working set, not warmups or first attempts', async () => {
  const { recordHint } = await import('../src/lastSet')
  const log = blank()
  const m = workout('2026-01-02', 185, [8, 8]).exercises[0]
  assert.equal(recordHint(log, m, m.sets[0]), undefined)
  log.workouts.push(workout('2026-01-01', 180, [8]))
  assert.match(recordHint(log, m, m.sets[0])!, /8-rep best/)
  assert.equal(recordHint(log, m, m.sets[1]), undefined)
  m.sets[0].type = 'warmup'
  assert.equal(recordHint(log, m, m.sets[0]), undefined)
  assert.match(recordHint(log, m, m.sets[1])!, /best/)
  m.sets[1].reps = 5
  assert.equal(recordHint(log, m, m.sets[1]), undefined)
})

test('settings apply to an open plan without discarding unrelated edits', () => {
  const prefs = {
    goal: 'Strength',
    days: 3,
    minutes: 45,
    equipment: 'Full gym',
    gymId: 'home',
    block: 'Block 1',
    exclude: ['Dip', 'Pull-up'],
  }
  const draft = { ...prefs, goal: 'Muscle', block: 'My week', exclude: ['Dip', 'Deadlift'] }
  assert.equal(refreshPlanDefaults(draft, prefs, structuredClone(prefs)), draft)
  const updated = refreshPlanDefaults(draft, prefs, {
    ...prefs,
    gymId: undefined,
    equipment: 'Bodyweight',
    days: 4,
    skipSquats: true,
    exclude: ['Pull-up', 'Barbell row'],
  })
  assert.deepEqual(updated, {
    ...draft,
    gymId: undefined,
    equipment: 'Bodyweight',
    days: 4,
    skipSquats: true,
    exclude: ['Deadlift', 'Barbell row'],
  })
  const plan = buildPlan(blank(), updated)
  assert.equal(plan.length, 4)
  assert.ok(plan.every((d) => !d.exercises.some((m) => /squat|barbell/i.test(m.name))))
})
