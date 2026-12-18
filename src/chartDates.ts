import { dayNumber } from './stats'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Format the source calendar day directly. A browser timezone change shouldn't
// move a month tick, or the selected reading, to a different day.
export function dateText(date: string, long = false) {
  return (
    months[Number(date.slice(5, 7)) - 1] +
    ' ' +
    Number(date.slice(8, 10)) +
    (long ? ', ' + date.slice(0, 4) : '')
  )
}

const isoDay = (n: number) => new Date(n * 86400000).toISOString().slice(0, 10)

export function chartTicks(start: number, end: number, left: number, right: number) {
  const span = end - start
  const byMonth = span >= 150
  const crossing = isoDay(start).slice(0, 4) !== isoDay(end).slice(0, 4)
  const width = right + 12
  // Leave room for a full month between labels at month precision. Check
  // actual label bounds so a December–January crossing still fits a phone.
  const max = Math.min(7, Math.floor(span / (byMonth ? 32 : 1)) + 1)
  for (let count = max; count > 0; count--) {
    const ticks = Array.from({ length: count }, (_, i) => {
      const day = count === 1 ? start : Math.round(start + (span * i) / (count - 1))
      const date = isoDay(day)
      const year = '’' + date.slice(2, 4)
      const label = byMonth
        ? months[Number(date.slice(5, 7)) - 1] + ' ' + year
        : span === 0
          ? dateText(date, true)
          : dateText(date) + (crossing ? ', ' + year : '')
      const x = span === 0 ? (left + right) / 2 : left + ((right - left) * (day - start)) / span
      const half = label.length * 3.35 // 11px monospace
      const center = Math.min(width - half - 1, Math.max(half + 1, x))
      return { day, label, x, center, half }
    })
    if (count <= 2) {
      if (count === 2)
        ticks[0].center = Math.min(ticks[0].center, ticks[1].center - ticks[1].half - ticks[0].half - 9)
      return ticks
    }
    if (ticks.every((t, i) => i === 0 || t.center - t.half >= ticks[i - 1].center + ticks[i - 1].half + 11))
      return ticks
  }
  return []
}

export type Segment = { date: string; endDate?: string; name: string; color?: string; opacity?: number }

// Records are centered on their dates. Fill each day out to the midpoint
// between dates, clipped to the visible range. Never inflate sparse events.
export function chartBands(
  segments: Segment[],
  today: string,
  start: number,
  end: number,
  left: number,
  right: number,
  top: number,
  bottom: number,
) {
  const paths: { color: string; opacity: number; path: string }[] = []
  const x = (d: number) => left + ((d - start) / (end - start)) * (right - left)
  for (const segment of segments) {
    const first = dayNumber(segment.date)
    const last = dayNumber(segment.endDate || today)
    if (first > end || last < start || first > last) continue
    const a = first <= start ? left : x(first - 0.5)
    const b = last >= end ? right : x(last + 0.5)
    const color = segment.color ?? 'var(--amber)'
    const opacity = segment.opacity ?? 0.13
    // One path per consecutive style instead of a node for every daily dose.
    const rect = 'M' + a + ',' + top + 'H' + b + 'V' + bottom + 'H' + a + 'Z'
    const path = paths.at(-1)
    if (path && path.color === color && path.opacity === opacity) path.path += rect
    else paths.push({ color, opacity, path: rect })
  }
  return paths
}
