import type { Entry } from './model'

type Row = { line: number; cells: string[] }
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

function* rows(text: string): Generator<Row> {
  if (text.length > 8 * 1024 * 1024) throw Error('Use a smaller lab file, up to 8 MB.')
  const input = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const first = input.split('\n', 1)[0]
  const explicit = /^sep=([,;\t])$/i.exec(first)
  const header = input.trimStart().split('\n', 1)[0]
  if (header.length > 65536)
    throw Error('The lab header is too long. Choose a CSV with column names in the first row.')
  const outsideQuotes = header.replace(/"[^"]*"/g, '')
  const sep =
    explicit?.[1] ||
    (outsideQuotes.includes('\t')
      ? '\t'
      : outsideQuotes.split(';').length > outsideQuotes.split(',').length
        ? ';'
        : ',')
  let line = explicit ? 2 : 1
  let value = '',
    cells: string[] = [],
    quoted = false,
    closed = false
  let start = line
  for (let i = explicit ? first.length + 1 : 0; i <= input.length; i++) {
    const c = input[i] ?? '\n'
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          value += '"'
          i++
        } else {
          quoted = false
          closed = true
        }
      } else {
        if (c === '\n') line++
        value += c
      }
    } else if (c === sep || c === '\n') {
      cells.push(value.replace(/[\r\n\t]+/g, ' ').trim())
      if (cells.length > 256) throw Error('Expected at most 256 columns per lab row.')
      value = ''
      closed = false
      if (c === '\n') {
        if (cells.some(Boolean)) yield { line: start, cells }
        cells = []
        start = ++line
      }
    } else if (c === '"' && !value.trim() && !closed) {
      value = ''
      quoted = true
    } else if (c === '"' || (closed && c !== ' ')) {
      throw Error('Check the quotes on lab row ' + line + '.')
    } else value += c
    if (value.length > 65536)
      throw Error('A lab field is unusually long. Check the quotes on row ' + start + '.')
  }
  if (quoted) throw Error('Unclosed quote on lab row ' + start + '.')
}

// Preserve the collection day as printed, even when the instant falls on another UTC day.
function collection(value: string) {
  const parts =
    /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*(AM|PM)?\s*(Z|[+-]\d\d:?\d\d)?)?$/i.exec(
      value,
    )
  if (!parts) throw Error('use a collection date in YYYY-MM-DD or M/D/YYYY format')
  const [, y, m, d, usM, usD, usY, h, min, sec, fraction, period, offset] = parts
  const date = [y || usY, (m || usM).padStart(2, '0'), (d || usD).padStart(2, '0')].join('-')
  const midnight = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(midnight.getTime()) || !midnight.toISOString().startsWith(date))
    throw Error('invalid collection date')
  if (!h) return { date }
  if ((period && (+h < 1 || +h > 12)) || +h > 23) throw Error('invalid collection hour')
  const hour = period ? (+h % 12) + (period.toUpperCase() === 'PM' ? 12 : 0) : +h
  const clock = String(hour).padStart(2, '0') + ':' + min + ':' + (sec || '00') + (fraction || '')
  const stamp = new Date(date + 'T' + clock + (offset || ''))
  if (!Number.isFinite(stamp.getTime()) || (!offset && stamp.getHours() !== hour))
    throw Error('invalid collection time')
  return { date, time: stamp.toISOString() }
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
  const clean = (q: string) => (q === '=' ? '' : q.replace('≤', '<=').replace('≥', '>='))
  if (qualifier && !/^(<=|>=|=|[<>≤≥])$/.test(qualifier)) throw Error('unknown result qualifier')
  if (qualifier && parts[1] && clean(qualifier) !== clean(parts[1]))
    throw Error('conflicting result qualifiers')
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
  return { amount, qualifier: clean(qualifier || parts[1] || ''), unit, flag }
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
  const input = rows(text)
  const first = input.next().value as Row | undefined
  if (!first) throw Error('Choose a CSV with a header and lab results.')
  const header = first.cells.map(normalize)
  const columns = new Map<Field, number>()
  for (const key of Object.keys(labels) as Field[]) {
    for (const alias of labels[key]) {
      const index = header.indexOf(normalize(alias))
      if (index < 0) continue
      if (index !== header.lastIndexOf(normalize(alias)))
        throw Error('Duplicate lab column “' + alias + '”. Use a single column for each field.')
      columns.set(key, index)
      break
    }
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
      const get = (key: Field) => {
        const field = row.cells[columns.get(key) ?? -1] || (key === 'lab' ? defaultLab.trim() : '')
        if (field.length > 2048 || /[\x00-\x1f\x7f-\x9f\ufffd]/.test(field))
          throw Error('invalid or excessively long ' + key)
        return field
      }
      const name = get('name'),
        lab = get('lab'),
        method = get('method')
      if (!name) throw Error('missing test name')
      const stamp = collection(get('date'))
      const { amount, qualifier, unit, flag } = reading(
        get('amount'),
        get('qualifier'),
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
