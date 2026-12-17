import type { LiftSet, Log, Movement } from './model'
import { recordSets } from './stats'
import { nfmt } from './training'

// Match completed, comparable sets only. A first set establishes a baseline.
export function recordHint(log: Log, move: Movement, set: LiftSet) {
  if (set.type === 'warmup') return
  const records = recordSets(
    log.workouts.filter((w) => !w.active),
    move,
    move.unit,
  )
  const earlier = move.sets
    .slice(
      0,
      move.sets.findIndex((s) => s.id === set.id),
    )
    .filter((s) => s.type !== 'warmup')
  if (!records.length) return
  if (move.load === 'bodyweight') {
    const best = records.at(-1)!.reps
    if (set.reps > best && !earlier.some((s) => s.reps >= set.reps))
      return move.name + ' · New best of ' + set.reps + ' reps'
    return
  }
  const best = records.find((row) => row.reps === set.reps)
  if (!best) return
  const assisted = move.load === 'assisted'
  const better = (weight: number) => (assisted ? set.weight + 0.001 < weight : set.weight > weight + 0.001)
  if (!better(best.weight) || earlier.some((s) => s.reps === set.reps && !better(s.weight))) return
  const improvement = nfmt(Math.abs(set.weight - best.weight)) + ' ' + move.unit
  return (
    move.name +
    ' · ' +
    set.reps +
    '-rep best · ' +
    (assisted
      ? improvement + ' less assistance'
      : '+' + improvement + (move.load === 'each' ? ' per hand' : ''))
  )
}
