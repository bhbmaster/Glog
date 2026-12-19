import { useMemo, useState } from 'react'
import { ArrowUpRight, Trophy } from 'lucide-react'
import type { Entry, Log, Session, Unit } from './model'
import { muscleLoad } from './muscleLoad'
import { balance, projection, recordTimeline, SET_RANGE, sleepVolume } from './insights'
import { dayNumber, shift } from './stats'
import { dateText, number } from './Plot'
import './insights.css'

const short = (n: number) => (Math.abs(n) >= 10000 ? number(n / 1000, 1) + 'k' : number(n, 0))

/** Weekly working sets per muscle against the 10–20 set range, then push/pull and upper/lower balance. */
export function MuscleBalance({ log, today }: { log: Log; today: string }) {
  const [weeks, setWeeks] = useState<4 | 12>(4)
  const end = useMemo(
    () =>
      log.workouts.reduce(
        (latest, w) => (!w.active && w.date <= today && w.date > latest ? w.date : latest),
        '',
      ) || today,
    [log.workouts, today],
  )
  const report = useMemo(() => muscleLoad(log, end, weeks === 4 ? '4wk' : '12wk'), [log, end, weeks])
  const split = useMemo(() => balance(log, report.start, end), [log, report.start, end])
  if (!report.rows.some((r) => r.sets)) {
    if (weeks === 12 || !muscleLoad(log, end, '12wk').rows.some((r) => r.sets)) return null
    return (
      <section className="panel pg-card">
        <h2>Weekly sets per muscle</h2>
        <p className="pg-info">No working sets mapped to muscles in the last 4 weeks.</p>
        <button className="btn" onClick={() => setWeeks(12)}>
          Show 12 weeks
        </button>
      </section>
    )
  }
  const rows = report.rows
    .map((r) => ({ muscle: r.muscle, weekly: r.sets / weeks }))
    .sort((a, b) => b.weekly - a.weekly)
  const scale = Math.max(SET_RANGE[1] * 1.25, ...rows.map((r) => r.weekly))
  const pct = (n: number) => (100 * n) / scale + '%'
  const inRange = rows.filter((r) => r.weekly >= SET_RANGE[0] && r.weekly <= SET_RANGE[1]).length
  const under = rows.filter((r) => r.weekly < SET_RANGE[0]).map((r) => r.muscle)
  const pair = (label: [string, string], a: number, b: number) => {
    const sum = a + b
    if (!sum) return null
    const ratio = b ? a / b : Infinity
    const even = ratio >= 0.8 && ratio <= 1.25
    return (
      <div className="in-pair">
        <div className="between">
          <span>
            <b>{label[0]}</b> {number(a / weeks, 1)}/wk
          </span>
          <span className={even ? 'in-even' : 'in-off'}>
            {b ? number(ratio, 2) + ' : 1' : 'Only ' + label[0].toLowerCase()}
          </span>
          <span>
            {number(b / weeks, 1)}/wk <b>{label[1]}</b>
          </span>
        </div>
        <div
          className="in-split"
          role="img"
          aria-label={label[0] + ' ' + Math.round((100 * a) / sum) + ' percent'}
        >
          <i style={{ width: (100 * a) / sum + '%' }} />
          <i style={{ width: (100 * b) / sum + '%' }} />
        </div>
      </div>
    )
  }
  return (
    <section className="panel pg-card in-balance">
      <div className="between">
        <h2>Weekly sets per muscle</h2>
        <div className="pg-options" role="group" aria-label="Averaging window">
          {([4, 12] as const).map((w) => (
            <button key={w} aria-pressed={w === weeks} onClick={() => setWeeks(w)}>
              {w} wk
            </button>
          ))}
        </div>
      </div>
      <p className="pg-info">
        Average per week, {dateText(report.start, true)} – {dateText(end, true)}. The shaded band marks{' '}
        {SET_RANGE[0]}–{SET_RANGE[1]} sets, a common range for muscle growth. {inRange} of {rows.length}{' '}
        muscles are in it.
      </p>
      <div className="in-bars">
        {rows.map((r) => (
          <div key={r.muscle} className="in-bar">
            <span>{r.muscle}</span>
            <span className="in-track">
              <span
                className="in-band"
                style={{ left: pct(SET_RANGE[0]), width: pct(SET_RANGE[1] - SET_RANGE[0]) }}
              />
              <i
                className={r.weekly < SET_RANGE[0] ? 'in-low' : r.weekly > SET_RANGE[1] ? 'in-high' : 'in-ok'}
                style={{ width: pct(r.weekly) }}
              />
            </span>
            <b>{number(r.weekly, 1)}</b>
          </div>
        ))}
      </div>
      <div className="in-legend">
        <span>
          <i className="in-low" />
          Under {SET_RANGE[0]}
        </span>
        <span>
          <i className="in-ok" />
          In range
        </span>
        <span>
          <i className="in-high" />
          Over {SET_RANGE[1]}
        </span>
      </div>
      {under.length > 0 && under.length < rows.length && (
        <p className="pg-info">Lightest: {under.slice(-3).reverse().join(', ')}.</p>
      )}
      <div className="pg-divider" />
      <h3 className="in-sub">Balance</h3>
      {pair(['Push', 'Pull'], split.push, split.pull)}
      {pair(['Upper', 'Lower'], split.upper, split.lower)}
      <p className="pg-info">
        Each set is split evenly across its primary muscles, so a compound lift counts once. Push is chest,
        shoulders and triceps. Pull is upper back, lats and biceps. Abs and lower back are left out. Green
        means within 0.8–1.25 : 1. Sets counted this way differ from the per-muscle bars, where each muscle
        gets the full set. These are guides, not prescriptions.
      </p>
    </section>
  )
}

/** Scatter of sleep against same-day lifting volume, with a fitted line and correlation. */
export function SleepScatter({
  sessions,
  entries,
  unit,
}: {
  sessions: Session[]
  entries: Entry[]
  unit: Unit
}) {
  const end = sessions.reduce((d, s) => (!s.active && s.date > d ? s.date : d), '')
  const start = end ? shift(end, -364) : ''
  const data = useMemo(
    () => sleepVolume(sessions, entries, unit, start, end),
    [sessions, entries, unit, start, end],
  )
  const [picked, pick] = useState<number>()
  if (data.pairs.length < 5) return null
  const W = 420,
    H = 240,
    L = 46,
    R = 12,
    T = 12,
    B = 34
  const xs = data.pairs.map((p) => p.sleep),
    ys = data.pairs.map((p) => p.volume)
  const x0 = Math.floor(Math.min(...xs) - 0.25),
    x1 = Math.ceil(Math.max(...xs) + 0.25)
  const rough = (Math.max(...ys) * 1.05) / 4
  const base = 10 ** Math.floor(Math.log10(rough))
  const step = base * ([1, 2, 2.5, 5, 10].find((n) => base * n >= rough) ?? 10)
  const y1 = step * 4
  const x = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R)
  const y = (v: number) => H - B - (v / y1) * (H - T - B)
  const sel = picked != null ? data.pairs[picked] : undefined
  const r = data.fit?.r
  const strength =
    r == null
      ? 'no'
      : Math.abs(r) < 0.1
        ? 'no clear'
        : Math.abs(r) < 0.3
          ? 'a weak'
          : Math.abs(r) < 0.5
            ? 'a moderate'
            : 'a strong'
  const tickHours = Math.ceil((x1 - x0) / 8)
  const xTicks = Array.from({ length: Math.floor((x1 - x0) / tickHours) + 1 }, (_, i) => x0 + i * tickHours)
  const restedX = x(Math.max(x0, 7))
  const diff = data.rested != null && data.short != null ? data.rested - data.short : undefined
  return (
    <section className="panel pg-card in-scatter">
      <div className="between">
        <h2>Sleep vs training volume</h2>
        <span className="pg-info">{data.pairs.length} days</span>
      </div>
      <p className="in-insight">
        {r == null ? (
          'Not enough variation to compare.'
        ) : (
          <>
            {strength[0].toUpperCase() + strength.slice(1)} {r > 0 ? 'positive' : 'negative'} link (r ={' '}
            {number(r, 2)}).{' '}
            {diff != null && data.restedDays >= 3 && data.shortDays >= 3 && (
              <>
                After 7+ hours you lifted <b>{short(data.rested!)}</b> {unit} on average, vs{' '}
                <b>{short(data.short!)}</b> after less ({diff >= 0 ? '+' : '−'}
                {Math.round(Math.abs((100 * diff) / data.short!))}%).
              </>
            )}
          </>
        )}
      </p>
      <svg
        viewBox={'0 0 ' + W + ' ' + H}
        width="100%"
        role="img"
        aria-label={'Sleep hours against lifting volume, r ' + (r == null ? 'unknown' : number(r, 2))}
      >
        <rect
          x={restedX}
          y={T}
          width={Math.max(0, x(x1) - restedX)}
          height={H - T - B}
          fill="var(--green)"
          opacity=".05"
        />
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line
              x1={L}
              x2={W - R}
              y1={y(y1 * f)}
              y2={y(y1 * f)}
              stroke="var(--line)"
              strokeDasharray={f ? '3 4' : undefined}
            />
            <text x={L - 6} y={y(y1 * f) + 4} textAnchor="end" className="in-axis">
              {short(y1 * f)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text key={t} x={x(t)} y={H - B + 16} textAnchor="middle" className="in-axis">
            {t}h
          </text>
        ))}
        <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" className="in-axis">
          Sleep logged that day
        </text>
        {data.pairs.map((p, i) => (
          <circle
            key={p.date}
            cx={x(p.sleep)}
            cy={y(p.volume)}
            r={i === picked ? 6 : 3.6}
            fill={i === picked ? 'var(--ink)' : 'var(--blue)'}
            opacity={i === picked ? 1 : 0.55}
            onPointerDown={() => pick(i)}
          >
            <title>
              {dateText(p.date, true) + ': ' + number(p.sleep, 1) + ' h, ' + short(p.volume) + ' ' + unit}
            </title>
          </circle>
        ))}
        {data.fit && (
          <line
            x1={x(x0)}
            x2={x(x1)}
            y1={y(Math.max(0, data.fit.intercept + data.fit.slope * x0))}
            y2={y(Math.max(0, data.fit.intercept + data.fit.slope * x1))}
            stroke="var(--amber)"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
        )}
      </svg>
      <p className="pg-info">
        {sel
          ? dateText(sel.date, true) +
            ' · ' +
            number(sel.sleep, 1) +
            ' h sleep · ' +
            number(sel.volume) +
            ' ' +
            unit
          : 'Tap a dot for its date. '}{' '}
        {dateText(start, true)} – {dateText(end, true)} · Only days with sleep and lifting volume.{' '}
        {data.fit && 'The dashed line is the best fit. '}The chart can’t show what caused a change.
      </p>
    </section>
  )
}

/** When rep records were set, by month or quarter, with the latest ones listed. */
export function RecordTimeline({
  sessions,
  unit,
  first,
  end,
  openSession,
}: {
  sessions: Session[]
  unit: Unit
  first: string
  end: string
  openSession: (id: string) => void
}) {
  const all = useMemo(() => recordTimeline(sessions, unit), [sessions, unit])
  const [expanded, expand] = useState(false)
  const records = all.filter((r) => r.session.date >= first && r.session.date <= end)
  if (!records.length) return null
  const quarterly = dayNumber(end) - dayNumber(first) > 400
  const bucket = (date: string) =>
    quarterly ? date.slice(0, 4) + '-Q' + (Math.floor((+date.slice(5, 7) - 1) / 3) + 1) : date.slice(0, 7)
  const periods: string[] = []
  for (let d = first.slice(0, 7) + '-01'; d <= end;) {
    const b = bucket(d)
    if (periods.at(-1) !== b) periods.push(b)
    const n = new Date(d + 'T12:00:00Z')
    n.setUTCMonth(n.getUTCMonth() + 1)
    d = n.toISOString().slice(0, 10)
  }
  const counts = new Map<string, number>()
  for (const r of records) counts.set(bucket(r.session.date), (counts.get(bucket(r.session.date)) ?? 0) + 1)
  const max = Math.max(1, ...counts.values())
  const lifts = new Set(records.map((r) => r.key)).size
  const recent = records
    .slice()
    .reverse()
    .slice(0, expanded ? 20 : 5)
  const label = (p: string) =>
    quarterly
      ? p.slice(5)
      : new Date(p + '-01T12:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
  return (
    <section className="panel pg-card in-records">
      <div className="between">
        <h2>Personal records</h2>
        <Trophy size={20} color="var(--amber)" />
      </div>
      <p className="pg-info">
        {number(records.length)} rep records across {lifts} {lifts === 1 ? 'lift' : 'lifts'} ·{' '}
        {quarterly ? 'per quarter' : 'per month'}
      </p>
      <div
        className="in-columns"
        role="img"
        aria-label={periods
          .map((p) => label(p) + ' ' + p.slice(0, 4) + ' · ' + (counts.get(p) ?? 0))
          .join(', ')}
      >
        {periods.map((p, i) => {
          const n = counts.get(p) ?? 0
          return (
            <span key={p}>
              <b>{n || ''}</b>
              <i style={{ height: (n / max) * 76 + 'px' }} />
              <small className={i % 2 ? 'in-skip' : ''}>
                {label(p)}
                <br />’{p.slice(2, 4)}
              </small>
            </span>
          )
        })}
      </div>
      <div className="in-list">
        {recent.map((r) => (
          <button key={r.session.id + r.key} className="pg-pr" onClick={() => openSession(r.session.id)}>
            <span>
              {r.name}
              <small>
                {r.reps} {r.reps === 1 ? 'rep' : 'reps'}
              </small>
            </span>
            <strong>
              {number(r.weight)} {unit}
              <small className="pg-up">
                {r.weight > r.previous ? '+' : '−'}
                {number(Math.abs(r.weight - r.previous))}
              </small>
            </strong>
            <span>{dateText(r.session.date, true)}</span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
      {records.length > 5 && (
        <button className="pg-link" onClick={() => expand(!expanded)}>
          {expanded ? 'Show fewer' : 'Latest ' + Math.min(20, records.length)}
        </button>
      )}
      <p className="pg-info">
        A record beats your best load for the same rep count (1–12 reps). A lift’s first workout sets the
        baseline. Each workout lists its biggest gain per lift. Assisted lifts improve with less assistance.
      </p>
    </section>
  )
}

/** Extends the recent estimated 1RM trend eight weeks if the current pace held. */
export function Projection({ points, unit }: { points: { date: string; val?: number }[]; unit: string }) {
  const p = useMemo(() => projection(points), [points])
  if (!p)
    return (
      <p className="pg-info">
        No usable projection in this range. It needs at least four measured workouts spanning three weeks.
      </p>
    )
  const W = 420,
    H = 150,
    L = 44,
    R = 12,
    T = 14,
    B = 26
  const d0 = dayNumber(p.from),
    dNow = dayNumber(p.last),
    d1 = dayNumber(p.target)
  const vals = [...p.recent.map((q) => q.val), p.future + p.sd, p.future - p.sd, p.now + p.sd, p.now - p.sd]
  const lo = Math.max(0, Math.min(...vals) * 0.97),
    hi = Math.max(...vals) * 1.03
  const x = (d: number) => L + ((d - d0) / (d1 - d0)) * (W - L - R)
  const y = (v: number) => H - B - ((v - lo) / (hi - lo)) * (H - T - B)
  const flat = Math.abs(p.perMonth) < 0.5
  return (
    <div className="in-projection">
      <div className="between">
        <b>Projected trend</b>
        <span className={flat ? '' : p.perMonth > 0 ? 'pg-up' : 'pg-down'}>
          {flat
            ? 'Holding steady'
            : (p.perMonth > 0 ? '+' : '−') + number(Math.abs(p.perMonth), 1) + ' ' + unit + '/month'}
        </span>
      </div>
      <svg
        viewBox={'0 0 ' + W + ' ' + H}
        width="100%"
        role="img"
        aria-label={
          'Projected estimated one-rep max ' +
          number(p.future) +
          ' ' +
          unit +
          ' by ' +
          dateText(p.target, true)
        }
      >
        <path
          d={`M${x(dNow)},${y(p.now + p.sd)} L${x(d1)},${y(p.future + p.sd)} L${x(d1)},${y(Math.max(0, p.future - p.sd))} L${x(dNow)},${y(Math.max(0, p.now - p.sd))} Z`}
          fill="var(--blue)"
          opacity=".12"
        />
        <line x1={x(dNow)} x2={x(dNow)} y1={T} y2={H - B} stroke="var(--line)" strokeDasharray="3 4" />
        <polyline
          points={p.recent.map((q) => x(dayNumber(q.date)) + ',' + y(q.val)).join(' ')}
          fill="none"
          stroke="var(--blue)"
          strokeWidth="2"
        />
        {p.recent.map((q, i) => (
          <circle key={i} cx={x(dayNumber(q.date))} cy={y(q.val)} r="2.6" fill="var(--blue)" />
        ))}
        <line
          x1={x(dNow)}
          y1={y(p.now)}
          x2={x(d1)}
          y2={y(p.future)}
          stroke="var(--green)"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
        <circle cx={x(d1)} cy={y(p.future)} r="4" fill="var(--green)" />
        {[lo, (lo + hi) / 2, hi].map((v) => (
          <text key={v} x={L - 6} y={y(v) + 4} textAnchor="end" className="in-axis">
            {number(v, 0)}
          </text>
        ))}
        <text x={x(d0)} y={H - 6} className="in-axis">
          {dateText(p.from, p.from.slice(0, 4) !== p.target.slice(0, 4))}
        </text>
        <text x={x(dNow)} y={H - 6} textAnchor="middle" className="in-axis">
          Latest
        </text>
        <text x={x(d1)} y={H - 6} textAnchor="end" className="in-axis">
          {dateText(p.target, p.from.slice(0, 4) !== p.target.slice(0, 4))}
        </text>
      </svg>
      <p className="pg-info">
        At the pace of these {p.recent.length} workouts since {dateText(p.from, true)}, about{' '}
        <b>
          {number(p.future, 0)} {unit}
        </b>{' '}
        by {dateText(p.target, true)} (±
        {number(p.sd, 0)}). The band shows how much past estimates varied around the line. It isn’t a
        prediction interval.
      </p>
    </div>
  )
}
