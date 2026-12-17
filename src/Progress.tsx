import { useId, useMemo, useRef, useState, useEffect } from 'react'
import type { Props, Entry, Session, Unit, Movement } from './model'
import { day, newestSession } from './model'
import { formatHeight, heightCm, latestBody, relativeLoad, weightIn } from './body'
import {
  compare,
  dayNumber,
  labKey,
  movementKey,
  recordSets,
  sessionSummary,
  shift,
  summarize,
  workingSets,
} from './stats'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesCombined,
  Trophy,
} from 'lucide-react'
import './progress.css'

type P = Props & {
  openDay: (date: string) => void
  openSession: (id: string) => void
  openProfile: () => void
  demo?: () => void
}
type ViewProps = Pick<P, 'openDay' | 'openSession' | 'demo'> & {
  sessions: Session[]
  entries: Entry[]
  unit: Unit
}
type Value = { date: string; val?: number }
type Segment = { date: string; endDate?: string; name: string }
const number = (x: number, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits })
const dateText = (date: string, long = false) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: long ? 'numeric' : undefined,
  })
const niceDate = (s: Session) => dateText(s.date, true) + (s.active ? ' · Live' : '')
const byTime = (a?: string, b?: string) =>
  a && b ? Date.parse(a) - Date.parse(b) : Number(!!a) - Number(!!b)
const delta = (v: number) => (Math.abs(v) < 0.05 ? 'No change' : (v > 0 ? '+' : '−') + number(Math.abs(v)))
const label = (unit: string, n: number) =>
  Math.abs(n) === 1 && ['sets', 'reps', 'items'].includes(unit) ? unit.slice(0, -1) : unit
const loadMode = (m: Movement) =>
  ({
    total: '',
    each: ' · per hand',
    added: ' · added',
    assisted: ' · assisted',
    bodyweight: ' · bodyweight',
  })[m.load ?? 'total']
const isoDay = (idx: number) => new Date(idx * 86400000).toISOString().slice(0, 10)
function range<T extends { date: string }>(rows: T[], span: number) {
  const last = rows.at(-1)
  return span && last ? rows.filter((r) => r.date >= shift(last.date, 1 - span)) : rows
}

function Boundaries({
  index,
  max,
  onSelect,
  caption,
}: {
  index: number
  max: number
  onSelect: (i: number) => void
  caption: string
}) {
  return (
    <div className="pg-arrows">
      <button
        type="button"
        className="icon-btn"
        aria-label={'Previous ' + caption}
        disabled={index <= 0}
        onClick={() => onSelect(index - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={'Next ' + caption}
        disabled={index >= max}
        onClick={() => onSelect(index + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  )
}

function Span({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <select
      aria-label="Date range ending on the latest record"
      className="pg-smallselect"
      value={value}
      onChange={(e) => onChange(+e.target.value)}
    >
      <option value={28}>4 weeks</option>
      <option value={84}>12 weeks</option>
      <option value={365}>1 year</option>
      <option value={0}>All time</option>
    </select>
  )
}

/** One cursor shared by the timeline tracks. Missing samples leave gaps instead of false zeroes. */
function Plot({
  points,
  at,
  pick,
  title,
  accent = 'var(--blue)',
  short = false,
  bands = [],
  gap = 21,
  precision = 1,
}: {
  points: Value[]
  at: number
  pick: (i: number) => void
  title: string
  accent?: string
  short?: boolean
  bands?: Segment[]
  gap?: number
  precision?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const id = 'p' + useId().replaceAll(':', '')
  const [width, resize] = useState(520)
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver((entries) =>
      resize(Math.max(160, Math.round(entries[0].contentRect.width))),
    )
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const height = short ? 120 : 218,
    padT = 12,
    padB = height - 29
  const start = dayNumber(points[0].date),
    end = dayNumber(points[points.length - 1].date)
  const places = points.map((p) => dayNumber(p.date))
  let min = Infinity,
    max = -Infinity
  for (const p of points)
    if (p.val != null) {
      min = Math.min(min, p.val)
      max = Math.max(max, p.val)
    }
  if (min === Infinity) {
    min = 0
    max = 1
  }
  // Pick round, stable axis values without flattening closely spaced measurements.
  const margin = Math.max((max - min) * 0.14, max === min ? Math.abs(max) * 0.08 : 0, 10 ** -precision)
  const low = min >= 0 ? Math.max(0, min - margin) : min - margin,
    high = max + margin
  const rawStep = (high - low) / (short ? 2 : 4)
  const base = 10 ** Math.floor(Math.log10(rawStep))
  const step = Math.max(
    10 ** -precision,
    base * ([1, 2, 2.5, 5, 10].find((n) => base * n >= rawStep) ?? 10),
  )
  const lo = Math.floor(low / step) * step,
    hi = Math.ceil(high / step) * step
  const head = width < 410 ? 49 : 61,
    tail = width - 12
  const x = (d: number) =>
    end === start ? (head + tail) / 2 : head + ((d - start) / (end - start)) * (tail - head)
  const y = (v: number) => padB - ((v - lo) / (hi - lo)) * (padB - padT)
  const selected = points[at]
  const pos = x(places[at])
  const groups: { x: number; y: number; idx: number }[][] = []
  let prev = -Infinity
  points.forEach((p, i) => {
    if (p.val == null) return
    if (places[i] - prev > gap) groups.push([])
    groups[groups.length - 1].push({ x: x(places[i]), y: y(p.val), idx: i })
    prev = places[i]
  })
  const ticks = short ? 2 : Math.round((hi - lo) / step) + 1
  const axis = (n: number) =>
    Math.abs(n) >= 1e6
      ? n.toExponential(1)
      : Math.abs(n) >= 10000
        ? number(n / 1000, 1) + 'k'
        : number(n, precision)
  const seek = (clientX: number) => {
    if (!box.current) return
    const target = clientX - box.current.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < places.length; i++)
      if (Math.abs(x(places[i]) - target) <= Math.abs(x(places[best]) - target)) best = i
    if (best !== at) pick(best)
  }
  return (
    <div
      className="pg-plot"
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={title}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={at + 1}
      aria-valuetext={
        dateText(selected.date, true) +
        ' ' +
        (selected.val == null ? 'unlogged' : number(selected.val, precision))
      }
      onKeyDown={(e) => {
        const choice = (
          { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: points.length - 1 } as Record<
            string,
            number
          >
        )[e.key]
        if (choice != null) {
          e.preventDefault()
          pick(Math.max(0, Math.min(points.length - 1, choice)))
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e.clientX)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX)
      }}
    >
      <svg width="100%" height={height} viewBox={'0 0 ' + width + ' ' + height} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={accent} stopOpacity=".18" />
            <stop offset="1" stopColor={accent} stopOpacity=".015" />
          </linearGradient>
        </defs>
        {bands.map((band, i) => {
          const b = dayNumber(band.date),
            e = dayNumber(band.endDate || day())
          if (b > end || e < start) return null
          const a = x(Math.max(b, start)),
            z = x(Math.min(e, end))
          return (
            <rect
              key={i}
              x={a}
              width={Math.max(3, z - a)}
              y={padT}
              height={padB - padT}
              fill="var(--amber)"
              opacity=".13"
            />
          )
        })}
        {Array.from({ length: ticks }, (_, i) => {
          const v = lo + ((hi - lo) * i) / (ticks - 1)
          return (
            <g key={i}>
              <line
                x1={head}
                x2={tail}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--line)"
                strokeDasharray={i ? '3 4' : undefined}
              />
              <text x={head - 8} textAnchor="end" y={y(v) + 4}>
                {axis(v)}
              </text>
            </g>
          )
        })}
        {groups.map((g, i) => {
          const path = 'M' + g.map((p) => p.x + ',' + p.y).join(' L')
          return (
            <g key={i}>
              {!short && g.length > 1 && (
                <path
                  d={path + ' L' + g[g.length - 1].x + ',' + padB + ' H' + g[0].x + ' Z'}
                  fill={'url(#' + id + ')'}
                />
              )}
              <path
                d={path}
                stroke={accent}
                strokeWidth={short ? 1.8 : 2.4}
                fill="none"
                strokeLinejoin="round"
              />
              {(points.length < 75 || g.length === 1) &&
                g.map((p) => <circle key={p.idx} cx={p.x} cy={p.y} r={short ? 2.7 : 3.5} fill={accent} />)}
            </g>
          )
        })}
        <line x1={pos} x2={pos} y1={padT} y2={padB} stroke={accent} opacity=".7" strokeDasharray="4 3" />
        {selected.val != null && (
          <g>
            <circle cx={pos} cy={y(selected.val)} r="10" fill={accent} opacity=".2" />
            <circle
              cx={pos}
              cy={y(selected.val)}
              r="5"
              fill={accent}
              stroke="var(--panel)"
              strokeWidth="2"
            />
          </g>
        )}
        {(end === start
          ? [start]
          : end - start >= 3 && width >= 262
            ? [start, Math.round((start + end) / 2), end]
            : [start, end]
        ).map((d) => (
          <text
            key={d}
            x={x(d)}
            textAnchor={end === start ? 'middle' : d === start ? 'start' : d === end ? 'end' : 'middle'}
            y={height - 5}
          >
            {end - start > 300 ? isoDay(d).slice(0, 7) : dateText(isoDay(d))}
          </text>
        ))}
      </svg>
    </div>
  )
}

function Empty({ demo, openDay }: { demo?: () => void; openDay: (d: string) => void }) {
  return (
    <div className="panel pg-empty">
      <ChartNoAxesCombined size={34} color="var(--blue)" />
      <h2>Your first set starts the chart</h2>
      <p className="muted">
        Log a working set or import your workout history in Data. Your records and session comparisons will
        appear here.
      </p>
      <div className="row">
        {demo && (
          <button className="btn primary" onClick={demo}>
            Explore demo
          </button>
        )}
        <button className="btn" onClick={() => openDay(day())}>
          Open today
        </button>
      </div>
    </div>
  )
}

function minutes(e: Entry) {
  if (!e.amount || e.kind !== 'activity' || e.status === 'planned' || e.status === 'skipped' || isRest(e))
    return
  switch (e.unit?.toLowerCase()) {
    case 'h':
    case 'hr':
    case 'hours':
      return e.amount * 60
    case 'min':
    case 'minutes':
      return e.amount
    case 's':
    case 'seconds':
      return e.amount / 60
  }
}

/** Watch workouts can have duration, but no measured repetitions or load. */
function Activity({
  sessions,
  entries,
  openDay,
  onMonth,
}: {
  sessions: Session[]
  entries: Entry[]
  openDay: (date: string) => void
  onMonth: (m: string) => void
}) {
  const [cursor, point] = useState('')
  const duration = track('Training time', 'min', 'blue', 14)
  for (const s of sessions) if (s.seconds != null) add(duration, s.date, s.seconds / 60)
  for (const e of entries) add(duration, e.date, minutes(e))
  const points = Array.from(duration.values, ([date, val]) => ({ date, val })).sort((a, b) =>
    a.date.localeCompare(b.date),
  )
  const found = points.findIndex((p) => p.date === cursor)
  const index = found < 0 ? points.length - 1 : found
  const chosen = points[index]
  return (
    <>
      {chosen && (
        <section className="panel pg-card">
          <div className="between">
            <h2>Training time</h2>
            <Boundaries
              index={index}
              max={points.length - 1}
              onSelect={(i) => point(points[i].date)}
              caption="active day"
            />
          </div>
          <div className="pg-stat">
            {number(chosen.val)} <small>min</small>
          </div>
          <Plot
            title="Minutes of activity per day"
            points={points}
            at={index}
            pick={(i) => point(points[i].date)}
          />
          <button className="pg-sourcerow" onClick={() => openDay(chosen.date)}>
            {dateText(chosen.date, true)} · Open day <ArrowUpRight size={16} />
          </button>
          <p className="pg-info">
            Only logged durations are included. Record a working set for lift comparisons and rep records.
          </p>
        </section>
      )}
      <Heat sessions={sessions} entries={entries} onMonth={onMonth} />
    </>
  )
}

function Training({
  sessions,
  entries,
  unit,
  openSession,
  openDay,
  demo,
  onMonth,
}: ViewProps & { onMonth: (month: string) => void }) {
  const [choice, choose] = useState('')
  const [metric, setMetric] = useState('volume')
  const [scope, setScope] = useState(0)
  const [pin, setPin] = useState('')
  const [base, setBase] = useState('')
  const [expand, showAll] = useState(false)
  const options = useMemo(() => {
    const map = new Map<string, Movement>()
    for (let i = sessions.length - 1; i >= 0; i--)
      for (const m of sessions[i].exercises) {
        const k = movementKey(m)
        if (!map.has(k) && m.sets.some((s) => s.type !== 'warmup')) map.set(k, m)
      }
    return map
  }, [sessions])
  const m = options.get(choice) ?? options.values().next().value
  if (!m)
    return sessions.length || entries.some((e) => e.kind === 'activity') ? (
      <Activity sessions={sessions} entries={entries} openDay={openDay} onMonth={onMonth} />
    ) : (
      <Empty demo={demo} openDay={openDay} />
    )
  const kind = m.load ?? 'total'
  const body = kind === 'bodyweight',
    assist = kind === 'assisted'
  const all = sessions
    .map((session) => {
      const rows = workingSets(session, unit, m)
      const summary = summarize(rows)
      return {
        session,
        rows,
        ...summary,
        load: rows.length
          ? rows.reduce((v, r) => (assist ? Math.min(v, r.weight) : Math.max(v, r.weight)), rows[0].weight)
          : 0,
        date: session.date,
      }
    })
    .filter((r) => r.sets)
  const history = range(all, scope)
  const names = new Map<string, [string, string]>()
  if (!body && !assist) names.set('volume', ['Volume', unit])
  names.set('reps', ['Reps', 'reps'])
  if (!body) names.set('load', [assist ? 'Least assistance' : 'Top load', unit])
  names.set('sets', ['Sets', 'sets'])
  if (all.some((r) => r.watts !== undefined)) names.set('watts', ['Power', 'W'])
  const active = (names.has(metric) ? metric : 'reps') as 'volume' | 'load' | 'sets' | 'reps' | 'watts'
  const [title, suffix] = names.get(active)!
  const points = history.map((row) => ({ date: row.date, val: row[active] }))
  const found = history.findIndex((row) => row.session.id === pin)
  const idx = found < 0 ? history.length - 1 : found
  const row = history[idx]
  const relative = relativeLoad(entries, row.session, m, row.load, unit)
  const selectRow = (i: number) => {
    setPin(history[i].session.id)
    setBase('')
  }
  const baseline =
    all.find((r) => r.session.id === base && r.session.id !== row.session.id) ?? all[all.indexOf(row) - 1]
  const pair = baseline ? compare(row.session, baseline.session, m, unit) : null
  const comparable = !!pair && (active === 'volume' || active === 'reps')
  const d =
    pair && comparable
      ? active === 'volume'
        ? pair.left - pair.right
        : pair.leftReps - pair.rightReps
      : baseline?.[active] != null && row[active] != null
        ? row[active] - baseline[active]
        : undefined
  const prs = recordSets(sessions, m, unit)
  const bestRep = prs.reduce((p, r) => (p.reps > r.reps ? p : r))
  const rows = body ? [bestRep] : prs
  const isSame =
    pair &&
    baseline &&
    row.rows.slice(0, pair.n).every((r, i) => Math.abs(r.weight - baseline.rows[i].weight) < 0.0001)
  const liftString = (weight: number, reps: number) =>
    body ? reps + ' reps' : number(weight) + ' × ' + reps
  return (
    <>
      <div className="pg-cols">
        <section className="panel pg-card">
          <div className="between">
            <select
              className="pg-select"
              aria-label="Exercise"
              value={movementKey(m)}
              onChange={(e) => {
                choose(e.target.value)
                setPin('')
                setBase('')
                showAll(false)
              }}
            >
              {[...options].map(([key, item]) => (
                <option key={key} value={key}>
                  {item.name}
                  {loadMode(item)}
                </option>
              ))}
            </select>
            <Span
              value={scope}
              onChange={(n) => {
                setScope(n)
                setPin('')
                setBase('')
              }}
            />
          </div>
          <div className="pg-options">
            {[...names].map(([k, [text]]) => (
              <button key={k} aria-pressed={k === active} onClick={() => setMetric(k)}>
                {text}
              </button>
            ))}
          </div>
          <div className="between">
            <div className="pg-stat">
              {row[active] != null ? (
                <>
                  {number(row[active])} <small>{label(suffix, row[active])}</small>
                </>
              ) : (
                '—'
              )}
            </div>
            <Boundaries index={idx} max={history.length - 1} onSelect={selectRow} caption="session" />
          </div>
          <div className="pg-info">
            {row[active] == null
              ? 'No reading for this session'
              : active === 'watts'
                ? 'Highest logged set power'
                : active === 'volume'
                  ? 'External load × reps' + (kind === 'each' ? ' · both hands' : '')
                  : title + ' per session'}
            {' · '}
            {history.length} {history.length === 1 ? 'session' : 'sessions'}
          </div>
          <Plot title={title + ' by workout'} points={points} at={idx} pick={selectRow} />
          <button className="pg-sourcerow" onClick={() => openSession(row.session.id)}>
            <span>
              {niceDate(row.session)} · {row.session.name}
            </span>
            <ArrowUpRight size={16} />
          </button>
          {relative && (
            <div className="pg-relative">
              <strong>{number(relative.ratio, 2)}× body weight</strong>
              <span className="pg-info">
                {number(relative.load)} {unit} top load{kind === 'each' ? ' (both hands)' : ''} ÷{' '}
                {number(relative.weight)} {unit} weighed on {dateText(relative.date, true)}
              </span>
            </div>
          )}
          <div className="pg-divider" />
          {baseline && pair ? (
            <>
              <div className="between">
                <div>
                  <div className="eyebrow">Compare with</div>
                </div>
                <select
                  aria-label="Comparison workout"
                  className="pg-smallselect"
                  value={baseline.session.id}
                  onChange={(e) => setBase(e.target.value)}
                >
                  {all
                    .slice()
                    .reverse()
                    .filter((r) => r.session.id !== row.session.id)
                    .map((r) => (
                      <option key={r.session.id} value={r.session.id}>
                        {niceDate(r.session)} · {r.session.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="pg-compare">
                {d != null && (
                  <strong
                    className={
                      !isSame && active === 'reps'
                        ? ''
                        : d === 0
                          ? ''
                          : (assist && active === 'load' ? d < 0 : d > 0)
                            ? 'pg-up'
                            : 'pg-down'
                    }
                  >
                    {delta(d)}
                    {Math.abs(d) >= 0.05 ? ' ' + label(suffix, d) : ''}
                  </strong>
                )}
                <span>
                  {comparable
                    ? 'First ' +
                      pair.n +
                      ' matched ' +
                      label('sets', pair.n) +
                      (isSame ? '' : ' · different loads')
                    : 'Full sessions'}
                </span>
              </div>
              <div className="pg-setgrid">
                <span>Set</span>
                <span>{dateText(baseline.date)}</span>
                <span>{dateText(row.date)}</span>
                <span>
                  {active === 'watts'
                    ? 'Δ W'
                    : active === 'load'
                      ? 'Δ ' + unit
                      : body || active === 'reps' || assist || active === 'sets'
                        ? 'Δ reps'
                        : 'Δ vol.'}
                </span>
                {Array.from({ length: Math.max(row.sets, baseline.sets) }, (_, i) => {
                  const a = row.rows[i],
                    b = baseline.rows[i]
                  const diff =
                    a && b
                      ? active === 'watts'
                        ? a.set.watts != null && b.set.watts != null
                          ? a.set.watts - b.set.watts
                          : undefined
                        : active === 'load'
                          ? a.weight - b.weight
                          : active === 'volume'
                            ? a.volume - b.volume
                            : a.set.reps - b.set.reps
                      : undefined
                  const cell = (r: typeof a) =>
                    !r
                      ? '—'
                      : active === 'watts'
                        ? r.set.watts != null
                          ? number(r.set.watts) + ' W'
                          : '—'
                        : liftString(r.weight, r.set.reps)
                  return (
                    <div key={i}>
                      <span>{i + 1}</span>
                      <span>{cell(b)}</span>
                      <span>{cell(a)}</span>
                      <span>{diff == null ? '—' : Math.abs(diff) < 0.05 ? '0' : delta(diff)}</span>
                    </div>
                  )
                })}
              </div>
              <button className="pg-link" onClick={() => openSession(baseline.session.id)}>
                View {dateText(baseline.date)} workout <ArrowUpRight size={15} />
              </button>
            </>
          ) : (
            <p className="muted">Log another workout with this exercise to compare working sets.</p>
          )}
        </section>
        <div className="stack pg-side">
          <section className="panel pg-card">
            <div className="between">
              <h2>Rep records</h2>
              <Trophy size={20} color="var(--amber)" />
            </div>
            <p className="pg-info">
              {body
                ? 'Most reps in a set'
                : (assist ? 'Lowest assistance' : 'Best load') +
                  ' by exact rep count · ' +
                  unit +
                  (kind === 'each' ? ' per hand' : '')}{' '}
              · all time
            </p>
            <div className="pg-prlist">
              {rows.slice(0, expand ? rows.length : 6).map((pr) => (
                <button className="pg-pr" key={pr.reps} onClick={() => openSession(pr.session.id)}>
                  <span>
                    {pr.reps} {label('reps', pr.reps)}
                  </span>
                  <strong>{body ? 'Best' : number(pr.weight) + ' ' + unit}</strong>
                  <span>{dateText(pr.session.date, true)}</span>
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
            {rows.length > 6 && (
              <button className="pg-link" onClick={() => showAll(!expand)}>
                {expand ? 'Show less' : 'All ' + rows.length + ' records'}
              </button>
            )}
          </section>
          <Blocks sessions={sessions} unit={unit} m={m} />
        </div>
      </div>
      <Heat sessions={sessions} entries={entries} onMonth={onMonth} />
    </>
  )
}

function Blocks({ sessions, unit, m }: { sessions: Session[]; unit: Unit; m: Movement }) {
  const blocks = [
    ...new Set(
      sessions
        .slice()
        .reverse()
        .map((s) => s.block)
        .filter((n): n is string => !!n),
    ),
  ]
  const [current, setCurrent] = useState('')
  const [before, setBefore] = useState('')
  const [period, toggle] = useState(false)
  const named = blocks.length > 1 && !period
  const a = blocks.includes(current) ? current : blocks[0]
  const b = blocks.includes(before) && before !== a ? before : blocks.find((n) => n !== a)!
  const top = sessions.at(-1)!.date
  const group = (block: string, prev: boolean) => {
    const end = prev ? shift(top, -28) : top
    const start = shift(end, -27)
    const subset = sessions.filter((s) => (named ? s.block === block : s.date >= start && s.date <= end))
    const first = named ? subset[0].date : start
    const last = named ? subset[subset.length - 1].date : end
    const byWeek = new Map<number, number>()
    let n = 0
    for (const session of subset) {
      const count = workingSets(session, unit, m).length
      if (!count) continue
      const week = Math.floor((dayNumber(session.date) - dayNumber(first)) / 7)
      byWeek.set(week, (byWeek.get(week) ?? 0) + count)
      n++
    }
    const totals = summarize(subset.flatMap((s) => workingSets(s, unit, m)))
    return { first, last, byWeek, n, ...totals }
  }
  const l = group(b, true),
    r = group(a, false)
  const weeks = [...new Set([...l.byWeek.keys(), ...r.byWeek.keys()])].sort((i, j) => i - j)
  const peak = Math.max(1, ...l.byWeek.values(), ...r.byWeek.values())
  const low = m.load === 'bodyweight' || m.load === 'assisted'
  const summary = (g: typeof r, label: string, c: string) => (
    <div className="pg-grouptotal">
      <span className="pg-info" style={{ color: c }}>
        {label}
      </span>
      <b>{g.n ? g.sets + ' ' + (g.sets === 1 ? 'set' : 'sets') : '—'}</b>
      <span className="pg-info">
        {g.n ? (low ? g.reps + ' reps' : number(g.volume) + ' ' + unit) : 'No sets logged'}
      </span>
      <span className="pg-info">
        {dateText(g.first)} – {dateText(g.last)}
      </span>
    </div>
  )
  return (
    <section className="panel pg-card">
      <div className="between">
        <h2>{named ? 'Training blocks' : 'Four-week totals'}</h2>
        {blocks.length > 1 && (
          <button className="pg-link" onClick={() => toggle(!period)}>
            {named ? 'By date' : 'By block'}
          </button>
        )}
      </div>
      <p className="pg-info">{m.name} · working sets per week</p>
      {named && (
        <div className="pg-halves">
          <select aria-label="Earlier block" value={b} onChange={(e) => setBefore(e.target.value)}>
            {blocks
              .filter((block) => block !== a)
              .map((block) => (
                <option key={block}>{block}</option>
              ))}
          </select>
          <select aria-label="Main block" value={a} onChange={(e) => setCurrent(e.target.value)}>
            {blocks.map((block) => (
              <option key={block}>{block}</option>
            ))}
          </select>
        </div>
      )}
      <div className="pg-halves">
        {summary(l, named ? b : 'Prior 28 days', 'var(--muted)')}
        {summary(r, named ? a : 'Latest 28 days', 'var(--blue)')}
      </div>
      {weeks.map((w) => {
        const x = l.byWeek.get(w),
          y = r.byWeek.get(w)
        return (
          <div className="pg-week" key={w}>
            <span>W{w + 1}</span>
            <div>
              <i style={{ width: (100 * (x ?? 0)) / peak + '%' }} />
              <i style={{ width: (100 * (y ?? 0)) / peak + '%' }} />
            </div>
            <span>
              {x ?? '—'} / <b>{y ?? '—'}</b>
            </span>
          </div>
        )
      })}
      <p className="pg-info">
        {named
          ? 'Aligned from each block’s first session. Final weeks may be partial.'
          : 'Through ' + dateText(top, true) + '.'}{' '}
        Dashes indicate missing sets.
      </p>
    </section>
  )
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const isRest = (e: Entry) => e.kind === 'activity' && /^(rest|rest day)$/i.test(e.name.trim())
function Heat({
  sessions,
  entries,
  onMonth,
}: {
  sessions: Session[]
  entries: Entry[]
  onMonth: (month: string) => void
}) {
  const days = new Map<string, Set<string>>()
  const mark = (date: string, active: boolean) => {
    const month = date.slice(0, 7)
    if (!days.has(month)) days.set(month, new Set())
    if (active) days.get(month)!.add(date)
  }
  sessions.forEach((s) => mark(s.date, true))
  entries
    .filter((e) => e.kind === 'activity' && e.status !== 'skipped' && e.status !== 'planned')
    .forEach((e) => mark(e.date, !isRest(e)))
  const years = [...new Set([...days.keys()].map((m) => m.slice(0, 4)))].sort().reverse()
  const high = Math.max(1, ...[...days.values()].map((v) => v.size))
  return (
    <section className="panel pg-card">
      <div className="between">
        <h2>Training days</h2>
        <span className="pg-info">Monthly frequency</span>
      </div>
      {years.map((year) => (
        <div key={year} className="pg-year">
          <b>{year}</b>
          <div className="pg-monthgrid">
            {monthNames.map((name, i) => {
              const key = year + '-' + String(i + 1).padStart(2, '0'),
                d = days.get(key)
              return (
                <button
                  key={name}
                  onClick={() => onMonth(key)}
                  aria-label={name + ' ' + year + ', ' + (d ? d.size + ' days' : 'unlogged')}
                  style={
                    d?.size
                      ? {
                          background:
                            'color-mix(in srgb,var(--blue) ' +
                            (12 + (88 * d.size) / high) +
                            '%,var(--raised))',
                          color: d.size / high > 0.38 ? 'var(--bg)' : 'var(--ink)',
                        }
                      : undefined
                  }
                >
                  <span>{name}</span>
                  <b>{d?.size ?? '—'}</b>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <p className="pg-info">
        Workouts and activities count once per day. A dash means no training log. Zero means only rest days
        were logged.
      </p>
    </section>
  )
}

function History({
  sessions,
  entries,
  unit,
  openSession,
  openDay,
  month,
  setMonth,
}: ViewProps & { month: string; setMonth: (month: string) => void }) {
  const sessionDays = new Set(sessions.map((s) => s.date))
  const recordDays = new Set(entries.map((e) => e.date))
  const dates = [...new Set([...sessionDays, ...recordDays])].sort().reverse()
  const months = [
    ...new Set([day().slice(0, 7), ...dates.map((date) => date.slice(0, 7)), month].filter(Boolean)),
  ]
    .sort()
    .reverse()
  const shown = month || months[0]
  const first = new Date(shown + '-01T12:00:00')
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const view = sessions.filter((s) => s.date.startsWith(shown)).reverse()
  const [ix, pick] = useState(0)
  const all = month ? view : sessions.slice().reverse()
  const page = Math.min(Math.max(0, Math.ceil(all.length / 12) - 1), ix)
  return (
    <div className="pg-cols pg-hist">
      <section className="panel pg-card">
        <div className="between">
          <h2>Calendar</h2>
          <select
            className="pg-smallselect"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              pick(0)
            }}
            aria-label="Workout month"
          >
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthNames[+m.slice(5) - 1]} {m.slice(0, 4)}
              </option>
            ))}
          </select>
        </div>
        <div className="between">
          <h3>
            {monthNames[first.getMonth()]} {first.getFullYear()}
          </h3>
          <div className="pg-arrows">
            {[-1, 1].map((i) => (
              <button
                className="icon-btn"
                key={i}
                aria-label={i === -1 ? 'Previous month' : 'Next month'}
                onClick={() => {
                  setMonth(day(new Date(first.getFullYear(), first.getMonth() + i, 1)).slice(0, 7))
                  pick(0)
                }}
              >
                {i < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
              </button>
            ))}
          </div>
        </div>
        <div className="pg-calendar">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((t) => (
            <span key={t}>{t}</span>
          ))}
          {Array.from({ length: days }, (_, i) => {
            const d = shown + '-' + String(i + 1).padStart(2, '0')
            const workout = sessionDays.has(d),
              daily = recordDays.has(d)
            return (
              <button
                key={d}
                className={[
                  workout ? 'has-work' : '',
                  daily ? 'has-record' : '',
                  d === day() ? 'is-today' : '',
                ].join(' ')}
                aria-label={
                  dateText(d, true) + (workout ? ', workout' : '') + (daily ? ', daily record' : '')
                }
                style={i ? undefined : { gridColumnStart: first.getDay() + 1 }}
                onClick={() => openDay(d)}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        <div className="row pg-info">
          <span>
            <i className="pg-dot" /> Workout
          </span>
          <span>
            <i className="pg-dot pg-mint" /> Daily entry
          </span>
        </div>
      </section>
      <section className="panel pg-card">
        <div className="between">
          <h2>{month ? 'Workouts in ' + monthNames[first.getMonth()] : 'All workouts'}</h2>
          {all.length > 12 && (
            <Boundaries index={page} max={Math.ceil(all.length / 12) - 1} onSelect={pick} caption="page" />
          )}
        </div>
        {!all.length && <p className="muted">No workouts logged {month ? 'this month' : 'yet'}.</p>}
        {all.slice(page * 12, page * 12 + 12).map((s) => {
          const sum = sessionSummary(s, unit)
          return (
            <button key={s.id} className="pg-session" onClick={() => openSession(s.id)}>
              <span>
                <strong>{s.name}</strong>
                <small>{niceDate(s)}</small>
              </span>
              <span>
                {sum.sets ? (
                  <>
                    {sum.volume > 0
                      ? number(sum.volume) + ' ' + unit
                      : number(sum.reps) + ' ' + label('reps', sum.reps)}
                    <small>
                      {sum.sets} {label('sets', sum.sets)}
                      {sum.volume > 0 ? ' · ' + sum.reps + ' ' + label('reps', sum.reps) : ''}
                      {s.seconds ? ' · ' + Math.round(s.seconds / 60) + 'm' : ''}
                    </small>
                  </>
                ) : (
                  <>
                    {s.seconds ? number(s.seconds / 60) + ' min' : '—'}
                    <small>No working sets</small>
                  </>
                )}
              </span>
              <ArrowUpRight size={16} />
            </button>
          )
        })}
      </section>
    </div>
  )
}

type Track = { title: string; suffix: string; color: string; gap: number; values: Map<string, number> }
function track(title: string, suffix: string, color: string, gap: number): Track {
  return { title, suffix, color: 'var(--' + color + ')', gap, values: new Map() }
}
function add(t: Track, date: string, value?: number) {
  if (value != null) t.values.set(date, (t.values.get(date) ?? 0) + value)
}
function BodySummary({
  entries,
  unit,
  openProfile,
}: Pick<ViewProps, 'entries' | 'unit'> & Pick<P, 'openProfile'>) {
  const { weight, height } = latestBody(entries)
  const current = weight && weightIn(weight, unit)
  const cm = height && heightCm(height)
  const prior = weight && latestBody(entries, shift(weight.date, -1)).weight
  const change = prior && current != null ? current - weightIn(prior, unit)! : undefined
  return (
    <section className="panel pg-card pg-body">
      <div className="between">
        <h2>Body stats</h2>
        <button className="pg-link" onClick={openProfile}>
          {weight || height ? 'Body profile' : 'Add measurements'} <ArrowUpRight size={15} />
        </button>
      </div>
      {weight || height ? (
        <div className="pg-halves">
          <div className="pg-grouptotal">
            <span className="pg-info">Latest weight</span>
            <b>{current != null ? number(current, 2) + ' ' + unit : '—'}</b>
            {weight && <span className="pg-info">{dateText(weight.date, true)}</span>}
          </div>
          <div className="pg-grouptotal">
            <span className="pg-info">Height</span>
            <b>{cm != null ? formatHeight(cm, unit) : '—'}</b>
            {height && <span className="pg-info">{dateText(height.date, true)}</span>}
          </div>
          {prior && change != null && (
            <p className="pg-info">
              Weight change · {delta(change)}
              {Math.abs(change) >= 0.05 ? ' ' + unit : ''} since {dateText(prior.date, true)}
            </p>
          )}
        </div>
      ) : (
        <p className="pg-info">
          Track height and weight here. A weigh-in also lets you compare your top load with your body
          weight.
        </p>
      )}
    </section>
  )
}

function Timeline({ entries, sessions, openDay, openSession, unit }: ViewProps) {
  const [lab, setLab] = useState('')
  const [scope, setScope] = useState(0)
  const [cursor, point] = useState('')
  const [phases, setPhases] = useState(false)
  const [showDetail, toggle] = useState(false)
  const allDates = useMemo(
    () =>
      [...new Set([...entries.map((e) => e.date), ...sessions.map((s) => s.date)])]
        .sort()
        .map((date) => ({ date })),
    [sessions, entries],
  )
  const dates = range(allDates, scope)
  const found = dates.findIndex((d) => d.date === cursor)
  const at = found === -1 ? dates.length - 1 : found
  const date = dates[at]?.date
  const pick = (n: number) => point(dates[n].date)
  const { labs, cycles, tracks } = useMemo(() => {
    const sets = track('Working sets', 'sets', 'blue', 0),
      vol = track('Training volume', unit, 'blue', 14),
      duration = track('Training time', 'min', 'blue', 14)
    const weight = track('Body weight', unit, 'green', 14),
      height = track('Height', unit === 'kg' ? 'cm' : 'in', 'green', 90),
      sleep = track('Sleep', 'h', 'green', 1)
    const protein = track('Protein', 'g', 'amber', 1),
      cal = track('Food energy', 'kcal', 'amber', 1)
    const supp = track('Items taken', 'items', 'green', 0)
    const cycles: Entry[] = []
    const labs = new Map<string, Entry[]>()
    const extra = new Map<string, Track>()
    for (const s of sessions) {
      const row = sessionSummary(s, unit)
      if (row.sets) add(sets, s.date, row.sets)
      if (s.seconds != null) add(duration, s.date, s.seconds / 60)
      if (
        s.exercises.some(
          (m) =>
            m.load !== 'assisted' && m.load !== 'bodyweight' && m.sets.some((r) => r.type !== 'warmup'),
        )
      )
        add(vol, s.date, row.volume)
    }
    for (const e of entries) {
      if (e.kind === 'lab') {
        const k = labKey(e)
        if (!labs.has(k)) labs.set(k, [])
        labs.get(k)!.push(e)
      }
      if (e.kind === 'cycle') cycles.push(e)
      if (e.status === 'skipped' || e.status === 'planned') continue
      if (e.kind === 'activity') add(duration, e.date, minutes(e))
      if (e.kind === 'meal') {
        add(protein, e.date, e.protein)
        add(cal, e.date, e.calories)
      }
      if (e.kind === 'supplement') add(supp, e.date, 1)
      if (e.amount == null) continue
      const u = e.unit?.toLowerCase()
      const mass = weightIn(e, unit)
      const cm = heightCm(e)
      if (mass != null) weight.values.set(e.date, mass)
      else if (cm != null) height.values.set(e.date, unit === 'kg' ? cm : cm / 2.54)
      else if (e.kind === 'sleep' && u && ['h', 'hr', 'hours', 'min', 'minutes'].includes(u))
        add(sleep, e.date, e.amount / (u.startsWith('m') ? 60 : 1))
      else if (e.kind === 'body' || e.kind === 'sleep') {
        const key = JSON.stringify([e.kind, e.name, e.unit])
        if (!extra.has(key)) extra.set(key, track(e.name, e.unit || '', 'green', 14))
        extra.get(key)!.values.set(e.date, e.amount)
      }
    }
    return {
      labs,
      cycles,
      tracks: [vol, weight, protein, cal, duration, sleep, sets, supp, height, ...extra.values()].filter(
        (t) => t.values.size,
      ),
    }
  }, [sessions, entries, unit])
  if (!date)
    return (
      <section className="panel pg-empty">
        <CalendarDays size={32} color="var(--blue)" />
        <h2>One timeline for each day</h2>
        <p className="muted">Add a meal, a workout or a measurement to start comparing dates.</p>
        <button className="btn" onClick={() => openDay(day())}>
          Open today
        </button>
      </section>
    )
  const group = labs.get(lab) ?? labs.values().next().value
  const shown = phases ? cycles : []
  const activePhases = shown.filter((e) => e.date <= date && date <= (e.endDate ?? day()))
  const list = entries.filter((e) => e.date === date && !['cycle', 'lab'].includes(e.kind))
  const work = sessions.filter((s) => s.date === date)
  const fmt = ({ name, lab, source, unit, method }: Entry) =>
    [name, lab || source || 'Unspecified lab', method, unit].filter(Boolean).join(' · ')
  const plotTrack = (track: Track, i: number) => {
    const { values, suffix, title } = track
    const points = dates.map((d) => ({ date: d.date, val: values.get(d.date) }))
    const n = points.filter((p) => p.val != null).length
    const value = values.get(date)
    if (!n) return null
    return (
      <div className="pg-track" key={i}>
        <div className="between">
          <h3>
            {title}{' '}
            <small className="muted">
              {n} {n === 1 ? 'day' : 'days'}
            </small>
          </h3>
          <b style={{ color: track.color }}>
            {value != null ? number(value, 2) + ' ' + label(suffix, value) : '—'}
          </b>
        </div>
        <Plot
          short
          title={title}
          points={points}
          at={at}
          pick={pick}
          accent={track.color}
          bands={shown}
          gap={track.gap}
        />
      </div>
    )
  }
  const visible = tracks.filter((track) => dates.some((d) => track.values.has(d.date)))
  const labTitle = group && group[group.length - 1]
  const samples = group?.filter((e) => e.amount != null && (!e.qualifier || e.qualifier === '='))
  const sampleDates = new Map(samples?.map((e) => [e.date, e.amount]))
  const pts = dates.map((d) => ({ date: d.date, val: sampleDates.get(d.date) }))
  const readings = group?.filter((r) => r.date >= dates[0].date).reverse() ?? []
  return (
    <div className="pg-cols pg-timeline">
      <section className="panel pg-card">
        <div className="between">
          <h2>Daily trends</h2>
          <Span
            value={scope}
            onChange={(n) => {
              setScope(n)
              point('')
            }}
          />
        </div>
        <div className="between pg-anchor">
          <button className="pg-link" onClick={() => openDay(date)}>
            {dateText(date, true)} <ArrowUpRight size={16} />
          </button>
          <Boundaries index={at} max={dates.length - 1} onSelect={pick} caption="recorded day" />
        </div>
        {!!cycles.length && (
          <label className="row pg-info">
            <input type="checkbox" checked={phases} onChange={(e) => setPhases(e.target.checked)} /> Overlay
            private phases
            {phases && (
              <span style={{ color: 'var(--amber)' }}>
                {' '}
                {activePhases.map((e) => e.name).join(' · ') || 'No phase on this date'}
              </span>
            )}
          </label>
        )}
        {visible.slice(0, showDetail ? visible.length : 4).map(plotTrack)}
        {visible.length > 4 && (
          <button className="pg-link" onClick={() => toggle(!showDetail)}>
            {showDetail ? 'Fewer trends' : 'Show ' + (visible.length - 4) + ' more trends'}
          </button>
        )}
        <p className="pg-info">
          {visible.length
            ? 'Choose a date on any graph to move all markers. Daily totals reflect logged items only. Measurements use the last reading per day.'
            : 'No numeric trends in this period.'}
        </p>
      </section>
      <div className="stack pg-side">
        <section className="panel pg-card">
          <div className="between">
            <h2>{dateText(date, true)}</h2>
            <button className="pg-link" onClick={() => openDay(date)}>
              Open day <ArrowUpRight size={15} />
            </button>
          </div>
          {work.map((s) => (
            <button key={s.id} className="pg-sourcerow" onClick={() => openSession(s.id)}>
              <span>
                {s.name} ·{' '}
                {s.exercises.length
                  ? sessionSummary(s, unit).sets + ' working sets'
                  : s.seconds
                    ? number(s.seconds / 60) + ' min'
                    : 'Workout'}
              </span>
              <ArrowUpRight size={16} />
            </button>
          ))}
          {activePhases.map((e) => (
            <div className="pg-info" key={e.id} style={{ color: 'var(--amber)' }}>
              {e.name} · phase
            </div>
          ))}
          {list.map((e) => (
            <div className="pg-item" key={e.id}>
              <span>{e.name}</span>
              <span>
                {e.status === 'skipped' || e.status === 'planned'
                  ? e.status
                  : e.kind === 'meal' && e.calories != null
                    ? (e.estimated ? '≈ ' : '') + number(e.calories) + ' kcal'
                    : e.amount != null
                      ? number(e.amount, 3) + ' ' + (e.unit ?? '')
                      : (e.status ?? e.kind)}
              </span>
            </div>
          ))}
          {entries
            .filter((e) => e.date === date && e.kind === 'lab')
            .map((e) => (
              <button className="pg-item" key={e.id} onClick={() => setLab(labKey(e))}>
                <span>{e.name}</span>
                <span>
                  {e.qualifier}
                  {e.amount} {e.unit}
                </span>
              </button>
            ))}
        </section>
        {group && labTitle && (
          <section className="panel pg-card">
            <h2>Lab history</h2>
            <select
              aria-label="Lab, unit and method"
              value={labKey(labTitle)}
              onChange={(e) => setLab(e.target.value)}
            >
              {[...labs].map(([k, v]) => (
                <option value={k} key={k}>
                  {fmt(v[0])}
                </option>
              ))}
            </select>
            <p className="pg-info">{fmt(labTitle)}</p>
            {pts.some((p) => p.val != null) && (
              <Plot
                title={labTitle.name}
                short
                points={pts}
                at={at}
                pick={pick}
                accent="var(--green)"
                bands={shown}
                gap={120}
                precision={3}
              />
            )}
            {readings.map((e) => (
              <button
                key={e.id}
                className="pg-session"
                onClick={() => point(e.date)}
                aria-pressed={date === e.date}
              >
                <span>
                  {dateText(e.date, true)}
                  {e.range && <small>Range {e.range}</small>}
                </span>
                <span>
                  {e.qualifier}
                  {e.amount} {e.unit}
                  <small>{e.flag}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            <p className="pg-info">
              {readings.length
                ? 'Grouped by lab, unit and method. Values reported as limits are listed without a point.'
                : 'No readings in the selected period.'}
            </p>
          </section>
        )}
      </div>
    </div>
  )
}

export default function Progress({ log, openDay, openSession, openProfile, demo }: P) {
  const [tab, switchTo] = useState('Training')
  const [month, setMonth] = useState('')
  const sessions = useMemo(
    () =>
      log.workouts
        .filter((s) => !s.active || s.exercises.some((m) => m.sets.length))
        .slice()
        .sort((a, b) => newestSession(b, a)),
    [log.workouts],
  )
  const entries = useMemo(() => {
    const today = day()
    const now = Date.now()
    return log.entries
      .filter((e) => {
        if (log.settings.hidePrivate) return e.kind === 'meal' || e.kind === 'activity'
        return e.kind !== 'body' || (e.date <= today && (!e.time || Date.parse(e.time) <= now))
      })
      .sort((a, b) => a.date.localeCompare(b.date) || byTime(a.time, b.time))
  }, [log.entries, log.settings.hidePrivate])
  const props = { sessions, entries, unit: log.settings.unit, openDay, openSession, demo }
  return (
    <div className="pg-app stack">
      <div className="page-title between">
        <h1>Progress</h1>
        <div className="pg-nav">
          {['Training', 'Timeline', 'History'].map((k) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                switchTo(k)
                setMonth('')
              }}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      {tab === 'Training' ? (
        <Training
          {...props}
          onMonth={(m) => {
            switchTo('History')
            setMonth(m)
            window.scrollTo({ top: 0 })
          }}
        />
      ) : tab === 'History' ? (
        <History {...props} month={month} setMonth={setMonth} />
      ) : (
        <>
          {!log.settings.hidePrivate && (
            <BodySummary entries={entries} unit={props.unit} openProfile={openProfile} />
          )}
          <Timeline {...props} />
        </>
      )}
    </div>
  )
}
