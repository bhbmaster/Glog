import { loggedSeconds, movementKey, reportedExercises } from './stats'
import {
  convert,
  newestSession,
  day,
  iso,
  match,
  uid,
  volume,
  type Session,
  type Routine,
  type Movement,
  type Log,
  type Unit,
  type LiftSet,
} from './model'
import { catalog, loadFor } from './exercises'
export function lift(name: string, unit: Unit): Movement {
  const load = loadFor(name)
  return {
    name,
    unit,
    load,
    sets: [],
    target: 3,
    reps: 8,
    step: unit === 'lb' ? 5 : 2.5,
    weight: load === 'bodyweight' ? 0 : unit === 'lb' ? 45 : 20,
  }
}
export function starter(unit: Unit): Routine {
  const list = ['Bench press', 'Barbell row', 'Shoulder press', 'Lat pulldown']
  return {
    name: 'Upper body',
    id: 'starter',
    exercises: list.map((name, i) => ({
      ...lift(name, unit),
      weight: undefined,
      reps: [8, 8, 10, 10][i],
    })),
  }
}
// Imported dates use the workout's calendar day, even across time zones.
export function completedWorkouts(workouts: Session[], through = day()) {
  return workouts.filter((w) => !w.active && w.date <= through)
}

// Only suggest names for a visit. No load amounts, targets or sets carry over.
export function visitPicks(log: Log, through = day()) {
  const { unit, prefer, exclude, skipSquats, pinnedRoutine } = log.settings
  const key = (name: string) =>
    name
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, ' ')
  const omit = new Set(exclude?.map(key))
  const items: Movement[] = []
  function add(name: string, load = loadFor(name)) {
    const id = key(name)
    if (!omit.has(id) && !(skipSquats && /squat/i.test(name))) {
      items.push({ name: name.trim(), load, unit, sets: [] })
      omit.add(id)
    }
    return items.length === 4
  }
  for (const workout of completedWorkouts(log.workouts, through).reverse().sort(newestSession)) {
    for (const m of reportedExercises(workout)) {
      if (!m.targetSeconds && add(m.name, m.load ?? 'total')) return items
    }
  }
  for (const name of prefer ?? []) if (add(name)) return items
  const pinned = log.routines.find((r) => r.id === pinnedRoutine)
  for (const m of pinned?.exercises ?? []) {
    if (!m.targetSeconds && add(m.name, m.load ?? 'total')) return items
  }
  for (const m of catalog) if (add(m.name, m.load)) break
  return items
}
export function history(log: Log, m: Movement, omit = '') {
  return completedWorkouts(log.workouts)
    .filter((w) => w.id !== omit)
    .reverse()
    .sort(newestSession)
    .flatMap((w) =>
      w.exercises
        .filter((e) => match(e, m) && e.sets.some((s) => s.type !== 'warmup'))
        .map((e) => ({ w, e })),
    )
}
export function previousOccurrence(log: Log, m: Movement, occurrence: number) {
  const checked = new Set<Session>()
  for (const { w } of history(log, m)) {
    if (checked.has(w)) continue
    checked.add(w)
    const row = w.exercises.filter((e) => !e.targetSeconds && match(e, m))[occurrence]
    if (row?.sets.some((s) => s.type !== 'warmup')) return row
  }
}
export function template(r: Routine | Session, log: Log): Movement[] {
  const occurrences = new Map<string, number>()
  return r.exercises.map((m) => {
    if (m.targetSeconds) {
      const { completedSeconds, ...plan } = m
      return { ...plan, sets: [] }
    }
    const key = movementKey(m)
    const ordinal = occurrences.get(key) ?? 0
    occurrences.set(key, ordinal + 1)
    const last = previousOccurrence(log, m, ordinal)
    const { unmeasured: _completed, ...spec } = m
    const target = m.sets.filter((s) => s.type !== 'warmup')
    const set = target[0] || last?.sets.find((s) => s.type !== 'warmup')
    const defaultWeight = set ? convert(set.weight, target.length ? m.unit : last!.unit, m.unit) : undefined
    return {
      ...spec,
      sets: [],
      target: Math.min(10_000, target.length + (m.unmeasured ?? 0)) || m.target || 3,
      reps: target[0]?.reps || m.reps || set?.reps || 8,
      weight:
        target[0]?.weight ??
        m.weight ??
        (defaultWeight != null ? Math.round(defaultWeight * 100) / 100 : undefined),
    }
  })
}
export function session(r: Routine | Session, log: Log): Session {
  return {
    id: uid(),
    name: r.name,
    date: day(),
    start: iso(),
    current: 0,
    active: true,
    block: r.block,
    exercises: template(r, log),
  }
}
export function elapsed(s: Session, now = Date.now()) {
  return loggedSeconds(s, now) ?? 0
}
export function fmt(n: number) {
  const s = Math.max(0, Math.floor(n))
  return (
    (s >= 3600 ? Math.floor(s / 3600) + ':' : '') +
    String(Math.floor(s / 60) % 60).padStart(2, '0') +
    ':' +
    String(s % 60).padStart(2, '0')
  )
}
export function sum(s: Session, u: Unit) {
  return s.exercises.reduce((n, m) => n + m.sets.reduce((v, t) => v + volume(m, t, u), 0), 0)
}
export function nfmt(n: number) {
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}
export function done(m: Movement) {
  return m.sets.filter((s) => s.type !== 'warmup').length + (m.unmeasured ?? 0)
}
export function addSet(w: Session, index: number, set: LiftSet) {
  const m = w.exercises[index]
  m.sets.push(set)
  if (set.type !== 'warmup') m.weight = set.weight
  w.restAt = set.time
  w.current = index
  w.updated = iso()
  if (m.group && set.type !== 'warmup') {
    const candidates = w.exercises
      .map((_, i) => (i + index + 1) % w.exercises.length)
      .filter((i) => {
        const e = w.exercises[i]
        return e.group === m.group && done(e) < (e.target || 3)
      })
    if (candidates.length) {
      w.current = candidates[0]
      if (w.current > index) delete w.restAt
    }
  }
}
export function end(w: Session) {
  w.seconds = elapsed(w)
  w.end = iso()
  w.updated = iso()
  delete w.active
  delete w.pausedAt
  delete w.restAt
  delete w.current
}
export { sample } from './demo'
