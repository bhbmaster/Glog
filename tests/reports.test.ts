import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blank } from '../src/model'
import { merge, parse, stringify } from '../src/yaml'
import { reportMatches, resolveReports, type ReportAction } from '../src/reports'
import { partialYaml, readTransfer } from '../src/transfer'
import { reportExample, reportPrompt } from '../src/reportPrompt'
import { yearStats } from '../src/stats'
import { localReports } from '../src/recapStats'
import { findOverlaps, mergeWithOverlaps } from '../src/overlap'

const minimal = 'glog: 1\nreports: [{year: 2025, source: Fitbod, workouts: 12}]'
const prep = (local: string, incoming: string, choice: ReportAction) => {
  const a = parse(local),
    b = parse(incoming)
  const rows = reportMatches(a, b)
  const result = resolveReports(a, b, rows, new Map([[b.reports[0].id, choice]]))
  return { ...result, log: merge(result.current, result.incoming, 'incoming').log }
}
test('year reports are distinct from workout stats, including after full restore and scoped exports', () => {
  const incoming = readTransfer(reportExample)
  assert.ok(reportPrompt.includes(reportExample))
  assert.equal(incoming.full, false)
  assert.equal(yearStats(incoming.incoming.workouts, 'lb'), undefined)
  assert.deepEqual(localReports(incoming.incoming.workouts, 'lb'), [])
  const data = parse(
    'glog: 1\nworkouts: [{date: 2025-01-01}]\nentries: [{date: 2025-01-01,kind: note,name: private}]',
  )
  const after = merge(data, incoming.incoming).log
  assert.equal(after.workouts.length, 1)
  assert.equal(localReports(after.workouts, 'lb')[0].workouts, 1)
  assert.deepEqual(readTransfer(stringify(after)).incoming, after)
  assert.equal(readTransfer(stringify(after)).full, true)
  const reports = readTransfer(partialYaml(after, 'reports'))
  assert.equal(reports.full, false)
  assert.deepEqual(reports.incoming, incoming.incoming)
  assert.equal(parse(partialYaml(after, 'workouts')).reports.length, 0)
  assert.equal(merge(after, reports.incoming).duplicates, 1)
  assert.equal(parse('glog: 1\nentries: []').reports.length, 0)
})
test('revised reports match the year and source, fill missing fields and do not add totals', () => {
  const edit = reportExample.replace('"Fitbod"', '" fitBOD "')
  const { log, kept } = prep(minimal, edit, 'keep')
  assert.equal(kept, 1)
  assert.deepEqual(log, parse(minimal))
  const m = prep(minimal, edit, 'merge')
  assert.equal(m.changed, 1)
  assert.equal(m.log.reports.length, 1)
  assert.equal(m.log.reports[0].workouts, 12)
  assert.equal(m.log.reports[0].volume, 231400)
  assert.equal(prep(reportExample, minimal, 'merge').changed, 0)
  const replaced = prep(reportExample, minimal, 'replace')
  assert.equal(replaced.replaced, 1)
  assert.deepEqual(replaced.log, log)
  assert.equal(merge(log, parse(edit.replace('2025', '2024'))).log.reports.length, 2)
  const conflict = prep(reportExample, edit.replace('unit: lb', 'unit: kg'), 'merge')
  assert.equal(conflict.changed, 0)
  assert.equal(conflict.log.reports[0].unit, 'lb')
})
test('month and muscle details fill only missing measures, preserve zeros, avoid duplicates', () => {
  const old =
    'glog: 1\nreports: [{year: 2025, source: Fitbod, months: [{month: 1, workouts: 0}], muscles: [{name: Chest, score: 10}]}]'
  const { log } = prep(old, reportExample, 'merge')
  const r = log.reports[0]
  assert.equal(r.months?.length, 2)
  assert.equal(r.months?.[0].workouts, 0)
  assert.deepEqual(r.muscles, [{ name: 'Chest', score: 10, start: 53, volume: 46280, percent: 20 }])
  assert.deepEqual(parse(stringify(log)), log)
})
test('report deletion survives reimports and cannot block unrelated workouts', () => {
  const data = blank()
  const r = parse(minimal)
  data.deleted[r.reports[0].id] = '2025-12-25T00:00:00Z'
  r.workouts.push({ id: 'new', date: '2025-01-01', name: 'Gym', exercises: [] })
  const merged = mergeWithOverlaps(data, r, findOverlaps(data, r), new Map())
  assert.equal(merged.conflicts, 1)
  assert.equal(merged.log.reports.length, 0)
  assert.equal(merged.log.workouts.length, 1)
  assert.equal(merge(data, r, 'incoming').log.reports.length, 1)
})
test('copied English Flex cards tolerate repeats, missing months, rounded and exact figures', () => {
  const text = `2025 FITBOD FLEX
WORKOUTS 18 JAN 2 FEB 0 MAR 16 APR — TIME TRAINED 30 hr STREAK 4 wk CALORIES 8.1K kcal
Most improved exercises · 1 Rep Max
1
Seated Row
64lb 82 lb(+28%)
BEST REP 180 lb Barbell Row
MOST LOGGED EXERCISE Back Squat 24 sets MOST LOGGED EQUIPMENT Barbell 52 times
How muscle strength changed.
Chest 63 Glutes51 Back— MUSCLESTRENGTH MOST IMPROVED Glutes 34 → 51 (+17)
TOTAL VOLUME LIFTED : 122,333 LB
Best month: March, 104K lb
VOLUME BY MUSCLE GROUP
Chest 35% 42.8K lb
Back 15% 18.4K lb
WORKOUTS 18 HOURS 30 LIFTED 122K lb`
  const { incoming, full } = readTransfer(text + '\n' + text)
  assert.equal(full, false)
  assert.equal(incoming.reports.length, 1)
  assert.equal(incoming.workouts.length, 0)
  const r = incoming.reports[0]
  assert.equal(r.workouts, 18)
  assert.equal(r.calories, 8100)
  assert.equal(r.volume, 122333)
  assert.equal(r.bestRep?.name, 'Barbell Row')
  assert.equal(r.topEquipment?.uses, 52)
  assert.equal(r.streakWeeks, 4)
  assert.equal(r.hours, 30)
  assert.deepEqual(r.months, [
    { month: 1, workouts: 2 },
    { month: 2, workouts: 0 },
    { month: 3, workouts: 16, volume: 104000 },
  ])
  assert.deepEqual(r.gains, [{ name: 'Seated Row', from: 64, to: 82, percent: 28 }])
  assert.deepEqual(r.muscles?.[0], { name: 'Chest', score: 63, percent: 35, volume: 42800 })
  assert.deepEqual(r.muscles?.[1], { name: 'Glutes', score: 51, start: 34 })
  assert.throws(() => readTransfer(text + ' 2024 Fitbod Flex'))
  assert.throws(() => readTransfer(text.replace('64lb', '64kg')), /units/)
})
test('pasted, fenced and file YAML, CSV, report text and links have distinct handling', () => {
  const fence = String.fromCharCode(96).repeat(3)
  const file = readTransfer(minimal, 'year.yaml')
  assert.deepEqual(readTransfer(fence + 'yaml\n' + minimal + '\n' + fence).incoming, file.incoming)
  const csv = 'Date,Exercise,Reps,Weight(lb)\n2025-03-11,Row,5,80'
  assert.deepEqual(readTransfer(csv).incoming, readTransfer(csv, 'log.csv').incoming)
  assert.equal(readTransfer(csv).incoming.workouts.length, 1)
  assert.throws(() => readTransfer('https://app.fitbod.me/year/2025/example'), /link alone/)
  assert.throws(() => readTransfer('2025 FITBOD FLEX Guest Pass'))
  assert.equal(readTransfer('2025 FITBOD FLEX WORKOUTS 3').incoming.reports[0].workouts, 3)
  assert.equal(
    readTransfer('glog: 1\nworkouts: [{date: 2025-03-11, note: "2025 Fitbod Flex WORKOUTS 3"}]').incoming
      .workouts.length,
    1,
  )
})
test('invalid reports fail before preview and invalid units never enter workout statistics', () => {
  for (const row of [
    'workouts: -1',
    'volume: 5',
    'year: 2022',
    'months: [{month: 0}]',
    'months: [{month: 2, workouts: 1}, {month: 2, workouts: 1}]',
    'muscles: [{name: Back, percent: 120}]',
    'gains: [{name: Row}]',
    'private: true',
    'bestRep: {name: Lift, weight: 75}',
  ])
    assert.throws(() => parse(minimal.replace('workouts: 12', row)))
  assert.throws(() => parse('glog: 1\nreports: [{year: 2025, source: Fitbod}]'))
  assert.throws(
    () => parse(minimal.slice(0, -1) + ', {year: 2025, source: FITBOD, workouts: 30}]'),
    /one report/,
  )
})

test('the file path uses the same validation and results as the editor for real File instances', async () => {
  const { transferFile } = await import('../src/transfer')
  const { MAX_SEALED_BYTES } = await import('../src/protect')
  for (const [text, name] of [
    [reportExample, 'first.yaml'],
    ['Date,Exercise,Reps,Weight(kg)\n2025-03-01,Curl,8,25', 'test.csv'],
    ['2025 FITBOD FLEX WORKOUTS 4', 'summary.txt'],
  ]) {
    const file = new File([text], name)
    const review = readTransfer(await transferFile(file), file.name)
    assert.deepEqual(review.incoming, readTransfer(text).incoming)
    assert.equal(review.name, name)
  }
  await assert.rejects(
    transferFile(new File([new ArrayBuffer(MAX_SEALED_BYTES + 1)], 'large.yaml')),
    /12 MiB/,
  )
})
