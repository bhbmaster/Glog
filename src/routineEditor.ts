import { uid, type Movement, type Routine, type Session } from './model'

// The key belongs to one editor row, even when two rows contain the same exercise.
export type RoutineRow = Movement & { rowKey: string; minutes?: string }

export function editorRow(m: Movement): RoutineRow {
  if (m.targetSeconds) {
    const { name, unit, note, targetSeconds } = m
    return {
      rowKey: uid(),
      name,
      unit,
      note,
      sets: [],
      targetSeconds,
      minutes: String(Number((targetSeconds / 60).toFixed(4))),
    }
  }
  return { ...m, rowKey: uid(), target: m.target ?? 3, reps: m.reps ?? 8 }
}

export function savedMovement({ rowKey, minutes, completedSeconds, unmeasured, ...m }: RoutineRow): Movement {
  const name = m.name.trim()
  if (minutes !== undefined) {
    return { name, unit: m.unit, note: m.note, targetSeconds: Math.round(Number(minutes) * 60), sets: [] }
  }
  return { ...m, name, group: m.group?.trim() || undefined, sets: [] }
}

export function swapRow(previous: RoutineRow, replacement: Movement): RoutineRow {
  if (previous.targetSeconds || replacement.targetSeconds) return editorRow(replacement)
  return editorRow({ ...replacement, target: previous.target, group: previous.group })
}

export function applyTargets(rows: RoutineRow[], { target, reps }: RoutineRow) {
  if (!target || !reps) return rows
  return rows.map((row) => (row.targetSeconds ? row : { ...row, target, reps }))
}

export function duplicateRoutine(original: Routine, routines: Routine[]): Routine {
  const names = new Set(routines.filter((r) => r.block === original.block).map((r) => r.name))
  let name: string
  let number = 1
  do {
    const suffix = number === 1 ? ' (copy)' : ' (copy ' + number + ')'
    name = original.name.slice(0, 120 - suffix.length).trimEnd() + suffix
    number++
  } while (names.has(name))
  return { ...original, id: uid(), name, updated: undefined }
}

export function fromWorkout(w: Session): Routine {
  return {
    id: uid(),
    name: w.name,
    block: w.block,
    exercises: w.exercises.map((m) => {
      if (m.targetSeconds) {
        const { name, targetSeconds, unit, note } = m
        return { name, targetSeconds, unit, note, sets: [] }
      }
      const work = m.sets.filter((s) => s.type !== 'warmup')
      const last = work.at(-1)
      return {
        ...m,
        unmeasured: undefined,
        target: Math.min(10_000, work.length + (m.unmeasured ?? 0)) || m.target || 3,
        reps: last?.reps || m.reps || 8,
        weight: last?.weight ?? m.weight,
        sets: [],
      }
    }),
  }
}
