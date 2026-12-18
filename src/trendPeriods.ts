import { dayNumber, shift } from './stats'

const monthIndex = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

// Keep slots even when the log skips an entire period. Short spans end with
// the latest seven days. Longer ones respect real calendar boundaries.
export function periods(first: string, end: string) {
  const days = dayNumber(end) - dayNumber(first) + 1
  const ranges: { first: string; end: string }[] = []
  if (days <= 84) {
    const step = days <= 12 ? 1 : 7
    for (let i = days - 1; i >= 0; i -= step) {
      ranges.unshift({ first: shift(first, Math.max(0, i - step + 1)), end: shift(first, i) })
    }
    return { period: step === 1 ? 'day' : 'week', ranges }
  }
  const count = monthIndex(end) - monthIndex(first) + 1
  const step = count <= 13 ? 1 : count <= 37 ? 3 : 12 * Math.ceil(count / 144)
  for (let start = first; start <= end;) {
    const next = (Math.floor(monthIndex(start) / step) + 1) * step
    if (next > monthIndex(end)) {
      ranges.push({ first: start, end })
      break
    }
    const boundary =
      String(Math.floor(next / 12)).padStart(4, '0') + '-' + String((next % 12) + 1).padStart(2, '0') + '-01'
    ranges.push({ first: start, end: shift(boundary, -1) })
    start = boundary
  }
  return { period: step === 1 ? 'month' : step === 3 ? 'quarter' : step === 12 ? 'year' : 'period', ranges }
}
