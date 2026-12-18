import type { Movement, Session } from './model'
import { liftSignals, type workingSets } from './stats'

type BlockRun = { id: string; name: string; sessions: Session[]; repeated: boolean }

// Progress supplies sessions oldest first. An untagged visit is outside the
// comparison and doesn't interrupt a block. A different named block does.
export function blockRuns(sessions: readonly Session[]) {
  const runs: BlockRun[] = []
  const seen = new Map<string, BlockRun>()
  for (const session of sessions) {
    const name = session.block?.trim()
    if (!name) continue
    const current = runs.at(-1)
    if (current?.name === name) {
      current.sessions.push(session)
      continue
    }
    const earlier = seen.get(name)
    if (earlier) earlier.repeated = true
    const run = { id: session.id, name, sessions: [session], repeated: !!earlier }
    seen.set(name, run)
    runs.push(run)
  }
  return runs.reverse()
}

type Row = ReturnType<typeof workingSets>[number]
type Metric = 'volume' | 'load' | 'reps' | 'watts' | 'estimate' | 'rir'

export function setValue(row: Row | undefined, movement: Movement, metric: Metric) {
  if (!row) return undefined
  switch (metric) {
    case 'estimate':
      return liftSignals([row], movement).estimate
    case 'load':
      return row.weight
    case 'volume':
      return row.volume
    default:
      return row.set[metric]
  }
}
