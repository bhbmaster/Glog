import { iso, type Entry, type Log, type Session } from './model'

const finished = (session: Session) => !session.active

// Older Daily logs stored activities alongside meals and measurements.
// Match the completed activity entries that count toward attendance.
export const completedActivity = (entry: Entry) =>
  entry.kind === 'activity' &&
  entry.status !== 'planned' &&
  entry.status !== 'skipped' &&
  !/^(rest|rest day)$/i.test(entry.name.trim())

export function historyCount(log: Log): number {
  return log.workouts.filter(finished).length + log.entries.filter(completedActivity).length
}

export function clearHistory(log: Log): string {
  const stamp = iso()
  function retain<T extends { id: string }>(rows: T[], archived: (row: T) => boolean) {
    return rows.filter((row) => {
      if (!archived(row)) return true
      log.deleted[row.id] = stamp
      return false
    })
  }
  log.workouts = retain(log.workouts, finished)
  log.entries = retain(log.entries, completedActivity)
  return stamp
}

export function restoreHistory(log: Log, before: Log, stamp?: string): void {
  // Record IDs share a namespace. A reimport may already have restored or
  // edited a record, or a full backup may have reused its ID in another list.
  const occupied = new Set<string>()
  for (const rows of [log.workouts, log.entries, log.routines, log.reports])
    for (const row of rows) occupied.add(row.id)

  function restore<T extends { id: string }>(current: T[], prior: T[], archived: (row: T) => boolean) {
    const rows: T[] = []
    let index = 0
    for (const row of prior) {
      // Keep surviving rows in place so ties on the same date keep their order.
      if (current[index]?.id === row.id) rows.push(current[index++])
      else if (archived(row) && !occupied.has(row.id)) {
        // A later deletion or a missing marker supersedes the original clear.
        if (stamp !== undefined && log.deleted[row.id] !== stamp) continue
        rows.push(structuredClone(row))
        occupied.add(row.id)
        delete log.deleted[row.id]
      }
    }
    return rows.concat(current.slice(index))
  }

  log.workouts = restore(log.workouts, before.workouts, finished)
  log.entries = restore(log.entries, before.entries, completedActivity)
}
