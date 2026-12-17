import type { Log, Movement, Session } from './model'
import { recordedMovements } from './stats'
import { merge, sameWorkout, transferWith } from './yaml'

export type OverlapAction = 'keep' | 'merge' | 'replace' | 'both'
export type Overlap = {
  incoming: Session
  local: Session
  reason: string
  canMerge: boolean
  canReplace: boolean
  canKeepBoth: boolean
  merged?: Session
}

const title = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
const category = (s: Session) =>
  s.activity?.category ?? (s.source === 'Glog daily activity' ? 'daily' : 'lift')
const genericNames =
  /^(workout|gym|gym visit|((functional|traditional) )?strength training|weight training|lifting|training)$/
const generic = (s: Session) =>
  genericNames.test(title(s.name)) || (!!s.source && title(s.name) === title(s.source) + ' workout')
const start = (s: Session) => Date.parse(s.start || '')
const end = (s: Session) => (s.end ? Date.parse(s.end) : start(s) + (s.seconds || 0) * 1000)

function overlapsInTime(a: Session, b: Session) {
  if (!a.start || !b.start) return false
  const first = start(a) <= start(b) ? a : b
  const second = first === a ? b : a
  if (start(first) === start(second)) return true
  // A recorded end is stronger evidence than two similar start times.
  if (end(first) > start(first)) return start(second) < end(first)
  return start(second) - start(first) <= 5 * 60_000
}

// A cardio device may record only one segment of a longer gym workout.
// Ignore planned minutes and repeated intervals of the same activity.
function cardioNames(s: Session) {
  if (s.activity) return s.activity.category === 'cardio' ? [title(s.name)] : []
  return new Set(s.exercises.filter((m) => m.completedSeconds).map((m) => title(m.name)))
}

function compatible(a: Session, b: Session) {
  if (a.date !== b.date || category(a) !== category(b)) return false
  if (category(a) !== 'lift' && title(a.name) !== title(b.name)) return false
  if (a.activity?.mode && b.activity?.mode && a.activity.mode !== b.activity.mode) return false
  return !a.start || !b.start || overlapsInTime(a, b)
}

function matchReason(a: Session, b: Session, names: Set<string>, other: Set<string>) {
  if (!compatible(a, b)) return
  if (a.start && b.start) return 'Overlapping workout times'
  if (title(a.name) === title(b.name) && !generic(a)) return 'Same date and workout name'
  if (!names.size || !other.size) {
    if ((!names.size && generic(a)) || (!other.size && generic(b)))
      return 'Same date with a visit lacking exercise details'
    return
  }
  const [small, large] = names.size < other.size ? [names, other] : [other, names]
  for (const name of small) if (large.has(name)) return 'Same date and exercise · ' + name
}

function fill<T>(target: T, data: T, fields: (keyof T)[]) {
  for (const field of fields) {
    if (target[field] == null && data[field] != null) target[field] = data[field]
  }
}

const workCount = (m: Movement) => m.sets.filter((s) => s.type !== 'warmup').length

// The same three sets may appear in both exports with different identifiers.
// Upgrade a matching prefix only. Never concatenate two versions of the lift.
function enrichMovement(local: Movement, row: Movement) {
  fill(local, row, ['note'])
  if (row.targetSeconds || local.targetSeconds) {
    if (row.targetSeconds && local.targetSeconds) fill(local, row, ['completedSeconds'])
    else if (
      row.targetSeconds &&
      !local.sets.length &&
      !local.unmeasured &&
      !local.target &&
      !local.reps &&
      local.weight == null &&
      !local.step &&
      !local.group
    ) {
      delete local.load
      fill(local, row, ['targetSeconds', 'completedSeconds'])
    }
    return
  }
  if (row.sets.length && !local.sets.length && local.weight == null && local.step == null) {
    // A names-only visit uses placeholder units. Take the units of actual sets.
    local.unit = row.unit
    if (row.load) local.load = row.load
    else if (local.load !== 'total') delete local.load
  }
  if (row.sets.length && (local.unit !== row.unit || (local.load ?? 'total') !== (row.load ?? 'total')))
    return
  const total = Math.max(workCount(local) + (local.unmeasured || 0), workCount(row) + (row.unmeasured || 0))
  for (let i = 0; i < row.sets.length; i++) {
    const a = local.sets[i],
      b = row.sets[i]
    if (!a) local.sets.push(structuredClone(b))
    else {
      if (
        a.weight !== b.weight ||
        a.reps !== b.reps ||
        (a.type ?? 'work') !== (b.type ?? 'work') ||
        (a.time && b.time && Date.parse(a.time) !== Date.parse(b.time))
      )
        return
      fill(a, b, ['time', 'seconds', 'effort', 'rir'])
      // The note marks a camera estimate, including for workouts-only exports.
      // Never detach estimated power from that label or relabel a measurement.
      const estimate = 'Estimated mean bar power,'
      if (b.note?.includes(estimate)) {
        if (!a.note && a.watts == null) fill(a, b, ['note', 'watts'])
      } else if (!a.note?.includes(estimate)) fill(a, b, ['note', 'watts'])
    }
  }
  const missing = total - workCount(local)
  if (missing > 0) local.unmeasured = missing
  else delete local.unmeasured
}

function byName(movements: Movement[]) {
  const map = new Map<string, Movement[]>()
  for (const movement of movements) {
    const key = title(movement.name)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(movement)
  }
  return map
}

function combine(local: Session, row: Session) {
  if (!compatible(local, row)) return
  const out = structuredClone(local)
  fill(out, row, ['note', 'source', 'block'])
  // Do not synthesize a duration from unrelated timestamps or replace one
  // already measured on this device with another source's duration.
  if (!out.start && !out.end) fill(out, row, ['start', 'end', 'pausedSeconds'])
  else if (start(local) === start(row)) fill(out, row, ['end'])
  if (!local.start || !local.end) fill(out, row, ['seconds'])

  if (out.activity && row.activity) {
    const a = out.activity,
      b = row.activity
    fill(a, b, [
      'mode',
      'calories',
      'avgHeartRate',
      'effort',
      'steps',
      'floors',
      'level',
      'intervals',
      'watts',
    ])
    if (
      a.distance == null &&
      b.distanceUnit &&
      b.distance != null &&
      (!a.distanceUnit || a.distanceUnit === b.distanceUnit)
    )
      fill(a, b, ['distance', 'distanceUnit'])
    if (
      a.elevation == null &&
      b.elevationUnit &&
      b.elevation != null &&
      (!a.elevationUnit || a.elevationUnit === b.elevationUnit)
    )
      fill(a, b, ['elevation', 'elevationUnit'])
  } else {
    const old = byName(out.exercises)
    const incoming = recordedMovements(row)
    const additions = byName(incoming)
    for (const m of incoming) {
      const key = title(m.name),
        prior = old.get(key)
      if (!prior) out.exercises.push(structuredClone(m))
      else if (prior.length === 1 && additions.get(key)!.length === 1) enrichMovement(prior[0], m)
    }
    // The same set ID under a renamed movement is ambiguous.
    const ids = new Set<string>()
    for (const m of out.exercises)
      for (const s of m.sets) {
        if (ids.has(s.id)) return
        ids.add(s.id)
      }
  }
  return JSON.stringify(local) === JSON.stringify(out) ? undefined : out
}

function occupiedIds(log: Log) {
  return new Set(
    [...log.routines, ...log.entries, ...log.reports].map((r) => r.id).concat(Object.keys(log.deleted)),
  )
}

// Only compare separate records across the two logs. An incoming file may
// legitimately contain multiple workouts, including identical rows on a day.
export function findOverlaps(current: Log, incoming: Log): Overlap[] {
  const locals = new Map(current.workouts.map((w) => [w.id, w]))
  const reserved = occupiedIds(current),
    addressed = occupiedIds(incoming)
  for (const row of incoming.workouts) addressed.add(row.id)
  const buckets = new Map<string, Session[]>()
  const key = (w: Session) => w.date + '/' + category(w)
  const cardio = new Map<string, Session[]>()
  const cardioKey = (date: string, standalone: boolean, name: string) =>
    date + (standalone ? '/standalone/' : '/segment/') + name
  const moves = new Map<Session, Set<string>>()
  function names(w: Session) {
    if (!moves.has(w)) moves.set(w, new Set(recordedMovements(w).map((m) => title(m.name))))
    return moves.get(w)!
  }
  for (const w of current.workouts) {
    if (!buckets.has(key(w))) buckets.set(key(w), [])
    buckets.get(key(w))!.push(w)
    for (const name of cardioNames(w)) {
      const k = cardioKey(w.date, !!w.activity, name)
      if (!cardio.has(k)) cardio.set(k, [])
      cardio.get(k)!.push(w)
    }
  }
  const overlaps: Overlap[] = []
  const uses = new Map<string, number>()
  for (const row of incoming.workouts) {
    // A deletion or cross-type ID conflict belongs to the normal ID review.
    if (reserved.has(row.id)) continue
    let local = locals.get(row.id)
    let reason = 'Same workout ID'
    let restricted = ''
    if (local) {
      if (sameWorkout(current, incoming, local, row)) continue
      if (!!local.activity !== !!row.activity) {
        const existing = new Set(cardioNames(local))
        if ([...cardioNames(row)].some((name) => existing.has(name)))
          restricted = 'The same ID refers to a cardio segment and a separate activity'
      }
    } else {
      const candidates = buckets.get(key(row)) || []
      // Bound work for very large imports containing thousands of records
      // on one date. Do not suggest a destructive match from a partial search.
      if (candidates.length > 128) {
        local = candidates[0]
        restricted = 'Too many workouts on this date to identify a match'
      } else {
        for (const w of candidates) {
          const why = matchReason(w, row, names(w), names(row))
          if (!why) continue
          if (local) {
            restricted = 'Multiple possible matches on this date'
            break
          }
          local = w
          reason = why
        }
      }
      // Prefer a match of the same kind. Replacing across kinds could discard
      // the rest of the workout, and appending both would double its cardio.
      if (!local) {
        for (const name of cardioNames(row)) {
          const matches = cardio.get(cardioKey(row.date, !row.activity, name))
          if (!matches) continue
          if (matches.length > 128) {
            local = matches[0]
            restricted = 'Too many matching activities on this date'
            break
          }
          local = matches.find((w) => !w.start || !row.start || overlapsInTime(w, row))
          if (local) {
            restricted = 'Possible duplicate cardio within a workout · ' + name
            break
          }
        }
      }
      if (!local) continue
      if (addressed.has(local.id)) restricted = 'This workout is already addressed by another imported record'
    }
    if (local.active || row.active) restricted = 'Workout in progress. Finish it before changing it here.'
    if (!restricted) uses.set(local.id, (uses.get(local.id) ?? 0) + 1)
    overlaps.push({
      incoming: row,
      local,
      reason: restricted || reason,
      canReplace: !restricted,
      canKeepBoth: row.id !== local.id,
      canMerge: false,
    })
  }
  for (const o of overlaps) {
    if (!o.canReplace) continue
    if ((uses.get(o.local.id) || 0) > 1) {
      o.reason = 'Several incoming workouts could match this one'
      o.canReplace = false
      continue
    }
    o.merged = combine(o.local, o.incoming)
    o.canMerge = !!o.merged
  }
  return overlaps
}

export function mergeWithOverlaps(
  current: Log,
  incoming: Log,
  overlaps: Overlap[],
  choices: ReadonlyMap<string, OverlapAction>,
  prefer: 'local' | 'incoming' = 'local',
) {
  const skip = new Set<string>()
  const updates = new Map<string, Session>()
  let kept = 0,
    merged = 0,
    replaced = 0,
    unchanged = 0
  for (const o of overlaps) {
    const action = choices.get(o.incoming.id) ?? 'keep'
    if (action === 'both' && o.canKeepBoth) continue
    skip.add(o.incoming.id)
    if (action === 'replace' && o.canReplace) {
      const update = { ...o.incoming, id: o.local.id }
      if (sameWorkout(current, incoming, o.local, update)) unchanged++
      else {
        updates.set(o.local.id, update)
        replaced++
      }
    } else if (action === 'merge' && o.canMerge && o.merged) {
      updates.set(o.local.id, o.merged)
      merged++
    } else kept++
  }
  // Keep the standard import rules for everything else, including exact
  // workout projections, deletion markers, summaries and settings.
  const rest = transferWith(incoming, { workouts: incoming.workouts.filter((w) => !skip.has(w.id)) })
  const result = merge(current, rest, prefer)
  result.duplicates += unchanged
  result.log.workouts = result.log.workouts.map((w) => {
    const update = updates.get(w.id)
    if (!update) return w
    result.changed++
    return structuredClone(update)
  })
  return { ...result, kept, merged, replaced }
}
