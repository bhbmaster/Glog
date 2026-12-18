import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { detailLevel, sessionSummary, shift, yearStats } from '../src/stats'
import { threeYearDemo } from '../src/threeYearDemo'
import { MAX_BYTES, parseBackup, stringify } from '../src/yaml'

const end = '2026-12-15'
const demo = threeYearDemo(end)

test('the three-year GitHub sample matches a fresh demo and opens as a complete key-free backup', () => {
  const fixture = readFileSync(new URL('./fixtures/glog-demo-three-years.yaml', import.meta.url), 'utf8')
  assert.ok(Buffer.byteLength(fixture) <= MAX_BYTES)
  assert.ok(!/openRouterApiKey|sk-or-/i.test(fixture))
  assert.ok(stringify(demo) === fixture, 'Regenerate the fixture after updating the sample')
  const { full, incoming, apiKey } = parseBackup(fixture)
  assert.ok(full)
  assert.equal(apiKey, undefined)
  assert.ok(stringify(incoming) === fixture, 'Round-trip changed the sample')
  const ids = [...incoming.workouts, ...incoming.entries, ...incoming.routines].map((row) => row.id)
  assert.equal(new Set(ids).size, ids.length)
})

test('editing a demo leaves the next visit with fresh sample data', () => {
  const other = threeYearDemo(end)
  other.workouts[0].exercises[0].sets[0].weight = 999
  other.entries[0].name = 'Temporary change'
  other.settings.unit = 'kg'
  assert.notEqual(demo.workouts[0].exercises[0].sets[0].weight, 999)
  assert.notEqual(demo.entries[0].name, other.entries[0].name)
  assert.notEqual(demo.settings.unit, other.settings.unit)
})

test('each year has chartable training, rest days, abbreviated visits and daily measurements', () => {
  const peaks: number[] = []
  for (const year of [2023, 2024, 2025]) {
    const within = ({ date }: { date: string }) => date >= `${year}-12-15` && date < `${year + 1}-12-15`
    const workouts = demo.workouts.filter(within)
    const summary = yearStats(workouts, 'lb')!
    assert.ok(summary.days > 100 && summary.days < 310)
    assert.ok(summary.unmeasured > 0 && summary.timed > 0)
    assert.ok(summary.sets > 500 && summary.volume > 0 && summary.reps > summary.sets)
    assert.ok(
      summary.levels.visit && summary.levels.exercises && summary.levels.sets && summary.levels.activity,
    )
    assert.ok(workouts.some((w) => w.activity?.category === 'sport'))
    assert.ok(workouts.some((w) => w.activity?.category === 'cardio' && w.activity.distance && w.seconds))
    for (const session of workouts) {
      if (['visit', 'exercises'].includes(detailLevel(session)))
        assert.deepEqual(sessionSummary(session, 'lb'), { sets: 0, reps: 0, volume: 0 })
    }
    const exercises = workouts.flatMap((w) => w.exercises)
    for (const m of exercises.filter((m) => m.load === 'bodyweight'))
      assert.ok(
        m.sets.every((s) => s.weight === 0),
        m.name,
      )
    const bench = exercises
      .filter((m) => m.name === 'Incline bench press')
      .flatMap((m) => m.sets.filter((s) => s.type !== 'warmup').map((s) => s.weight))
    assert.ok(new Set(bench).size > 1)
    peaks.push(Math.max(...bench))
    const entries = demo.entries.filter(within)
    assert.ok(entries.some((e) => e.kind === 'meal' && e.calories && e.protein))
    assert.ok(entries.some((e) => e.kind === 'body' && e.name === 'Body weight' && e.amount))
  }
  assert.ok(peaks[2] > peaks[0], 'The incline press chart should show long-term progress.')
})

test('the rolling demo handles leap days and stops before today', () => {
  for (const [start, today] of [
    ['2023-12-15', end],
    ['2021-03-01', '2024-02-29'],
    ['2021-03-01', '2024-03-01'],
    ['2024-02-29', '2027-03-01'],
  ]) {
    const { workouts, entries } = today === end ? demo : threeYearDemo(today)
    const report = yearStats(workouts, 'lb', 3)!
    assert.equal(report.first, start)
    assert.equal(report.end, shift(today, -1))
    assert.equal(report.list.length, workouts.length)
    assert.ok(workouts.every((w) => !w.active))
    assert.ok(entries.every((e) => !e.endDate || e.endDate < today))
    for (const rows of [workouts, entries]) {
      const dates = rows.map((r) => r.date).sort()
      assert.equal(dates[0], start)
      assert.equal(dates.at(-1), shift(today, -1))
    }
  }
})
