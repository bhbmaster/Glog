import {
  measurementDuplicate,
  readMeasurements,
  validateMeasurement,
  type MeasurementKind,
} from './measurementImport'
import type { Entry, Log } from './model'

// Index before comparing. Date-only readings can match any time on the source
// day. A timed reading only needs that instant and the date-only readings.
export function readingIndex() {
  const buckets = new Map<string, Entry[]>()
  function key(row: Entry) {
    return row.kind === 'lab'
      ? row.date + '/' + row.amount + '/' + row.name.trim().toLowerCase().replace(/\s+/g, ' ')
      : row.date
  }
  function remember(k: string, row: Entry) {
    const bucket = buckets.get(k)
    if (bucket) bucket.push(row)
    else buckets.set(k, [row])
  }
  return {
    add(row: Entry) {
      const k = key(row)
      remember('*' + k, row)
      remember((row.time ? Date.parse(row.time) : '') + '/' + k, row)
    },
    has(row: Entry) {
      const k = key(row)
      const matches = (prefix: string) => buckets.get(prefix + k)?.some((e) => measurementDuplicate(e, row))
      return row.time ? matches(Date.parse(row.time) + '/') || matches('/') : matches('*')
    },
  }
}

export function reviewMeasurements(
  log: Log,
  kind: MeasurementKind,
  records: Entry[],
  requested?: ReadonlySet<number>,
) {
  const existing = readingIndex()
  const taken = new Set<string>()
  for (const section of [log.workouts, log.entries, log.routines, log.reports]) {
    for (const row of section) taken.add(row.id)
  }
  for (const row of log.entries) {
    if (row.kind === (kind === 'lab' ? 'lab' : 'body')) existing.add(row)
  }
  const batch = readingIndex()
  const batchIds = new Set<string>()
  const selected = new Set<number>()
  const skipped = new Map<number, string>()
  function reason(row: Entry) {
    if (!row.id) return 'Missing reading ID'
    if (Object.hasOwn(log.deleted, row.id)) return 'Previously deleted'
    try {
      validateMeasurement(row, kind)
    } catch (e) {
      return e instanceof Error ? e.message : 'Check the reading.'
    }
    if (existing.has(row)) return 'Already saved'
    if (taken.has(row.id)) return 'ID already in use'
    if (batchIds.has(row.id) || batch.has(row)) return 'Repeated in this import'
  }
  // Resolve selected rows first so dropping one copy never silently adds another.
  records.forEach((row, i) => {
    if (requested && !requested.has(i)) return
    const why = reason(row)
    if (why) skipped.set(i, why)
    else {
      selected.add(i)
      batch.add(row)
      batchIds.add(row.id)
    }
  })
  if (requested) {
    records.forEach((row, i) => {
      if (requested.has(i)) return
      const why = reason(row)
      if (why) skipped.set(i, why)
    })
  }
  return { selected, skipped, taken }
}

export function addMeasurements(
  draft: Log,
  kind: MeasurementKind,
  records: Entry[],
  selected: ReadonlySet<number>,
) {
  const reviewed = reviewMeasurements(draft, kind, records, selected)
  if (!selected.size || reviewed.selected.size !== selected.size)
    throw Error('Readings changed. Review the selection again.')
  let latest = ''
  for (const index of reviewed.selected) {
    const row = records[index]
    draft.entries.push({ ...row })
    if (row.date > latest) latest = row.date
  }
  return latest
}

export function editMeasurement(row: Entry, kind: MeasurementKind, fields: FormData): Entry {
  function get(key: string) {
    const value = fields.get(key)
    return typeof value === 'string' ? value.trim() || undefined : undefined
  }
  const amount = get('amount')
  if (
    !amount ||
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(amount) ||
    !Number.isFinite(Number(amount)) ||
    (Number(amount) === 0 && /[1-9]/.test(amount.split(/[eE]/)[0]))
  )
    throw Error('Enter a number for the reading.')
  const date = get('date')
  const time = get('time')
  if (date !== row.date && time && time === row.time)
    throw Error('Update the time for the new date or clear it.')
  const entry = {
    date,
    time,
    kind: row.kind,
    amount: Number(amount),
    unit: get('unit'),
    name: kind === 'lab' ? get('name') : row.name,
    ...(kind === 'lab'
      ? {
          qualifier: get('qualifier'),
          range: get('range'),
          flag: get('flag'),
          lab: get('lab'),
          method: get('method'),
        }
      : {}),
  }
  const [edited] = readMeasurements(JSON.stringify({ glog: 1, entries: [entry] }), kind, row.source)
  // Keep the source identity after a correction so importing the old file again
  // cannot undo the correction or add the original as a second reading.
  edited.id = row.id
  if (row.note) edited.note = row.note
  return edited
}
