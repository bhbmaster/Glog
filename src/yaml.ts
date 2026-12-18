import { isAlias, isMap, isScalar, isSeq, Lexer, parseDocument } from 'yaml'
import { models } from './aiRequest'
import { containsApiKey, validApiKey, validModelId } from './openRouterModels'
import { equipmentGroups } from './equipment'
import { loadFor } from './exercises'
import { publicWorkouts } from './sample'
import {
  blank,
  type AnnualReport,
  type ActivityDetails,
  type Entry,
  type GymProfile,
  type LiftSet,
  type Log,
  type Movement,
  type Routine,
  type Session,
  type Settings,
} from './model'

export const MAX_BYTES = 12 * 1024 * 1024
const MAX_ROWS = 50_000
const MAX_TOKENS = 3_600_000
const sections = ['workouts', 'entries', 'routines'] as const
const groups = [...sections, 'reports'] as const
type Group = (typeof groups)[number]
type Row = Session | Entry | Routine | AnnualReport
type Dict = Record<string, unknown>
type Reader<T> = (input: unknown, path: string, date?: string) => T

function bad(path: string, explanation: string): never {
  const message = (path ? path + ' — ' : '') + explanation
  throw new Error(message.replace(/sk-or-[a-zA-Z0-9_-]+/g, '[redacted]'))
}
function size(text: string) {
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    bad('YAML', 'File exceeds 12 MiB. Split it into smaller files.')
  }
}

// Cap work before composing YAML nodes. A few megabytes of commas or opening
// brackets alone can otherwise consume much more memory than a normal backup.
function preflight(text: string) {
  size(text)
  let count = 0,
    scalar = false,
    indents = 0,
    items = 0
  const flow: number[] = []
  for (const token of new Lexer().lex(text)) {
    if (++count > MAX_TOKENS) bad('YAML', 'Too many tokens. Split this import into smaller files.')
    if (scalar) {
      scalar = false
      continue
    }
    if (token === '\x1f') scalar = true
    else if (token === '[' || token === '{') flow.push(0)
    else if (token === ']' || token === '}') flow.pop()
    else if (token === ',' && flow.length && ++flow[flow.length - 1] > MAX_ROWS) {
      bad('YAML', 'Maximum of 50,000 items per collection.')
    } else if (token === '\n' || token === '\r\n') indents = 0
    else if (token === '-' || token === '?') {
      indents++
      if (++items > 250_000) bad('YAML', 'Too many list items. Split this import into smaller files.')
    }
    if (flow.length > 16 || indents > 16 || (token.length > 256 && token[0] === ' ')) {
      bad('YAML', 'Too many nested levels or too much indentation.')
    }
  }
}

function child(path: string, key: string) {
  return path ? path + '.' + key : key
}

function safeKey(key: string) {
  return key !== '<<' && key !== 'prototype' && !Object.hasOwn(Object.prototype, key)
}

// No aliases, implicit merges, tagged values or complex keys. Walk the syntax
// tree ourselves so no unvalidated keys get assigned to an ordinary JS object.
function readNode(node: unknown, path = '', depth = 0): unknown {
  if (depth > 12) bad(path, 'Too deeply nested.')
  if (isAlias(node)) bad(path, 'YAML aliases are not supported.')
  if (!isMap(node) && !isSeq(node) && !isScalar(node)) bad(path, 'Expected a value.')
  if (node.anchor || node.tag) bad(path, 'Remove YAML tags and anchors.')
  if (isScalar(node)) {
    if (node.value === 0 && /[1-9]/.test((node.source || '').split(/[eE]/)[0]))
      bad(path, 'Number is too small to represent.')
    return node.value
  }
  if (node.items.length > MAX_ROWS) bad(path, 'Maximum of 50,000 items per collection.')
  if (isSeq(node)) return node.items.map((v, i) => readNode(v, path + '[' + i + ']', depth + 1))
  const record: Dict = {}
  for (const { key, value } of node.items) {
    if (!isScalar(key) || key.tag || key.anchor || typeof key.value !== 'string')
      bad(path, 'Keys must be simple strings.')
    const name = key.value
    const field = child(path, name.slice(0, 160))
    if (!safeKey(name)) bad(field, 'Reserved key.')
    if (Object.hasOwn(record, name)) bad(field, 'Duplicate key.')
    record[name] = readNode(value, field, depth + 1)
  }
  return record
}

function object(value: unknown, path: string): Dict {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad(path, 'Expected a mapping of fields.')
  return value as Dict
}
function fields<T extends object>(spec: { [K in keyof T]-?: Reader<T[K]> }): Reader<T> {
  const keys = Object.keys(spec) as (keyof T & string)[]
  return (input, path, date) => {
    const source = object(input, path)
    for (const k of Object.keys(source)) {
      if (!Object.hasOwn(spec, k))
        bad(child(path, k.slice(0, 160)), 'Unknown field. Check the example for supported names.')
    }
    const out = {} as T
    for (const k of keys) {
      const value = spec[k](source[k], child(path, k), date)
      if (value !== undefined) out[k] = value
      if (k === 'date') date = value as string
    }
    return out
  }
}
function list<T>(item: Reader<T>): Reader<T[]> {
  return (v, p, d) => {
    if (!Array.isArray(v)) bad(p, 'Expected a list.')
    if (v.length > MAX_ROWS) bad(p, 'Maximum of 50,000 items.')
    return v.map((x, i) => item(x, p + '[' + i + ']', d))
  }
}
function missing(value: unknown) {
  return value == null || (typeof value === 'string' && !value.trim())
}
function opt<T>(read: Reader<T>): Reader<T | undefined> {
  return (v, p, d) => (missing(v) ? undefined : read(v, p, d))
}
function fallback<T>(read: Reader<T>, value: T): Reader<T> {
  return (v, p, d) => (v === undefined ? value : read(v, p, d))
}
function choices<const T extends string>(...options: T[]): Reader<T> {
  return (v, p) => (options.includes(v as T) ? (v as T) : bad(p, 'Choose ' + options.join(', ') + '.'))
}
function text(max = 2048, required = false): Reader<string> {
  return (v, p) => {
    if (typeof v !== 'string' || (required && !v.trim()))
      bad(p, 'Expected ' + (required ? 'nonempty ' : '') + 'text. Quote numeric-looking strings.')
    if (v.length > max) bad(p, 'Maximum of ' + max + ' characters.')
    return v
  }
}
function number(min = 0, max = Number.MAX_SAFE_INTEGER, integer = false): Reader<number> {
  return (v, p) => {
    if (
      typeof v !== 'number' ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      (integer && !Number.isSafeInteger(v))
    ) {
      bad(
        p,
        'Expected ' + (integer ? 'a whole number' : 'a finite number') + ' from ' + min + ' to ' + max + '.',
      )
    }
    return v
  }
}
const bool: Reader<boolean> = (v, p) => (typeof v === 'boolean' ? v : bad(p, 'Expected true or false.'))
const date: Reader<string> = (v, p) => {
  if (
    typeof v !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    !Number.isFinite(Date.parse(v)) ||
    new Date(v).toISOString().slice(0, 10) !== v
  )
    bad(p, 'Expected a real date in YYYY-MM-DD format.')
  return v
}
const time: Reader<string> = (v, p, d) => {
  if (typeof v !== 'string') bad(p, 'Expected a timestamp.')
  if (d && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v)) {
    const local = new Date(d + 'T' + v)
    if (local.getHours() !== Number(v.slice(0, 2)))
      bad(p, 'Invalid local time. Provide a full ISO timestamp.')
    return local.toISOString()
  }
  if (
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.test(v) ||
    !Number.isFinite(Date.parse(v))
  )
    bad(p, 'Expected an ISO timestamp with timezone' + (d ? ' or HH:mm' : '') + '.')
  date(v.slice(0, 10), p)
  return v
}
const id: Reader<string> = (v, p) => {
  if (v === undefined) return '' // Generated after normalization.
  const key = text(160, true)(v, p)
  if (!safeKey(key) || /[\x00-\x1f\x7f]/.test(key)) bad(p, 'Invalid or reserved ID.')
  return key
}
const name = text(2048, true),
  note = opt(text(16_384)),
  info = opt(text())
const unit = choices('lb', 'kg'),
  weight = number(0, 100_000),
  reps = number(1, 10_000, true)
const positive = opt(number()),
  timestamp = opt(time)
const set = fields<LiftSet>({
  id,
  weight,
  reps,
  planned: opt(bool),
  time: timestamp,
  type: opt(choices('work', 'warmup')),
  seconds: positive,
  watts: opt(number(0, 1e6)),
  effort: opt(number(0, 10)),
  rir: opt(number(0, 100, true)),
  note,
})
const movement = fields<Movement>({
  name,
  unit,
  load: opt(choices('total', 'each', 'added', 'assisted', 'bodyweight')),
  sets: list(set),
  unmeasured: opt(number(1, Number.MAX_SAFE_INTEGER, true)),
  targetSeconds: opt(number(1, 86400, true)),
  completedSeconds: opt(number(1, 86400, true)),
  target: opt(reps),
  reps: opt(reps),
  weight: opt(weight),
  step: opt(number(0.000001, 100_000)),
  group: info,
  note,
})
const exercises = list(movement)
const count = opt(number(0, Number.MAX_SAFE_INTEGER, true))
const activity = fields<ActivityDetails>({
  category: choices('cardio', 'sport'),
  mode: opt(choices('practice', 'game', 'race', 'training')),
  distance: positive,
  distanceUnit: opt(choices('mi', 'km', 'm', 'yd')),
  calories: positive,
  avgHeartRate: opt(number(1)),
  effort: opt(number(0, 10)),
  elevation: positive,
  elevationUnit: opt(choices('ft', 'm')),
  steps: count,
  floors: count,
  level: positive,
  intervals: count,
  watts: opt(number(0, 1e6)),
})
const workout = fields<Session>({
  id,
  date,
  name,
  exercises,
  activity: opt(activity),
  start: timestamp,
  end: timestamp,
  seconds: positive,
  note,
  source: info,
  updated: timestamp,
  block: info,
  active: opt(bool),
  current: opt(number(0, MAX_ROWS, true)),
  pausedAt: timestamp,
  pausedSeconds: positive,
  restAt: timestamp,
})
const nutrientSource = opt(choices('manual', 'label', 'estimate', 'USDA', 'mixed'))
const entry = fields<Entry>({
  id,
  date,
  kind: choices('meal', 'supplement', 'lab', 'body', 'sleep', 'note', 'cycle', 'activity'),
  name,
  time: timestamp,
  endDate: opt(date),
  amount: opt(number(-Number.MAX_SAFE_INTEGER)),
  unit: info,
  calories: positive,
  protein: positive,
  carbs: positive,
  fat: positive,
  fiber: positive,
  nutritionSources: opt(
    fields<NonNullable<Entry['nutritionSources']>>({
      calories: nutrientSource,
      protein: nutrientSource,
      carbs: nutrientSource,
      fat: nutrientSource,
      fiber: nutrientSource,
    }),
  ),
  lab: info,
  range: info,
  method: info,
  flag: info,
  status: opt(choices('taken', 'skipped', 'planned')),
  note,
  estimated: opt(bool),
  updated: timestamp,
  source: info,
  qualifier: info,
})
const routine = fields<Routine>({ id, name, exercises, block: info, note, updated: timestamp })
const reportFields = fields<AnnualReport>({
  id,
  source: (v, p) => text(100, true)(v, p).trim().replace(/\s+/g, ' '),
  year: number(1900, 9999, true),
  workouts: count,
  hours: positive,
  calories: positive,
  streakWeeks: opt(number(0, 54, true)),
  volume: positive,
  unit: opt(unit),
  months: opt(list(fields({ month: number(1, 12, true), workouts: count, volume: positive }))),
  gains: opt(list(fields({ name, from: positive, to: positive, percent: opt(number(-100)) }))),
  muscles: opt(
    list(fields({ name, score: positive, start: positive, volume: positive, percent: opt(number(0, 100)) })),
  ),
  bestRep: opt(fields({ name, weight })),
  topExercise: opt(fields({ name, sets: count })),
  topEquipment: opt(fields({ name, uses: count })),
  note,
})
const report: Reader<AnnualReport> = (v, p) => {
  const r = reportFields(v, p)
  // Stable even for a later, more complete edition of the same recap.
  const key = 'report-' + r.year + '-' + fingerprint(r.source.toLowerCase())
  if (r.id && r.id !== key) bad(p + '.id', 'Omit this ID. Reports are matched by source and year.')
  r.id = key
  for (const section of ['months', 'muscles', 'gains'] as const) {
    const rows = r[section]
    if (!rows?.length) {
      delete r[section]
      continue
    }
    const ids = new Set<string>()
    for (const [i, item] of rows.entries()) {
      const id = 'month' in item ? String(item.month) : item.name.toLowerCase().trim()
      const path = p + '.' + section + '[' + i + ']'
      if (ids.has(id)) bad(path, 'Duplicate month or name in the same report.')
      if (Object.keys(item).length === 1) bad(path, 'Include a reading or omit the row.')
      ids.add(id)
    }
  }
  r.months?.sort((a, b) => a.month - b.month)
  if (
    !r.unit &&
    (r.volume != null ||
      r.bestRep ||
      r.months?.some((m) => m.volume != null) ||
      r.muscles?.some((m) => m.volume != null) ||
      r.gains?.some((g) => g.from != null || g.to != null))
  )
    bad(p + '.unit', 'Specify lb or kg for reported weights.')
  if (!Object.keys(r).some((k) => !['id', 'source', 'year', 'unit', 'note'].includes(k)))
    bad(p, 'Include at least one reported metric.')
  return r
}
const gearItem = choices(...equipmentGroups.flatMap((g) => g.items))
const gym = fields<GymProfile>({ id, name: text(60, true), gear: list(gearItem) })
const displayName: Reader<string> = (value, path) => {
  const name = text(60, true)(typeof value === 'string' ? value.trim() : value, path)
  if (/[\x00-\x1f\x7f]/.test(name)) bad(path, 'Use a single line for the name.')
  if (containsApiKey(name)) bad(path, 'Remove the API key from your display name.')
  return name
}
const aiModel: Reader<string | undefined> = (value, path) => {
  const model = text(128, true)(value, path)
  if (containsApiKey(model)) bad(path, 'Remove the API key from the model ID.')
  if (validModelId(model)) return model
  bad(path, 'Use a model ID in provider/model format.')
}
const defaults = blank().settings
const settings = fields<Settings>({
  unit: fallback(unit, defaults.unit),
  rest: fallback(number(0, 86400), defaults.rest),
  barLb: fallback(weight, defaults.barLb),
  barKg: fallback(weight, defaults.barKg),
  displayName: opt(displayName),
  aiModel: opt(aiModel),
  goal: info,
  days: opt(number(1, 7, true)),
  minutes: opt(number(1, 1440)),
  equipment: info,
  gyms: opt(list(gym)),
  gymId: opt(id),
  hidePrivate: opt(bool),
  skipSquats: opt(bool),
  experience: info,
  focus: info,
  exclude: opt(list(name)),
  prefer: opt(list(name)),
  pinnedRoutine: opt(id),
  weeklyGoal: opt(number(1, 7, true)),
})
export function normalizedSettings(input: Settings) {
  return settings(input, 'settings')
}
const deleted: Reader<Log['deleted']> = (v, p) => {
  const out: Log['deleted'] = {}
  const items = Object.entries(object(v === undefined ? {} : v, p))
  if (items.length > MAX_ROWS) bad(p, 'Maximum of 50,000 deletion markers.')
  for (const [key, value] of items) {
    const path = child(p, key)
    id(key, path)
    out[key] = time(value, path)
  }
  return out
}
const source = fields<Log>({
  glog: (v, p) => (v === 1 ? 1 : bad(p, 'Use format version “glog: 1”.')),
  workouts: (v, p) => (v === undefined ? [] : list(workout)(v, p)),
  reports: (v, p) => (v === undefined ? [] : list(report)(v, p)),
  entries: (v, p) => (v === undefined ? [] : list(entry)(v, p)),
  routines: (v, p) => (v === undefined ? [] : list(routine)(v, p)),
  settings: (v, p) => settings(v === undefined ? {} : v, p),
  deleted,
})

// Fill only unambiguous gaps in external documents before the regular
// validator runs. Keep strict validation for the log we write to disk.
function completeImport(input: Dict) {
  // An import that relies on filling gaps may be merged, but must never
  // qualify as a complete backup for replacing the device's log.
  let complete = true
  function fill(row: Dict, key: string, value: unknown) {
    if (!missing(row[key])) return
    complete = false
    row[key] = value
  }
  const displayUnit = (input.settings as Dict | undefined)?.unit ?? defaults.unit
  function rows(value: unknown, visit: (row: Dict) => void) {
    if (!Array.isArray(value)) return
    for (const row of value) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      visit(row)
    }
  }
  function omitEmptyId(row: Dict) {
    if (missing(row.id)) {
      complete = false
      delete row.id
    }
  }
  function exercises(row: Dict) {
    omitEmptyId(row)
    if (Array.isArray(row.exercises)) {
      for (const [i, item] of row.exercises.entries()) {
        if (typeof item === 'string') row.exercises[i] = { name: item }
      }
    }
    rows(row.exercises, (move) => {
      fill(move, 'sets', [])
      if (!missing(move.completedSeconds)) fill(move, 'targetSeconds', move.completedSeconds)
      if (!missing(move.targetSeconds)) fill(move, 'unit', displayUnit)
      // An exercise name can document a visit without recording any numbers.
      // Never infer a unit or load convention for measured sets from a name.
      if (
        missing(move.unit) &&
        Array.isArray(move.sets) &&
        move.sets.length === 0 &&
        missing(move.weight) &&
        missing(move.step)
      ) {
        fill(move, 'unit', displayUnit)
        if (typeof move.name === 'string' && move.name.length <= 2048 && missing(move.load))
          fill(move, 'load', loadFor(move.name))
      }
      const body = move.load === 'bodyweight'
      if (body) fill(move, 'unit', displayUnit)
      rows(move.sets, (set) => {
        omitEmptyId(set)
        if (body) fill(set, 'weight', 0)
      })
    })
  }
  rows(input.entries, omitEmptyId)
  rows(input.reports, omitEmptyId)
  rows(input.routines, exercises)
  rows(input.workouts, (row) => {
    fill(row, 'name', 'Workout')
    fill(row, 'exercises', [])
    exercises(row)
  })
  return complete
}

// Fingerprint unlabelled source rows. Sorting keys makes the ID independent
// of YAML formatting. Use the original clock strings before local conversion.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) => {
    if (missing(v)) return undefined // Blank optional YAML fields match omissions.
    if (!v || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, v[k]]),
    )
  })
}
function fingerprint(s: string) {
  let a = 0x811c9dc5,
    b = 0x9e3779b9
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193)
    b = Math.imul(b ^ s.charCodeAt(i), 0x5bd1e995)
    b ^= b >>> 15
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}

function validate(input: Dict): Log {
  const log = source(input, '')
  const gyms = log.settings.gyms ?? []
  if (gyms.some((g) => !g.id)) bad('settings.gyms', 'Each gym needs an ID.')
  if (gyms.length > 50) bad('settings.gyms', 'Save up to 50 gyms.')
  if (new Set(gyms.map((g) => g.id)).size !== gyms.length)
    bad('settings.gyms', 'Use a unique ID for each gym.')
  if (new Set(gyms.map((g) => g.name.trim().replace(/\s+/g, ' ').toLowerCase())).size !== gyms.length)
    bad('settings.gyms', 'Use a unique name for each gym.')
  for (const gym of gyms) gym.gear = [...new Set(gym.gear)]
  if (log.settings.gymId && !gyms.some((g) => g.id === log.settings.gymId)) {
    delete log.settings.gymId
    log.settings.equipment = 'Bodyweight'
  }
  if (![...groups, 'deleted'].some((field) => Object.hasOwn(input, field))) {
    bad('YAML', 'Include workouts, reports, entries or routines.')
  }
  const ids = new Set(Object.keys(log.deleted))
  const occurrences = new Map<string, number>()
  let active = false
  for (const group of groups) {
    log[group].forEach((row, i) => {
      const path = group + '[' + i + ']'
      if (!row.id) {
        const key = group + '-' + fingerprint(canonical((input[group] as unknown[])[i]))
        const n = (occurrences.get(key) || 0) + 1
        occurrences.set(key, n)
        row.id = key + '-' + n
      }
      if (ids.has(row.id))
        bad(
          path + '.id',
          group === 'reports'
            ? 'Use one report per source and year. Check for a deletion marker.'
            : 'Duplicate ID or ID already in deleted.',
        )
      ids.add(row.id)
      if ('activity' in row && row.activity && (row.active || row.exercises.length)) {
        bad(
          path + '.activity',
          'Save cardio or sports as a completed workout. Put lifts in a separate workout on the same date.',
        )
      }
      if ('active' in row && row.active) {
        if (active) bad(path + '.active', 'Only one workout may be active.')
        active = true
      }
      if ('start' in row && row.start && row.end && Date.parse(row.end) < Date.parse(row.start)) {
        bad(path + '.end', 'End precedes start. Use full ISO timestamps for overnight sessions.')
      }
      if ('endDate' in row && row.endDate && row.endDate < row.date)
        bad(path + '.endDate', 'End precedes start.')
      if ('current' in row && row.current !== undefined && row.current >= Math.max(1, row.exercises.length)) {
        bad(path + '.current', 'Index is outside the exercise list.')
      }
      if ('exercises' in row) {
        const setIds = new Set<string>()
        row.exercises.forEach((movement, m) => {
          const where = path + '.exercises[' + m + ']'
          if (movement.completedSeconds && (!movement.targetSeconds || group === 'routines'))
            bad(where, 'Record completed time on a timed workout exercise only.')
          if (
            movement.targetSeconds &&
            (movement.sets.length ||
              movement.target ||
              movement.reps ||
              movement.unmeasured ||
              movement.weight != null ||
              movement.load ||
              movement.step ||
              movement.group)
          )
            bad(where, 'Use time alone for cardio. Add sets or reps as a separate exercise.')
          movement.sets.forEach((s, j) => {
            s.id ||= 'set-' + fingerprint(row.id) + '-' + m + '-' + j
            if (setIds.has(s.id)) bad(path + '.exercises[' + m + '].sets[' + j + '].id', 'Duplicate set ID.')
            setIds.add(s.id)
          })
        })
      }
    })
  }
  return log
}

// Remember the scope of a parsed transfer without putting import metadata
// into the log, its YAML backups or newly constructed full documents.
const workoutTransfers = new WeakSet<Log>()
export function transferWith(incoming: Log, changes: Partial<Log>): Log {
  const next = { ...incoming, ...changes }
  if (workoutTransfers.has(incoming)) workoutTransfers.add(next)
  return next
}
export function parse(
  text: string,
  onFullBackup?: (full: boolean) => void,
  onDocument?: (input: Readonly<Dict>) => void,
): Log {
  const { incoming, full } = readJournal(text, false, onDocument)
  onFullBackup?.(full)
  return incoming
}

function backupKey(value: unknown) {
  if (typeof value !== 'string' || !validApiKey(value))
    bad('settings.openRouterApiKey', 'Use a valid OpenRouter API key or omit this field.')
  return value
}

// Transfer credentials stay outside the log, including when replacing all data.
export function parseBackup(text: string, onDocument?: (input: Readonly<Dict>) => void) {
  return readJournal(text, true, onDocument)
}

function readJournal(text: string, allowKey: boolean, onDocument?: (input: Readonly<Dict>) => void) {
  let input: Dict
  try {
    preflight(text)
    // Duplicate checking is linear in readNode, including large deletion maps.
    const doc = parseDocument(text, {
      schema: 'core',
      resolveKnownTags: false,
      merge: false,
      uniqueKeys: false,
      stringKeys: true,
    })
    const issue = doc.errors[0] || doc.warnings[0]
    if (issue) {
      // Syntax errors normally quote nearby source lines.
      if (text.includes('openRouterApiKey') || text.includes('sk-or-'))
        bad('YAML', 'Invalid YAML. Check the formatting of your backup.')
      bad('YAML', issue.message.slice(0, 400))
    }
    if (doc.directives.yaml.version !== '1.2') bad('YAML', 'Use YAML 1.2.')
    input = object(readNode(doc.contents), 'YAML')
  } catch (error) {
    if (error instanceof RangeError)
      bad('YAML', 'File is too complex. Use the structure shown in the example.')
    throw error
  }
  const controls = input.settings as Dict | undefined
  let apiKey: string | undefined
  if (controls && Object.hasOwn(controls, 'openRouterApiKey')) {
    if (!allowKey) bad('settings.openRouterApiKey', 'Open the backup in Data to review this key.')
    apiKey = backupKey(controls.openRouterApiKey)
    delete controls.openRouterApiKey
  }
  onDocument?.(input)
  const complete = completeImport(input)
  const log = validate(input)
  if (Object.hasOwn(input, 'workouts') && Object.keys(input).length === 2) workoutTransfers.add(log)
  const full =
    complete &&
    [...sections, 'deleted'].every((k) => Object.hasOwn(input, k)) &&
    !!controls &&
    Object.keys(defaults).every((k) => Object.hasOwn(controls, k))
  if (apiKey && !full) bad('settings.openRouterApiKey', 'Only full backups may include an API key.')
  return { incoming: log, full, ...(apiKey ? { apiKey } : {}) }
}

// Glog stores only block mappings, lists and JSON-compatible scalars. A small
// emitter for this subset avoids constructing an entire YAML syntax tree on
// every logged set. Quote all strings and keys supplied by the user.
function emit(value: unknown, depth: number, quoteKeys = false): string {
  const pad = '  '.repeat(depth)
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'
    return value.map((item) => '- ' + emit(item, depth + 1)).join('\n' + pad)
  }
  if (value !== null && typeof value === 'object') {
    const lines = Object.entries(value).map(([key, v]) => {
      const body = emit(v, depth + 1, key === 'deleted')
      const block = typeof v === 'object' && body !== '[]' && body !== '{}'
      return (quoteKeys ? JSON.stringify(key) : key) + (block ? ':\n' + pad + '  ' : ': ') + body
    })
    return lines.join('\n' + pad) || '{}'
  }
  return JSON.stringify(value)
}
export function stringify(log: Log): string {
  return serialize(validate(log))
}

export function stringifyBackup(log: Log, key?: string): string {
  const data = validate(log)
  if (data.settings.aiModel === undefined)
    data.settings = normalizedSettings({ ...data.settings, aiModel: models[0].id })
  if (key === undefined) return serialize(data)
  const settings = { ...data.settings, openRouterApiKey: backupKey(key) }
  return serialize({ ...data, settings })
}

function serialize(log: Log) {
  const text = emit(log, 0) + '\n'
  // Large, unusually dense documents must remain readable by our importer.
  // Smaller exports cannot exhaust the token budget of the emitted subset.
  if (text.length > MAX_TOKENS) preflight(text)
  else size(text)
  return text
}

function label(row: Row) {
  if ('year' in row) return row.source + ' · ' + row.year + ' recap'
  return ('date' in row ? row.date + ' · ' : '') + row.name.slice(0, 80)
}

function sameName(a: Row, b: Row) {
  return 'name' in a && 'name' in b ? a.name === b.name : label(a) === label(b)
}

// A workout-only export intentionally leaves some fields out. Re-importing
// the exact projection should never create a conflict or erase private notes.
function sameProjection(current: Log, incoming: Log, local: Row, contents: string) {
  if (!workoutTransfers.has(incoming) || !('date' in local && 'exercises' in local) || local.active)
    return false
  const projected = publicWorkouts({ ...current, workouts: [local] }).workouts[0]
  return canonical(projected) === contents
}

export function sameWorkout(current: Log, incoming: Log, local: Session, row: Session) {
  const contents = canonical(row)
  return canonical(local) === contents || sameProjection(current, incoming, local, contents)
}

// Record-level merge. Clocks on two devices can disagree, so never replace
// a different record solely because one timestamp looks newer.
export function merge(current: Log, incoming: Log, prefer: 'local' | 'incoming' = 'local') {
  const rows = new Map<string, { group: Group; row: Row }>()
  const log = blank()
  log.settings = { ...current.settings }
  log.deleted = { ...current.deleted }
  const conflictDetails: string[] = []
  let added = 0,
    duplicates = 0,
    removed = 0,
    changed = 0,
    tombstones = 0
  for (const group of groups) {
    for (const row of current[group]) rows.set(row.id, { group, row })
  }
  for (const group of groups) {
    for (const row of incoming[group]) {
      const old = rows.get(row.id)
      if (old) {
        const contents = canonical(row)
        if (
          old.group === group &&
          (canonical(old.row) === contents || sameProjection(current, incoming, old.row, contents))
        ) {
          duplicates++
          continue
        }
        conflictDetails.push(
          'Edited · ' + label(old.row) + (sameName(old.row, row) ? '' : ' → ' + label(row)),
        )
        if (prefer === 'local') continue
        changed++
      } else if (Object.hasOwn(log.deleted, row.id)) {
        conflictDetails.push('Deleted locally · ' + label(row))
        if (prefer === 'local') continue
        delete log.deleted[row.id]
        added++
      } else added++
      rows.set(row.id, { group, row })
    }
  }
  for (const [key, stamp] of Object.entries(incoming.deleted)) {
    const old = rows.get(key)
    if (old) {
      conflictDetails.push('Deleted in file · ' + label(old.row))
      if (prefer === 'local') continue
      rows.delete(key)
      removed++
    } else if (Object.hasOwn(log.deleted, key)) {
      if (Date.parse(stamp) <= Date.parse(log.deleted[key])) continue
      tombstones++
    } else tombstones++
    log.deleted[key] = stamp
  }
  for (const { group, row } of rows.values()) {
    const collection: Row[] = log[group]
    collection.push(structuredClone(row))
  }
  const active = log.workouts.filter((w) => w.active)
  if (active.length > 1) {
    const keep = (prefer === 'local' ? current : incoming).workouts.find((w) => w.active)?.id
    const other = active.find((w) => w.id !== keep)!
    conflictDetails.push('Two active workouts · save ' + label(other) + ' to history')
    other.active = false
    if (prefer === 'incoming') changed++
  }
  return {
    log,
    added,
    duplicates,
    removed,
    changed,
    tombstones,
    conflicts: conflictDetails.length,
    conflictDetails,
  }
}
