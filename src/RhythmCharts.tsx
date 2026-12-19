import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import type { Session, Unit } from './model'
import { levelLabels, type Level } from './stats'
import {
  addDays,
  calendarDays,
  dayGap,
  punchcard,
  runs,
  timeBands,
  weekday,
  type CalendarDay,
} from './rhythm'
import { dateText, number } from './Plot'
import './rhythm.css'

export const levelColors: Record<Level, string> = {
  activity: '#bd9aff',
  sets: 'var(--blue)',
  exercises: 'var(--green)',
  visit: 'var(--amber)',
}
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const longDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const shade = (color: string, intensity: number) =>
  'color-mix(in srgb,' + color + ' ' + [0, 34, 56, 78, 100][intensity] + '%,var(--raised))'
const days = (n: number) => number(n) + (n === 1 ? ' day' : ' days')
const span = (from: string, to: string) =>
  from === to ? dateText(from, true) : dateText(from, true) + ' – ' + dateText(to, true)

const CELL = 11,
  STEP = 13,
  LEFT = 26,
  TOP = 30,
  WEEKS = 53

/**
 * A daily calendar of the period, one column per Monday–Sunday week. Color
 * shows the most detailed kind of training that day; depth shows how long or
 * how many sets compared with the other active days.
 */
export function TrainingCalendar({
  sessions,
  unit,
  first,
  end,
  openSession,
  openDay,
}: {
  sessions: Session[]
  unit: Unit
  first: string
  end: string
  openSession: (id: string) => void
  openDay: (title: string, ids: Set<string>) => void
}) {
  const cells = useMemo(() => calendarDays(sessions, unit, first, end), [sessions, unit, first, end])
  const stats = useMemo(() => runs(cells.keys(), first, end), [cells, first, end])
  const activeDates = [...cells.keys()].sort()
  const latest = activeDates.at(-1) ?? end
  const [picked, pick] = useState<string>()
  const selected = picked && picked >= first && picked <= end ? picked : latest
  // Rows of up to a year, newest first, so the latest week always sits top right.
  const gridStart = addDays(first, -weekday(first))
  const weeks = Math.ceil((dayGap(gridStart, end) + 1) / 7)
  const rows: { from: number; to: number }[] = []
  for (let to = weeks; to > 0; to -= WEEKS) rows.push({ from: Math.max(0, to - WEEKS), to })
  const width = LEFT + WEEKS * STEP
  const rowHeight = TOP + 7 * STEP + 8
  const totalDays = dayGap(first, end) + 1
  const day = cells.get(selected)
  const prior = activeDates.findLast((d) => d < selected)
  const next = activeDates.find((d) => d > selected)
  const move = (n: number) => {
    const next = addDays(selected, n)
    if (next >= first && next <= end) pick(next)
  }
  const describe = (d: CalendarDay) =>
    [
      d.sessions.length > 1 ? d.sessions.length + ' sessions' : d.sessions[0].name,
      d.sets ? number(d.sets) + ' sets' : '',
      d.minutes ? Math.round(d.minutes) + ' min' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  const used = (Object.keys(levelColors) as Level[]).filter((l) =>
    [...cells.values()].some((d) => d.level === l),
  )
  return (
    <section className="panel pg-card rh-calendar">
      <div className="between">
        <h2>Training calendar</h2>
        <div className="pg-arrows">
          <button
            className="icon-btn"
            type="button"
            aria-label="Previous training day"
            disabled={!prior}
            onClick={() => pick(prior)}
          >
            <ChevronLeft size={19} />
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label="Next training day"
            disabled={!next}
            onClick={() => pick(next)}
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <div className="rh-stats">
        <div>
          <strong>{stats.tracked ? Math.round((100 * stats.active) / stats.tracked) + '%' : '—'}</strong>
          <span>
            {number(stats.active)} of {days(stats.tracked)} active
            {stats.tracked < totalDays && stats.tracked
              ? ' since ' + dateText(addDays(end, 1 - stats.tracked), true)
              : ''}
          </span>
        </div>
        <div>
          <strong>{stats.streak ? days(stats.streak.length) : '—'}</strong>
          <span>
            {stats.streak ? 'Longest streak · ' + dateText(stats.streak.to, true) : 'Longest streak'}
          </span>
        </div>
        <div>
          <strong>{stats.rest ? days(stats.rest.length) : '—'}</strong>
          <span>{stats.rest ? 'Longest break · ' + dateText(stats.rest.to, true) : 'Longest break'}</span>
        </div>
        <div>
          <strong>{stats.tracked ? number((7 * stats.active) / stats.tracked, 1) : '—'}</strong>
          <span>Active days per week</span>
        </div>
      </div>
      <div
        className="rh-scroll"
        tabIndex={0}
        role="group"
        aria-label={
          'Training calendar. Use arrow keys to move by day or week. Selected ' +
          dateText(selected, true) +
          (day ? ', ' + describe(day) : ', no training')
        }
        onKeyDown={(e) => {
          const step = (
            { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 } as Record<string, number>
          )[e.key]
          if (step) {
            e.preventDefault()
            move(step)
          } else if (e.key === 'Enter' && day) {
            e.preventDefault()
            if (day.sessions.length === 1) openSession(day.sessions[0].id)
            else openDay(dateText(selected, true), new Set(day.sessions.map((s) => s.id)))
          }
        }}
      >
        {rows.map(({ from, to }) => {
          const offset = WEEKS - (to - from)
          const labels: { x: number; text: string }[] = []
          let month = ''
          for (let w = from; w < to; w++) {
            const monday = addDays(gridStart, w * 7)
            const shown = monday < first ? first : monday
            if (shown.slice(0, 7) !== month && dayGap(shown, end) >= 0) {
              month = shown.slice(0, 7)
              const x = LEFT + (w - from + offset) * STEP
              if (x + 41 < width && (!labels.length || x - labels.at(-1)!.x > 47))
                labels.push({
                  x,
                  text:
                    new Date(shown + 'T12:00:00Z').toLocaleDateString('en-US', {
                      month: 'short',
                      timeZone: 'UTC',
                    }) +
                    ' ’' +
                    shown.slice(2, 4),
                })
            }
          }
          const lastDay = addDays(gridStart, to * 7 - 1)
          return (
            <div className="rh-row" key={from}>
              <span className="rh-year">
                {span(
                  addDays(gridStart, from * 7) < first ? first : addDays(gridStart, from * 7),
                  lastDay > end ? end : lastDay,
                )}
              </span>
              <svg viewBox={'0 0 ' + width + ' ' + rowHeight} width="100%" aria-hidden>
                {labels.map((l, i) => (
                  <text
                    key={l.x}
                    x={l.x}
                    y={20}
                    className={'rh-month' + (i % 3 || l.x > width - 105 ? ' rh-dense' : '')}
                  >
                    {l.text}
                  </text>
                ))}
                {[0, 2, 4].map((d) => (
                  <text key={d} x={0} y={TOP + d * STEP + CELL - 2} className="rh-month">
                    {weekdays[d].slice(0, 1)}
                  </text>
                ))}
                {Array.from({ length: to - from }, (_, i) =>
                  Array.from({ length: 7 }, (_, d) => {
                    const date = addDays(gridStart, (from + i) * 7 + d)
                    if (date < first || date > end) return null
                    const cell = cells.get(date)
                    return (
                      <rect
                        key={date}
                        x={LEFT + (i + offset) * STEP}
                        y={TOP + d * STEP}
                        width={CELL}
                        height={CELL}
                        rx={2.5}
                        fill={cell ? shade(levelColors[cell.level], cell.intensity) : 'var(--raised)'}
                        stroke={date === selected ? 'var(--ink)' : undefined}
                        strokeWidth={date === selected ? 1.6 : undefined}
                        onPointerDown={() => pick(date)}
                      >
                        <title>
                          {dateText(date, true) + (cell ? ' · ' + levelLabels[cell.level] : ' · Rest')}
                        </title>
                      </rect>
                    )
                  }),
                )}
              </svg>
            </div>
          )
        })}
      </div>
      <div className="rh-legend">
        <span className="rh-scale">
          Less
          {[1, 2, 3, 4].map((n) => (
            <i key={n} style={{ background: shade('var(--blue)', n) }} />
          ))}
          More
        </span>
        {used.map((l) => (
          <span key={l}>
            <i style={{ background: levelColors[l] }} />
            {levelLabels[l]}
          </span>
        ))}
      </div>
      <button
        className="pg-sourcerow"
        disabled={!day}
        onClick={() => {
          if (!day) return
          if (day.sessions.length === 1) openSession(day.sessions[0].id)
          else openDay(dateText(selected, true), new Set(day.sessions.map((s) => s.id)))
        }}
      >
        <span>
          {longDays[weekday(selected)].slice(0, 3)}, {dateText(selected, true)} ·{' '}
          {day ? describe(day) : 'No training logged'}
        </span>
        {day && <ArrowUpRight size={16} />}
      </button>
      <p className="pg-info">
        Tap a day or use the arrows to jump between training days. Color shows the most detailed log. Brighter
        cells mean more minutes, or more sets when no time was recorded.
      </p>
    </section>
  )
}

/** When in the week and the day workouts begin, from each session's start time. */
export function TrainingRhythm({
  sessions,
  first,
  end,
}: {
  sessions: Session[]
  first: string
  end: string
}) {
  const data = useMemo(() => punchcard(sessions, first, end), [sessions, first, end])
  if (!data.total) return null
  const max = Math.max(1, ...data.grid.flat())
  const most = Math.max(1, ...data.days)
  const COL = 58,
    ROW = 30,
    left = 36,
    head = 24,
    bars = 88
  const width = left + timeBands.length * COL + bars
  const height = head + 7 * ROW
  const top = data.top.count ? timeBands[data.top.band] : undefined
  return (
    <section className="panel pg-card rh-rhythm">
      <div className="between">
        <h2>Training rhythm</h2>
        <span className="pg-info">Start times</span>
      </div>
      <p className="rh-insight">
        <b>{longDays[data.busiest]}</b> is your busiest day with {number(data.days[data.busiest])}{' '}
        {data.days[data.busiest] === 1 ? 'session' : 'sessions'}.
        {top && (
          <>
            {' '}
            Your most common slot is <b>{longDays[data.top.day]}</b> {top.label.toLowerCase()} ({top.hours}).
          </>
        )}
      </p>
      <svg
        viewBox={'0 0 ' + width + ' ' + height}
        width="100%"
        role="img"
        aria-label={
          'Sessions by weekday and start time. ' + weekdays.map((d, i) => d + ' ' + data.days[i]).join(', ')
        }
      >
        {timeBands.map((b, i) => (
          <text key={b.label} x={left + i * COL + COL / 2} y={14} textAnchor="middle" className="rh-month">
            {b.from > 12 ? b.from - 12 : b.from}
            {b.from >= 12 ? 'pm' : 'am'}
          </text>
        ))}
        {weekdays.map((name, d) => {
          const y = head + d * ROW + ROW / 2
          return (
            <g key={name}>
              <text x={0} y={y + 4} className="rh-month">
                {name}
              </text>
              <line x1={left} x2={left + timeBands.length * COL} y1={y} y2={y} stroke="var(--line)" />
              {data.grid[d].map((count, b) => {
                const isTop = d === data.top.day && b === data.top.band
                return (
                  count > 0 && (
                    <circle
                      key={b}
                      cx={left + b * COL + COL / 2}
                      cy={y}
                      r={2.5 + 10.5 * Math.sqrt(count / max)}
                      fill={isTop ? 'var(--green)' : 'var(--blue)'}
                      opacity={0.35 + (0.65 * count) / max}
                    >
                      <title>
                        {longDays[d] + ' ' + timeBands[b].label.toLowerCase() + ': ' + count + ' sessions'}
                      </title>
                    </circle>
                  )
                )
              })}
              <rect
                x={left + timeBands.length * COL + 8}
                y={y - 5}
                width={data.days[d] ? Math.max(2, ((bars - 44) * data.days[d]) / most) : 0}
                height={10}
                rx={3}
                fill={d === data.busiest ? 'var(--green)' : 'var(--line)'}
              />
              <text x={width - 1} textAnchor="end" y={y + 4} className="rh-month">
                {data.days[d]}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="pg-info">
        {data.timed < data.total
          ? number(data.timed) + ' of ' + number(data.total) + ' sessions have a start time. '
          : ''}
        Each column starts at the time shown on this device. The last runs until 5 am. Bars count all sessions
        by weekday.
      </p>
    </section>
  )
}
