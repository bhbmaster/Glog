import { blockRuns, setValue } from './trainingComparison'
import { useMemo, useState } from 'react'
import type { Props, Entry, Session, Unit, Movement } from './model'
import { day, match, newestSession, iso } from './model'
import { Highlight, useHighlight } from './Highlight'
import { timelineDates, logged, trendPoints } from './overlays'
import NutritionTrends from './NutritionTrends'
import SupplementTrends from './SupplementTrends'
import { weightWeeks, formatHeight, heightCm, latestBody, relativeLoad, weightIn } from './body'
import {
  compare,
  dayNumber,
  detailLevel,
  unmeasuredSets,
  activityLabel,
  activitySummary,
  levelLabels,
  loggedSeconds,
  labKey,
  movementKey,
  recordSets,
  recordedMovements,
  timedSummary,
  liftSignals,
  sessionSummary,
  shift,
  threeYearStart,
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
import { sleepHours } from './insights'
import { MuscleBalance, Projection, SleepScatter } from './InsightCharts'
import Plot, { number, dateText } from './Plot'
import { completedActivity } from './historyReset'
import RecoveryMap from './RecoveryMap'
import Year from './Year'
import Recap from './Recap'
import WeeklyGoal from './WeeklyGoal'
import { activities } from './activities'

type P = Props & {
  openDay: (date: string) => void
  openSession: (id: string) => void
  openProfile: () => void
  recoveryDate?: string
  showRecovery?: boolean
  suggest?: () => void
  isDemo: boolean
  threeYears?: boolean
  demo?: () => void
}
type ViewProps = Pick<P, 'openDay' | 'openSession' | 'demo'> & {
  sessions: Session[]
  entries: Entry[]
  unit: Unit
  years: 1 | 3
}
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
type TimeSpan = number | '3y'
function range<T extends { date: string }>(rows: T[], span: TimeSpan) {
  const last = rows.at(-1)
  if (!span || !last) return rows
  const from = span === '3y' ? threeYearStart(last.date) : shift(last.date, 1 - span)
  return rows.filter((r) => r.date >= from)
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

function Span({ value, onChange }: { value: TimeSpan; onChange: (n: TimeSpan) => void }) {
  return (
    <select
      aria-label="Date range ending on the latest record"
      className="pg-smallselect"
      value={value}
      onChange={(e) => onChange(e.target.value === '3y' ? '3y' : +e.target.value)}
    >
      <option value={28}>4 weeks</option>
      <option value={84}>12 weeks</option>
      <option value={365}>1 year</option>
      <option value="3y">3 years</option>
      <option value={0}>All time</option>
    </select>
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

function workoutInfo(s: Session, unit: Unit) {
  if (s.activity) return activitySummary(s)
  const cardio = timedSummary(s)
  const simple = unmeasuredSets(s)
  const n = sessionSummary(s, unit).sets + simple
  if (n)
    return [n + (n === 1 ? ' working set' : ' working sets'), simple ? simple + ' count only' : '', cardio]
      .filter(Boolean)
      .join(' · ')
  if (cardio) return cardio
  if (detailLevel(s) === 'sets') return 'Warm-ups only'
  return [
    recordedMovements(s)
      .map((m) => m.name)
      .join(', ') || 'Visit only',
    durationLabel(s),
  ]
    .filter(Boolean)
    .join(' · ')
}

// Older Daily activity notes still contribute to attendance. They remain
// editable in Daily and are never copied into the saved workouts array.
function dailyActivities(entries: Entry[]): Session[] {
  return entries.filter(completedActivity).map((e) => {
    const duration = minutes(e)
    const found = activities.find((a) => a.name.toLowerCase() === e.name.trim().toLowerCase())
    return {
      id: e.id,
      date: e.date,
      name: e.name,
      exercises: [],
      source: 'Glog daily activity',
      ...(duration && duration > 0 ? { seconds: duration * 60 } : {}),
      ...(found ? { activity: { category: found.category } } : {}),
    }
  })
}
function durationLabel(s: Session) {
  const seconds = loggedSeconds(s)
  return seconds != null ? number(seconds / 60) + ' min' : ''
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
  for (const s of sessions) {
    const seconds = loggedSeconds(s)
    if (seconds != null) add(duration, s.date, seconds / 60)
  }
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

function countOnly(session: Session, movement: Movement) {
  return session.exercises.reduce((sum, m) => sum + (match(m, movement) ? (m.unmeasured ?? 0) : 0), 0)
}

function Training({
  sessions,
  entries,
  unit,
  openSession,
  openDay,
  demo,
  onMonth,
  isDemo,
  years,
  initialChoice,
}: ViewProps & { onMonth: (month: string) => void; isDemo: boolean; initialChoice: string }) {
  const highlight = useHighlight(entries, isDemo)
  const [choice, choose] = useState(initialChoice)
  const [metric, setMetric] = useState(isDemo || initialChoice ? 'load' : '')
  const [scope, setScope] = useState<TimeSpan>(years === 3 ? '3y' : isDemo || initialChoice ? 365 : 0)
  const [pin, setPin] = useState('')
  const [base, setBase] = useState('')
  const [expand, showAll] = useState(false)
  const options = useMemo(() => {
    const map = new Map<string, Movement>()
    for (let i = sessions.length - 1; i >= 0; i--)
      for (const m of sessions[i].exercises) {
        const k = movementKey(m)
        if (!map.has(k) && (m.unmeasured || m.sets.some((s) => s.type !== 'warmup'))) map.set(k, m)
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
  const counted = sessions
    .map((session) => {
      const rows = workingSets(session, unit, m)
      const summary = summarize(rows)
      const simple = countOnly(session, m)
      return {
        session,
        rows,
        ...summary,
        ...liftSignals(rows, m),
        simple,
        sets: summary.sets + simple,
        load: rows.length
          ? rows.reduce((v, r) => (assist ? Math.min(v, r.weight) : Math.max(v, r.weight)), rows[0].weight)
          : 0,
        date: session.date,
      }
    })
    .filter((r) => r.sets)
  // A count without measurements belongs on the set trend only. Keep all
  // other trends, comparisons and PRs scoped to recorded working sets.
  const measured = counted.filter((r) => r.rows.length)
  const names = new Map<string, [string, string]>()
  if (measured.length) {
    if (!body && !assist) names.set('volume', ['Volume', unit])
    names.set('reps', ['Reps', 'reps'])
    if (!body) names.set('load', [assist ? 'Least assistance' : 'Top load', unit])
  }
  names.set('sets', ['Sets', 'sets'])
  if (measured.some((r) => r.estimate != null)) names.set('estimate', ['Est. 1RM', unit])
  if (measured.some((r) => r.rated)) names.set('rir', ['Reps left', 'reps'])
  if (measured.some((r) => r.watts !== undefined)) names.set('watts', ['Power', 'W'])
  const initialMetric = counted.at(-1)?.simple ? 'sets' : names.has('volume') ? 'volume' : 'reps'
  const active = (names.has(metric) ? metric : initialMetric) as
    'volume' | 'load' | 'sets' | 'reps' | 'watts' | 'estimate' | 'rir'
  const all = active === 'sets' ? counted : measured
  const history = range(all, scope)
  const [title, suffix] = names.get(active)!
  const points = history.map((row) => ({ date: row.date, val: row[active] }))
  const found = history.findIndex((row) => row.session.id === pin)
  const idx = found < 0 ? history.length - 1 : found
  const row = history[idx]
  const relative =
    active === 'sets' || active === 'estimate' || active === 'rir'
      ? undefined
      : relativeLoad(entries, row.session, m, row.load, unit)
  const selectRow = (i: number) => {
    setPin(history[i].session.id)
    setBase('')
  }
  const baseline =
    all.find((r) => r.session.id === base && r.session.id !== row.session.id) ??
    all[all.indexOf(row) - 1] ??
    all[1]
  const pair = baseline && active !== 'sets' ? compare(row.session, baseline.session, m, unit) : null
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
  const rows = body ? prs.slice(-1) : prs
  const isSame =
    pair &&
    baseline &&
    row.rows.slice(0, pair.n).every((r, i) => Math.abs(r.weight - baseline.rows[i].weight) < 0.0001)
  const liftString = (weight: number, reps: number) => (body ? reps + ' reps' : number(weight) + ' × ' + reps)
  // When the top load holds steady, extra reps at that load are still progress.
  const topReps = (r: NonNullable<typeof baseline>) =>
    r.rows.filter((x) => Math.abs(x.weight - r.load) < 0.0001).reduce((n, x) => n + x.set.reps, 0)
  const repGain =
    active === 'load' &&
    d != null &&
    Math.abs(d) < 0.05 &&
    baseline &&
    Math.abs(row.load - baseline.load) < 0.0001
      ? topReps(row) - topReps(baseline)
      : 0
  const repText = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n) + ' ' + label('reps', Math.abs(n))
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
              : active === 'estimate'
                ? 'Estimated one-rep max' +
                  (kind === 'each' ? ' per hand' : '') +
                  ' · Best of sets with 1–10 reps'
                : active === 'rir'
                  ? 'Average reps left · ' + row.rated + ' of ' + row.rows.length + ' sets rated'
                  : active === 'watts'
                    ? 'Highest logged set power'
                    : active === 'volume'
                      ? 'External load × reps' + (kind === 'each' ? ' · both hands' : '')
                      : title + ' per session'}
            {' · '}
            {history.length} {history.length === 1 ? 'session' : 'sessions'}
            {active === 'sets' && row.simple > 0 && <> · {number(row.simple)} count only</>}
            {active !== 'sets' && counted.some((r) => r.simple) && ' · Detailed sets only'}
          </div>
          {active === 'estimate' && (
            <details className="pg-info">
              <summary>How the estimate works</summary>
              One rep uses the recorded load. For 2–10 reps Glog uses the Epley estimate, weight × (1 + reps ÷
              30). Easy sets can understate it. This trend never sets a target or awards a record.
            </details>
          )}
          <Highlight model={highlight} date={row.date} first={history[0].date} end={history.at(-1)!.date} />
          <Plot
            bands={highlight.bands}
            title={title + ' by workout'}
            points={points}
            at={idx}
            pick={selectRow}
          />
          {highlight.selected && (
            <p className="pg-info">Shading shows timing only. It can’t tell you what caused a change.</p>
          )}
          {active === 'estimate' && <Projection points={points} unit={unit} />}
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
          {baseline ? (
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
                      (!isSame && active === 'reps') || active === 'rir'
                        ? ''
                        : repGain
                          ? repGain > 0
                            ? 'pg-up'
                            : 'pg-down'
                          : d === 0
                          ? ''
                          : (assist && active === 'load' ? d < 0 : d > 0)
                            ? 'pg-up'
                            : 'pg-down'
                    }
                  >
                    {repGain ? 'Same load · ' + repText(repGain) : delta(d)}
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
                    : active === 'sets'
                      ? number(baseline.sets) + ' → ' + number(row.sets) + ' working sets'
                      : repGain
                        ? 'Total reps at the top load'
                        : 'Detailed sets'}
                </span>
              </div>
              {active === 'sets' ? (
                <div className="pg-halves">
                  {[baseline, row].map((item) => (
                    <div className="pg-grouptotal" key={item.session.id}>
                      <span className="pg-info">{dateText(item.date, true)}</span>
                      <b>
                        {number(item.sets)} {label('sets', item.sets)}
                      </b>
                      <span className="pg-info">
                        {[
                          item.rows.length ? number(item.rows.length) + ' detailed' : '',
                          item.simple ? number(item.simple) + ' count only' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="pg-setgrid">
                  <span>Set</span>
                  <span>{shortWorkoutDate(baseline.date)}</span>
                  <span>{shortWorkoutDate(row.date)}</span>
                  <span>
                    {active === 'load'
                      ? 'Change'
                      : 'Δ ' + (active === 'volume' ? 'vol.' : active === 'rir' ? 'reps left' : suffix)}
                  </span>
                  {Array.from({ length: Math.max(row.rows.length, baseline.rows.length) }, (_, i) => {
                    const a = row.rows[i],
                      b = baseline.rows[i]
                    const current = setValue(a, m, active)
                    const prior = setValue(b, m, active)
                    const diff = current != null && prior != null ? current - prior : undefined
                    const cell = (r: typeof a, value?: number) => {
                      if (value == null) return '—'
                      if (active === 'rir') return number(value) + ' left'
                      if (active === 'watts' || active === 'estimate') return number(value) + ' ' + suffix
                      return liftString(r.weight, r.set.reps)
                    }
                    return (
                      <div key={i}>
                        <span>{i + 1}</span>
                        <span>{cell(b, prior)}</span>
                        <span>{cell(a, current)}</span>
                        <span>
                          {diff == null
                            ? '—'
                            : Math.abs(diff) >= 0.05
                              ? delta(diff) + (active === 'load' ? ' ' + suffix : '')
                              : active === 'load' && a.set.reps !== b.set.reps
                                ? repText(a.set.reps - b.set.reps)
                                : '0'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
              <button className="pg-link" onClick={() => openSession(baseline.session.id)}>
                View {dateText(baseline.date, true)} workout <ArrowUpRight size={15} />
              </button>
            </>
          ) : (
            <p className="muted">Log another workout with this exercise to compare working sets.</p>
          )}
        </section>
        <div className="stack pg-side">
          {rows.length > 0 && (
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
          )}
          <Blocks sessions={sessions} unit={unit} m={m} />
        </div>
      </div>
      <Heat sessions={sessions} entries={entries} onMonth={onMonth} />
    </>
  )
}

const shortWorkoutDate = (date: string) => dateText(date) + ' ’' + date.slice(2, 4)

function Blocks({ sessions, unit, m }: { sessions: Session[]; unit: Unit; m: Movement }) {
  const blocks = useMemo(() => blockRuns(sessions), [sessions])
  const [current, setCurrent] = useState('')
  const [before, setBefore] = useState('')
  const [period, toggle] = useState(false)
  const named = blocks.length > 1 && !period
  const a = blocks.find((run) => run.id === current) ?? blocks[0]
  const b = blocks.find((run) => run.id === before && run !== a) ?? blocks.find((run) => run !== a)
  const top = sessions.at(-1)!.date
  const group = (block: (typeof blocks)[number] | undefined, prev: boolean) => {
    const end = prev ? shift(top, -28) : top
    const start = shift(end, -27)
    const subset = named && block ? block.sessions : sessions.filter((s) => s.date >= start && s.date <= end)
    const first = named ? subset[0].date : start
    const last = named ? subset[subset.length - 1].date : end
    const byWeek = new Map<number, number>()
    let n = 0,
      simple = 0
    for (const session of subset) {
      const extra = countOnly(session, m)
      const count = workingSets(session, unit, m).length + extra
      if (!count) continue
      simple += extra
      const week = Math.floor((dayNumber(session.date) - dayNumber(first)) / 7)
      byWeek.set(week, (byWeek.get(week) ?? 0) + count)
      n++
    }
    const totals = summarize(subset.flatMap((s) => workingSets(s, unit, m)))
    return { first, last, byWeek, n, ...totals, simple, sets: totals.sets + simple }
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
      <b>{g.n ? number(g.sets) + ' ' + (g.sets === 1 ? 'set' : 'sets') : '—'}</b>
      <span className="pg-info">
        {g.n
          ? [
              g.sets > g.simple ? (low ? number(g.reps) + ' reps' : number(g.volume) + ' ' + unit) : '',
              g.simple ? number(g.simple) + ' count only' : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : 'No sets logged'}
      </span>
      <span className="pg-info">
        {dateText(g.first, g.first.slice(0, 4) !== g.last.slice(0, 4))} – {dateText(g.last, true)}
      </span>
    </div>
  )
  const option = (block: (typeof blocks)[number]) => (
    <option key={block.id} value={block.id}>
      {block.repeated && shortWorkoutDate(block.sessions[0].date) + ' · '}
      {block.name}
    </option>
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
      <p className="pg-info">
        {m.name} · working sets per week
        {l.simple + r.simple > 0 && '. Only detailed sets contribute reps and volume.'}
      </p>
      {named && b && (
        <div className="pg-halves">
          <select aria-label="Earlier block" value={b.id} onChange={(e) => setBefore(e.target.value)}>
            {blocks.filter((block) => block !== a).map(option)}
          </select>
          <select aria-label="Main block" value={a.id} onChange={(e) => setCurrent(e.target.value)}>
            {blocks.map(option)}
          </select>
        </div>
      )}
      <div className="pg-halves">
        {summary(l, named && b ? b.name : 'Prior 28 days', 'var(--muted)')}
        {summary(r, named ? a.name : 'Latest 28 days', 'var(--blue)')}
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
          const simple = unmeasuredSets(s)
          const seconds = loggedSeconds(s)
          const cardio = timedSummary(s)
          return (
            <button key={s.id} className="pg-session" onClick={() => openSession(s.id)}>
              <span>
                <strong>{activityLabel(s)}</strong>
                <small>{niceDate(s)}</small>
                {cardio && <small>{cardio}</small>}
              </span>
              <span>
                {detailLevel(s) === 'activity' ? (
                  activitySummary(s)
                ) : sum.sets ? (
                  <>
                    {sum.volume > 0
                      ? number(sum.volume) + ' ' + unit
                      : number(sum.reps) + ' ' + label('reps', sum.reps)}
                    <small>
                      {sum.sets + simple} {label('sets', sum.sets + simple)}
                      {simple ? ' · ' + simple + ' count only' : ''}
                      {sum.volume > 0 ? ' · ' + sum.reps + ' ' + label('reps', sum.reps) : ''}
                      {seconds != null ? ' · ' + number(seconds / 60) + 'm' : ''}
                    </small>
                  </>
                ) : (
                  <>
                    {simple
                      ? simple + (simple === 1 ? ' counted set' : ' counted sets')
                      : detailLevel(s) === 'sets'
                        ? 'Warm-ups only'
                        : levelLabels[detailLevel(s)]}
                    <small>
                      {[
                        recordedMovements(s)
                          .filter((m) => !m.completedSeconds)
                          .map((m) => m.name)
                          .join(', '),
                        durationLabel(s),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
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
  const { current: week, previous } = weightWeeks(entries, unit)
  const change = week.mean != null && previous.mean != null ? week.mean - previous.mean : undefined
  return (
    <section className="panel pg-card pg-body">
      <div className="between">
        <h2>Body stats</h2>
        <button className="pg-link" onClick={openProfile}>
          {weight || height ? 'Profile' : 'Add measurements'} <ArrowUpRight size={15} />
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
          {week.mean != null && (
            <p className="pg-info">
              7-day average ·{' '}
              <strong>
                {number(week.mean, 2)} {unit}
              </strong>{' '}
              ({week.days}/7 days)
              {change != null && (
                <>
                  <br />
                  {delta(change)}
                  {Math.abs(change) >= 0.05 ? ' ' + unit : ''} vs prior week ({previous.days}/7 days)
                </>
              )}
            </p>
          )}
        </div>
      ) : (
        <p className="pg-info">
          Track height and weight here. A weigh-in also lets you compare your top load with your body weight.
        </p>
      )}
    </section>
  )
}

function Timeline({
  entries,
  sessions,
  openDay,
  openSession,
  unit,
  years,
  isDemo,
}: ViewProps & { isDemo: boolean }) {
  const [panel, setPanel] = useState('Trends')
  const [windowSize, setWindowSize] = useState<number>()
  const [preferred, prefer] = useState<string[]>([])
  const highlight = useHighlight(entries, isDemo)
  const today = day()
  const [lab, setLab] = useState('')
  const [scope, setScope] = useState<TimeSpan>(years === 3 ? '3y' : 0)
  const [cursor, point] = useState('')
  const [showDetail, toggle] = useState(false)
  const allDates = useMemo(() => timelineDates(entries, sessions, today), [entries, sessions, today])
  const dates = useMemo(() => range(allDates, scope), [allDates, scope])
  const found = dates.findIndex((d) => d.date === cursor)
  const at = found === -1 ? dates.length - 1 : found
  const date = dates[at]?.date
  const pick = (n: number) => point(dates[n].date)
  const { labs, tracks } = useMemo(() => {
    const sets = track('Working sets', 'sets', 'blue', 0),
      vol = track('Training volume', unit, 'blue', 14),
      duration = track('Training time', 'min', 'blue', 14)
    const weight = track('Body weight', unit, 'green', 14),
      height = track('Height', unit === 'kg' ? 'cm' : 'in', 'green', 90),
      sleep = track('Sleep', 'h', 'green', 1)
    sleep.values = sleepHours(entries)
    const protein = track('Protein', 'g', 'amber', 1),
      cal = track('Calories', 'kcal', 'amber', 1)
    const carbs = track('Carbs', 'g', 'amber', 1),
      fat = track('Fat', 'g', 'amber', 1),
      fiber = track('Fiber', 'g', 'amber', 1)
    const supp = track('Supplement entries', 'items', 'green', 0)
    const labs = new Map<string, Entry[]>()
    const extra = new Map<string, Track>()
    for (const s of sessions) {
      const row = sessionSummary(s, unit)
      const known = row.sets + unmeasuredSets(s)
      if (known) add(sets, s.date, known)
      const seconds = loggedSeconds(s)
      if (seconds != null) add(duration, s.date, seconds / 60)
      if (
        s.exercises.some(
          (m) =>
            m.load !== 'assisted' &&
            m.load !== 'bodyweight' &&
            m.sets.some((r) => r.type !== 'warmup' && r.weight > 0),
        )
      )
        add(vol, s.date, row.volume)
    }
    for (const e of entries) {
      if (!logged(e) || e.date > today) continue
      if (e.kind === 'lab') {
        const k = labKey(e)
        if (!labs.has(k)) labs.set(k, [])
        labs.get(k)!.push(e)
      }
      if (e.kind === 'activity') add(duration, e.date, minutes(e))
      if (e.kind === 'meal') {
        add(protein, e.date, e.protein)
        add(cal, e.date, e.calories)
        add(carbs, e.date, e.carbs)
        add(fat, e.date, e.fat)
        add(fiber, e.date, e.fiber)
      }
      if (e.kind === 'supplement') add(supp, e.date, 1)
      if (e.amount == null) continue
      const u = e.unit?.trim().toLowerCase()
      const mass = weightIn(e, unit)
      const cm = heightCm(e)
      if (mass != null) weight.values.set(e.date, mass)
      else if (cm != null) height.values.set(e.date, unit === 'kg' ? cm : cm / 2.54)
      else if (e.kind === 'sleep' && u && ['h', 'hr', 'hours', 'min', 'minutes'].includes(u))
        continue
      else if (e.kind === 'body' || e.kind === 'sleep') {
        const key = JSON.stringify([e.kind, e.name, e.unit])
        if (!extra.has(key)) extra.set(key, track(e.name, e.unit || '', 'green', 14))
        extra.get(key)!.values.set(e.date, e.amount)
      }
    }
    return {
      labs,
      tracks: [
        vol,
        weight,
        protein,
        cal,
        duration,
        sleep,
        sets,
        supp,
        carbs,
        fat,
        fiber,
        height,
        ...extra.values(),
      ].filter((t) => t.values.size),
    }
  }, [sessions, entries, unit, today])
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
  const first = dates[0].date,
    end = dates.at(-1)!.date
  const sections = ['Trends']
  if (entries.some((e) => e.kind === 'meal' && logged(e) && e.date <= today)) sections.push('Food')
  if (entries.some((e) => e.kind === 'supplement' && e.status !== 'planned' && e.date <= today))
    sections.push('Supplements')
  if (labs.size) sections.push('Labs')
  const current = sections.includes(panel) ? panel : 'Trends'
  const shown = highlight.bands
  const smoothing =
    dayNumber(end) - dayNumber(first) < 7
      ? 1
      : (windowSize ?? (dayNumber(end) - dayNumber(first) >= 150 ? 28 : 1))
  const visible = tracks.filter((track) => dates.some((d) => track.values.has(d.date)))
  const hasTraining = visible.find((t) =>
    ['Training volume', 'Training time', 'Working sets'].includes(t.title),
  )
  const trackKey = (t: Track) => JSON.stringify([t.title, t.suffix])
  const ordered = [
    ...new Set([
      ...preferred.map((k) => visible.find((t) => trackKey(t) === k)).filter((t): t is Track => !!t),
      ...visible,
    ]),
  ]
  function selectMetric(slot: number, k: string) {
    const next = ordered.map(trackKey)
    const from = next.indexOf(k)
    if (from === -1) return
    ;[next[slot], next[from]] = [next[from], next[slot]]
    prefer(next.slice(0, 2))
  }
  const list = entries.filter((e) => e.date === date && !['cycle', 'lab'].includes(e.kind))
  const work = sessions.filter((s) => s.date === date)
  const fmt = ({ name, lab, source, unit, method }: Entry) =>
    [name, lab || source || 'Unspecified lab', method, unit].filter(Boolean).join(' · ')
  const plotTrack = (track: Track, i: number) => {
    const { values, suffix, title } = track
    const points = trendPoints(dates, values, smoothing)
    const { val: value, count } = points[at]
    return (
      <div className="pg-track" key={i}>
        <div className="between">
          {i < 2 && visible.length > 1 ? (
            <select
              className="pg-track-select"
              aria-label={'Trend ' + (i + 1)}
              value={trackKey(track)}
              onChange={(e) => selectMetric(i, e.target.value)}
            >
              {visible.map((t, j) => (
                <option value={trackKey(t)} key={j}>
                  {t.title}
                </option>
              ))}
            </select>
          ) : (
            <h3>{title}</h3>
          )}
          <div className="pg-reading">
            <b style={{ color: track.color }}>
              {value != null ? number(value, 2) + ' ' + label(suffix, value) : '—'}
            </b>
            {smoothing > 1 && (
              <small>
                {count} logged {count === 1 ? 'day' : 'days'}
              </small>
            )}
          </div>
        </div>
        <Plot
          short
          title={title}
          points={points}
          at={at}
          pick={pick}
          accent={track.color}
          bands={shown}
          gap={smoothing === 1 ? track.gap : Math.min(smoothing, 7)}
        />
      </div>
    )
  }
  const labTitle = group && group[group.length - 1]
  const samples = group?.filter((e) => e.amount != null && (!e.qualifier || e.qualifier === '='))
  const sampleDates = new Map(samples?.map((e) => [e.date, e.amount]))
  const pts = dates.map((d) => ({ date: d.date, val: sampleDates.get(d.date) }))
  const readings = group?.filter((r) => r.date >= dates[0].date).reverse() ?? []
  const supplementLog =
    current === 'Supplements' ? entries.filter((e) => e.kind === 'supplement' && e.date <= today) : []
  const reportEnd =
    supplementLog.at(-1)?.date && supplementLog.at(-1)!.date > end ? supplementLog.at(-1)!.date : end
  const earliest =
    supplementLog.length && supplementLog[0].date < allDates[0].date
      ? supplementLog[0].date
      : allDates[0].date
  const boundary = scope === '3y' ? threeYearStart(reportEnd) : scope ? shift(reportEnd, 1 - scope) : earliest
  const reportFirst = current === 'Supplements' ? (boundary > earliest ? boundary : earliest) : first
  const header = (
    <div className="pg-timebar">
      {sections.length > 1 && (
        <div className="pg-options" role="group" aria-label="Timeline charts">
          {sections.map((k) => (
            <button key={k} aria-pressed={k === current} onClick={() => setPanel(k)}>
              {k}
            </button>
          ))}
        </div>
      )}
      <div className="between">
        <span className="pg-info">
          {dateText(reportFirst, true)} – {dateText(reportEnd, true)}
        </span>
        <Span
          value={scope}
          onChange={(n) => {
            setScope(n)
            point('')
          }}
        />
      </div>
    </div>
  )
  if (current === 'Food')
    return (
      <>
        {header}
        <NutritionTrends
          entries={entries}
          first={first}
          end={end}
          compare={
            hasTraining
              ? (metric) => {
                  const food = tracks.find((t) => t.title === metric)
                  if (food) prefer([trackKey(hasTraining), trackKey(food)])
                  setPanel('Trends')
                  window.scrollTo(0, 0)
                }
              : undefined
          }
        />
      </>
    )
  if (current === 'Supplements')
    return (
      <>
        {header}
        <SupplementTrends
          entries={entries}
          first={reportFirst}
          end={reportEnd}
          compare={(key) => {
            highlight.choose('item:' + key)
            if (hasTraining) prefer([trackKey(hasTraining)])
            setPanel('Trends')
            window.scrollTo(0, 0)
          }}
          hasTraining={!!hasTraining}
        />
      </>
    )
  return (
    <>
      {header}
      <div className="pg-cols pg-timeline">
        <section className="panel pg-card">
          <div className="between pg-anchor">
            <button className="pg-link" onClick={() => openDay(date)}>
              {dateText(date, true)} <ArrowUpRight size={16} />
            </button>
            <Boundaries index={at} max={dates.length - 1} onSelect={pick} caption="recorded day" />
          </div>
          <Highlight model={highlight} date={date} first={first} end={end} />
          {current === 'Labs' && group && labTitle ? (
            <>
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
              <p className="pg-info">
                {sampleDates.has(date)
                  ? number(sampleDates.get(date)!, 3) +
                    ' ' +
                    (labTitle.unit ?? '') +
                    ' on ' +
                    dateText(date, true)
                  : 'Tap a reading to see its date on the chart.'}
              </p>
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
            </>
          ) : (
            <>
              <div className="between pg-smoothing">
                <h2>Trends</h2>
                {visible.length > 0 && dayNumber(end) - dayNumber(first) >= 7 && (
                  <div className="pg-options" aria-label="Average over" role="group">
                    {[1, 7, 28].map((days) => (
                      <button
                        key={days}
                        aria-pressed={smoothing === days}
                        onClick={() => setWindowSize(days)}
                      >
                        {days === 1 ? 'Daily' : days + 'd avg'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {smoothing > 1 && visible.length > 0 && (
                <p className="pg-info">
                  Trailing {smoothing}-day averages use only logged days in this range.
                </p>
              )}
              {ordered.slice(0, showDetail ? ordered.length : 2).map(plotTrack)}
              {ordered.length > 2 && (
                <button className="pg-link" onClick={() => toggle(!showDetail)}>
                  {showDetail ? 'Fewer trends' : 'Show ' + (ordered.length - 2) + ' more trends'}
                </button>
              )}
              <p className="pg-info">
                {visible.length
                  ? 'Tap a chart to move all markers. Daily totals use logged items only. Measurements use the last reading each day.'
                  : 'No numeric trends in this period.'}
              </p>
            </>
          )}
          {shown.length > 0 && (
            <p className="pg-info">Shading shows timing only. It can’t tell you what caused a change.</p>
          )}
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
                  {activityLabel(s)} · {workoutInfo(s, unit)}
                </span>
                <ArrowUpRight size={16} />
              </button>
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
              .filter((e) => e.date === date && e.kind === 'lab' && logged(e))
              .map((e) => (
                <button
                  className="pg-item"
                  key={e.id}
                  onClick={() => {
                    setLab(labKey(e))
                    setPanel('Labs')
                    window.scrollTo(0, 0)
                  }}
                >
                  <span>{e.name}</span>
                  <span>
                    {e.qualifier}
                    {e.amount} {e.unit}
                  </span>
                </button>
              ))}
          </section>
        </div>
      </div>
    </>
  )
}

export default function Progress({
  log,
  update,
  toast,
  openDay,
  openSession,
  openProfile,
  demo,
  isDemo,
  threeYears,
  recoveryDate,
  showRecovery,
  suggest,
}: P) {
  const [tab, switchTo] = useState(() =>
    showRecovery
      ? 'Recovery'
      : isDemo ||
          log.reports.length ||
          log.workouts.some((w) => !w.active) ||
          log.entries.some((e) => e.kind === 'activity')
        ? 'Year'
        : 'Training',
  )
  const [years, setYears] = useState<1 | 3>(threeYears ? 3 : 1)
  const [initialChoice, setChoice] = useState('')
  const [month, setMonth] = useState('')
  const sessions = useMemo(
    () =>
      log.workouts
        .filter(
          (s) => !s.active || s.exercises.some((m) => m.sets.length || m.unmeasured || m.completedSeconds),
        )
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
  const props = { sessions, entries, unit: log.settings.unit, openDay, openSession, demo, years }
  const legacy = useMemo(() => dailyActivities(entries), [entries])
  const combined = useMemo(
    () => (legacy.length ? [...sessions, ...legacy].sort((a, b) => newestSession(b, a)) : sessions),
    [sessions, legacy],
  )
  const fullProps = {
    ...props,
    sessions: combined,
    openSession: (id: string) => {
      const entry = legacy.find((e) => e.id === id)
      if (entry) openDay(entry.date)
      else openSession(id)
    },
  }
  return (
    <div className="pg-app stack">
      <div className="page-title between">
        <h1>Progress</h1>
        <div className="pg-nav">
          {['Year', 'Recovery', 'Training', 'Timeline', 'History'].map((k) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                setChoice('')
                switchTo(k)
                setMonth('')
              }}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      {tab === 'Recovery' ? (
        <>
          <RecoveryMap log={log} today={recoveryDate} suggest={suggest} />
          <MuscleBalance log={log} today={recoveryDate ?? day()} />
        </>
      ) : tab === 'Year' ? (
        <>
          <WeeklyGoal
            log={log}
            update={update}
            toast={toast}
            sessions={combined}
            isDemo={isDemo}
            openDay={openDay}
          />
          <Recap
            reports={log.reports}
            sessions={combined}
            unit={log.settings.unit}
            onDelete={(id) => {
              if (
                update((draft) => {
                  draft.reports = draft.reports.filter((r) => r.id !== id)
                  draft.deleted[id] = iso()
                })
              )
                toast('Year report removed')
            }}
          />
          {(!log.reports.length || combined.some((s) => !s.active)) && (
            <Year
              {...fullProps}
              setYears={setYears}
              openTraining={(key) => {
                setChoice(key)
                switchTo('Training')
                window.scrollTo(0, 0)
              }}
              openHistory={() => {
                setMonth('')
                switchTo('History')
                window.scrollTo(0, 0)
              }}
            />
          )}
        </>
      ) : tab === 'Training' ? (
        <Training
          {...props}
          isDemo={isDemo}
          initialChoice={initialChoice}
          onMonth={(m) => {
            switchTo('History')
            setMonth(m)
            window.scrollTo({ top: 0 })
          }}
        />
      ) : tab === 'History' ? (
        <History {...fullProps} month={month} setMonth={setMonth} />
      ) : (
        <>
          <Timeline {...props} isDemo={isDemo} />
          {!log.settings.hidePrivate && (
            <SleepScatter sessions={sessions} entries={entries} unit={props.unit} />
          )}
          {!log.settings.hidePrivate && (
            <BodySummary entries={entries} unit={props.unit} openProfile={openProfile} />
          )}
        </>
      )}
    </div>
  )
}
