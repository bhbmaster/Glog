import { uid, type LiftSet, type Movement, type Session } from './model'

type Row = {
  index: number
  name: string
  count: number
  reps: number
  weight?: number
  error?: string
}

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
export function batchPlan(w: Session, index: number | 'day', override?: { weight: number; reps: number }) {
  const rows: Row[] = []
  let total = 0
  w.exercises.forEach((m, i) => {
    if (index !== 'day' && index !== i) return
    const count = remaining(m)
    if (count === 0) return
    const values = index !== 'day' && override ? override : m
    const reps = values.reps ?? 8
    const weight = m.load === 'bodyweight' ? 0 : values.weight
    const error = count == null ? 'Check the number of sets.' : issue(m, reps, weight)
    rows.push({ index: i, name: m.name, count: count ?? 0, reps, weight, ...(error ? { error } : {}) })
    total += count ?? 0
  })
  return { rows, total }
}

/** Validate the whole confirmation against the current workout before writing any sets. */
export function applyBatch(w: Session, plan: ReturnType<typeof batchPlan>): void {
  const seen = new Set<number>()
  let total = 0
  for (const row of plan.rows) {
    const m = w.exercises[row.index]
    if (row.error) throw new Error(row.error)
    if (
      !m ||
      m.name !== row.name ||
      seen.has(row.index) ||
      !positiveInt(row.count) ||
      remaining(m) !== row.count ||
      issue(m, row.reps, row.weight)
    ) {
      throw new Error('Review the remaining sets again before logging.')
    }
    seen.add(row.index)
    total += row.count
  }
  if (total !== plan.total) throw new Error('Review the remaining sets again before logging.')
  if (!total) return
  // Reject large imported targets that would exceed the YAML list item limit before allocating IDs.
  if (total > 250_000) throw new Error('Too many sets. Check the plan targets.')
  const sets = plan.rows.map(({ count, weight, reps }) =>
    Array.from({ length: count }, (): LiftSet => ({
      id: uid(),
      type: 'work',
      weight: weight!,
      reps,
      planned: true,
    })),
  )
  plan.rows.forEach((row, i) => w.exercises[row.index].sets.push(...sets[i]))
  delete w.restAt
}
