import { availableAt, presetGear } from './equipment'
import { catalog } from './exercises'
import { volume, type Log, type Movement } from './model'
import { involved, muscles, type Muscle } from './recovery'
import { dayNumber, movementKey, shift, threeYearStart } from './stats'
import { exerciseKey, todayDefaults } from './todayPlan'

export const loadRanges = ['7d', '4wk', '12wk', '1yr', '3yr'] as const
export type LoadRange = (typeof loadRanges)[number]
export type LoadMetric = 'volume' | 'sets'
type Amount = { volume: number; sets: number }
type Contribution = Amount & { movement: Movement }
export type MuscleLoad = Amount & {
  muscle: Muscle
  days: Map<string, Amount>
  sources: Map<string, Contribution>
}

function rangeStart(end: string, range: LoadRange) {
  if (range === '3yr') return threeYearStart(end)
  if (range === '1yr') {
    const start = new Date(end + 'T00:00:00Z')
    start.setUTCFullYear(start.getUTCFullYear() - 1)
    return shift(start.toISOString().slice(0, 10), end.endsWith('-02-29') ? 0 : 1)
  }
  return shift(end, 1 - { '7d': 7, '4wk': 28, '12wk': 84 }[range])
}

function add(to: Amount, weight: number, sets: number) {
  to.volume += weight
  to.sets += sets
}

// Allocate each pound or kilogram once. Set counts answer a different question:
// how many working sets targeted this muscle, including compound movements?
export function muscleLoad(log: Log, end: string, range: LoadRange) {
  const start = rangeStart(end, range)
  const rows = new Map<Muscle, MuscleLoad>(
    muscles.map((muscle) => [muscle, { muscle, volume: 0, sets: 0, days: new Map(), sources: new Map() }]),
  )
  const unmapped = { volume: 0, sets: 0 }
  for (const session of log.workouts) {
    const { date } = session
    if (session.active || session.activity || date < start || date > end) continue
    for (const movement of session.exercises) {
      if (movement.completedSeconds) continue
      const work = movement.sets.filter((s) => s.type !== 'warmup')
      const sets = work.length + (movement.unmeasured ?? 0)
      if (!sets) continue
      const weight = work.reduce((sum, s) => sum + volume(movement, s, log.settings.unit), 0)
      const { primary } = involved(movement.name)
      if (!primary.length) {
        add(unmapped, weight, sets)
        continue
      }
      const share = weight / primary.length
      const key = movementKey(movement)
      for (const muscle of primary) {
        const row = rows.get(muscle)!
        const day = row.days.get(date) ?? { volume: 0, sets: 0 }
        const source = row.sources.get(key) ?? { movement, volume: 0, sets: 0 }
        add(row, share, sets)
        add(day, share, sets)
        add(source, share, sets)
        row.days.set(date, day)
        row.sources.set(key, source)
      }
    }
  }
  return { start, end, range, rows: Array.from(rows.values()), unmapped }
}

export type LoadReport = ReturnType<typeof muscleLoad>

export function muscleTrend(row: MuscleLoad, metric: LoadMetric, report: LoadReport) {
  const { start, end, range } = report
  const span = range === '3yr' ? 28 : range === '1yr' || range === '12wk' ? 7 : 1
  // Start from the right so the latest point always covers a full interval.
  const length = dayNumber(end) - dayNumber(start) + 1
  const points = []
  for (let offset = 0; offset < length; offset += span) {
    const date = shift(end, -offset)
    const count = Math.min(span, length - offset)
    let sum = 0
    for (let d = 0; d < count; d++) sum += row.days.get(shift(date, -d))?.[metric] ?? 0
    points.push({ date, from: shift(date, 1 - count), val: sum || undefined })
  }
  return { span, points: points.reverse() }
}

export function muscleExercises(log: Log, muscle: Muscle) {
  const prefs = todayDefaults(log)
  const gym = log.settings.gyms?.find((g) => g.id === prefs.gymId)
  const gear = gym?.gear ?? presetGear(prefs.equipment)
  const exclude = new Set(prefs.exclude.map(exerciseKey))
  return {
    gym: gym?.name ?? prefs.equipment,
    exercises: catalog.filter(
      ({ name }) =>
        involved(name).primary.includes(muscle) &&
        !exclude.has(exerciseKey(name)) &&
        !(prefs.skipSquats && /squat/i.test(name)) &&
        availableAt(name, gear),
    ),
  }
}
