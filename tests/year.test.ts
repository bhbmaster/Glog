import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sample } from '../src/demo'
import { publicWorkouts } from '../src/sample'
import { parse, stringify } from '../src/yaml'
import { detailLevel, loggedSeconds, shift, threeYearStart, yearStats, workingSets } from '../src/stats'
import type { Session } from '../src/model'

test('one fictional year is portable YAML, with comparable bench records and two kinds of quick reports', () => {
  const today = '2026-12-16'
  const log = sample(today)
  const text = stringify(log)
  let backup = false
  const parsed = parse(text, (complete) => (backup = complete))
  assert.ok(backup)
  assert.ok(stringify(parsed) === text)
  const data = yearStats(parsed.workouts, 'lb')!
  assert.equal(data.list.length, 181)
  assert.equal(new Set(data.list.map((s) => s.id)).size, 181)
  assert.equal(data.days, 181)
  assert.equal(data.first, shift(today, -365))
  assert.equal(data.end, shift(today, -1))
  assert.deepEqual(data.levels, { sets: 148, exercises: 21, visit: 12, activity: 0 })
  assert.deepEqual(data.list.slice(-3).map(detailLevel), ['visit', 'exercises', 'sets'])
  assert.equal(data.timed, 148)
  assert.ok(data.volume > 2_000_000 && data.sets > 2_000)
  for (const name of ['Bench press', 'Dumbbell curl']) {
    const row = data.movements.find((m) => m.name === name)!
    assert.equal(row.count, 53)
    assert.equal(row.namesOnly, 1)
  }
  const bench = data.list[0].exercises[0]
  const measured = data.list.map((s) => workingSets(s, 'lb', bench)).filter((rows) => rows.length)
  assert.equal(measured.length, 52)
  assert.equal(measured[0][0].weight, 155)
  assert.equal(measured.at(-1)![0].weight, 195)
  for (const s of data.list.filter((w) => detailLevel(w) !== 'sets')) {
    assert.equal(loggedSeconds(s), undefined)
    assert.ok(
      s.exercises.every((m) => !m.sets.length && m.weight == null && m.reps == null && m.target == null),
    )
  }
})

test('date changes, leap years and adding a visit today preserve the demonstration lifting totals', () => {
  const reference = yearStats(sample('2026-12-16').workouts, 'lb')!
  for (const today of ['2024-02-29', '2024-03-01', '2026-12-17', '2027-01-01']) {
    const sessions = sample(today).workouts
    sessions.push({ id: 'quick', date: today, name: 'Gym visit', exercises: [] })
    const data = yearStats(sessions, 'lb')!
    assert.equal(data.days, 182)
    assert.equal(data.levels.visit, 13)
    assert.equal(data.volume, reference.volume)
    assert.equal(data.seconds, reference.seconds)
    assert.equal(data.reps, reference.reps)
    assert.equal(data.sets, reference.sets)
    assert.equal(
      [...data.months.values()].reduce((a, v) => a + v.sets + v.exercises + v.visit, 0),
      182,
    )
  }
})

test('a date is enough for attendance and duplicate names count once per workout', () => {
  const log = parse(`glog: 1
workouts:
  - date: 2026-01-01
  - date: 2026-01-01
    exercises: [Bench press, Dumbbell curl, bench press]
  - date: 2026-01-04
    start: "14:00"
    end: "14:42"
    pausedSeconds: 120
`)
  const data = yearStats(log.workouts, 'lb')!
  assert.equal(data.days, 2)
  assert.equal(data.list.length, 3)
  assert.deepEqual(data.levels, { sets: 0, exercises: 1, visit: 2, activity: 0 })
  assert.equal(data.movements.length, 2)
  assert.ok(data.movements.every((m) => m.count === 1 && m.namesOnly === 1))
  assert.equal(data.hasWeightedSet, false)
  assert.equal(data.timed, 1)
  assert.equal(data.seconds, 2400)
  assert.equal(data.reps, 0)
  assert.equal(data.sets, 0)
})

test('mixed partial reports distinguish exercises performed from empty planned slots even after sharing', () => {
  const log = parse(`glog: 1
workouts:
  - date: 2026-01-12
    exercises:
      - Dumbbell curl
      - Bench press
      - {name: Bench press, unit: lb, sets: [{reps: 8, weight: 135}]}
      - {name: Squat, unit: lb, target: 3, reps: 8, sets: []}
`)
  for (const sessions of [log.workouts, parse(JSON.stringify(publicWorkouts(log))).workouts]) {
    const data = yearStats(sessions, 'lb')!
    assert.deepEqual(
      data.movements.map((m) => [m.name, m.namesOnly]),
      [
        ['Bench press', 0],
        ['Dumbbell curl', 1],
      ],
    )
    assert.equal(data.volume, 1080)
    assert.equal(data.sets, 1)
    assert.equal(data.timed, 0)
  }
})

test('only finished workouts within 365 calendar days enter the year view', () => {
  const session = (date: string): Session => ({ id: date, date, name: 'Workout', exercises: [] })
  const active = { ...session('2027-01-01'), active: true }
  assert.equal(yearStats([active], 'lb'), undefined)
  const data = yearStats([active, session('2026-12-31'), session('2025-12-31'), session('2026-01-01')], 'lb')!
  assert.equal(data.first, '2026-01-01')
  assert.equal(data.end, '2026-12-31')
  assert.equal(data.levels.visit, 2)
  assert.equal(data.months.size, 12)
})

test('a rolling three-year report keeps leap days, empty quarters and partial boundary quarters', () => {
  const visit = (date: string): Session => ({ id: date, date, name: 'Gym visit', exercises: [] })
  const list = ['2023-12-15', '2023-12-16', '2024-02-29', '2024-03-31', '2024-04-01', '2026-12-15'].map(visit)
  list.push({ ...visit('2027-04-01'), active: true })
  const report = yearStats(list, 'lb', 3)!
  assert.equal(report.first, '2023-12-16')
  assert.equal(report.end, '2026-12-15')
  assert.equal(report.days, 5)
  assert.equal(report.months.size, 37)
  assert.equal(report.quarters.size, 13)
  assert.equal(report.quarters.get('2023-Q4')?.visit, 1)
  assert.equal(report.quarters.get('2024-Q1')?.visit, 2)
  assert.equal(report.quarters.get('2024-Q2')?.visit, 1)
  assert.equal(report.quarters.get('2025-Q2')?.visit, 0)
  assert.equal(report.quarters.get('2026-Q4')?.visit, 1)
  assert.equal(yearStats(list, 'lb')!.days, 1)
})

test('a three-year window clips Feb 29 correctly on either boundary', () => {
  assert.equal(threeYearStart('2024-02-29'), '2021-03-01')
  assert.equal(threeYearStart('2027-02-28'), '2024-02-29')
  assert.equal(threeYearStart('2027-03-01'), '2024-03-02')
  assert.equal(threeYearStart('2026-12-31'), '2024-01-01')
})
