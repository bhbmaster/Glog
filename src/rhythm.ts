import type { Session, Unit } from './model'
import { detailLevel, loggedSeconds, sessionSummary, unmeasuredSets, type Level } from './stats'

/** Days between two YYYY-MM-DD dates, ignoring time zones. */
export const dayGap = (a: string, b: string) =>
  Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
export const addDays = (date: string, n: number) => {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/** Monday = 0 … Sunday = 6, matching the weekly goal. */
export const weekday = (date: string) => (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7

export type CalendarDay = {
  date: string
  level: Level
  sessions: Session[]
  sets: number
  minutes?: number
  /** 1 (light) to 4 (heavy), relative to the other active days in the range. */
  intensity: number
}

// Lifting outranks cardio, which outranks a named-only or bare visit, so a day
// with both a run and a lift shows as a lifting day.
const rank: Level[] = ['sets', 'activity', 'exercises', 'visit']

/**
 * One cell per active date between first and end. Intensity uses logged minutes
 * when the day has any, otherwise working sets, each split into quartiles.
 */
export function calendarDays(sessions: Session[], unit: Unit, first: string, end: string) {
  const days = new Map<string, CalendarDay>()
  for (const s of sessions) {
    if (s.active || s.date < first || s.date > end) continue
    const day = days.get(s.date) ?? { date: s.date, level: 'visit', sessions: [], sets: 0, intensity: 1 }
    day.sessions.push(s)
    const level = detailLevel(s)
    if (rank.indexOf(level) < rank.indexOf(day.level)) day.level = level
    day.sets += sessionSummary(s, unit).sets + unmeasuredSets(s)
    const seconds = loggedSeconds(s)
    if (seconds) day.minutes = (day.minutes ?? 0) + seconds / 60
    days.set(s.date, day)
  }
  const quartiles = (values: number[]) => {
    const sorted = values.filter((v) => v > 0).sort((a, b) => a - b)
    return [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(q * (sorted.length - 1))] ?? 0)
  }
  const list = [...days.values()]
  const byTime = quartiles(list.map((d) => d.minutes ?? 0))
  const bySets = quartiles(list.filter((d) => d.minutes == null).map((d) => d.sets))
  for (const d of list) {
    const [value, cut] = d.minutes != null ? [d.minutes, byTime] : [d.sets, bySets]
    d.intensity = value > 0 ? 1 + cut.filter((c) => value > c).length : 2
  }
  return days
}

export type Run = { length: number; from: string; to: string }

/** Longest stretch of consecutive active days, and longest stretch without one. */
export function runs(active: Iterable<string>, first: string, end: string) {
  const dates = [...new Set(active)].filter((d) => d >= first && d <= end).sort()
  let streak: Run | undefined
  let rest: Run | undefined
  let start = dates[0]
  for (let i = 0; i < dates.length; i++) {
    const next = dates[i + 1]
    if (next && dayGap(dates[i], next) === 1) continue
    const length = dayGap(start, dates[i]) + 1
    if (!streak || length > streak.length) streak = { length, from: start, to: dates[i] }
    start = next
  }
  // Breaks run between active days and include the open stretch before the end.
  // Days before the first active day are before you started, not a break.
  const bounds = dates.length ? [...dates, addDays(end, 1)] : []
  for (let i = 1; i < bounds.length; i++) {
    const length = dayGap(bounds[i - 1], bounds[i]) - 1
    if (length > 0 && (!rest || length > rest.length))
      rest = { length, from: addDays(bounds[i - 1], 1), to: addDays(bounds[i], -1) }
  }
  // Rates count from the first active day so a new log isn't diluted by empty months.
  const tracked = dates.length ? dayGap(dates[0], end) + 1 : 0
  return { streak, rest, active: dates.length, tracked }
}

export const timeBands = [
  { label: 'Early', hours: '5–8 am', from: 5 },
  { label: 'Morning', hours: '8–11 am', from: 8 },
  { label: 'Midday', hours: '11 am–2 pm', from: 11 },
  { label: 'Afternoon', hours: '2–5 pm', from: 14 },
  { label: 'Evening', hours: '5–8 pm', from: 17 },
  { label: 'Night', hours: '8 pm–5 am', from: 20 },
] as const

/** Index into timeBands for a local hour of the day. */
export const bandOf = (hour: number) => (hour < 5 ? 5 : timeBands.findLastIndex((b) => hour >= b.from))

/**
 * Weekday × time-of-day counts from each session's recorded start, in this
 * device's time zone. Sessions without a start count toward weekdays only.
 */
export function punchcard(sessions: Session[], first: string, end: string) {
  const grid = Array.from({ length: 7 }, () => Array<number>(timeBands.length).fill(0))
  const days = Array<number>(7).fill(0)
  let timed = 0,
    total = 0
  for (const s of sessions) {
    if (s.active || s.date < first || s.date > end) continue
    const d = weekday(s.date)
    days[d]++
    total++
    const at = s.start ? new Date(s.start) : undefined
    if (!at || Number.isNaN(at.getTime())) continue
    grid[d][bandOf(at.getHours())]++
    timed++
  }
  let top = { day: -1, band: -1, count: 0 }
  grid.forEach((row, day) =>
    row.forEach((count, band) => {
      if (count > top.count) top = { day, band, count }
    }),
  )
  const busiest = days.indexOf(Math.max(...days))
  return { grid, days, timed, total, top, busiest }
}
