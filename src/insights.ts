import type { Entry, Log, Session, Unit } from './model'
import { newestSession } from './model'
import { logged } from './overlays'
import { involved, type Muscle } from './recovery'
import { dayNumber, movementKey, recordSets, sessionSummary, shift } from './stats'

/** A common evidence-based range of weekly working sets per muscle for growth. */
export const SET_RANGE = [10, 20] as const

export const groups = {
  push: ['Chest', 'Shoulders', 'Triceps'],
  pull: ['Upper back', 'Lats', 'Biceps'],
  upper: ['Chest', 'Shoulders', 'Triceps', 'Upper back', 'Lats', 'Biceps', 'Forearms'],
  lower: ['Glutes', 'Quads', 'Hamstrings', 'Calves', 'Adductors'],
} satisfies Record<string, Muscle[]>

/**
 * Working sets split across push, pull, upper and lower body. Each set is
 * divided evenly among its primary muscles, so a compound lift counts once in
 * total. Abs and lower back sit outside both pairs.
 */
export function balance(log: Log, start: string, end: string) {
  const totals = { push: 0, pull: 0, upper: 0, lower: 0, core: 0, sets: 0 }
  for (const s of log.workouts) {
    if (s.active || s.activity || s.date < start || s.date > end) continue
    for (const m of s.exercises) {
      if (m.completedSeconds) continue
      const sets = m.sets.filter((t) => t.type !== 'warmup').length + (m.unmeasured ?? 0)
      const { primary } = involved(m.name)
      if (!sets || !primary.length) continue
      totals.sets += sets
      const share = sets / primary.length
      for (const muscle of primary) {
        for (const g of ['push', 'pull', 'upper', 'lower'] as const)
          if ((groups[g] as Muscle[]).includes(muscle)) totals[g] += share
        if (muscle === 'Abs' || muscle === 'Lower back') totals.core += share
      }
    }
  }
  return totals
}

/** Sum logged sleep on each date so a short nap doesn't replace the whole night. */
export function sleepHours(entries: Entry[]) {
  const hours = new Map<string, number>()
  for (const e of entries) {
    if (e.kind !== 'sleep' || !logged(e) || e.amount == null || !(e.amount > 0)) continue
    const u = e.unit?.trim().toLowerCase()
    if (u && ['h', 'hr', 'hours', 'min', 'minutes'].includes(u))
      hours.set(e.date, (hours.get(e.date) ?? 0) + e.amount / (u.startsWith('m') ? 60 : 1))
  }
  // Imports can bypass the daily form's 24-hour limit. Keep invalid totals
  // out of the fit and the chart's hourly axis without changing the log.
  for (const [date, total] of hours) if (total > 24) hours.delete(date)
  return hours
}

export function correlation(xs: number[], ys: number[]) {
  const n = xs.length
  if (n < 3) return
  const mx = xs.reduce((a, b) => a + b, 0) / n,
    my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0,
    sxx = 0,
    syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my)
    sxx += (xs[i] - mx) ** 2
    syy += (ys[i] - my) ** 2
  }
  if (!sxx || !syy) return
  return { r: sxy / Math.sqrt(sxx * syy), slope: sxy / sxx, intercept: my - (sxy / sxx) * mx }
}

/**
 * Pairs the sleep logged on a date with that day's lifting volume. Only days
 * with both readings count, so rest days don't drag the comparison to zero.
 */
export function sleepVolume(sessions: Session[], entries: Entry[], unit: Unit, start: string, end: string) {
  const sleep = sleepHours(entries)
  const volume = new Map<string, number>()
  for (const s of sessions) {
    if (s.active || s.date < start || s.date > end) continue
    const v = sessionSummary(s, unit).volume
    if (v > 0) volume.set(s.date, (volume.get(s.date) ?? 0) + v)
  }
  const pairs = [...volume]
    .filter(([date]) => sleep.has(date))
    .map(([date, v]) => ({ date, sleep: sleep.get(date)!, volume: v }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const fit = correlation(
    pairs.map((p) => p.sleep),
    pairs.map((p) => p.volume),
  )
  const mean = (list: typeof pairs) =>
    list.length ? list.reduce((a, p) => a + p.volume, 0) / list.length : undefined
  const rested = pairs.filter((p) => p.sleep >= 7),
    short = pairs.filter((p) => p.sleep < 7)
  return {
    pairs,
    fit,
    rested: mean(rested),
    short: mean(short),
    restedDays: rested.length,
    shortDays: short.length,
  }
}

export type LiftRecord = {
  session: Session
  name: string
  key: string
  reps: number
  weight: number
  previous: number
}

/**
 * Every session that beat a lift's best load at an exact rep count, using the
 * same rules as Rep records. A lift's first session sets the baseline only, and
 * a session reports its best improvement once per lift. Assisted lifts improve
 * by using less help. Bodyweight lifts have no load to compare.
 */
export function recordTimeline(sessions: Session[], unit: Unit, maxReps = 12) {
  const best = new Map<string, Map<number, number>>()
  const records: LiftRecord[] = []
  const ordered = sessions.filter((s) => !s.active).sort((a, b) => newestSession(b, a))
  for (const session of ordered) {
    const seen = new Set<string>()
    for (const m of session.exercises) {
      if (m.load === 'bodyweight') continue
      const key = movementKey(m)
      if (seen.has(key)) continue
      seen.add(key)
      const assisted = m.load === 'assisted'
      const better = (a: number, b: number) => (assisted ? a < b : a > b)
      // Collapse repeated attempts before changing the baseline. Otherwise
      // an earlier set in this workout can become its own previous record.
      const rows = recordSets([session], m, unit).filter(
        (r) => r.reps > 0 && r.reps <= maxReps && (assisted || r.weight > 0),
      )
      if (!rows.length) continue
      const lift = best.get(key) ?? new Map<number, number>()
      let top: LiftRecord | undefined
      for (const { reps, weight } of rows) {
        const prev = lift.get(reps)
        if (prev == null || better(weight, prev)) {
          lift.set(reps, weight)
          // A new rep count is a first reading, not an improvement.
          if (prev != null && (!top || Math.abs(weight - prev) > Math.abs(top.weight - top.previous)))
            top = { session, name: m.name.trim(), key, reps, weight, previous: prev }
        }
      }
      best.set(key, lift)
      if (top) records.push(top)
    }
  }
  return records
}

/**
 * A least-squares line through recent estimated one-rep maxes, extended ahead.
 * The band is ± one standard deviation of the residuals. Needs at least four
 * sessions spread over three weeks.
 */
export function projection(points: { date: string; val?: number }[], lookback = 84, ahead = 56) {
  const valid = points.filter((p): p is { date: string; val: number } => p.val != null)
  const last = valid.at(-1)
  if (!last) return
  const from = shift(last.date, 1 - lookback)
  const recent = valid.filter((p) => p.date >= from)
  const xs = recent.map((p) => dayNumber(p.date) - dayNumber(last.date))
  if (recent.length < 4 || -xs[0] < 21) return
  const ys = recent.map((p) => p.val)
  const n = xs.length,
    mx = xs.reduce((a, b) => a + b, 0) / n,
    my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0,
    sxx = 0
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my)
    sxx += (xs[i] - mx) ** 2
  }
  const slope = sxy / sxx,
    intercept = my - slope * mx
  const future = intercept + slope * ahead
  if (future <= 0 || intercept <= 0) return
  const sd = Math.sqrt(
    ys.reduce((a, y, i) => a + (y - (intercept + slope * xs[i])) ** 2, 0) / Math.max(1, n - 2),
  )
  return {
    recent,
    from: recent[0].date,
    last: last.date,
    target: shift(last.date, ahead),
    now: intercept,
    future,
    perMonth: slope * 30.44,
    sd,
  }
}
