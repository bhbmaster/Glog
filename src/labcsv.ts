import type { Entry } from './model'
import { collection, rows, type Row } from './csvTable'

type LabImport = { entries: Entry[]; skipped: number; issues: string[] }

// Header order here determines precedence, e.g. collection date over report date.
const labels = {
  date: [
    'collection date',
    'date collected',
    'collected at',
    'collection datetime',
    'collected',
    'specimen date',
    'sample date',
    'draw date',
    'test date',
    'measured at',
    'date',
    'result date',
    'reported date',
  ],
  time: ['collection time', 'time collected', 'time'],
  name: [
    'biomarker name',
    'biomarker',
    'marker name',
    'marker',
    'analyte name',
    'analyte',
    'component name',
    'component',
    'test name',
    'lab test',
    'test',
    'result name',
    'name',
  ],
  amount: ['result value', 'numeric value', 'value', 'result', 'results', 'measurement', 'level'],
  unit: ['result units', 'result unit', 'units', 'unit', 'unit of measure'],
  range: ['reference range', 'reference interval', 'ref range', 'normal range', 'range'],
  low: ['reference range low', 'reference low', 'ref low', 'low range', 'lower limit'],
  high: ['reference range high', 'reference high', 'ref high', 'high range', 'upper limit'],
  flag: ['abnormal flag', 'result flag', 'flag', 'flags', 'interpretation', 'status'],
  lab: ['performing laboratory', 'performing lab', 'lab name', 'laboratory', 'lab', 'provider', 'source'],
  method: ['test method', 'method', 'methodology', 'assay'],
  qualifier: ['qualifier', 'comparator', 'operator'],
  note: ['result note', 'notes', 'note', 'comments', 'comment'],
}
type Field = keyof typeof labels
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// The dedicated Lab CSV picker can accept a generic Name/Value table. In Data
// require a lab-specific column so unrelated exports never become lab readings.
export function isLabCsv(text: string) {
  try {
    const first = rows(text.slice(0, 131072), 'lab').next().value
    if (!first) return false
    const keys = new Set(first.cells.map(normalize))
    const has = (field: Field) => labels[field].some((label) => keys.has(normalize(label)))
    if (!has('date') || !has('name') || !has('amount')) return false
    if (['exercise', 'exercisename', 'workoutname', 'reps', 'setorder'].some((k) => keys.has(k)))
      return false
    return (
      labels.name.some((label) => label !== 'name' && keys.has(normalize(label))) ||
      ['lab', 'labname', 'laboratory', 'performinglab', 'referencerange', 'referenceinterval'].some((k) =>
        keys.has(k),
      ) ||
      (has('unit') && ['result', 'results', 'resultvalue'].some((k) => keys.has(k)))
    )
  } catch {
    return false
  }
}

function comparator(value: string) {
  if (value && !/^(<=|>=|=|[<>≤≥])$/.test(value)) throw Error('unknown result qualifier')
  return value.replace('≤', '<=').replace('≥', '>=')
}

function reading(value: string, qualifier: string, unit: string, flag: string) {
  const parts = /^(<=|>=|=|[<>≤≥])?\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(.*?)$/.exec(value)
  if (!parts || !Number.isFinite(Number(parts[2])))
    throw Error('expected a numeric result, optionally with <, >, <= or >=')
  const amount = Number(parts[2])
  if (
    Math.abs(amount) > Number.MAX_SAFE_INTEGER ||
    (amount === 0 && /[1-9]/.test(parts[2].split(/[eE]/)[0]))
  ) {
    throw Error('result outside the supported number range')
  }
  const inline = comparator(parts[1] || '')
  if (qualifier && inline && qualifier !== inline) throw Error('conflicting result qualifiers')
  let suffix = parts[3]
  const foundFlag = /(?:^|\s)(H|L|HH|LL|High|Low)$/i.exec(suffix)
  if (foundFlag && !unit && suffix === 'L') throw Error('put L in the Units or Flag column')
  if (foundFlag && suffix !== unit) {
    suffix = suffix.slice(0, foundFlag.index).trim()
    if (flag && flag.toLowerCase() !== foundFlag[1].toLowerCase()) throw Error('conflicting result flags')
    flag ||= foundFlag[1]
  }
  if (suffix && suffix !== unit) {
    if (unit || !/^(?:%|[a-zA-Zµμ]+\/[a-zA-Zµμ]+|mg|g|mL|fL|pg|mmHg)$/.test(suffix)) {
      throw Error('check the result and put its units in a separate Unit column')
    }
    unit = suffix
  }
  return { amount, qualifier: qualifier || inline, unit, flag }
}

// A numeric column can omit the qualifier, units or flag present in the display
// result. Every populated column must agree before we keep the richer reading.
function combinedReading(values: string[], qualifiers: string[], unit: string, flag: string) {
  const operators = new Set(qualifiers.map(comparator))
  if (operators.size > 1) throw Error('conflicting result qualifiers')
  let qualifier = operators.values().next().value ?? ''
  let amount: number | undefined
  for (const value of values) {
    const next = reading(value, qualifier, unit, flag)
    if (amount !== undefined && amount !== next.amount) throw Error('conflicting numeric results')
    amount = next.amount
    qualifier = next.qualifier
    unit = next.unit
    flag = next.flag
  }
  if (amount === undefined) throw Error('missing numeric result')
  return { amount, qualifier: qualifier === '=' ? '' : qualifier, unit, flag }
}

function collected(date: string, clocks: string[]) {
  let stamp = collection(date)
  for (const clock of clocks) {
    const split = collection(stamp.date + ' ' + clock)
    if (stamp.time && stamp.time !== split.time) throw Error('conflicting collection times')
    stamp = split
  }
  return stamp
}

// A correction to a result should trigger the normal same-ID conflict UI.
// The result itself and display metadata therefore stay out of the identity.
function resultId(key: unknown[]) {
  let a = 0x811c9dc5,
    b = 0x9e3779b9
  const text = JSON.stringify(key)
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193)
    b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b)
  }
  return 'lab-' + [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('')
}

export function parseLabCsv(text: string, defaultLab = ''): LabImport {
  const input = rows(text, 'lab')
  const first = input.next().value as Row | undefined
  if (!first) throw Error('Choose a CSV with a header and lab results.')
  const header = first.cells.map(normalize)
  const columns = new Map<Field, number[]>()
  for (const key of Object.keys(labels) as Field[]) {
    const indices: number[] = []
    for (const alias of labels[key]) {
      const index = header.indexOf(normalize(alias))
      if (index < 0) continue
      if (index !== header.lastIndexOf(normalize(alias)))
        throw Error('Duplicate lab column “' + alias + '”. Use a single column for each field.')
      indices.push(index)
      if (key !== 'amount' && key !== 'qualifier' && key !== 'time') break
    }
    if (indices.length) columns.set(key, indices)
  }
  if (!columns.has('date') || !columns.has('name') || !columns.has('amount')) {
    throw Error(
      'Expected Date, Biomarker and Result columns with one reading per row. Optional columns include Unit, Reference Range, Lab, Method and Flag.',
    )
  }
  const records = new Map<string, { first: number; entry?: Entry }>()
  const issues: string[] = []
  const report = (msg: string) => {
    if (issues.length < 10) issues.push(msg)
  }
  let skipped = 0,
    count = 0
  for (const row of input) {
    if (++count > 20000) throw Error('Split this CSV into batches of at most 20,000 lab rows.')
    try {
      if (row.cells.length !== header.length) throw Error('expected ' + header.length + ' columns')
      const get = (key: Field, index = columns.get(key)?.[0] ?? -1) => {
        const field = row.cells[index] || (key === 'lab' ? defaultLab.trim() : '')
        if (field.length > 2048 || /[\x00-\x1f\x7f-\x9f\ufffd]/.test(field))
          throw Error('invalid or excessively long ' + key)
        return field
      }
      const all = (key: Field) => (columns.get(key) ?? []).map((index) => get(key, index)).filter(Boolean)
      const name = get('name'),
        lab = get('lab'),
        method = get('method')
      if (!name) throw Error('missing test name')
      const stamp = collected(get('date'), all('time'))
      const { amount, qualifier, unit, flag } = combinedReading(
        all('amount'),
        all('qualifier'),
        get('unit'),
        get('flag'),
      )
      const id = resultId([
        stamp.date,
        stamp.time,
        name.toLowerCase(),
        lab.toLowerCase(),
        method.toLowerCase(),
      ])
      const entry: Entry = { id, kind: 'lab', name, ...stamp, amount, source: 'Lab CSV' }
      const low = get('low'),
        high = get('high')
      const range = get('range') || [low && 'Low ' + low, high && 'High ' + high].filter(Boolean).join(', ')
      if (range.length > 2048) throw Error('reference range too long')
      const note = get('note')
      if (lab) entry.lab = lab
      if (method) entry.method = method
      if (qualifier) entry.qualifier = qualifier
      if (unit) entry.unit = unit
      if (flag) entry.flag = flag
      if (range) entry.range = range
      if (note) entry.note = note
      const other = records.get(id)
      if (!other) records.set(id, { first: row.line, entry })
      else if (JSON.stringify(entry) === JSON.stringify(other.entry)) {
        skipped++
        report('Row ' + row.line + ' repeats row ' + other.first + '.')
      } else {
        skipped += other.entry ? 2 : 1
        delete other.entry
        report(
          'Rows ' +
            other.first +
            ' and ' +
            row.line +
            ' conflict. Check collection times, labs and methods. Conflicting readings were excluded.',
        )
      }
    } catch (e) {
      skipped++
      report('Row ' + row.line + ' — ' + (e instanceof Error ? e.message : 'invalid lab reading') + '.')
    }
  }
  if (!count) throw Error('No rows found under the lab CSV header.')
  const entries = Array.from(records.values()).flatMap((r) => (r.entry ? [r.entry] : []))
  return { entries, skipped, issues }
}
