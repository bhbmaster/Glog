import { convert, volume, type Entry, type Session, type Unit } from './model'
import { loggedSeconds, movementKey } from './stats'

export type Metric = 'days' | 'sets' | 'volume' | 'hours' | 'protein' | 'calories'
type Totals = Partial<Record<Metric, number>>
type Peak = { name: string; reps: number; days: Set<string>; weight: number }

function summarize(sessions: Session[], meals: Entry[], unit: Unit, peaks?: Map<string, Map<number, Peak>>) {
  const sums: Totals = {}
  const dates = new Set<string>()
  for (const s of sessions) {
    dates.add(s.date)
    const seconds = loggedSeconds(s)
    if (seconds != null) sums.hours = (sums.hours ?? 0) + seconds / 3600
    for (const m of s.exercises) {
      if (m.unmeasured) sums.sets = (sums.sets ?? 0) + m.unmeasured
      for (const row of m.sets) {
        if (row.type === 'warmup') continue
        sums.sets = (sums.sets ?? 0) + 1
        if (row.weight <= 0 || m.load === 'bodyweight' || m.load === 'assisted') continue
        sums.volume = (sums.volume ?? 0) + volume(m, row, unit)
        if (!peaks) continue
        const key = movementKey(m)
        const byRep = peaks.get(key) ?? new Map<number, Peak>()
        peaks.set(key, byRep)
        const suffix = m.load === 'each' ? ' · per hand' : m.load === 'added' ? ' · added' : ''
        const best = byRep.get(row.reps) ?? {
          name: m.name + suffix,
          reps: row.reps,
          days: new Set<string>(),
          weight: 0,
        }
        best.days.add(s.date)
        best.weight = Math.max(best.weight, convert(row.weight, m.unit, unit))
        byRep.set(row.reps, best)
      }
    }
  }
  if (dates.size) sums.days = dates.size
  for (const key of ['protein', 'calories'] as const) {
    const days = new Set<string>()
    let total = 0
    for (const food of meals) {
      if (food[key] == null) continue
      total += food[key]
      days.add(food.date)
    }
    if (days.size) sums[key] = total / days.size
  }
  return sums
}

function through(year: number, cutoff: string) {
  // Clamp the leap day only when it has no counterpart in this year.
  if (cutoff === '02-29' && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1) return year + '-02-28'
  return year + '-' + cutoff
}

function period(sessions: Session[], meals: Entry[], unit: Unit, year: number, cutoff: string) {
  const end = through(year, cutoff)
  const within = (row: { date: string }) => row.date >= year + '-01-01' && row.date <= end
  const workouts = sessions.filter(within)
  const foods = meals.filter(within)
  const peaks = new Map<string, Map<number, Peak>>()
  const totals = summarize(workouts, foods, unit, peaks)
  const months = Array.from({ length: Number(cutoff.slice(0, 2)) }, (_, i) => {
    const matches = (row: { date: string }) => Number(row.date.slice(5, 7)) === i + 1
    return summarize(workouts.filter(matches), foods.filter(matches), unit)
  })
  return { year, end, totals, months, peaks }
}

type Period = ReturnType<typeof period>
function comparePeaks(current: Period, prior: Period) {
  // Pick the most frequently repeated rep count in both years before
  // looking at the weights. A rare lucky set cannot choose the range.
  const rows = []
  for (const [id, byRep] of current.peaks) {
    const earlier = prior.peaks.get(id)
    if (!earlier) continue
    const pairs = []
    for (const [reps, now] of byRep) {
      const then = earlier.get(reps)
      if (!then || Math.min(now.days.size, then.days.size) < 2) continue
      pairs.push({
        now,
        then,
        matched: Math.min(now.days.size, then.days.size),
        total: now.days.size + then.days.size,
      })
    }
    if (!pairs.length) continue
    const { now, then } = pairs.sort(
      (a, b) => b.matched - a.matched || b.total - a.total || a.now.reps - b.now.reps,
    )[0]
    rows.push({
      id,
      name: now.name,
      reps: now.reps,
      now: now.weight,
      then: then.weight,
      change: Math.round((now.weight - then.weight) * 10) / 10,
    })
  }
  return rows.sort((a, b) => a.change - b.change || a.name.localeCompare(b.name))
}

export function compareYears(sessions: Session[], entries: Entry[], unit: Unit, selection?: number) {
  const complete = sessions.filter((s) => !s.active)
  if (!complete.length) return
  const meals = entries.filter((e) => e.kind === 'meal' && e.status !== 'planned' && e.status !== 'skipped')
  const latest = complete.reduce((last, s) => (s.date > last ? s.date : last), '')
  const first = complete.reduce((start, s) => (s.date < start ? s.date : start), latest)
  const firstByYear = new Map<number, string>()
  for (const s of complete) {
    const year = Number(s.date.slice(0, 4))
    const date = firstByYear.get(year)
    if (!date || s.date < date) firstByYear.set(year, s.date)
  }
  const available = [...firstByYear.keys()].sort((a, b) => b - a)
  // A rolling one-year log often spans two calendar years with no overlap.
  const cutoffFor = (year: number) => (year === available[0] ? latest.slice(5) : '12-31')
  const earlier = (year: number) =>
    available.filter((y) => y < year && firstByYear.get(y)! <= through(y, cutoffFor(year)))
  const years = available.filter((year, index) =>
    index === 0 ? earlier(year).length > 0 : index < available.length - 1,
  )
  if (!years.length) return
  const year = selection && years.includes(selection) ? selection : years[0]
  const cutoff = cutoffFor(year)
  const prior = earlier(year).slice(0, 2)
  const windows = [year, ...prior].map((y) => period(complete, meals, unit, y, cutoff))
  const strength = comparePeaks(windows[0], windows[1])
  return { years, windows, strength, first }
}

export type AnnualComparison = NonNullable<ReturnType<typeof compareYears>>
