import { weightIn } from './body'
import { collection, rows } from './csvTable'
import { day, type Entry } from './model'

type ScaleImport = { entries: Entry[]; skipped: number; issues: string[] }
type Mass = 'kg' | 'lb' | 'g' | 'st'

function mass(label: string): Mass | undefined {
  const text = label.trim().toLowerCase().replace(/\.$/, '')
  if (/^(kg|kilogram)s?$/.test(text)) return 'kg'
  if (/^(lb|pound)s?$/.test(text)) return 'lb'
  if (/^(g|grams?)$/.test(text)) return 'g'
  if (/^(st|stones?)$/.test(text)) return 'st'
}

const dates = new Set([
  'date',
  'datetime',
  'date/time',
  'date&time',
  'dateandtime',
  'timestamp',
  'measuredat',
  'measurementdate',
  'measurementdatetime',
  'measurementtimestamp',
  'recordedat',
  'weighindate',
  'localdatetime',
  'datetimelocal',
  'datetime(local)',
])
const times = new Set(['time', 'measurementtime', 'measuretime', 'weighintime', 'localtime'])
const units = new Set(['unit', 'units', 'weightunit', 'weightunits', 'bodyweightunit', 'bodyweightunits'])
const training = new Set([
  'reps',
  'repetitions',
  'exercise',
  'exercisename',
  'workout',
  'workoutname',
  'setorder',
  'iswarmup',
])
const format =
  'Use a scale CSV with a Date or Timestamp and one Weight column. Specify the unit in the header, value or Unit column.'

function columns(cells: string[]) {
  let date = -1,
    time = -1,
    weight = -1,
    unit = -1
  let headerUnit: Mass | undefined
  for (const [i, label] of cells.entries()) {
    const key = label.toLowerCase().replace(/[\s_-]/g, '')
    // Workout exports also have a Date and a Weight(kg) column.
    if (training.has(key)) throw Error(format)
    if (dates.has(key)) {
      if (date >= 0) throw Error('Use a single date or timestamp column.')
      date = i
    } else if (times.has(key)) {
      if (time >= 0) throw Error('Use a single time column.')
      time = i
    } else if (units.has(key)) {
      if (unit >= 0) throw Error('Use a single weight unit column.')
      unit = i
    } else {
      // Match the entire label. Fat-free body weight, target weight and BMI
      // must never become weigh-ins, even if the header also includes kg.
      const found =
        /^(?:bodyweightmeasurement|weightmeasurement|bodyweight|bodymass|scaleweight|weight|bw)(?:\(([^)]+)\)|\[([^\]]+)\]|([a-z]+\.?))?$/.exec(
          key,
        )
      if (!found) continue
      const suffix = found[1] ?? found[2] ?? found[3]
      const u = suffix ? mass(suffix) : undefined
      if (suffix && !u) continue
      if (weight >= 0) throw Error('Use a single scale weight column.')
      weight = i
      headerUnit = u
    }
  }
  // Some devices put the whole timestamp under "Time".
  if (date < 0 && time >= 0) {
    date = time
    time = -1
  }
  if (date < 0 || weight < 0) throw Error(format)
  return { date, time, weight, unit, headerUnit }
}

export function isScaleCsv(text: string): boolean {
  try {
    const first = rows(text.slice(0, 131072), 'scale').next().value
    if (!first) return false
    columns(first.cells)
    return true
  } catch {
    return false
  }
}

function reading(value: string, unitCell: string, headerUnit?: Mass) {
  const parts = /^(?:([a-z]+\.?)\s*)?(\d+(?:\.\d+)?|\.\d+)\s*([a-z]+\.?)?$/i.exec(value)
  const amount = Number(parts?.[2])
  if (!(amount > 0 && amount <= Number.MAX_SAFE_INTEGER)) throw Error('expected a positive weight')
  let unit = headerUnit
  for (const label of [unitCell, parts?.[1], parts?.[3]]) {
    if (!label) continue
    const u = mass(label)
    if (!u) throw Error('unsupported weight unit')
    if (unit && u !== unit) throw Error('conflicting weight units')
    unit = u
  }
  if (!unit) throw Error('missing weight unit, use kg, lb, g or st')
  return { amount, unit }
}

// A correction retains the measurement ID. Local clock readings are keyed by
// wall time so opening the same export in another time zone still finds them.
function identity(raw: string, { date, time }: ReturnType<typeof collection>) {
  if (!time) return 'scale-' + date
  if (/(Z|[+-]\d\d:?\d\d)$/i.test(raw)) return 'scale-' + time
  const at = new Date(time)
  const wall = new Date(at.getTime() - at.getTimezoneOffset() * 60000)
  return 'scale-' + wall.toISOString().slice(0, -1)
}

export function parseScaleCsv(text: string): ScaleImport {
  const input = rows(text, 'scale')
  const header = input.next().value
  if (!header) throw Error(format)
  const col = columns(header.cells)
  const today = day()
  const issues: string[] = []
  const records = new Map<string, { first: number; entry?: Entry }>()
  let count = 0,
    skipped = 0
  function report(message: string, n = 1) {
    skipped += n
    if (issues.length < 10) issues.push(message)
  }
  for (const { cells, line } of input) {
    if (++count > 20000) throw Error('Split the scale file into batches of at most 20,000 rows.')
    try {
      if (cells.length !== header.cells.length) throw Error('expected ' + header.cells.length + ' columns')
      const raw = [cells[col.date], cells[col.time]].filter(Boolean).join(' ')
      if (raw.length > 128) throw Error('invalid measurement time')
      // Year-first device exports may also use slash separators.
      const stamp = collection(raw.replace(/^(\d{4})\/(\d\d)\/(\d\d)(?=[ T]|$)/, '$1-$2-$3'))
      if (stamp.date > today) throw Error('measurement date is in the future')
      const id = identity(raw, stamp)
      const value = reading(cells[col.weight], cells[col.unit], col.headerUnit)
      const entry: Entry = {
        id,
        kind: 'body',
        name: 'Body weight',
        source: 'Scale CSV',
        ...stamp,
        ...value,
      }
      const kg = weightIn(entry, 'kg')
      if (!kg || kg > 100_000) throw Error('weight outside the supported range')
      const prior = records.get(id)
      if (!prior) records.set(id, { first: line, entry })
      else if (
        prior.entry &&
        prior.entry.date === entry.date &&
        prior.entry.amount === entry.amount &&
        prior.entry.unit === entry.unit
      ) {
        report('Row ' + line + ' repeats row ' + prior.first + '.')
      } else {
        report(
          'Rows ' +
            prior.first +
            ' and ' +
            line +
            ' conflict. Check the times and units. Conflicting weigh-ins were excluded.',
          prior.entry ? 2 : 1,
        )
        delete prior.entry
      }
    } catch (e) {
      report('Row ' + line + ' — ' + (e instanceof Error ? e.message : 'invalid weigh-in') + '.')
    }
  }
  if (!count) throw Error('No rows found under the scale CSV header.')
  const entries = Array.from(records.values()).flatMap((r) => (r.entry ? [r.entry] : []))
  return { entries, skipped, issues }
}
