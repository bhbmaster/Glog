import { convert, match, volume } from './model'
import type { Entry, LiftSet, Movement, Session, Unit } from './model'

export function labKey(e: Entry) {
  // Unit symbols can be case sensitive. Never pool readings from different labs or methods.
  return JSON.stringify([
    e.name.trim().toLowerCase(),
    e.unit?.trim(),
    e.lab?.trim() || e.source?.trim(),
    e.method?.trim(),
  ])
}
export function movementKey(m: Pick<Movement, 'name' | 'load'>) {
  return JSON.stringify([m.name.trim().toLowerCase(), m.load ?? 'total'])
}
export function workingSets(session: Session, unit: Unit, movement?: Movement) {
  return session.exercises.flatMap((m) => {
    if (movement && !match(movement, m)) return []
    return m.sets
      .filter((s) => s.type !== 'warmup')
      .map((set) => ({
        set,
        volume: volume(m, set, unit),
        weight: convert(set.weight, m.unit, unit),
      }))
  })
}
type Row = ReturnType<typeof workingSets>[number]
// Session trend only. A single rep uses the load itself. Multi-rep estimates
// assume a challenging set, so never feed them into prescriptions or records.
export function liftSignals(rows: Row[], move: Movement) {
  const external = !move.load || move.load === 'total' || move.load === 'each'
  let estimate: number | undefined,
    rated = 0,
    sum = 0
  for (const { weight, set } of rows) {
    if (set.type === 'warmup') continue
    if (external && weight > 0 && set.reps <= 10) {
      const value = set.reps === 1 ? weight : weight * (1 + set.reps / 30)
      estimate = Math.max(estimate ?? 0, value)
    }
    if (set.rir != null) {
      rated++
      sum += set.rir
    }
  }
  return { estimate, rir: rated ? sum / rated : undefined, rated }
}

export function summarize(rows: Row[]) {
  let reps = 0,
    volume = 0,
    watts: number | undefined
  for (const { set, volume: v } of rows) {
    reps += set.reps
    volume += v
    if (set.watts != null && (watts === undefined || set.watts > watts)) watts = set.watts
  }
  return { sets: rows.length, reps, volume, ...(watts !== undefined ? { watts } : {}) }
}
export function sessionSummary(session: Session, unit: Unit) {
  return summarize(workingSets(session, unit))
}

export function compare(left: Session, right: Session, movement: Movement, unit: Unit) {
  const a = workingSets(left, unit, movement),
    b = workingSets(right, unit, movement)
  const n = Math.min(a.length, b.length)
  const la = summarize(a.slice(0, n)),
    rb = summarize(b.slice(0, n))
  return { n, left: la.volume, right: rb.volume, leftReps: la.reps, rightReps: rb.reps }
}

export function recordSets(sessions: Session[], movement: Movement, unit: Unit) {
  const best = new Map<number, { reps: number; weight: number; session: Session; set: LiftSet }>()
  for (const session of sessions) {
    for (const { set, weight } of workingSets(session, unit, movement)) {
      const prev = best.get(set.reps)
      if (!prev || (movement.load === 'assisted' ? weight < prev.weight : weight > prev.weight)) {
        best.set(set.reps, { reps: set.reps, weight, session, set })
      }
    }
  }
  return Array.from(best.values()).sort((a, b) => a.reps - b.reps)
}

export function dayNumber(date: string) {
  return Math.round(Date.parse(date + 'T00:00:00Z') / 86400000)
}
export function shift(date: string, days: number) {
  return new Date((dayNumber(date) + days) * 86400000).toISOString().slice(0, 10)
}

export function unmeasuredSets(s: Session) {
  return s.exercises.reduce((count, m) => count + (m.unmeasured ?? 0), 0)
}
export function timedCardioSeconds(s: Session) {
  return s.exercises.reduce((total, m) => total + (m.completedSeconds ?? 0), 0)
}
export function timedSummary(s: Session) {
  const seconds = timedCardioSeconds(s)
  if (!seconds) return ''
  const moves = s.exercises.filter((m) => m.completedSeconds)
  const names = new Set(moves.map((m) => m.name.trim().toLowerCase()))
  const name = names.size === 1 ? moves[0].name.trim() : 'Cardio'
  return name + ' · ' + (seconds < 60 ? seconds + 's' : Math.round(seconds / 6) / 10 + ' min')
}
export function activityLabel(s: Session) {
  const mode = s.activity?.mode
  return mode ? s.name + ' · ' + mode[0].toUpperCase() + mode.slice(1) : s.name
}
export function activitySummary(s: Session) {
  const a = s.activity
  const seconds = loggedSeconds(s)
  const measures = [
    a?.distance != null && a.distanceUnit ? a.distance + ' ' + a.distanceUnit : '',
    seconds != null ? (seconds < 60 ? Math.round(seconds) + 's' : Math.round(seconds / 6) / 10 + ' min') : '',
    a?.floors != null ? a.floors + ' floors' : '',
  ]
  return (
    measures.filter(Boolean).join(' · ') ||
    (a?.category === 'sport' ? 'Sport' : a?.category === 'cardio' ? 'Cardio' : 'Activity')
  )
}

// A completed workout can be useful even when all we know is the date.
export function detailLevel(s: Session) {
  if (s.activity || s.source === 'Glog daily activity') return 'activity'
  if (s.exercises.some((m) => m.sets.length || m.unmeasured)) return 'sets'
  if (s.exercises.some((m) => m.completedSeconds)) return 'activity'
  return s.exercises.some((m) => !m.target && !m.targetSeconds) ? 'exercises' : 'visit'
}

export type Level = ReturnType<typeof detailLevel>
export const levelLabels = {
  activity: 'Activities',
  sets: 'Sets logged',
  exercises: 'Exercises only',
  visit: 'Visit only',
}

// Without a duration or two timestamps there is no measured training time.
// Pass a clock only for a live timer, never for a historical report.
export function elapsedSeconds(s: Session, now?: number) {
  if (s.seconds != null) return s.seconds
  const end = s.pausedAt ?? s.end
  const until = end ? Date.parse(end) : s.active ? now : undefined
  if (!s.start || until == null) return
  return Math.max(0, Math.floor((until - Date.parse(s.start)) / 1000) - (s.pausedSeconds || 0))
}

// Cardio is part of the workout. When the user logs it after the fact,
// the app timer can be much shorter than the time they actually recorded.
export function loggedSeconds(s: Session, now?: number) {
  const elapsed = elapsedSeconds(s, now)
  if (s.active) return elapsed
  const cardio = timedCardioSeconds(s)
  return cardio ? Math.max(elapsed ?? 0, cardio) : elapsed
}

// A visit can name a movement without sets alongside one with recorded sets.
// A target is never evidence of completion, even if the last set is deleted.
// Prefer the measured occurrence if a name appears more than once.
export function recordedMovements(s: Session) {
  const namesOnly = !s.active && detailLevel(s) === 'exercises'
  return s.exercises.filter((m) => {
    if (m.sets.length || m.unmeasured || m.completedSeconds) return true
    if (s.active || m.target || m.targetSeconds) return false
    return namesOnly || (m.reps == null && m.weight == null && m.step == null)
  })
}

export function reportedExercises(s: Session) {
  const names = new Map<string, Movement>()
  for (const m of recordedMovements(s)) {
    const key = m.name.toLowerCase().trim()
    const prior = names.get(key)
    if (!prior || (!prior.sets.length && !prior.unmeasured && !prior.completedSeconds)) names.set(key, m)
  }
  return Array.from(names.values())
}

// Start the day after the third anniversary going back from the last record.
export function threeYearStart(end: string) {
  const first = new Date(end + 'T00:00:00Z')
  const month = first.getUTCMonth()
  first.setUTCFullYear(first.getUTCFullYear() - 3)
  // Feb 29 already rolls over to March 1 when the target year is shorter.
  if (first.getUTCMonth() === month) first.setUTCDate(first.getUTCDate() + 1)
  return first.toISOString().slice(0, 10)
}

export const quarterOf = (date: string) => date.slice(0, 4) + '-Q' + Math.ceil(Number(date.slice(5, 7)) / 3)

export function yearStats(sessions: Session[], unit: Unit, years: 1 | 3 = 1) {
  const completed = sessions.filter((s) => !s.active).sort((a, b) => a.date.localeCompare(b.date))
  const end = completed.at(-1)?.date
  if (!end) return
  const first = years === 3 ? threeYearStart(end) : shift(end, -364)
  const list = completed.filter((s) => s.date >= first)
  const levels = { sets: 0, exercises: 0, visit: 0, activity: 0 }
  const months = new Map<string, typeof levels>()
  const quarters = new Map<string, typeof levels>()
  for (let date = first; date <= end && months.size < 12 * years + 1;) {
    months.set(date.slice(0, 7), { ...levels })
    if (years === 3) quarters.set(quarterOf(date), { ...levels })
    const d = new Date(date + 'T12:00:00Z')
    d.setUTCMonth(d.getUTCMonth() + 1, 1)
    date = d.toISOString().slice(0, 10)
  }
  const exercises = new Map<string, { name: string; count: number; namesOnly: number; ids: Set<string> }>()
  let sets = 0,
    reps = 0,
    volume = 0,
    seconds = 0,
    unmeasured = 0,
    timed = 0
  let hasWeightedSet = false
  for (const s of list) {
    const level = detailLevel(s)
    levels[level]++
    months.get(s.date.slice(0, 7))![level]++
    if (years === 3) quarters.get(quarterOf(s.date))![level]++
    const summary = sessionSummary(s, unit)
    sets += summary.sets
    unmeasured += unmeasuredSets(s)
    reps += summary.reps
    volume += summary.volume
    const duration = loggedSeconds(s)
    if (duration != null) {
      seconds += duration
      timed++
    }
    if (
      s.exercises.some(
        (m) => m.load !== 'bodyweight' && m.load !== 'assisted' && m.sets.some((t) => t.type !== 'warmup'),
      )
    )
      hasWeightedSet = true
    for (const m of reportedExercises(s)) {
      const key = m.name.toLowerCase().trim()
      const row = exercises.get(key) ?? {
        name: m.name.trim(),
        count: 0,
        namesOnly: 0,
        ids: new Set<string>(),
      }
      row.count++
      if (!m.sets.length && !m.unmeasured && !m.completedSeconds) row.namesOnly++
      row.ids.add(s.id)
      exercises.set(key, row)
    }
  }
  const movements = Array.from(exercises.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  )
  return {
    list,
    levels,
    first,
    end,
    months,
    quarters,
    movements,
    sets,
    reps,
    volume,
    seconds,
    timed,
    unmeasured,
    hasWeightedSet,
    days: new Set(list.map((s) => s.date)).size,
  }
}
