import { convert, day, type Entry, type Movement, type Session, type Unit } from './model'
import { shift } from './stats'

function reading(e: Entry): e is Entry & { amount: number } {
  return (
    e.kind === 'body' &&
    e.status !== 'planned' &&
    e.status !== 'skipped' &&
    (!e.qualifier || e.qualifier === '=') &&
    e.amount != null &&
    Number.isFinite(e.amount) &&
    e.amount > 0
  )
}

function units(e: Entry) {
  return e.unit?.trim().toLowerCase().replace(/\.$/, '')
}

export function weightIn(e: Entry, unit: Unit): number | undefined {
  if (!reading(e) || !/^(weight|body[ _-]?(weight|mass)|scale weight|bw)$/i.test(e.name.trim())) return
  const u = units(e)
  if (!u) return
  if (/^(lbs?|pounds?)$/.test(u)) return convert(e.amount, 'lb', unit)
  if (/^(kgs?|kilograms?)$/.test(u)) return convert(e.amount, 'kg', unit)
  if (/^(g|grams?)$/.test(u)) return convert(e.amount / 1000, 'kg', unit)
  if (/^(st|stones?)$/.test(u)) return convert(e.amount * 14, 'lb', unit)
}

export function heightCm(e: Entry): number | undefined {
  if (!reading(e) || !/^(height|body[ _-]?height|stature)$/i.test(e.name.trim())) return
  const u = units(e)
  if (!u) return
  if (/^(cm|centimet(er|re)s?)$/.test(u)) return e.amount
  if (/^(m|met(er|re)s?)$/.test(u)) return e.amount * 100
  if (/^(mm|millimet(er|re)s?)$/.test(u)) return e.amount / 10
  if (/^(in|inch(es)?|"|″)$/.test(u)) return e.amount * 2.54
  if (/^(ft|foot|feet|'|′)$/.test(u)) return e.amount * 30.48
}

export function formatHeight(cm: number, unit: Unit): string {
  if (unit === 'kg') return Math.round(cm * 10) / 10 + ' cm'
  // Round before splitting, so 71.99 inches displays as 6 ft 0 in.
  const tenths = Math.round((cm / 2.54) * 10)
  return Math.floor(tenths / 120) + ' ft ' + (tenths % 120) / 10 + ' in'
}

type Body = { weight?: Entry; height?: Entry }

// Use the source calendar date, then actual instants to order mixed time zones.
// A dated reading with no timestamp sorts before timed readings on the same day.
export function latestBody(entries: Entry[], onDate = day(), throughTime?: string): Body {
  const latest: Body = {}
  const now = Date.now()
  const today = day(new Date(now))
  const until = throughTime ? Math.min(Date.parse(throughTime), now) : now
  const times = { weight: -Infinity, height: -Infinity }
  for (const e of entries) {
    if (e.kind !== 'body' || e.date > today || e.date > onDate) continue
    const key = weightIn(e, 'kg') != null ? 'weight' : heightCm(e) != null ? 'height' : undefined
    if (!key) continue
    const time = e.time ? Date.parse(e.time) : -Infinity
    if (time > until) continue
    const previous = latest[key]
    if (!previous || e.date > previous.date || (e.date === previous.date && time >= times[key])) {
      latest[key] = e
      times[key] = time
    }
  }
  return latest
}

type WeightWeek = { days: number; mean?: number }

// End on the latest weigh-in, even if it was weeks ago. Match the timeline's
// last reading per day so repeated readings never give one date extra weight.
export function weightWeeks(entries: Entry[], unit: Unit): { current: WeightWeek; previous: WeightWeek } {
  const end = latestBody(entries).weight?.date
  if (!end) return { current: { days: 0 }, previous: { days: 0 } }
  const start = shift(end, -13)
  const split = shift(end, -6)
  const byDay = new Map<string, Entry[]>()
  for (const entry of entries) {
    if (entry.kind !== 'body' || entry.date < start || entry.date > end) continue
    const readings = byDay.get(entry.date)
    if (readings) readings.push(entry)
    else byDay.set(entry.date, [entry])
  }
  const current: number[] = []
  const previous: number[] = []
  for (const [date, readings] of byDay) {
    const last = latestBody(readings).weight
    if (!last) continue
    const week = date >= split ? current : previous
    week.push(weightIn(last, unit)!)
  }
  const summary = (values: number[]): WeightWeek =>
    values.length
      ? { days: values.length, mean: values.reduce((sum, n) => sum + n, 0) / values.length }
      : { days: 0 }
  return { current: summary(current), previous: summary(previous) }
}

/** Compare only external total or paired loads with a weigh-in known at the workout. */
export function relativeLoad(
  entries: Entry[],
  session: Session,
  move: Movement,
  topLoad: number,
  unit: Unit,
) {
  if (!(topLoad > 0) || (move.load && move.load !== 'total' && move.load !== 'each')) return
  const reading = latestBody(entries, session.date, session.start).weight
  if (!reading) return
  const weight = weightIn(reading, unit)
  if (!weight) return
  const load = topLoad * (move.load === 'each' ? 2 : 1)
  return { weight, date: reading.date, load, ratio: load / weight }
}
