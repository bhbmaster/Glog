import type { Entry } from './model'
import type { Segment } from './chartDates'
import { shift } from './stats'
import { supplementItems } from './supplementSeries'

const palette = ['#68dbbb', '#8fbaff', '#f497ae', '#77d7ee', '#bbd77a']

export const logged = (entry: Entry) => entry.status !== 'planned' && entry.status !== 'skipped'

// Only the titles of explicitly logged phases get a special color. Never
// infer a cycle from a particular substance, dose or gap in a record.
function phaseColor(name: string, other: Map<string, string>) {
  const key = name.trim().toLowerCase()
  if (/\bp\.?c\.?t\b|\bpost[\s-]*cycle\b/.test(key)) return '#ce9bff'
  if (/\bcycle\b/.test(key)) return '#ffb75f'
  if (!other.has(key)) other.set(key, palette[other.size % palette.length])
  return other.get(key)!
}

export function highlights(entries: Entry[], today: string) {
  const names = new Map<string, string>()
  const phases: Segment[] = entries
    .filter((e) => e.kind === 'cycle' && logged(e) && e.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({
      date: e.date,
      endDate: e.endDate && e.endDate < today ? e.endDate : today,
      name: e.name,
      color: phaseColor(e.name, names),
      opacity: 0.19,
    }))
  const options = new Map<string, { label: string; bands: Segment[] }>()
  if (phases.length) options.set('phases', { label: 'Cycles & phases', bands: phases })
  for (const item of supplementItems(entries, undefined, today)) {
    if (!item.taken.length) continue
    const bands: Segment[] = []
    for (const date of item.taken) {
      const last = bands.at(-1)
      if (last?.endDate && shift(last.endDate, 1) === date) last.endDate = date
      else bands.push({ date, endDate: date, name: item.name, color: '#70e4c1', opacity: 0.23 })
    }
    options.set('item:' + item.key, { label: item.name + ' · taken', bands })
  }
  return options
}

export function timelineDates(entries: Entry[], sessions: { date: string }[], today: string) {
  const days = new Set<string>()
  for (const s of sessions) if (s.date <= today) days.add(s.date)
  // Include explicit skips in the supplement journal. A plan on its own
  // isn't a reading, and must never move the end of the reporting window.
  for (const e of entries)
    if (e.date <= today && (logged(e) || (e.kind === 'supplement' && e.status === 'skipped')))
      days.add(e.date)
  return [...days].sort().map((date) => ({ date }))
}

export function trendPoints(dates: { date: string }[], values: Map<string, number>, windowDays: number) {
  let start = 0,
    count = 0,
    total = 0
  return dates.map(({ date }) => {
    const val = values.get(date)
    if (windowDays <= 1) return { date, val, count: val == null ? 0 : 1 }
    if (val != null) {
      count++
      total += val
    }
    const from = shift(date, 1 - windowDays)
    while (dates[start].date < from) {
      const expired = values.get(dates[start++].date)
      if (expired != null) {
        count--
        total -= expired
      }
    }
    return { date, val: count ? total / count : undefined, count }
  })
}
