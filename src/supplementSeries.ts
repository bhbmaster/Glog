import type { Entry } from './model'
import { dayNumber } from './stats'
import { periods } from './trendPeriods'

type Status = NonNullable<Entry['status']>
type Item = {
  key: string
  name: string
  days: Map<string, Status>
  taken: string[]
  doses: Entry[]
}

// A planned item can later be marked skipped or taken. Even if an import
// retained both entries there is still just one status per item and day.
const priority = { taken: 3, skipped: 2, planned: 1 }
export function supplementItems(entries: Entry[], first = '', end = '9999-12-31'): Item[] {
  const groups = new Map<string, Item>()
  for (const e of entries) {
    if (e.kind !== 'supplement' || e.date < first || e.date > end) continue
    const name = e.name.trim()
    if (!name) continue
    const key = name.toLowerCase()
    let item = groups.get(key)
    if (!item) {
      item = { key, name, days: new Map(), taken: [], doses: [] }
      groups.set(key, item)
    }
    const status = e.status ?? 'taken'
    const prior = item.days.get(e.date)
    if (status === 'taken') {
      item.doses.push(e)
      if (prior !== 'taken') item.taken.push(e.date)
    }
    if (!prior || priority[status] > priority[prior]) item.days.set(e.date, status)
  }
  const items = [...groups.values()]
  for (const item of items) item.taken.sort()
  return items.sort(
    (a, b) => b.taken.length - a.taken.length || b.days.size - a.days.size || a.name.localeCompare(b.name),
  )
}

function summary(item: Item, first: string, end: string) {
  const counts = { taken: 0, skipped: 0, planned: 0 }
  let logged = 0
  for (const [date, status] of item.days) {
    if (date < first || date > end) continue
    counts[status]++
    logged++
  }
  // Multiple doses on one day count toward quantities, never toward extra
  // days. Units are case-sensitive and missing amounts stay unknown.
  const totals = new Map<string, number>()
  let incomplete = 0
  for (const e of item.doses) {
    if (e.date < first || e.date > end) continue
    const unit = e.unit?.trim()
    if (!unit || e.amount == null || e.qualifier) {
      incomplete++
      continue
    }
    totals.set(unit, (totals.get(unit) ?? 0) + e.amount)
  }
  return {
    first,
    end,
    totals,
    incomplete,
    span: dayNumber(end) - dayNumber(first) + 1,
    total: logged || undefined,
    values: logged ? [counts.taken, counts.skipped, counts.planned] : [],
  }
}

export function supplementSeries(entries: Entry[], first: string, end: string, preferred = '') {
  const items = supplementItems(entries, first, end)
  const selected = items.find((item) => item.key === preferred) ?? items[0]
  if (!selected) return
  const { period, ranges } = periods(first, end)
  const bars = ranges.map((r) => summary(selected, r.first, r.end))
  return { items, selected, period, bars, overall: summary(selected, first, end) }
}
