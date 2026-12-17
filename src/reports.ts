import type { AnnualReport, Log } from './model'
import { transferWith } from './yaml'

export type ReportAction = 'keep' | 'merge' | 'replace'
export type ReportMatch = {
  incoming: AnnualReport
  local: AnnualReport
  merged?: AnnualReport
}

function nameKey(item: { name: string }) {
  return item.name.trim().toLowerCase()
}
function combine<T extends object>(a: T[] | undefined, b: T[] | undefined, key: (item: T) => string) {
  const rows = new Map(a?.map((row) => [key(row), row]))
  for (const row of b ?? []) {
    const k = key(row)
    rows.set(k, { ...row, ...rows.get(k) })
  }
  return [...rows.values()]
}

// A recap is a snapshot. Fill gaps without ever adding two cumulative figures.
// Only join the metrics of named rows when they refer to the same movement.
function fill(local: AnnualReport, incoming: AnnualReport) {
  if (local.unit && incoming.unit && local.unit !== incoming.unit) return
  const out = { ...incoming, ...local }
  if (out.months)
    out.months = combine(local.months, incoming.months, (m) => String(m.month)).sort(
      (a, b) => a.month - b.month,
    )
  if (out.gains) out.gains = combine(local.gains, incoming.gains, nameKey)
  if (out.muscles) out.muscles = combine(local.muscles, incoming.muscles, nameKey)
  if (
    local.topExercise &&
    incoming.topExercise &&
    nameKey(local.topExercise) === nameKey(incoming.topExercise)
  )
    out.topExercise = { ...incoming.topExercise, ...local.topExercise }
  if (
    local.topEquipment &&
    incoming.topEquipment &&
    nameKey(local.topEquipment) === nameKey(incoming.topEquipment)
  )
    out.topEquipment = { ...incoming.topEquipment, ...local.topEquipment }
  return out
}

export function reportMatches(current: Log, incoming: Log): ReportMatch[] {
  const saved = new Map(current.reports.map((r) => [r.id, r]))
  return incoming.reports.flatMap((r) => {
    const local = saved.get(r.id)
    if (!local || equal(r, local)) return []
    return [{ incoming: r, local, merged: fill(local, r) }]
  })
}

export function resolveReports(
  current: Log,
  incoming: Log,
  matches: ReportMatch[],
  actions: ReadonlyMap<string, ReportAction>,
) {
  if (!matches.length) return { current, incoming, kept: 0, changed: 0, replaced: 0 }
  const updates = new Map<string, AnnualReport>()
  const matched = new Set<string>()
  let replaced = 0
  for (const { local, incoming: r, merged } of matches) {
    matched.add(r.id)
    const choice = actions.get(r.id)
    if (choice === 'replace') {
      updates.set(r.id, r)
      replaced++
    } else if (choice === 'merge' && merged && !equal(merged, local)) updates.set(r.id, merged)
  }
  return {
    current: { ...current, reports: current.reports.map((r) => updates.get(r.id) ?? r) },
    incoming: transferWith(incoming, { reports: incoming.reports.filter((r) => !matched.has(r.id)) }),
    kept: matches.length - updates.size,
    changed: updates.size,
    replaced,
  }
}

function equal(a: AnnualReport, b: AnnualReport) {
  const stable = (r: AnnualReport) =>
    JSON.stringify(r, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    )
  return stable(a) === stable(b)
}

export function reportHighlights(r: AnnualReport) {
  return [
    r.workouts != null && r.workouts.toLocaleString() + (r.workouts === 1 ? ' workout' : ' workouts'),
    r.hours != null && r.hours + ' hr',
    r.volume != null && r.volume.toLocaleString() + ' ' + r.unit,
    r.streakWeeks != null && r.streakWeeks + ' wk streak',
    r.calories != null && r.calories.toLocaleString() + ' kcal',
    r.months?.length && r.months.length + ' mo',
    r.gains?.length && r.gains.length + (r.gains.length === 1 ? ' lift' : ' lifts'),
    r.muscles?.length && r.muscles.length + (r.muscles.length === 1 ? ' muscle group' : ' muscle groups'),
    r.topExercise?.name,
    r.topEquipment?.name,
    r.bestRep && r.bestRep.name + ' ' + r.bestRep.weight + ' ' + r.unit,
  ]
    .filter(Boolean)
    .join(' · ')
}
