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
