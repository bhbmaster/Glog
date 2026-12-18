import { useState, useMemo } from 'react'
import { day, type Entry } from './model'
import { highlights } from './overlays'
import { dateText, type Segment } from './chartDates'
import './highlight.css'

const empty: Segment[] = []
export function useHighlight(entries: Entry[], demo = false) {
  const today = day()
  const options = useMemo(() => highlights(entries, today), [entries, today])
  const [choice, choose] = useState(demo ? 'phases' : '')
  const selected = options.has(choice) ? choice : ''
  const bands = options.get(selected)?.bands ?? empty
  return { options, selected, bands, choose }
}

export function Highlight({
  model,
  date,
  first,
  end,
}: {
  model: ReturnType<typeof useHighlight>
  date: string
  first: string
  end: string
}) {
  const { options, selected, bands, choose } = model
  if (!options.size) return null
  const available = bands.filter((b) => b.date <= end && b.endDate! >= first)
  const active = available.filter((b) => b.date <= date && b.endDate! >= date)
  const cycle = selected === 'phases'
  return (
    <div className="hl-card">
      <label className="hl-picker">
        Highlight
        <select value={selected} onChange={(e) => choose(e.target.value)} aria-label="Highlight">
          <option value="">Off</option>
          {Array.from(options, ([k, o]) => (
            <option key={k} value={k}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <div className="hl-label pg-info" aria-live="polite">
          {!available.length
            ? 'No highlights in this range'
            : !active.length
              ? cycle
                ? 'No phase on this date'
                : 'No intake logged on this date'
              : active.map((band, i) => (
                  <span key={i}>
                    <i style={{ background: band.color }} />
                    {cycle
                      ? band.name +
                        ' · ' +
                        dateText(band.date, band.date.slice(0, 4) !== band.endDate!.slice(0, 4)) +
                        ' – ' +
                        dateText(band.endDate!, true)
                      : 'Taken on ' + dateText(date, true)}
                  </span>
                ))}
        </div>
      )}
      {cycle && available.length > 1 && (
        <details className="hl-legend pg-info">
          <summary>Color key</summary>
          {Array.from(new Map(available.map((b) => [b.name, b.color])), ([name, color]) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </details>
      )}
    </div>
  )
}
