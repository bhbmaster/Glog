import { loadFor, catalog, matchesExercise, sameTitle, searchExercises } from './exercises'
import { convert, newestSession, type Load, type Log, type Movement, type Unit } from './model'
import { movementKey } from './stats'
import { completedWorkouts } from './training'

export const loadNames: Record<Load, string> = {
  total: 'Total weight',
  each: 'Each dumbbell',
  bodyweight: 'Bodyweight',
  added: 'Added weight',
  assisted: 'Assistance',
}

export function renamedMovement(m: Movement, name: string): Partial<Movement> {
  return m.sets.length || m.name.trim().toLowerCase() === name.trim().toLowerCase()
    ? { name }
    : { name, load: loadFor(name), weight: undefined, step: undefined }
}

export type Choice = Pick<Movement, 'name' | 'load'> & { recent?: boolean }

// Last actual working set wins. The name and load mode together identify a lift.
// A fresh movement must never inherit IDs, sets, groups or notes from a workout.
export function recentMovements(log: Log) {
  const result = new Map<string, Movement>()
  const sessions = completedWorkouts(log.workouts).reverse().sort(newestSession)
  for (const session of sessions) {
    for (let i = session.exercises.length - 1; i >= 0; i--) {
      const m = session.exercises[i]
      const key = movementKey(m)
      if (result.has(key)) continue
      const last = m.sets.findLast((s) => s.type !== 'warmup')
      if (!last) continue
      result.set(key, {
        name: m.name,
        load: m.load || 'total',
        unit: m.unit,
        weight: last.weight,
        reps: last.reps,
        step: m.step,
        target: 3,
        sets: [],
      })
    }
  }
  return result
}

type Recent = ReturnType<typeof recentMovements>

export function prepareMovement({ name, load = 'total' }: Choice, unit: Unit, recent: Recent): Movement {
  const prev = recent.get(movementKey({ name, load }))
  const weight =
    prev?.weight != null ? Math.round(convert(prev.weight, prev.unit, unit) * 1000) / 1000 : undefined
  return {
    name,
    load,
    unit,
    target: 3,
    sets: [],
    step: prev?.unit === unit && prev.step ? prev.step : unit === 'kg' ? 2.5 : 5,
    weight: load === 'bodyweight' ? 0 : weight,
    reps: prev?.reps || 8,
  }
}

const areaByName = new Map(catalog.map((e) => [e.name.toLowerCase(), e.area]))

export function exerciseChoices(query: string, area: string, recent: Recent): Choice[] {
  const library: Choice[] = searchExercises(query, area || undefined)
  // Handle "assisted wide pull-ups" without making every combination a
  // separate exercise. Keep explicit catalog titles like Weighted dip.
  const modifier = query.match(/\b(assisted|assistance|added(?: weight)?|weighted)\b/i)
  const mode = modifier && (/^assist/i.test(modifier[0]) ? 'assisted' : 'added')
  const focus = modifier ? query.replace(modifier[0], '').trim() : ''
  if (mode && focus) {
    for (const c of searchExercises(focus, area || undefined)) {
      if (c.load !== 'bodyweight') continue
      const prefix = mode === 'added' ? 'Weighted ' : 'Assisted '
      if (!library.some((e) => sameTitle(e.name, prefix + c.name)))
        library.push({ name: c.name, load: mode })
    }
  }
  const picked = new Set<string>()
  const choices: Choice[] = []
  const add = (c: Choice) => {
    const key = movementKey(c)
    if (picked.has(key)) return
    picked.add(key)
    choices.push(c)
  }
  const history: Choice[] = []
  for (const { name, load } of recent.values()) {
    if (area && areaByName.get(name.trim().toLowerCase()) !== area) continue
    if (matchesExercise(name, query) || (mode && load === mode && matchesExercise(name, focus)))
      history.push({ name, load, recent: true })
  }
  // An exact title must beat weaker alias hits, even if those were logged more recently.
  if (query) {
    history.filter((c) => sameTitle(c.name, query)).forEach(add)
    if (library[0] && sameTitle(library[0].name, query)) add(library[0])
  }
  // Keep popular results reachable even with years of custom movements.
  history.slice(0, 4).forEach(add)
  library.slice(0, 8).forEach(add)
  history.slice(4).forEach(add)
  library.slice(8).forEach(add)
  return choices
}
