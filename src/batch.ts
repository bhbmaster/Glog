import { uid, type LiftSet, type Movement, type Session } from './model'

type Row = {
  index: number
  name: string
  count: number
  reps: number
  weight?: number
  countOnly?: boolean
  error?: string
}

type TimedRow = {
  index: number
  name: string
  targetSeconds: number
  seconds: number
}

type Plan = { rows: Row[]; total: number; timed?: TimedRow[] }

export type SetInput = { weight?: number; reps?: number }

function remaining(m: Movement) {
  const target = m.target ?? 3
  const counted = m.unmeasured ?? 0
  if (!positiveInt(target) || !Number.isSafeInteger(counted) || counted < 0) return
  const logged = m.sets.reduce((n, s) => n + Number(s.type !== 'warmup'), counted)
  return Math.max(0, target - logged)
}

function positiveInt(value: number) {
  return Number.isInteger(value) && value > 0 && value <= 10_000
}

function issue(m: Movement, reps: number, weight?: number) {
  if (!positiveInt(reps)) return 'Enter a whole number of reps from 1 to 10,000.'
  if (m.load === 'bodyweight') return weight === 0 ? undefined : 'Bodyweight uses reps only.'
  // A zero on the stepper can stand for an unset load. Only trust an explicit zero in the plan.
  if (weight == null || (m.weight == null && weight === 0)) return 'Set a starting weight first.'
  if (!Number.isFinite(weight) || weight < 0 || weight > 100_000) return 'Check the weight.'
}

/** Preview only the work still due. A single exercise can use the current steppers. */
export function batchPlan(w: Session, index: number | 'day', override?: SetInput): Plan {
  const rows: Row[] = []
  const timed: TimedRow[] = []
  let total = 0
  w.exercises.forEach((m, i) => {
    if (index !== 'day' && index !== i) return
    if (m.targetSeconds != null) {
      if (m.completedSeconds == null)
        timed.push({ index: i, name: m.name, targetSeconds: m.targetSeconds, seconds: m.targetSeconds })
      return
    }
    const count = remaining(m)
    if (count === 0) return
    const current = index !== 'day' ? override : undefined
    const reps = current ? (current.reps ?? NaN) : (m.reps ?? 8)
    const weight = m.load === 'bodyweight' ? 0 : (current ?? m).weight
    const error = count == null ? 'Check the number of sets.' : issue(m, reps, weight)
    rows.push({ index: i, name: m.name, count: count ?? 0, reps, weight, ...(error ? { error } : {}) })
    total += count ?? 0
  })
  return timed.length ? { rows, total, timed } : { rows, total }
}

/** Keep the routine order in the preview even when cardio and strength alternate. */
export function reviewRows(plan: Plan) {
  const timed = (plan.timed ?? []).map(({ seconds, ...row }) => ({
    ...row,
    minutes: String(Number((seconds / 60).toFixed(3))),
  }))
  return [...plan.rows, ...timed].sort((a, b) => a.index - b.index)
}

export function selectBatch(
  items: ReturnType<typeof reviewRows>,
  skipped: number[],
  countMissing: boolean,
): Plan {
  const rows: Row[] = []
  const timed: TimedRow[] = []
  let total = 0
  for (const item of items) {
    if (skipped.includes(item.index)) continue
    if ('minutes' in item) {
      const { minutes, ...row } = item
      timed.push({ ...row, seconds: Math.round(Number(minutes) * 60) })
    } else {
      rows.push(countMissing && item.weight == null ? { ...item, countOnly: true, error: undefined } : item)
      total += item.count
    }
  }
  return timed.length ? { rows, total, timed } : { rows, total }
}

export function batchSummary(plan: Plan) {
  const seconds = plan.timed?.reduce((n, item) => n + item.seconds, 0) ?? 0
  const sets = plan.total + (plan.total === 1 ? ' set' : ' sets')
  if (!seconds) return sets
  const time =
    seconds % 60
      ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      : seconds / 60 + ' min'
  return plan.total ? sets + ' · ' + time : time
}

/** Validate the whole confirmation against the current workout before writing any sets. */
export function applyBatch(w: Session, plan: Plan): void {
  const seen = new Set<number>()
  for (const row of plan.timed ?? []) {
    const m = w.exercises[row.index]
    if (
      !m ||
      m.name !== row.name ||
      seen.has(row.index) ||
      m.targetSeconds == null ||
      m.targetSeconds !== row.targetSeconds ||
      m.completedSeconds != null ||
      m.sets.length ||
      m.unmeasured ||
      !Number.isInteger(row.seconds) ||
      row.seconds < 1 ||
      row.seconds > 86_400
    ) {
      throw new Error('Review the timed exercises again before logging.')
    }
    seen.add(row.index)
  }
  let total = 0
  for (const row of plan.rows) {
    const m = w.exercises[row.index]
    if (row.error) throw new Error(row.error)
    if (
      !m ||
      m.name !== row.name ||
      m.targetSeconds != null ||
      seen.has(row.index) ||
      !positiveInt(row.count) ||
      remaining(m) !== row.count ||
      (row.countOnly ? m.load === 'bodyweight' || row.weight != null : issue(m, row.reps, row.weight))
    ) {
      throw new Error('Review the remaining sets again before logging.')
    }
    seen.add(row.index)
    total += row.count
  }
  if (total !== plan.total) throw new Error('Review the remaining sets again before logging.')
  if (!seen.size) return
  // Reject large imported targets that would exceed the YAML list item limit before allocating IDs.
  if (total > 250_000) throw new Error('Too many sets. Check the plan targets.')
  const sets = plan.rows.map(({ count, weight, reps, countOnly }) =>
    Array.from({ length: countOnly ? 0 : count }, (): LiftSet => ({
      id: uid(),
      type: 'work',
      weight: weight!,
      reps,
      planned: true,
    })),
  )
  plan.rows.forEach((row, i) => {
    const m = w.exercises[row.index]
    if (row.countOnly) m.unmeasured = (m.unmeasured ?? 0) + row.count
    else m.sets.push(...sets[i])
  })
  for (const row of plan.timed ?? []) w.exercises[row.index].completedSeconds = row.seconds
  delete w.restAt
}
