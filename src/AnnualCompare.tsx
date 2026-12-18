import { useMemo, useState } from 'react'
import type { Entry, Session, Unit } from './model'
import { compareYears, type AnnualComparison, type Metric } from './annualSeries'
import { dateText, number } from './Plot'
import './annualcompare.css'

const colors = ['var(--blue)', 'var(--amber)', 'var(--green)']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function compact(n: number) {
  return Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

function MonthlyGraph({
  windows,
  metric,
  month,
  choose,
}: {
  windows: AnnualComparison['windows']
  metric: Metric
  month?: number
  choose: (value?: number) => void
}) {
  const count = windows[0].months.length
  const series = windows.map((w) => w.months.map((m) => m[metric]))
  const all = series.flat().filter((v): v is number => v != null)
  const max = Math.max(...all)
  const step = max > 0 ? 10 ** Math.floor(Math.log10(max / 2)) : 1
  const high = max > 0 ? Math.ceil(max / (step * 2)) * step * 2 : 2
  const x = (i: number) => (count === 1 ? 50 : (i * 100) / (count - 1))
  const y = (val: number) => 100 - (val * 100) / high
  const point = (clientX: number, rect: DOMRect) => {
    const i = Math.round(((clientX - rect.left) * (count - 1)) / rect.width)
    choose(Math.min(count - 1, Math.max(0, i)))
  }
  return (
    <div
      className="ac-chart"
      role="slider"
      aria-label="Compare month"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={count}
      aria-valuenow={month == null ? 0 : month + 1}
      aria-valuetext={month == null ? 'All months' : months[month]}
      onKeyDown={(e) => {
        const at = month ?? -1
        const next = (
          {
            ArrowLeft: at - 1,
            ArrowDown: at - 1,
            ArrowRight: at + 1,
            ArrowUp: at + 1,
            Home: -1,
            End: count - 1,
            Escape: -1,
          } as Record<string, number>
        )[e.key]
        if (next != null) {
          e.preventDefault()
          choose(next < 0 ? undefined : Math.min(count - 1, next))
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        point(e.clientX, e.currentTarget.getBoundingClientRect())
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          point(e.clientX, e.currentTarget.getBoundingClientRect())
      }}
    >
      {[high, high / 2, 0].map((n) => (
        <span key={n} style={{ top: y(n) + '%' }}>
          {compact(n)}
        </span>
      ))}
      {months.slice(0, count).map((m, i) =>
        i === count - 1 || (i % Math.ceil(count / 5) === 0 && count - 1 - i >= Math.ceil(count / 6)) ? (
          <small key={m} style={{ left: x(i) + '%' }}>
            {m}
          </small>
        ) : null,
      )}
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M0,0 H100 M0,50 H100 M0,100 H100" stroke="var(--line)" fill="none" strokeDasharray="3 4" />
        {month != null && <line x1={x(month)} y1={0} x2={x(month)} y2={100} stroke="var(--muted)" />}
        {series
          .map((points, i) => {
            const line = points
              .map((v, j) => (v == null ? '' : (points[j - 1] == null ? 'M' : 'L') + x(j) + ',' + y(v)))
              .join(' ')
            return (
              <g key={i} stroke={colors[i]} fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path
                  d={line}
                  strokeWidth={i ? 1.8 : 2.5}
                  strokeDasharray={['', '6 4', '2 4'][i] || undefined}
                />
                {points.map(
                  (v, j) =>
                    v != null && (
                      <line
                        key={j}
                        x1={x(j)}
                        x2={x(j)}
                        y1={y(v)}
                        y2={y(v)}
                        strokeWidth={j === month ? 9 : 5}
                      />
                    ),
                )}
              </g>
            )
          })
          .reverse()}
      </svg>
    </div>
  )
}

function changeText(now?: number, then?: number) {
  if (now == null || then == null || then === 0) return
  const percent = Math.round((now / then - 1) * 1000) / 10
  return percent === 0 ? 'No change' : (percent > 0 ? '+' : '−') + number(Math.abs(percent)) + '%'
}

export default function AnnualCompare({
  sessions,
  unit,
  entries,
}: {
  sessions: Session[]
  unit: Unit
  entries: Entry[]
}) {
  const [year, setYear] = useState<number>()
  const [selected, select] = useState<Metric>()
  const [focus, setFocus] = useState<number>()
  const data = useMemo(() => compareYears(sessions, entries, unit, year), [sessions, entries, unit, year])
  if (!data) return null
  const { windows, years, strength, first } = data
  const current = windows[0]
  const keys = {
    volume: 'Volume · ' + unit,
    days: 'Training days',
    sets: 'Working sets',
    hours: 'Time logged · h',
    protein: 'Protein · g per logged day',
    calories: 'Food · kcal per logged day',
  }
  const choices = (Object.keys(keys) as Metric[]).filter((k) => windows.some((w) => w.totals[k] != null))
  const metric =
    selected && choices.includes(selected)
      ? selected
      : (choices.find((k) => windows[0].totals[k] != null && windows[1].totals[k] != null) ?? 'days')
  const month = focus != null && focus < current.months.length ? focus : undefined
  const leapCutoff = current.end.endsWith('02-29')
  const endLabel = leapCutoff ? 'end of Feb' : dateText(current.end)
  const range =
    month == null
      ? 'Jan 1 – ' + endLabel
      : month === current.months.length - 1
        ? months[month] + ' 1 – ' + endLabel
        : months[month]
  const rows = windows.map((w) => (month == null ? w.totals : w.months[month]))
  const values = rows.map((row) => row[metric])
  const food = metric === 'calories' || metric === 'protein'
  const partial = windows.find((w) => w.year === Number(first.slice(0, 4)) && first.slice(5) !== '01-01')
  const shortHistory = partial === windows[1] && (month == null || month < Number(first.slice(5, 7)))
  const incomplete = !food && shortHistory
  const change = !incomplete && changeText(values[0], values[1])
  const increased = strength.filter((m) => m.change > 0).length
  const decreased = strength.filter((m) => m.change < 0).length
  return (
    <section className="panel pg-card ac-card" aria-label="Year over year">
      <div className="between">
        <h2>Year over year</h2>
        {years.length > 1 ? (
          <select
            className="pg-smallselect"
            value={current.year}
            aria-label="Comparison year"
            onChange={(e) => {
              setYear(+e.target.value)
              setFocus(undefined)
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        ) : (
          <span className="pg-info">
            {current.year} vs {windows[1].year}
          </span>
        )}
      </div>
      <div className="ac-main">
        <div className="ac-facts">
          <select
            aria-label="Comparison metric"
            value={metric}
            onChange={(e) => {
              select(e.target.value as Metric)
              setFocus(undefined)
            }}
          >
            {choices.map((k) => (
              <option key={k} value={k}>
                {keys[k]}
              </option>
            ))}
          </select>
          <div className="between ac-range">
            <span>{range} each year</span>
            {month != null && (
              <button type="button" className="gl-link" onClick={() => setFocus(undefined)}>
                All months
              </button>
            )}
          </div>
          <div aria-live="polite" className="ac-figures">
            {windows.map((w, i) => (
              <div key={w.year}>
                <span>
                  <i
                    style={{
                      borderColor: colors[i],
                      borderTopStyle: i === 0 ? 'solid' : i === 1 ? 'dashed' : 'dotted',
                    }}
                  />
                  {w.year}
                </span>
                <strong>{values[i] == null ? '—' : number(values[i], metric === 'volume' ? 0 : 1)}</strong>
              </div>
            ))}
          </div>
          <div className="pg-info">
            {change ? (
              <>
                <b>{change}</b> vs {windows[1].year}
              </>
            ) : incomplete ? (
              'Earlier year starts partway through the period.'
            ) : (
              'No comparable change recorded.'
            )}
          </div>
        </div>
        <div>
          <MonthlyGraph windows={windows} metric={metric} month={month} choose={setFocus} />
          <p className="pg-info ac-hint">Tap a month to compare. Gaps mean no data.</p>
        </div>
      </div>
      <p className="pg-info">
        {food
          ? 'Averages use daily totals only where that nutrient was recorded. Meals may be incomplete.'
          : metric === 'volume'
            ? 'Recorded external load × reps. Warm-ups and assisted sets excluded.'
            : metric === 'sets'
              ? 'Includes count-only sets. Warm-ups excluded.'
              : metric === 'hours'
                ? 'Only workouts with recorded time count.'
                : 'Multiple visits on one day count once.'}
        {!food && partial && ' First workout ' + dateText(first, true) + '.'}
      </p>
      {choices.length > 1 && (
        <details className="ac-strength ac-summary">
          <summary>
            All changes
            <span>
              {current.year} vs {windows[1].year}
            </span>
          </summary>
          <p className="pg-info">{range} each year · Tap a row to chart it.</p>
          <div className="ac-changes">
            {choices.map((k) => {
              const now = rows[0][k],
                then = rows[1][k]
              const delta =
                shortHistory && k !== 'calories' && k !== 'protein' ? undefined : changeText(now, then)
              const format = (v?: number) => (v == null ? '—' : number(v, k === 'volume' ? 0 : 1))
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={metric === k}
                  onClick={(e) => {
                    select(k)
                    e.currentTarget.closest('section')?.scrollIntoView({ block: 'start' })
                  }}
                >
                  <span>
                    {keys[k]}
                    <small>
                      {format(then)} → {format(now)}
                    </small>
                  </span>
                  <b>{delta ?? '—'}</b>
                </button>
              )
            })}
          </div>
          <p className="pg-info">
            Changes reflect what you logged. A dash means there isn’t enough data to compare.
          </p>
        </details>
      )}
      {!!strength.length && (
        <details className="ac-strength">
          <summary>
            Strength at matching reps{' '}
            <span>
              {increased} up · {decreased} down
              {strength.length > increased + decreased &&
                ' · ' + (strength.length - increased - decreased) + ' flat'}
            </span>
          </summary>
          <p className="pg-info">
            Best {unit} from Jan 1 through {leapCutoff ? 'the end of Feb' : endLabel}. Each lift uses its most
            repeated shared rep count, logged on at least two days per year.
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Lift</th>
                <th scope="col">{windows[1].year}</th>
                <th scope="col">{current.year}</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {strength.map((row) => (
                <tr key={row.id}>
                  <th scope="row">
                    {row.name}
                    <small>
                      {row.reps} {row.reps === 1 ? 'rep' : 'reps'}
                    </small>
                  </th>
                  <td>{number(row.then)}</td>
                  <td>{number(row.now)}</td>
                  <td>
                    {row.change > 0 ? '+' : ''}
                    {number(row.change)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}
