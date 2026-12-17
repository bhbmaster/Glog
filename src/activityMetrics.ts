import { newestSession, type ActivityDetails, type Session, type Unit } from './model'
import { dayNumber, loggedSeconds } from './stats'

const meters = { mi: 1609.344, km: 1000, m: 1, yd: 0.9144 }
type DistanceUnit = 'mi' | 'km'

function positive(value?: number): value is number {
  return value != null && Number.isFinite(value) && value > 0
}

export function distanceIn(a: ActivityDetails, unit: DistanceUnit): number | undefined {
  if (!a.distanceUnit || !positive(a.distance)) return
  const converted = (a.distance * meters[a.distanceUnit]) / meters[unit]
  return positive(converted) ? converted : undefined
}

function sourceUnit(a: ActivityDetails) {
  return a.distanceUnit === 'mi' || a.distanceUnit === 'yd' ? 'mi' : 'km'
}

export function formatPace(secondsPerUnit: number, unit: DistanceUnit) {
  if (!positive(secondsPerUnit)) return ''
  const n = Math.round(secondsPerUnit)
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0') + ' /' + unit
}

export function formatSpeed(speed: number, unit: DistanceUnit) {
  if (!positive(speed)) return ''
  return speed.toLocaleString('en-US', { maximumFractionDigits: 1 }) + (unit === 'mi' ? ' mph' : ' km/h')
}

export function paceText(activity: ActivityDetails, seconds?: number): string {
  const unit = sourceUnit(activity)
  const distance = distanceIn(activity, unit)
  return distance && positive(seconds) ? formatPace(seconds / distance, unit) : ''
}

export function speedText(activity: ActivityDetails, seconds?: number): string {
  const unit = sourceUnit(activity)
  const distance = distanceIn(activity, unit)
  return distance && positive(seconds) ? formatSpeed((distance * 3600) / seconds, unit) : ''
}

type Completed = Session & { activity: ActivityDetails }
export type ActivityRow = {
  session: Completed
  seconds?: number
  distance?: number
  key: string
  workoutName?: string
}

export function activityRows(sessions: Session[], unit: Unit): ActivityRow[] {
  const rows: ActivityRow[] = []
  for (const s of sessions) {
    if (s.active) continue
    if (!s.activity) {
      // Repeated intervals of the same type share one point and open the
      // original workout. Only time spent on this activity goes on its chart.
      const segments = new Map<string, { name: string; seconds: number }>()
      for (const m of s.exercises) {
        if (!positive(m.completedSeconds)) continue
        const key = 'cardio/' + m.name.trim().toLowerCase()
        const segment = segments.get(key) ?? { name: m.name.trim(), seconds: 0 }
        segment.seconds += m.completedSeconds
        segments.set(key, segment)
      }
      for (const [key, { name, seconds }] of segments) {
        rows.push({
          session: {
            id: s.id,
            date: s.date,
            start: s.start,
            name,
            exercises: [],
            activity: { category: 'cardio' },
            seconds,
          },
          workoutName: s.name,
          key,
          seconds,
        })
      }
      continue
    }
    const seconds = loggedSeconds(s)
    rows.push({
      session: s as Completed,
      seconds: positive(seconds) ? seconds : undefined,
      distance: distanceIn(s.activity, unit === 'lb' ? 'mi' : 'km'),
      key: s.activity.category + '/' + s.name.trim().toLowerCase(),
    })
  }
  return rows.sort((a, b) => newestSession(b.session, a.session))
}

// Sum only paired observations for rates. A run with distance but no time
// and a separate timed run can contribute to totals but never to each other's pace.
export function activityTotals(rows: ActivityRow[]) {
  const workouts = new Set<string>()
  const timed = new Set<string>()
  let measured = 0,
    paired = 0
  let seconds = 0,
    distance = 0,
    pairedTime = 0,
    pairedDistance = 0
  const types = new Set<string>()
  const modes = new Map<string, number>()
  const dates = new Set<string>()
  const extras: Partial<Record<'floors' | 'steps' | 'calories', number>> = {}
  const observations = { floors: 0, steps: 0, calories: 0 }
  for (const row of rows) {
    const { session, key } = row
    workouts.add(session.id)
    types.add(key)
    dates.add(session.date)
    const mode = session.activity.mode
    if (mode) modes.set(mode, (modes.get(mode) ?? 0) + 1)
    for (const key of ['floors', 'steps', 'calories'] as const) {
      const v = session.activity[key]
      if (v != null && Number.isFinite(v) && v >= 0) {
        extras[key] = (extras[key] ?? 0) + v
        observations[key]++
      }
    }
    if (row.seconds != null) {
      seconds += row.seconds
      timed.add(session.id)
    }
    if (row.distance != null) {
      distance += row.distance
      measured++
    }
    if (row.distance && row.seconds) {
      paired++
      pairedTime += row.seconds
      pairedDistance += row.distance
    }
  }
  // Comparing running and cycling pace in one rate would be misleading.
  const comparable = paired > 0 && types.size === 1
  return {
    count: workouts.size,
    days: dates.size,
    seconds: timed.size ? seconds : undefined,
    distance: measured ? distance : undefined,
    pace: comparable ? pairedTime / pairedDistance : undefined,
    speed: comparable ? (pairedDistance * 3600) / pairedTime : undefined,
    timed: timed.size,
    measured,
    paired,
    modes,
    ...extras,
    observations,
  }
}

export function activityDays(rows: ActivityRow[]) {
  const groups = new Map<string, ActivityRow[]>()
  for (const row of rows) {
    const date = row.session.date
    if (!groups.has(date)) groups.set(date, [])
    groups.get(date)!.push(row)
  }
  // Use a trailing week to distinguish consistent attendance from isolated
  // days, which would otherwise appear as a flat line of one workout.
  const buckets = [...groups].map(([date, list]) => ({ date, list, ...activityTotals(list) }))
  let start = 0
  let weekly = 0
  return buckets.map((bucket) => {
    while (dayNumber(bucket.date) - dayNumber(buckets[start].date) >= 7) weekly -= buckets[start++].count
    weekly += bucket.count
    return { ...bucket, weekly }
  })
}
