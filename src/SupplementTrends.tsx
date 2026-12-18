import { useMemo, useState } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'
import DailyTrendBars from './DailyTrendBars'
import type { Entry } from './model'
import { number } from './Plot'
import { supplementSeries } from './supplementSeries'

const legend = [
  { name: 'Taken', color: 'var(--green)' },
  { name: 'Skipped', color: 'var(--amber)' },
  { name: 'Planned', color: 'var(--blue)' },
]
type Props = {
  entries: Entry[]
  first: string
  end: string
  compare: (key: string) => void
  hasTraining: boolean
}

export default function SupplementTrends({ entries, first, end, compare, hasTraining }: Props) {
  const [preferred, setPreferred] = useState('')
  const series = useMemo(
    () => supplementSeries(entries, first, end, preferred),
    [entries, first, end, preferred],
  )
  if (!series)
    return (
      <section className="panel pg-card">
        <h2>Supplements</h2>
        <p className="pg-info">No supplements logged in this range. Add an item in Daily to track it here.</p>
      </section>
    )
  const { selected, items } = series
  return (
    <section className="panel pg-card nt-card">
      <div className="between">
        <h2>Supplements</h2>
        <select
          aria-label="Supplement to chart"
          className="pg-smallselect"
          value={selected.key}
          onChange={(e) => setPreferred(e.target.value)}
        >
          {items.map((item) => (
            <option key={item.key} value={item.key}>
              {item.name}
            </option>
          ))}
        </select>
      </div>
      <DailyTrendBars
        key={first + end}
        series={series}
        wholeDays
        legend={legend}
        label={selected.name + ' days by status'}
        format={number}
        description={(shown) =>
          number(shown.total ?? 0) +
          ' of ' +
          number(shown.span) +
          (shown.span === 1 ? ' day' : ' days') +
          ' logged'
        }
      >
        {(shown) => (
          <div className="pg-info nt-dose">
            {shown.totals.size > 0 && (
              <strong>
                Recorded total ·{' '}
                {[...shown.totals].map(([unit, amount]) => number(amount, 6) + ' ' + unit).join(' · ')}
              </strong>
            )}
            {shown.incomplete > 0 &&
              shown.totals.size > 0 &&
              'Only entries with exact amounts and units are included. '}
            Each day counts once, with priority given to Taken. Unlogged days stay blank.
          </div>
        )}
      </DailyTrendBars>
      {selected.taken.length > 0 && (
        <button type="button" className="btn" onClick={() => compare(selected.key)}>
          <ChartNoAxesCombined size={17} /> {hasTraining ? 'Compare with training' : 'Show on timeline'}
        </button>
      )}
    </section>
  )
}
