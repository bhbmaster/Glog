import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Session, Unit } from './model'
import { activityLabel } from './stats'
import {
  activityDays,
  activityRows,
  activityTotals,
  formatPace,
  formatSpeed,
  type ActivityRow,
} from './activityMetrics'
import Plot, { dateText, number } from './Plot'
import './activitystats.css'

type Props = { sessions: Session[]; unit: Unit; openSession: (id: string) => void }
type Metric = 'count' | 'seconds' | 'distance' | 'pace' | 'speed' | 'steps' | 'floors' | 'calories'
const cycling = (name: string) => /cycl|bik|spin(ning)?\b/i.test(name)
const plural = (n: number, label: string) => number(n) + ' ' + label + (n === 1 ? '' : 's')

function duration(seconds: number) {
  const n = Math.round(seconds)
  if (n < 60) return n + 's'
  if (n < 3600) return Math.floor(n / 60) + 'm' + (n % 60 ? ' ' + (n % 60) + 's' : '')
  const mins = Math.round(n / 60)
  return Math.floor(mins / 60) + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '')
}

function details(row: ActivityRow, unit: 'mi' | 'km') {
  const { session, seconds, distance } = row
  const a = session.activity
  const facts: string[] = []
  if (seconds) facts.push(duration(seconds))
  if (distance) facts.push(number(distance, 2) + ' ' + unit)
  if (distance && seconds)
    facts.push(
      cycling(session.name)
        ? formatSpeed((distance * 3600) / seconds, unit)
        : formatPace(seconds / distance, unit),
    )
  if (a.avgHeartRate) facts.push(number(a.avgHeartRate) + ' bpm')
  if (a.watts != null) facts.push(number(a.watts) + ' W')
  if (a.calories != null) facts.push(number(a.calories) + ' kcal')
  if (a.steps != null) facts.push(plural(a.steps, 'step'))
  if (a.floors != null) facts.push(plural(a.floors, 'floor'))
  if (a.elevation != null && a.elevationUnit)
    facts.push(number(a.elevation) + ' ' + a.elevationUnit + ' elevation')
  if (a.level != null) facts.push('Level ' + number(a.level))
  if (a.intervals != null) facts.push(plural(a.intervals, 'interval'))
  if (a.effort != null) facts.push('Effort ' + a.effort + '/10')
  return facts.slice(0, 4).join(' · ')
}

export default function ActivityStats({ sessions, unit, openSession }: Props) {
  const [filter, setFilter] = useState('')
  const [metric, setMetric] = useState<Metric>('seconds')
  const [cursor, setCursor] = useState('')
  const rows = useMemo(() => activityRows(sessions, unit), [sessions, unit])
  const options = useMemo(() => {
    const groups = new Map<string, { name: string; n: number }>()
    for (const { key, session } of rows) {
      const group = groups.get(key) ?? { name: session.name.trim(), n: 0 }
      group.n++
      groups.set(key, group)
    }
    return groups
  }, [rows])
  const choice = options.has(filter) ? filter : ''
  const { days, summary, list } = useMemo(() => {
    const list = choice ? rows.filter((r) => r.key === choice) : rows
    return { days: activityDays(list), summary: activityTotals(list), list }
  }, [choice, rows])
  if (!list.length) return null

  const suffix = unit === 'lb' ? 'mi' : 'km'
  const speedUnit = unit === 'lb' ? 'mph' : 'km/h'
  const metricTitle: Record<Metric, string> = {
    count: 'Workouts',
    seconds: 'Time',
    distance: 'Distance',
    speed: 'Avg speed',
    pace: 'Avg pace',
    steps: 'Steps',
    floors: 'Floors',
    calories: 'Calories',
  }
  const axis: Record<Metric, string> = {
    ...metricTitle,
    count: 'Workouts in 7 days',
    seconds: 'Minutes',
    calories: 'Calories · kcal',
    distance: 'Distance · ' + suffix,
    pace: 'Pace · min/' + suffix,
    speed: 'Speed · ' + speedUnit,
  }
  const available: Metric[] = ['count']
  if (summary.timed) available.push('seconds')
  if (summary.measured) available.push('distance')
  if (summary.pace) available.push(cycling(list[0].session.name) ? 'speed' : 'pace')
  for (const key of ['floors', 'steps', 'calories'] as const)
    if (available.length < 4 && summary[key] != null) available.push(key)
  const selected = available.includes(metric) ? metric : (available[1] ?? available[0])
  function display(key: Metric, val?: number) {
    if (val == null) return '—'
    if (key === 'seconds') return duration(val)
    if (key === 'distance') return number(val, 2) + ' ' + suffix
    if (key === 'speed') return formatSpeed(val, suffix)
    if (key === 'pace') return formatPace(val, suffix)
    if (key === 'calories') return number(val, 0) + ' kcal'
    return number(val)
  }
  function caption(key: Metric) {
    if (key === 'count') return plural(days.length, 'day')
    if (key === 'speed' || key === 'pace') return summary.paired + ' with time & distance'
    if (key === 'steps' || key === 'floors' || key === 'calories')
      return plural(summary.observations[key], 'workout')
    return plural(key === 'seconds' ? summary.timed : summary.measured, 'workout')
  }
  const found = days.findIndex((d) => d.date === cursor)
  const index = found < 0 ? days.length - 1 : found
  const current = days[index]
  const points = days.map((d) => {
    const v = selected === 'count' ? d.weekly : d[selected]
    return { date: d.date, val: v != null && (selected === 'seconds' || selected === 'pace') ? v / 60 : v }
  })
  const modes = [...summary.modes].map(([mode, n]) =>
    plural(n, mode === 'training' ? 'training session' : mode),
  )
  return (
    <section className="panel pg-card ac-report">
      <div className="between">
        <h2>Cardio &amp; sports</h2>
        {options.size > 1 ? (
          <select
            className="pg-smallselect"
            aria-label="Filter cardio and sports"
            value={choice}
            onChange={(e) => {
              setFilter(e.target.value)
              setCursor('')
            }}
          >
            <option value="">All activities</option>
            {[...options]
              .sort((a, b) => b[1].n - a[1].n)
              .map(([key, group]) => (
                <option key={key} value={key}>
                  {group.name} · {group.n}
                </option>
              ))}
          </select>
        ) : (
          <h3>{list[0].session.name}</h3>
        )}
      </div>
      <div className="ac-grid">
        <div className="ac-summary">
          <div className="ac-metrics">
            {available.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={selected === key}
                onClick={() => setMetric(key)}
              >
                <span>{metricTitle[key]}</span>
                <strong>{display(key, summary[key])}</strong>
                <small>{caption(key)}</small>
              </button>
            ))}
          </div>
          {!!modes.length && <p className="pg-info">{modes.join(' · ')}</p>}
          {!choice && options.size > 1 && summary.paired > 0 && (
            <p className="pg-info">Choose an activity to see its pace or speed.</p>
          )}
        </div>
        <div className="ac-detail">
          <div className="between">
            <div className="ac-label">
              <span className="pg-info">
                {axis[selected]} · {dateText(current.date, true)}
              </span>
              <b>{display(selected, selected === 'count' ? current.weekly : current[selected])}</b>
            </div>
            {days.length > 1 && (
              <div className="pg-arrows">
                <button
                  className="icon-btn"
                  aria-label="Previous activity day"
                  disabled={!index}
                  onClick={() => setCursor(days[index - 1].date)}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  className="icon-btn"
                  aria-label="Next activity day"
                  disabled={index === days.length - 1}
                  onClick={() => setCursor(days[index + 1].date)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
          {days.length > 1 && (
            <Plot
              short
              points={points}
              title={
                selected === 'count'
                  ? 'Workouts in the seven days ending on this date'
                  : axis[selected] + ' per activity day'
              }
              at={index}
              pick={(i) => setCursor(days[i].date)}
              precision={selected === 'distance' || selected === 'pace' ? 2 : selected === 'count' ? 0 : 1}
              accent="var(--green)"
            />
          )}
          {current.list.map((row) => (
            <button
              key={JSON.stringify([row.session.id, row.key])}
              className="pg-sourcerow"
              onClick={() => openSession(row.session.id)}
            >
              <span>
                <b>{activityLabel(row.session)}</b>
                <span>
                  {details(row, suffix)}
                  {row.workoutName && ' · ' + row.workoutName}
                </span>
              </span>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
