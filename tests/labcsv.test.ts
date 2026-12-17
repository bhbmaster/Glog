import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLabCsv } from '../src/labcsv'
import { blank } from '../src/model'
import { merge, parse, stringify } from '../src/yaml'

test('reads UTF-8 BOM, CRLF, quoted names, escaped quotes and multiline lab notes', () => {
  const text =
    '\uFEFFCollected At,Biomarker,Result,Unit,Reference Range,Lab,Method,Flag,Note\r\n' +
    '2024-02-29T23:42:00-07:00,"Marker, A",<0.5,mg/dL,"0.1, 2.5",Lab A,Type A,L,"A ""repeat""\r\ntest"\r\n'
  const { entries, skipped, issues } = parseLabCsv(text)
  assert.equal(skipped, 0)
  assert.deepEqual(issues, [])
  assert.match(entries[0].id, /^lab-[0-9a-f]+$/)
  assert.deepEqual(entries, [
    {
      id: entries[0].id,
      kind: 'lab',
      source: 'Lab CSV',
      name: 'Marker, A',
      date: '2024-02-29',
      time: '2024-03-01T06:42:00.000Z',
      qualifier: '<',
      amount: 0.5,
      unit: 'mg/dL',
      range: '0.1, 2.5',
      lab: 'Lab A',
      method: 'Type A',
      flag: 'L',
      note: 'A "repeat" test',
    },
  ])
})

test('supports TSV, US dates, split range, inline units, flags, scientific notation and default lab', () => {
  const text =
    'Date Collected\tTest Name\tValue\tReference Low\tReference High\n' +
    '3/1/2025\tA\t≥ 4.5e1 mg/dL H\t2\t8\n3/1/2025\tB\t0%\t\t\n'
  const result = parseLabCsv(text, 'External')
  assert.equal(result.skipped, 0)
  const [a, b] = result.entries
  assert.equal(a.date, '2025-03-01')
  assert.equal(a.amount, 45)
  assert.equal(a.qualifier, '>=')
  assert.equal(a.unit, 'mg/dL')
  assert.equal(a.flag, 'H')
  assert.equal(a.lab, 'External')
  assert.equal(a.range, 'Low 2, High 8')
  assert.equal(b.amount, 0)
  assert.equal(b.unit, '%')
  assert.ok(!b.range && !b.qualifier)
})

test('explicit Excel delimiter and aliases map collected date rather than report date', () => {
  const { entries } = parseLabCsv(
    'sep=;\nDate;CollectionDate;Analyte;Numeric Value;Operator\n2026-04-03;4/2/2026 1:30 PM;B;0.02;<=\n',
  )
  assert.equal(entries[0].date, '2026-04-02')
  assert.equal(entries[0].time, new Date(2026, 3, 2, 13, 30).toISOString())
  assert.equal(entries[0].qualifier, '<=')
})

test('equivalent display and numeric columns retain qualifiers, units, flags and stable IDs', () => {
  const text =
    'Date,Test,Numeric Value,Result,Result Value,Qualifier,Operator\n' +
    '2025-04-02,A,5,<5 mg/dL L,5.0,,\n' +
    '2025-04-02,B,,≥2,,>=,≥\n' +
    '2025-04-02,C,0,,=0,,\n' +
    '2025-04-02,D,5,5,≤5,,'
  const { entries, skipped } = parseLabCsv(text)
  assert.equal(skipped, 0)
  const one = parseLabCsv('Date,Test,Result\n2025-04-02,A,<5 mg/dL L')
  assert.deepEqual(entries[0], one.entries[0])
  assert.equal(entries[0].qualifier, '<')
  assert.equal(entries[0].unit, 'mg/dL')
  assert.equal(entries[0].flag, 'L')
  assert.equal(entries[1].qualifier, '>=')
  assert.equal(entries[2].amount, 0)
  assert.equal(entries[2].qualifier, undefined)
  assert.equal(entries[3].qualifier, '<=')
})

test('conflicting populated result columns skip the affected row without exposing private values', () => {
  const text =
    'Date,Marker,Result,Numeric Value,Comparator,Operator\n' +
    [
      '2025-04-02,A,<5,4,,',
      '2025-04-02,B,>5,<5,,',
      '2025-04-02,C,<5,=5,,',
      '2025-04-02,D,5,5,>,<',
      '2025-04-02,E,5 mg,5 g,,',
      '2025-04-02,F,5 High,5 Low,,',
      '2025-04-02,G,private,5,,',
      '2025-04-02,H,5,,,',
    ].join('\n')
  const { entries, issues, skipped } = parseLabCsv(text)
  assert.equal(skipped, 7)
  assert.deepEqual(
    entries.map((e) => e.name),
    ['H'],
  )
  assert.match(issues[0], /conflicting numeric/)
  assert.match(issues[1], /conflicting result qualifiers/)
  assert.doesNotMatch(issues.join(' '), /private/)
})

test('separate lab collection times distinguish same-day samples and match timestamp IDs', () => {
  for (const label of ['Time', 'Collection Time', 'Time Collected']) {
    const text =
      'Date,Test,Result,' +
      label +
      '\n' +
      '04/02/2025,A,2,1:20 PM\n' +
      '04/02/2025,A,3,15:20\n' +
      '2025-04-02,A,4,23:30:00-07:00\n' +
      '2025-04-02,B,5,'
    const { entries, skipped } = parseLabCsv(text)
    const combined = parseLabCsv('Date,Test,Result\n2025-04-02T13:20,A,2')
    assert.equal(skipped, 0)
    assert.equal(entries.length, 4)
    assert.deepEqual(entries[0], combined.entries[0])
    assert.notEqual(entries[0].id, entries[1].id)
    assert.equal(entries[2].date, '2025-04-02')
    assert.equal(entries[2].time, '2025-04-03T06:30:00.000Z')
    assert.equal(entries[3].time, undefined)
  }
})

test('collection timestamps allow matching clocks and exclude conflicting or invalid ones', () => {
  const text =
    'Date,Time,Collection Time,Test,Result\n' +
    '2025-04-02T13:30:00,1:30 PM,13:30,A,2\n' +
    '2025-04-02T13:30:00,16:30,,B,3\n' +
    '2025-04-02T13:30:00,,,C,3\n' +
    '2025-04-02,10:20,11:20,D,4\n' +
    '2025-04-02,,27:00,E,5'
  const { entries, skipped, issues } = parseLabCsv(text)
  assert.equal(skipped, 3)
  assert.deepEqual(
    entries.map((e) => e.name),
    ['A', 'C'],
  )
  assert.match(issues[0], /conflicting collection times/)
  assert.match(issues[1], /conflicting collection times/)
})

test('bad rows produce bounded warnings without publishing personal values or coercing missing results', () => {
  const text =
    'Date,Marker,Result,Units\n' +
    [
      '2024-02-29,T,-3.5,mL',
      '2025-02-29,A,6,mg',
      '2025-02-28,,5,mg',
      '2025-02-28,D,,u',
      '2025-02-28,E,1.5-2,u',
      '2025-02-28,F,1E888,u',
      '2025-02-28,G,Private data,mg/dL',
      '2025-02-28,H,"3,5",u',
      '2025-02-28,I,2 mg,g',
      '2025-02-28,J,3',
      '2025-02-28 24:00,K,3,u',
    ].join('\n')
  const { entries, skipped, issues } = parseLabCsv(text)
  assert.equal(entries.length, 1)
  assert.equal(entries[0].amount, -3.5)
  assert.equal(skipped, 10)
  assert.ok(issues[0].startsWith('Row 3'))
  assert.doesNotMatch(issues.join(' '), /Private data/)
})

test('duplicate readings collapse, conflicting readings are excluded and corrections retain the same ID', () => {
  const header = 'Date,Name,Result,Lab,Method\n'
  const first = '2026-04-02,A,0.5,Lab A,Method A\n'
  const changed = '2026-04-02,A,0.6,Lab A,Method A\n'
  const extra = '2026-04-02,A,0.4,Lab B,Method A\n2026-04-02,A,0.3,Lab A,Method B\n'
  const one = parseLabCsv(header + first + first + extra)
  assert.equal(one.entries.length, 3)
  assert.equal(one.skipped, 1)
  assert.equal(new Set(one.entries.map((e) => e.id)).size, 3)
  const other = parseLabCsv(header + extra + changed)
  assert.equal(other.entries[2].id, one.entries[0].id)
  const mixed = parseLabCsv(header + first + changed + extra)
  assert.equal(mixed.skipped, 2)
  assert.deepEqual(mixed.entries, one.entries.slice(1))
  assert.match(mixed.issues.join(' '), /conflict/)
})

test('rejects missing or ambiguous columns and malformed quoted fields', () => {
  assert.throws(() => parseLabCsv('Test,Result\nA,4'), /Date/)
  assert.throws(() => parseLabCsv('Test,Date,Date,Result\nA,1,2,4'), /Duplicate/)
  assert.throws(() => parseLabCsv('Test,Date,Result\n"A,2025-02-15,4'), /quote/)
  assert.throws(() => parseLabCsv('Test,Date,Result\n"A"x,2025-02-15,4'), /quote/)
  assert.throws(() => parseLabCsv('Date,Name,Result\n'), /No rows/)
})

test('the YAML round trip preserves lab data and repeated CSV imports merge safely', () => {
  const csv = 'Biomarker,Date,Result,Units,Lab\nA,2025-07-01,<0.1,mg/dL,Test Lab'
  const log = { ...blank(), entries: parseLabCsv(csv).entries }
  const saved = parse(stringify(log))
  assert.deepEqual(saved, log)
  assert.equal(merge(saved, log).duplicates, 1)
  const correction = { ...blank(), entries: parseLabCsv(csv.replace('<0.1', '0.2')).entries }
  assert.equal(merge(saved, correction).conflicts, 1)
  assert.equal(merge(saved, correction, 'incoming').log.entries[0].amount, 0.2)
  assert.equal(parseLabCsv(csv.replace('<0.1', '1e50')).skipped, 1)
  assert.equal(parseLabCsv(csv.replace('<0.1', '1e-500')).skipped, 1)
})
