import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isLabCsv, parseLabCsv } from '../src/labcsv'
import { blank } from '../src/model'
import { parseScaleCsv } from '../src/scaleCsv'
import { cleanText, readTransfer, transferFile } from '../src/transfer'
import { merge, parse, stringify } from '../src/yaml'

const scale = 'Date,Time,Weight (lbs),Body Fat (%)\n2025-05-20,08:20,162.5,20.8'
const lab =
  'Collected At,Biomarker,Result,Unit,Reference Range,Lab,Method,Flag,Note\r\n' +
  '2024-02-29T23:42:00-07:00,"Marker, A",<0.5,mg/dL,"0.1, 2.5",Lab A,Type A,L,"A ""repeat"" test"\r\n'
const fence = String.fromCharCode(96).repeat(3)

test('generic import recognizes pasted and uploaded scale and lab CSVs and preserves supported fields', async () => {
  for (const [raw, name, entries] of [
    [scale, 'Scale CSV', parseScaleCsv(scale).entries],
    [lab, 'Lab CSV', parseLabCsv(lab).entries],
  ] as const) {
    const pasted = readTransfer(raw)
    assert.equal(pasted.name, name)
    assert.equal(pasted.full, false)
    assert.deepEqual(pasted.incoming, { ...blank(), entries })
    assert.deepEqual(pasted.warnings, [])
    const file = new File(['\uFEFF' + raw], 'readings.CSV')
    const review = readTransfer(cleanText(await transferFile(file)), file.name)
    assert.equal(review.name, file.name)
    assert.deepEqual(review.incoming, pasted.incoming)
    assert.deepEqual(readTransfer(fence + 'csv\n' + raw + '\n' + fence).incoming, pasted.incoming)
    const saved = parse(stringify(pasted.incoming))
    assert.deepEqual(saved, review.incoming)
    assert.equal(merge(saved, review.incoming).duplicates, 1)
  }
  const [marker] = readTransfer(lab).incoming.entries
  assert.equal(marker.note, 'A "repeat" test')
  assert.equal(marker.method, 'Type A')
  assert.equal(marker.qualifier, '<')
  assert.equal(marker.flag, 'L')
  assert.equal(marker.range, '0.1, 2.5')
  assert.equal(marker.time, '2024-03-01T06:42:00.000Z')
  assert.equal(readTransfer(scale).incoming.entries[0].kind, 'body')
})

test('tabs for empty first and last columns survive cleanup, paste, fences and file preview', async () => {
  for (const raw of [
    '\tDate\tWeight(kg)\tComment\r\n\t2025-05-20\t74.3\t',
    'Date Collected\tTest Name\tValue\tUnits\tNotes\r\n5/20/2025\tExample\t1.3\tmg/dL\t',
  ]) {
    const file = new File([raw], 'device.tsv')
    const fenced = fence + 'tsv\r\n' + raw + '\r\n' + fence
    assert.equal(cleanText(cleanText(fenced)), raw)
    const pasted = readTransfer(raw)
    assert.equal(pasted.incoming.entries.length, 1)
    assert.deepEqual(readTransfer(cleanText(fenced)).incoming, pasted.incoming)
    assert.deepEqual(readTransfer(await transferFile(file), file.name).incoming, pasted.incoming)
    const utf16 = new File([Uint16Array.from('\uFEFF' + raw, (c) => c.charCodeAt(0))], 'excel.tsv')
    assert.deepEqual(readTransfer(await transferFile(utf16), utf16.name).incoming, pasted.incoming)
  }
})

test('the preview reports skipped readings and rejects all-invalid tables without echoing raw values', () => {
  const rows = scale + '\n2025-05-20,08:20,162.5,20.8\n2025-05-21,07:30,private,21'
  const partial = readTransfer(rows)
  assert.equal(partial.incoming.entries.length, 1)
  assert.equal(partial.warnings?.[0], '2 rows skipped.')
  assert.match(partial.warnings!.join(' '), /Row 3 repeats row 2/)
  assert.match(partial.warnings!.join(' '), /Row 4/)
  assert.doesNotMatch(partial.warnings!.join(' '), /private/)
  const markers = readTransfer(
    'sep=;\nTest Date;Analyte;Numeric Value\n2025-03-04;Marker A;30\n2025-03-04;Marker B;',
  )
  assert.equal(markers.warnings?.[0], '1 row skipped.')
  assert.equal(markers.incoming.entries[0].amount, 30)
  assert.throws(() => readTransfer('Date,Weight\n2025-03-04,78'), /1 row skipped.*missing weight unit/)
  assert.throws(
    () => readTransfer('Date,Biomarker,Results\n2025-03-04,Marker A,22\n2025-03-04,Marker A,23'),
    /2 rows skipped.*conflict/,
  )
  assert.throws(
    () => readTransfer('Date,Biomarker,Results\n2025-03-04,Marker A,private'),
    (e: Error) => /no valid readings/.test(e.message) && !e.message.includes('private'),
  )
})

test('generic reimports route corrections through the existing ID conflict review', () => {
  for (const [raw, update] of [
    [scale, scale.replace('162.5', '163.5')],
    [lab, lab.replace('<0.5', '<0.6')],
  ]) {
    const log = readTransfer(raw).incoming
    const incoming = readTransfer(update, 'new.csv').incoming
    assert.equal(log.entries[0].id, incoming.entries[0].id)
    const local = merge(log, incoming)
    assert.equal(local.conflicts, 1)
    assert.equal(local.added, 0)
    assert.deepEqual(local.log, log)
    assert.deepEqual(merge(log, incoming, 'incoming').log.entries, incoming.entries)
  }
})

test('future readings and malformed rows both count toward the skipped total', () => {
  const partial = readTransfer('Date,Test,Value\n2025-01-01,A,3\n9999-01-01,A,4\n2025-03-11,B,')
  assert.equal(partial.incoming.entries.length, 1)
  assert.equal(partial.warnings?.[0], '2 rows skipped.')
  assert.match(partial.warnings!.join(' '), /today or earlier/)
  assert.throws(() => readTransfer('Date,Test,Value\n9999-01-01,A,4'), /1 row skipped.*today or earlier/)
})

test('generic lab detection requires recognizable headers and never redirects workout sets to weight', () => {
  for (const raw of [
    'Date,Name,Value\n2025-04-03,Expense,24',
    'Date,Weight change,BMI\n2025-04-03,2,25',
    'Date,Sample,Test price\n2025-04-03,Marker A,40',
    'Date,Biomarker,Report\n2025-04-03,Marker A,40',
    'Date,Workout Name,Exercise Name,Weight (kg),Reps\n2025-04-03,Upper,Curl,20,8',
  ]) {
    assert.equal(isLabCsv(raw), false)
    assert.throws(() => readTransfer(raw, 'export.csv'), /column names/)
  }
  assert.throws(() => readTransfer('Date,Biomarker,Result,Weight(kg)\n2025-03-04,T,2,77'), /Separate/)
  const fit = readTransfer('Date,Exercise,Weight(kg),Reps\n2025-04-03,Curl,20,8', 'workouts.csv')
  assert.equal(fit.incoming.workouts.length, 1)
  assert.deepEqual(fit.incoming.entries, [])
  const full = blank()
  full.entries = readTransfer(scale).incoming.entries
  full.entries[0].note = 'Date,Biomarker,Result\n2025-05-01,B,12'
  const backup = readTransfer(stringify(full), 'log.yaml')
  assert.equal(backup.full, true)
  assert.deepEqual(backup.incoming, full)
})
