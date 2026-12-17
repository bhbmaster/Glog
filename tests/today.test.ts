import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areas, catalog, names } from '../src/exercises'
import { blank, day, type Log, type Movement, type Session } from '../src/model'
import { equipmentTypes, estimate, goals } from '../src/planner'
import { shift } from '../src/stats'
import {
  experienceLevels,
  focuses,
  replacementOptions,
  suggestToday,
  todayDefaults,
  todayReason,
  type TodayPrefs,
} from '../src/todayPlan'
import { parse, stringify } from '../src/yaml'

const anchor = '2026-01-04'
function session(age: number, ...exercises: Movement[]): Session {
  return { date: shift(anchor, -age), id: 'session-' + age, name: 'Gym', exercises }
}
function movement(name: string, changes: Partial<Movement> = {}): Movement {
  return { name, unit: 'lb', sets: [], ...changes }
}
const bench = (effort?: number) =>
  movement('Bench press', {
    sets: [1, 2, 3].map((n) => ({
      id: 'bench-' + n,
      weight: 120,
      reps: 8,
      effort,
    })),
  })
const suggest = (log: Log, edit: Partial<TodayPrefs> = {}) =>
  suggestToday(log, { ...todayDefaults(log), ...edit }, anchor)
const primary = (m: Movement) => catalog.find((e) => e.name === m.name)!.area

test('all on-demand combinations have distinct allowed exercises, no fabricated weights, and fit the time limit', () => {
  const log = blank()
  for (const equipment of equipmentTypes)
    for (const focus of focuses)
      for (const experience of experienceLevels)
        for (const goal of goals)
          for (const minutes of [15, 30, 45, 60, 90]) {
            const plan = suggest(log, { equipment, focus, minutes, experience, goal, skipSquats: true })
            const lifts = plan.routine.exercises
            assert.ok(lifts.length > 0, [focus, equipment, experience, goal, minutes].join(' '))
            assert.equal(new Set(lifts.map((m) => m.name)).size, lifts.length)
            assert.equal(plan.reasons.length, lifts.length)
            assert.ok(plan.minutes <= minutes)
            assert.equal(plan.minutes, estimate(log, plan.routine))
            for (const m of lifts) {
              assert.ok(
                m.target &&
                  m.target > 0 &&
                  m.target <=
                    (experience === 'Beginner' || goal === 'Consistency'
                      ? 2
                      : experience === 'Intermediate'
                        ? 3
                        : 4),
              )
              assert.ok(m.reps && m.reps > 0)
              assert.equal(m.weight, undefined)
              assert.deepEqual(m.sets, [])
              assert.doesNotMatch(m.name, /squat/i)
              if (equipment === 'Bodyweight') assert.equal(m.load, 'bodyweight')
              if (equipment !== 'Full gym')
                assert.doesNotMatch(
                  m.name,
                  /machine|barbell|cable|bench|hanging|pull-up|dip|wheel|decline/i,
                )
              if (focus === 'Lower') assert.equal(primary(m), 'Legs')
              if (focus === 'Arms') assert.equal(primary(m), 'Arms')
              if (focus === 'Core') assert.equal(primary(m), 'Abs')
            }
          }
  assert.deepEqual(log, blank())
})

test('saved preferences and exclusions survive a transfer and stay independent of temporary choices', () => {
  const log = blank()
  Object.assign(log.settings, {
    goal: 'Muscle',
    experience: 'Advanced',
    focus: 'Lower',
    equipment: 'Dumbbells',
    minutes: 35,
    skipSquats: true,
    exclude: ['  DUMBBELL CALF RAISE ', 'Reverse lunge'],
  })
  const restored = parse(stringify(log))
  const prefs = todayDefaults(restored)
  assert.equal(prefs.experience, 'Advanced')
  assert.equal(prefs.minutes, 35)
  assert.deepEqual(prefs.exclude, log.settings.exclude)
  const plan = suggest(restored)
  assert.deepEqual(plan, suggest(log))
  assert.ok(
    plan.routine.exercises.every(
      (m) =>
        primary(m) === 'Legs' && m.reps === 10 && !/squat|dumbbell calf raise|^reverse lunge/i.test(m.name),
    ),
  )
  prefs.exclude.push(...names)
  assert.equal(suggest(restored, prefs).routine.exercises.length, 0)
  assert.deepEqual(restored, log)
})

test('area history respects calendar dates, name-only visits, count-only sets, and skipped work', () => {
  const log = blank()
  log.workouts = [
    session(
      0,
      movement('Leg press', { unmeasured: 3 }),
      movement('Shoulder press', { target: 2 }),
      movement('Crunch', { sets: [{ id: 'a', type: 'warmup', reps: 5, weight: 0 }] }),
    ),
    session(1, movement('Bench press')),
    session(6, movement('Dumbbell curl', { unmeasured: 2 })),
    session(7, movement('Dumbbell curl', { unmeasured: 4 }), movement('Barbell row', { unmeasured: 3 })),
    session(-1, movement('Shoulder press', { unmeasured: 5 })),
    { ...session(2, bench()), active: true },
  ]
  const { recent, routine } = suggest(log)
  assert.deepEqual(
    recent.map((r) => r.area),
    areas,
  )
  const activity = Object.fromEntries(recent.map(({ area, sets, daysAgo }) => [area, [sets, daysAgo]]))
  assert.deepEqual(activity, {
    Legs: [3, 0],
    Chest: [0, 1],
    Arms: [2, 6],
    Back: [0, 7],
    Abs: [0, undefined],
    Shoulders: [0, undefined],
  })
  assert.ok(routine.exercises.every((m) => !['Chest', 'Legs'].includes(primary(m))))
  assert.equal(suggest(log, { focus: 'Push' }).routine.exercises[0].weight, undefined)
})

test('fresh area choices break ties with working-set counts and leave diary and totals alone', () => {
  const log = blank()
  log.workouts = [
    session(
      3,
      ...['Dumbbell curl', 'Shoulder press', 'Leg press', 'Barbell row', 'Crunch', 'Bench press'].map(
        (name, i) => movement(name, { unmeasured: 6 - i }),
      ),
    ),
  ]
  const a = suggest(log)
  assert.equal(primary(a.routine.exercises[0]), 'Chest')
  log.entries = [{ id: 'daily', kind: 'note', date: anchor, name: 'private' }]
  log.reports = [{ id: 'report', source: 'Sample', year: 2026, workouts: 500, volume: 1000000, unit: 'lb' }]
  assert.deepEqual(suggest(log), a)
})

test('targets adapt only to matching measured work with the same load convention', () => {
  const log = blank()
  log.workouts = [session(4, bench()), session(10, bench())]
  const first = () => suggest(log, { focus: 'Push' }).routine.exercises[0]
  assert.equal(first().name, 'Bench press')
  assert.equal(first().weight, 120)
  log.workouts = [session(4, bench(8)), session(10, bench(8))]
  assert.equal(first().weight, 125)
  log.workouts.unshift(session(1, bench(10)))
  assert.equal(first().weight, 120)
  log.workouts.push(session(0, { ...bench(8), name: 'Dumbbell bench press', load: 'each' }))
  assert.equal(first().name, 'Dumbbell bench press')
  log.settings.unit = 'kg'
  assert.ok(Math.abs(first().weight! - 54.431) < 0.01)
  log.workouts = [session(1, movement('Bench press', { unmeasured: 4 }))]
  assert.equal(first().weight, undefined)
})

test('a slow pace and long rests reduce the set budget while keeping a short workout possible', () => {
  const log = blank()
  const size = () => suggest(log, { minutes: 15 }).routine.exercises.reduce((sum, m) => sum + m.target!, 0)
  const basic = size()
  log.workouts = [{ ...session(5, bench()), seconds: 24 * 60 }]
  assert.ok(size() > 0 && size() < basic)
  log.settings.rest = 3600
  assert.equal(size(), 1)
  assert.ok(suggest(log, { minutes: 15 }).minutes <= 15)
})

test('replacement targets use the alternative’s own history, area and load with no completed work', () => {
  const log = blank()
  const current = movement('Barbell curl', { target: 3, group: 'A', weight: 60 })
  const prefs = { ...todayDefaults(log), equipment: 'Dumbbells', exclude: ['HAMMER CURL'] }
  log.workouts = [
    { ...session(1, { ...bench(), load: 'each', name: 'Dumbbell curl' }), date: shift(day(), -2) },
  ]
  const options = replacementOptions(log, current, prefs, ['Overhead dumbbell triceps extension'])
  assert.equal(options[0].name, 'Dumbbell curl')
  assert.equal(options[0].weight, 120)
  assert.equal(options[0].load, 'each')
  assert.match(todayReason(log, options[0], prefs), /120/)
  for (const m of options) {
    assert.equal(primary(m), 'Arms')
    assert.equal(m.target, 3)
    assert.deepEqual(m.sets, [])
    assert.equal(m.group, 'A')
    assert.doesNotMatch(
      m.name,
      /hammer curl|barbell curl|overhead dumbbell triceps extension|bench|cable|machine/i,
    )
    if (m.name !== 'Dumbbell curl') assert.equal(m.weight, undefined)
  }
  const legs = replacementOptions(log, movement('Leg press'), { ...prefs, skipSquats: true }, [])
  assert.ok(legs.length > 0 && legs.every((m) => !/squat/i.test(m.name)))
  assert.deepEqual(replacementOptions(log, movement('Private movement'), prefs, []), [])
})
