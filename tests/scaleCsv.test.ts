import assert from 'node:assert/strict'
import { test } from 'node:test'
import { latestBody, weightIn } from '../src/body'
import { blank } from '../src/model'
import { isScaleCsv, parseScaleCsv } from '../src/scaleCsv'
import { merge, parse, stringify } from '../src/yaml'

const sample = 'Date,Time,Weight (lbs),BMI\n2026-03-11,07:15,181.5,24.5'
const tab = 'Timestamp\tBody weight\tUnit\n2026-03-12 07:20:00\t82.2\tkg'

test('scale CSV and TSV become ordinary body entries with the source date and local time', () => {
  for (const text of [sample, tab]) assert.ok(isScaleCsv(text))
  const { entries, skipped, issues } = parseScaleCsv(sample)
  assert.equal(skipped, 0)
  assert.deepEqual(issues, [])
  const [entry] = entries
  assert.match(entry.id, /^scale-/)
  assert.deepEqual(entry, {
    id: entry.id,
    kind: 'body',
    name: 'Body weight',
    source: 'Scale CSV',
    date: '2026-03-11',
    time: new Date(2026, 2, 11, 7, 15).toISOString(),
    amount: 181.5,
    unit: 'lb',
  })
  assert.equal(weightIn(entry, 'kg'), 181.5 * 0.45359237)
  const [next] = parseScaleCsv(tab).entries
  assert.equal(weightIn(next, 'kg'), 82.2)
  assert.equal(next.time, new Date(2026, 2, 12, 7, 20).toISOString())
  assert.deepEqual(latestBody([next, entry], '2026-03-12').weight, next)
})

test('scale import reads real mass units and ignores metadata, body fat and lean weight', () => {
  const raw =
    '\uFEFFTime,Fat-free Body Weight(lb),Weight(lb),Body Mass Index,Note\r\n' +
    '2024-02-29T22:15:00-0700,123.4,170.3,23,"private, ""metadata""\r\ntext"\r\n'
  assert.ok(isScaleCsv(raw))
  const { entries } = parseScaleCsv(raw)
  assert.equal(entries[0].date, '2024-02-29')
  assert.equal(entries[0].time, '2024-03-01T05:15:00.000Z')
  assert.equal(weightIn(entries[0], 'lb'), 170.3)
  assert.doesNotMatch(JSON.stringify(entries), /123\.4|private|metadata/)
  const alternate =
    'sep=;\nMeasurement Date;Body weight measurement;Weight Unit\n' +
    '4/15/2025;80000 grams;g\n4/16/2025;11.5st;stones\n4/17/2025;82.1;kilograms\n4/18/2025;180.4 lbs.;'
  assert.ok(isScaleCsv(alternate))
  const { entries: converted } = parseScaleCsv(alternate)
  assert.equal(converted.length, 4)
  assert.deepEqual(
    converted.map((r) => r.unit),
    ['g', 'st', 'kg', 'lb'],
  )
  assert.equal(weightIn(converted[0], 'kg'), 80)
  assert.equal(weightIn(converted[1], 'lb'), 161)
  assert.equal(converted[0].time, undefined)
})

test('weight headers, unit columns and inline units must all agree', () => {
  for (const title of [
    'Weight(kg)',
    'Weight [kg]',
    'body_weight_kg',
    'Body Mass (kg)',
    'Weight (kilograms)',
  ]) {
    const raw = 'Date,' + title + ',Units\n2024-03-01,82.2 kg,kgs\n2024-03-02,175,lb\n2024-03-03,172 lbs,kg'
    assert.ok(isScaleCsv(raw))
    const { entries, skipped, issues } = parseScaleCsv(raw)
    assert.equal(entries.length, 1)
    assert.equal(entries[0].amount, 82.2)
    assert.equal(entries[0].unit, 'kg')
    assert.equal(skipped, 2)
    assert.ok(issues.every((issue) => issue.includes('conflicting weight units')))
  }
  const one = parseScaleCsv('Date,Weight\n2024-07-01,67.7kg\n2024-07-02,120 pounds')
  assert.deepEqual(
    one.entries.map((r) => r.unit),
    ['kg', 'lb'],
  )
})

test('a device-local clock keeps its identity, while future dates and excessive mass stay out', () => {
  const { entries, skipped, issues } = parseScaleCsv(
    'Date & Time,Body Weight\n2025/03/01 6:30 AM,kg 71.55\n9999-01-01,71 kg\n2025-03-02,100001 kg',
  )
  assert.equal(entries.length, 1)
  assert.equal(entries[0].id, 'scale-2025-03-01T06:30:00.000')
  assert.equal(entries[0].amount, 71.55)
  assert.equal(skipped, 2)
  assert.match(issues[0], /future/)
  assert.match(issues[1], /range/)
})

test('same instant repeats collapse, different times survive, ambiguous rows are excluded', () => {
  const header = 'Date,Weight(kg)\n'
  const a = '2026-03-04 09:30:00 +0000,70.5\n'
  const b = '2026-03-04T09:30Z,70.50 kg\n'
  const c = '2026-03-04 19:30:00 +0000,70.5\n'
  const d = '2026-03-05,70.3\n'
  const same = parseScaleCsv(header + a + b + c + d + d)
  assert.equal(same.entries.length, 3)
  assert.equal(same.skipped, 2)
  assert.equal(new Set(same.entries.map((r) => r.id)).size, 3)
  assert.match(same.issues[0], /Row 3 repeats row 2/)
  const mixed = parseScaleCsv(
    header + a + b + b.replace('70.50', '72') + c + d + d.replace('70.3', '70.4') + d,
  )
  assert.equal(mixed.skipped, 6)
  assert.deepEqual(mixed.entries, [same.entries[1]])
  assert.match(mixed.issues.join(' '), /conflict/)
})

test('scale correction keeps the measurement identity across formats, row order and YAML', () => {
  const log = { ...blank(), entries: parseScaleCsv(sample).entries }
  const saved = parse(stringify(log))
  assert.deepEqual(saved, log)
  const repeated = parseScaleCsv('Weight\tDate Time\n181.50 lb\t3/11/2026 7:15 AM')
  assert.equal(merge(saved, { ...blank(), entries: repeated.entries }).duplicates, 1)
  const changed = parseScaleCsv('Date,Body Weight [lb]\n2026-03-05,181\n2026-03-11 07:15:00,181.8')
  assert.equal(changed.entries[1].id, saved.entries[0].id)
  const updated = { ...blank(), entries: changed.entries }
  const kept = merge(saved, updated)
  assert.equal(kept.added, 1)
  assert.equal(kept.conflicts, 1)
  assert.equal(kept.log.entries[0].amount, 181.5)
  assert.equal(merge(saved, updated, 'incoming').log.entries[0].amount, 181.8)
})

test('invalid scale rows are skipped with bounded private diagnostics and never guess units', () => {
  const bad = [
    '2024-02-29,82',
    '2025-02-29,81 kg',
    '2025-02-28 24:10,81 kg',
    '2025-02-28,0 kg',
    '2025-02-28,-1 lb',
    '2025-02-28,1 oz',
    '2025-02-28,12 st 4 lb',
    '2025-02-28,Private information',
    '2025-02-28,NaN',
    '2025-02-28,1e999 kg',
    '2025-02-28,90 kg,extra',
    '2025-02-28,"85,1 kg"',
    '2025-02-28,',
    '2025-02-28,3.2%',
    '2025-02-28,9007199254740992 kg',
  ]
  const { skipped, issues, entries } = parseScaleCsv('Date,Weight\n' + bad.join('\n'))
  assert.deepEqual(entries, [])
  assert.equal(skipped, bad.length)
  assert.equal(issues.length, 10)
  assert.match(issues[0], /Row 2.*missing weight unit/)
  assert.doesNotMatch(issues.join(' '), /Private information|81 kg/)
})

test('scale detection leaves workout, lab and YAML imports alone and rejects malformed headers', () => {
  for (const raw of [
    '',
    'glog: 1\nentries: []',
    'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier',
    'exercise_name,weight_kg,date,Reps,duration_seconds,distance_meters',
    'Date,Name,Result,Unit',
    'Date,Body Mass Index,Body Fat (%),Fat-free Body Weight(kg)',
    'Weight (lbs),Unit',
    'Date,Weight (oz)',
    'Date,Weight(kg),Weight(lb)',
    'Date,Date,Weight',
    'Date,Weight,Units,Weight Unit',
  ]) {
    assert.equal(isScaleCsv(raw), false)
    assert.throws(() => parseScaleCsv(raw))
  }
  assert.throws(() => parseScaleCsv('Date,Weight (kg)\n'), /No rows/)
  assert.throws(() => parseScaleCsv('Date,Weight (kg)\n"2024-03-12,81'), /quote/)
})
