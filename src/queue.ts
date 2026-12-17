import { type Log, type Movement, type Routine, type Session, uid, iso } from './model'
import { done } from './training'

export const complete = (m: Movement) => (m.targetSeconds ? !!m.completedSeconds : done(m) >= (m.target ?? 3))

export function nextExercise(rows: Movement[], current: number) {
  for (let step = 1; step < rows.length; step++) {
    const index = (current + step) % rows.length
    if (!complete(rows[index])) return index
  }
  return -1
}

export type Queue = { exercises: Movement[]; current: number }
export function arrange(queue: Queue, index: number, by: -1 | 0 | 1): Queue {
  const exercises = queue.exercises.slice()
  const selected = exercises[queue.current]
  const row = exercises[index]
  if (!row || !exercises[index + by]) return queue
  if (!by && (row.sets.length || row.unmeasured || row.completedSeconds))
    throw Error('Use Edit workout to review logged exercises before removing one.')
  exercises.splice(index, 1)
  if (by) exercises.splice(index + by, 0, row)
  const found = exercises.indexOf(selected)
  return { exercises, current: found < 0 ? Math.max(0, Math.min(index, exercises.length - 1)) : found }
}

export function saveRoutine(log: Log, session: Session, name: string, pin: boolean, existing?: Routine) {
  const result: Routine = {
    id: existing?.id ?? uid(),
    name: name.trim(),
    block: session.block,
    note: existing?.note,
    updated: iso(),
    exercises: session.exercises.map(({ unmeasured, completedSeconds, ...row }) => ({ ...row, sets: [] })),
  }
  if (!result.name || !result.exercises.length) throw Error('Add a name and at least one exercise.')
  if (existing) {
    const index = log.routines.findIndex((r) => r.id === existing.id)
    if (index < 0 || log.routines[index].updated !== existing.updated)
      throw Error('Reopen the changed routine.')
    log.routines[index] = result
  } else log.routines.push(result)
  if (pin) log.settings.pinnedRoutine = result.id
  else if (log.settings.pinnedRoutine === result.id) delete log.settings.pinnedRoutine
  return result
}
