import { activities } from './activities'
import { loadFor } from './exercises'
import { blank, day, type Log, type Load, type Session, type Unit } from './model'
import { MAX_BYTES, stringify } from './yaml'

const format = 'Use a Fitbod workout CSV with Date, Exercise, Reps and Weight(kg) or Weight(lb).'
const normalize = (s: string) => s.toLowerCase().replace(/[\s_()]/g, '')
const names = new Map([
  ['exercisename', 'exercise'],
  ['weightlbs', 'weightlb'],
  ['durationseconds', 'durations'],
  ['distancemeters', 'distancem'],
  ['warmup', 'iswarmup'],
  ['notes', 'note'],
])
const supported = new Set([
  'date',
  'exercise',
  'reps',
  'weightkg',
  'weightlb',
  'durations',
  'distancem',
  'incline',
  'resistance',
  'iswarmup',
  'note',
  'multiplier',
])

// A numeric field may be padded. A quoted Note may include commas,
// embedded quotes or even newlines. Keep physical line numbers for errors.
function* rows(csv: string) {
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let line = 1,
    first = 1,
    quoted = false,
    closed = false,
    value = ''
  let cells: string[] = []
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n'
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          value += c
          i++
        } else {
          quoted = false
          closed = true
        }
      } else {
        value += c
        if (c === '\n') line++
      }
    } else if (c === ',' || c === '\n') {
      cells.push(value.trim())
      if (cells.length > 64) throw Error('Too many columns in Fitbod row ' + first + '.')
      value = ''
      closed = false
      if (c === '\n') {
        if (cells.some(Boolean)) yield { cells, line: first }
        cells = []
        first = ++line
      }
    } else if (!closed && c === '"' && !value.trim()) {
      quoted = true
      value = ''
    } else if (c === '"' || (closed && !/\s/.test(c))) {
      throw Error('Check the quotes on Fitbod row ' + line + '.')
    } else value += c
    if (value.length > 16384) throw Error('Field too long on Fitbod row ' + first + '.')
  }
  if (quoted) throw Error('Unclosed quote on Fitbod row ' + first + '.')
}

function header(cells: string[]) {
  const keys = cells.map(normalize).map((k) => names.get(k) ?? k)
  if (!['date', 'exercise', 'reps'].every((k) => keys.includes(k))) throw Error(format)
  if (keys.includes('weightkg') === keys.includes('weightlb'))
    throw Error(format + ' Include one weight column with an explicit unit.')
  if (keys.length !== new Set(keys).size) throw Error('Duplicate columns in the Fitbod CSV.')
  if (keys.some((key) => ['workoutname', 'setorder', 'weight', 'weightunit', 'settype'].includes(key)))
    throw Error('This looks like another workout format. Use the AI conversion prompt or a Fitbod export.')
  return keys
}

// Use just the header to distinguish pasted CSV from YAML or a report URL.
export function isFitbodCsv(text: string) {
  try {
    const first = text.trimStart().split(/[\r\n]/, 1)[0]
    if (first.length > 65536 || !first.includes(',')) return false
    header(rows(first).next().value?.cells ?? [])
    return true
  } catch {
    return false
  }
}

function timestamp(value: string, warnings: Set<string>) {
  const parts =
    /^(\d{4}-\d\d-\d\d)(?:[ T]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?)\s*(Z|[+-]\d\d:?\d\d)?)?$/.exec(
      value,
    )
  if (
    !parts ||
    !Number.isFinite(Date.parse(parts[1])) ||
    new Date(parts[1]).toISOString().slice(0, 10) !== parts[1]
  )
    throw Error('Expected a valid date and optional time, such as 2026-06-01 15:30:00 +0000.')
  const [, printed, clock, offset] = parts
  if (!clock) {
    warnings.add('Rows without a time are grouped by date. Check for multiple workouts on one day.')
    return { key: printed, date: printed }
  }
  const zone = offset?.length === 5 ? offset.slice(0, 3) + ':' + offset.slice(3) : (offset ?? '')
  const local = printed + 'T' + clock
  const instant = new Date(local + zone)
  if (!Number.isFinite(instant.getTime()) || (!zone && instant.getHours() !== +clock.slice(0, 2)))
    throw Error('Invalid workout time or time zone.')
  if (!zone) warnings.add('Times without a zone use this device’s local time.')
  const date = day(instant)
  if (date !== printed)
    warnings.add(
      'Some timestamps fall on a different calendar day in this device’s time zone. Review the dates.',
    )
  const start = instant.toISOString()
  return { key: zone ? start : local, date, start }
}

const byName = new Map(activities.map((a) => [a.name.toLowerCase(), a]))
const aliases = new Map([
  ['bike', 'cycling'],
  ['biking', 'cycling'],
  ['run', 'running'],
  ['walk', 'walking'],
  ['rowing machine', 'rowing'],
  ['stair climber', 'stair machine'],
  ['stairmaster', 'stair machine'],
  ['elliptical machine', 'elliptical'],
  ['stationary cycling', 'stationary bike'],
])
// Exact equivalents only. Picker search terms like "barbell" and "shoulder"
// are too broad to decide whether two lifts should share a history.
const liftNames = new Map([
  ['barbell bench press', 'Bench press'],
  ['dumbbell bicep curl', 'Dumbbell curl'],
  ['dumbbell biceps curl', 'Dumbbell curl'],
  ['barbell bicep curl', 'Barbell curl'],
  ['barbell biceps curl', 'Barbell curl'],
  ['dumbbell lateral raise', 'Lateral raise'],
  ['dumbbell front raise', 'Front raise'],
  ['dumbbell hammer curl', 'Hammer curl'],
  ['barbell back squat', 'Squat'],
  ['back squat', 'Squat'],
  ['wide grip pull up', 'Wide-grip pull-up'],
  ['narrow grip pull up', 'Narrow-grip pull-up'],
])
type Workout = {
  lift: Session
  activities: Map<string, { session: Session; rows: number; unpaired: boolean }>
}
function append(holder: { note?: string }, text: string) {
  if (!text) return
  holder.note = holder.note ? holder.note + '\n' + text : text
  if (holder.note.length > 16384) throw Error('Combined exercise notes exceed 16,384 characters.')
}

export function parseFitbod(csv: string): { log: Log; warnings: string[] } {
  if (csv.length > MAX_BYTES || new TextEncoder().encode(csv).length > MAX_BYTES)
    throw Error('Split the Fitbod CSV into files up to 12 MiB.')
  if (/[\x00\ufffd]/.test(csv)) throw Error('Choose a UTF-8 Fitbod CSV.')
  const input = rows(csv)
  const keys = header(input.next().value?.cells ?? [])
  const unit: Unit = keys.includes('weightkg') ? 'kg' : 'lb'
  const warnings = new Set<string>()
  if (keys.some((key) => !supported.has(key)))
    warnings.add('Extra CSV columns were ignored. Check the imported fields against your original export.')
  if (!keys.includes('iswarmup')) warnings.add('No warm-up column. Measured sets count as working sets.')
  const workouts = new Map<string, Workout>()
  let count = 0
  for (const { cells, line } of input) {
    if (++count > 50000) throw Error('Split the Fitbod CSV into batches of up to 50,000 rows.')
    try {
      if (cells.length !== keys.length)
        throw Error('Expected ' + keys.length + ' columns. Check commas and quotes.')
      const get = (key: string) => cells[keys.indexOf(key)] ?? ''
      const number = (key: string, signed = false) => {
        const raw = get(key)
        if (!raw) return
        const n = Number(raw)
        if (
          !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ||
          !Number.isFinite(n) ||
          Math.abs(n) > Number.MAX_SAFE_INTEGER ||
          (!signed && n < 0)
        )
          throw Error('Invalid ' + key + '.')
        return n
      }
      const original = get('exercise')
      if (!original || original.length > 2048 || /[\x00-\x1f]/.test(original))
        throw Error('Check the exercise name.')
      const name = liftNames.get(original.toLowerCase().replace(/-/g, ' ')) ?? original
      const { date, start, key } = timestamp(get('date'), warnings)
      const reps = number('reps'),
        weight = number('weight' + unit, true)
      const seconds = number('durations'),
        meters = number('distancem'),
        factor = number('multiplier')
      if (reps != null && (!Number.isInteger(reps) || reps > 10000)) throw Error('Invalid rep count.')
      if (weight != null && Math.abs(weight) > 100000) throw Error('Weight exceeds 100,000.')
      const flag = get('iswarmup')
      if (flag && !/^(true|false|0|1|yes|no)$/i.test(flag)) throw Error('Check the warm-up flag.')
      const warmup = /^(true|1|yes)$/i.test(flag)
      const id = 'fitbod-' + key
      const base = { date, source: 'Fitbod', ...(start && { start }) }
      let group = workouts.get(key)
      if (!group) {
        group = { lift: { ...base, id, name: 'Fitbod workout', exercises: [] }, activities: new Map() }
        workouts.set(key, group)
      }
      const note = [get('note')]
      if (number('incline', true)) note.push('Incline ' + get('incline'))
      if (number('resistance')) note.push('Resistance ' + get('resistance'))
      const details = () => note.filter(Boolean).join(' · ')
      const lower = name.toLowerCase()
      const activity = byName.get(aliases.get(lower) ?? lower)
      if (activity && !(reps && weight)) {
        let item = group.activities.get(activity.name)
        if (!item) {
          item = {
            session: {
              ...base,
              id: id + '-' + activity.name,
              name: activity.name,
              exercises: [],
              activity: { category: activity.category },
            },
            rows: 0,
            unpaired: false,
          }
          group.activities.set(activity.name, item)
        }
        const s = item.session
        item.rows++
        if (seconds) s.seconds = (s.seconds ?? 0) + seconds
        if (meters) {
          s.activity!.distance = (s.activity!.distance ?? 0) + meters
          s.activity!.distanceUnit = 'm'
        }
        if (!!seconds !== !!meters) item.unpaired = true
        if (warmup) note.push('Warm-up')
        if (reps) note.push(reps + ' reps')
        if (weight) note.push(weight + ' ' + unit)
        append(s, details())
        continue
      }
      // Apply a pair multiplier only when the exported factor
      // and the exercise agree.
      const known = loadFor(name)
      const assisted = known === 'assisted' || /\bassisted\b/i.test(name)
      const paired = known === 'each' || /\b(dumbbells?|kettlebells?)\b/i.test(name)
      let load: Load = 'total'
      if (assisted) load = 'assisted'
      else if (known === 'bodyweight' || known === 'added') load = weight ? 'added' : 'bodyweight'
      else if ((factor === 2 && paired) || (factor == null && known === 'each')) load = 'each'
      const list = group.lift.exercises
      let move = list.at(-1)
      if (!move || move.name !== name || move.load !== load) {
        move = { name, unit, load, sets: [] }
        if (name !== original) {
          move.note = 'Fitbod exercise · ' + original
          warnings.add('Some lifts use equivalent Glog names. The original names are in exercise notes.')
        }
        list.push(move)
      }
      if (meters) note.push(meters + ' m')
      if (
        weight &&
        factor != null &&
        factor !== 1 &&
        !(load === 'each' && factor === 2) &&
        !(assisted && factor === 0)
      ) {
        note.push('Fitbod multiplier ' + factor)
        warnings.add(
          'Unrecognized volume multipliers are in notes. Check loads before comparing totals with Fitbod.',
        )
      }
      if (reps && weight != null && (weight >= 0 || assisted) && (factor !== 0 || !weight || assisted)) {
        const text = details()
        move.sets.push({
          id: id + '-' + list.length + '-' + (move.sets.length + 1),
          weight: Math.abs(weight),
          reps,
          ...(warmup && { type: 'warmup' as const }),
          ...(seconds && { seconds }),
          ...(text && { note: text }),
        })
      } else {
        if (warmup) note.push('Warm-up')
        if (reps) note.push(reps + ' reps')
        if (weight) note.push(weight + ' ' + unit)
        if (seconds) note.push(seconds + ' s')
        if (!warmup && (reps || seconds || meters)) move.unmeasured = (move.unmeasured ?? 0) + 1
        append(move, details())
        warnings.add(
          'Incomplete rows and timed holds keep available details in exercise notes and add no lifting volume.',
        )
      }
    } catch (error) {
      throw Error('Fitbod row ' + line + ' — ' + (error instanceof Error ? error.message : 'Invalid data.'))
    }
  }
  if (!workouts.size) throw Error('No workouts in the Fitbod CSV.')
  const log = blank()
  for (const { lift, activities } of workouts.values()) {
    if (lift.exercises.length) log.workouts.push(lift)
    for (const { session, rows, unpaired } of activities.values()) {
      if (lift.exercises.length || activities.size > 1) {
        delete session.start
        warnings.add(
          'Mixed sessions list each activity separately on the same day. Activity start times are unknown.',
        )
      }
      if (rows > 1 && unpaired && session.seconds && session.activity?.distance) {
        // Never derive a pace across rows with different measurement coverage.
        append(session, 'Recorded distance (partial time or distance) ' + session.activity.distance + ' m')
        delete session.activity.distance
        delete session.activity.distanceUnit
        warnings.add(
          'Some intervals lack time or distance. Their distance is in notes to avoid misleading pace.',
        )
      }
      log.workouts.push(session)
    }
  }
  stringify(log) // Same schema and size limits as a local save.
  return { log, warnings: [...warnings] }
}
