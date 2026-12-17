import {
  convert,
  day,
  iso,
  match,
  uid,
  volume,
  blank,
  type Session,
  type Routine,
  type Movement,
  type Log,
  type Unit,
  type LiftSet,
} from './model'
import { loadFor } from './exercises'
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
      weight: (unit === 'lb' ? [135, 95, 65, 85] : [60, 40, 30, 40])[i],
      reps: [8, 8, 10, 10][i],
    })),
  }
}
export function history(log: Log, m: Movement, omit = '') {
  return log.workouts
    .filter((w) => !w.active && w.id !== omit)
    .sort((a, b) => (b.start || b.date).localeCompare(a.start || a.date))
    .flatMap((w) =>
      w.exercises
        .filter((e) => match(e, m) && e.sets.some((s) => s.type !== 'warmup'))
        .map((e) => ({ w, e })),
    )
}
export function template(r: Routine | Session, log: Log): Movement[] {
  return r.exercises.map((m) => {
    const last = history(log, m)[0]?.e
    const target = m.sets.filter((s) => s.type !== 'warmup')
    const set = target[0] || last?.sets.find((s) => s.type !== 'warmup')
    const defaultWeight = set ? convert(set.weight, target.length ? m.unit : last!.unit, m.unit) : undefined
    return {
      ...m,
      sets: [],
      target: target.length || m.target || 3,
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
  return (
    s.seconds ??
    (s.start && (s.active || s.end)
      ? Math.max(
          0,
          Math.floor(
            ((s.pausedAt ? Date.parse(s.pausedAt) : s.end ? Date.parse(s.end) : now) -
              Date.parse(s.start)) /
              1000,
          ) - (s.pausedSeconds || 0),
        )
      : 0)
  )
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
  return m.sets.filter((s) => s.type !== 'warmup').length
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
export function sample(): Log {
  const log = blank()
  for (let d = 0; d < 56; d++) {
    const date = new Date()
    date.setDate(date.getDate() - d)
    date.setHours(10, 0, 0, 0)
    const i = Math.floor(d / 7),
      dt = day(date)
    if (d % 2 === 0)
      log.entries.push({
        id: uid(),
        date: dt,
        name: 'Weight',
        kind: 'body',
        unit: 'lb',
        amount: Math.round((181 + i * 0.45 + Math.sin(d)) * 10) / 10,
      })
    if (d % 6 !== 0)
      log.entries.push({
        id: uid(),
        date: dt,
        name: 'Daily meals',
        kind: 'meal',
        calories: 2310 + d * 3,
        protein: 152 + (d % 11),
        carbs: 286,
        fat: 65,
      })
    if (d % 7 === 0 || d % 7 === 3) {
      const upper = d % 7 === 0
      const dtw: Session = {
        id: uid(),
        date: dt,
        name: upper ? 'Upper body' : 'Lower body',
        seconds: 2060 + i * 67,
        start: date.toISOString(),
        block: i < 4 ? 'Build' : 'Base',
        exercises: [],
      }
      const names = upper
        ? ['Bench press', 'Barbell row', 'Shoulder press', 'Lat pulldown']
        : ['Squat', 'Deadlift', 'Leg curl']
      dtw.exercises = names.map((name, k) => {
        const weight = upper ? [185, 145, 90, 100][k] - 5 * i : [245, 275, 95][k] - 5 * i
        return {
          ...lift(name, 'lb'),
          weight,
          sets: [8, 8, 7].map((reps, j) => ({
            id: uid(),
            weight,
            reps: reps - (j && d % 3 === 1 ? 1 : 0),
            time: new Date(+date + 1000 * (k * 410 + 120 * j + 90)).toISOString(),
          })),
        }
      })
      log.workouts.push(dtw)
    }
  }
  return log
}
