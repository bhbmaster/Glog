import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dateText, number } from './Plot'
import './nutritiontrends.css'

const rangeLabel = (first: string, end: string) =>
  first === end
    ? dateText(first, true)
    : dateText(first, first.slice(0, 4) !== end.slice(0, 4)) + ' – ' + dateText(end, true)

function tick(date: string, period: string, crossYear: boolean) {
  if (period === 'day' || period === 'week')
    return dateText(date) + (crossYear ? ', ’' + date.slice(2, 4) : '')
  if (period === 'year' || period === 'period') return date.slice(0, 4)
  const month = dateText(date).slice(0, 3)
  return month + ' ’' + date.slice(2, 4)
}

type Bucket = { first: string; end: string; values: number[]; total?: number }
type Props<T extends Bucket> = {
  series: { overall: T; bars: T[]; period: string }
  legend: { name: string; color: string }[]
  label: string
  format: (value: number) => string
  description: (shown: T) => string
  children: (shown: T) => ReactNode
  wholeDays?: boolean
}

export default function DailyTrendBars<T extends Bucket>({
  series,
  legend,
  label,
  format,
  description,
  children,
  wholeDays,
}: Props<T>) {
  const [focus, pick] = useState('')
  const { overall, bars, period } = series
  const { first, end } = overall
  const at = bars.findIndex((b) => b.first === focus)
  const shown = bars[at] ?? overall
  const peak = Math.max(...bars.map((b) => b.total ?? 0))
  const magnitude = Math.pow(10, Math.floor(Math.log10(peak || 1))) / 2
  const ceiling = wholeDays ? Math.max(1, peak) : Math.ceil((peak || 1) / magnitude) * magnitude
  const last = bars.length - 1
  const crossYear = first.slice(0, 4) !== end.slice(0, 4)
  const showMid = bars.length > 4 && !(crossYear && (period === 'day' || period === 'week'))
  const ticks = showMid ? [0, Math.floor(last / 2), last] : last ? [0, last] : [0]
  return (
    <>
      <div className="nt-summary" aria-live="polite">
        <div className="pg-info">{description(shown)}</div>
        <div className="nt-legend">
          {legend.map(({ name, color }, i) => (
            <div key={name}>
              <span>
                <i style={{ background: color }} />
                {name}
              </span>
              <strong>{shown.values[i] != null ? format(shown.values[i]) : '—'}</strong>
            </div>
          ))}
        </div>
      </div>
      <div className="nt-chart" role="group" aria-label={label}>
        <div aria-hidden className="nt-scale">
          <span>{number(ceiling, 2)}</span>
          {(!wholeDays || ceiling % 2 === 0) && <span>{number(ceiling / 2, 2)}</span>}
          <span>0</span>
        </div>
        <div className="nt-columns">
          {bars.map((bar, i) => {
            const label =
              rangeLabel(bar.first, bar.end) +
              ' · ' +
              (bar.total != null
                ? description(bar) +
                  ' · ' +
                  legend.map(({ name }, k) => name + ' ' + format(bar.values[k])).join(', ')
                : 'No values')
            return (
              <button
                type="button"
                key={bar.first}
                aria-label={label}
                title={label}
                aria-pressed={at === i}
                onClick={() => pick(at === i ? '' : bar.first)}
              >
                {bar.total == null ? (
                  <span aria-hidden>–</span>
                ) : (
                  <span className="nt-stack" style={{ height: (bar.total / ceiling) * 100 + '%' }}>
                    {bar.values.map(
                      (value, k) =>
                        value > 0 && (
                          <i
                            key={legend[k].name}
                            style={{ height: (value / bar.total!) * 100 + '%', background: legend[k].color }}
                          />
                        ),
                    )}
                    {bar.total === 0 && <i style={{ background: legend[0].color, height: 2 }} />}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <div className="nt-ticks" aria-hidden>
          {ticks.map((i) => (
            <span key={i}>{tick(i === last ? bars[i].end : bars[i].first, period, crossYear)}</span>
          ))}
        </div>
      </div>
      <div className="nt-period">
        <button
          type="button"
          className="icon-btn"
          aria-label={'Previous ' + period}
          disabled={last === 0 || at === 0}
          onClick={() => pick(bars[at < 0 ? last : at - 1].first)}
        >
          <ChevronLeft size={17} />
        </button>
        <div>
          <strong>{rangeLabel(shown.first, shown.end)}</strong>
          {last > 0 &&
            (at < 0 ? (
              <span className="pg-info">Tap a {period} to inspect</span>
            ) : (
              <button type="button" className="pg-link" onClick={() => pick('')}>
                Show full range
              </button>
            ))}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={'Next ' + period}
          disabled={last === 0 || at === last}
          onClick={() => pick(bars[at + 1].first)}
        >
          <ChevronRight size={17} />
        </button>
      </div>

      {children(shown)}
    </>
  )
}
