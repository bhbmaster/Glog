import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarCheck2, ChevronRight, Clock3, Dumbbell, Layers3 } from 'lucide-react'
import AnnualCompare from './AnnualCompare'
import type { Entry, Movement, Session, Unit } from './model'
import {
  detailLevel,
  reportedExercises,
  activityLabel,
  activitySummary,
  unmeasuredSets,
  levelLabels,
  movementKey,
  sessionSummary,
  timedSummary,
  workingSets,
  yearStats,
  quarterOf,
  type Level,
} from './stats'
import Modal from './Modal'
import PeriodCompare from './PeriodCompare'
import ActivityStats from './ActivityStats'
import { RecordTimeline } from './InsightCharts'
import { TrainingCalendar, TrainingRhythm, levelColors as colors } from './RhythmCharts'
import Plot, { dateText, number } from './Plot'
import './year.css'

type Props = {
  years: 1 | 3
  setYears: (years: 1 | 3) => void
  entries: Entry[]
  sessions: Session[]
  unit: Unit
  openSession: (id: string) => void
  openTraining: (key: string) => void
  openHistory: () => void
  demo?: () => void
}
type Report = NonNullable<ReturnType<typeof yearStats>>
const levels: Level[] = ['sets', 'exercises', 'visit', 'activity']
const monthLabel = (s: string, year = false) =>
  new Date(s + '-01T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    year: year ? 'numeric' : undefined,
  })
const count = (n: number) => (n === 1 ? '1 workout' : number(n) + ' workouts')
const total = (m: Report['levels']) => m.sets + m.exercises + m.visit + m.activity

type Drill = { title: string; ids: Set<string>; namesOnly?: number }

function Frequency({ data, show }: { data: Report; show: (d: Drill) => void }) {
  const quarterly = data.quarters.size > 0
  const periods = [...(quarterly ? data.quarters : data.months)]
  const max = Math.max(1, ...periods.map(([, m]) => total(m)))
  return (
    <section className="panel pg-card yr-frequency">
      <div className="between">
        <h2>{quarterly ? 'Quarterly workouts' : 'Monthly workouts'}</h2>
        <span className="pg-info">{quarterly ? 'Tap a quarter' : 'Tap a month'}</span>
      </div>
      <div className="yr-chart">
        {periods.map(([period, m], i) => {
          const title = quarterly ? period.slice(5) + ' ' + period.slice(0, 4) : monthLabel(period, true)
          const n = total(m)
          return (
            <button
              type="button"
              key={period}
              aria-label={
                title +
                ' · ' +
                count(n) +
                ', ' +
                m.sets +
                ' with sets, ' +
                m.exercises +
                ' exercises only, ' +
                m.visit +
                ' visit only, ' +
                m.activity +
                ' activities'
              }
              disabled={!n}
              title={title + ' · ' + count(n)}
              onClick={() =>
                show({
                  title,
                  ids: new Set(
                    data.list
                      .filter((s) => (quarterly ? quarterOf(s.date) === period : s.date.startsWith(period)))
                      .map((s) => s.id),
                  ),
                })
              }
            >
              <span className="yr-column">
                <strong>{n || '–'}</strong>
                <span className="yr-stack" style={{ height: (n * 84) / max + '%' }}>
                  {[...levels]
                    .reverse()
                    .map(
                      (level) =>
                        m[level] > 0 && (
                          <i key={level} style={{ background: colors[level], flex: m[level] }} />
                        ),
                    )}
                </span>
              </span>
              {quarterly ? (
                <span>
                  {period.slice(5)}
                  <br />’{period.slice(2, 4)}
                </span>
              ) : (
                <span className={i % 2 === 0 ? '' : 'yr-skip'}>
                  {monthLabel(period)}
                  <br />’{period.slice(2, 4)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className={'yr-legend' + (data.levels.activity ? ' yr-four' : '')}>
        {levels
          .filter((level) => level !== 'activity' || data.levels.activity > 0)
          .map((level) => (
            <button
              key={level}
              disabled={!data.levels[level]}
              onClick={() =>
                show({
                  title: levelLabels[level],
                  ids: new Set(data.list.filter((s) => detailLevel(s) === level).map((s) => s.id)),
                })
              }
            >
              <span>
                <i style={{ background: colors[level] }} />
                {levelLabels[level]}
              </span>
              <strong>
                {data.levels[level]} <ChevronRight size={14} />
              </strong>
            </button>
          ))}
      </div>
    </section>
  )
}

function Milestone({
  data,
  unit,
  openTraining,
  openSession,
}: { data: Report } & Pick<Props, 'unit' | 'openTraining' | 'openSession'>) {
  const options = useMemo(() => {
    const all = new Map<string, { m: Movement; n: number }>()
    for (const s of data.list) {
      const seen = new Set<string>()
      for (const m of s.exercises) {
        const key = movementKey(m)
        if (seen.has(key) || !m.sets.some((t) => t.type !== 'warmup')) continue
        seen.add(key)
        const row = all.get(key) ?? { m, n: 0 }
        row.n++
        all.set(key, row)
      }
    }
    return [...all.values()].sort((a, b) => b.n - a.n)
  }, [data])
  const [key, choose] = useState('')
  const [pin, select] = useState('')
  const item = options.find(({ m }) => movementKey(m) === key) ?? options[0]
  if (!item) return null
  const { m } = item
  const assisted = m.load === 'assisted',
    body = m.load === 'bodyweight'
  const suffix = body ? 'reps' : unit
  const metric = assisted
    ? 'Least assistance'
    : body
      ? 'Reps per workout'
      : m.load === 'each'
        ? 'Top load per hand'
        : m.load === 'added'
          ? 'Top added load'
          : 'Top load'
  const points = data.list.flatMap((s) => {
    const rows = workingSets(s, unit, m)
    if (!rows.length) return []
    const val = rows.reduce(
      (a, r) => (assisted ? Math.min(a, r.weight) : body ? a + r.set.reps : Math.max(a, r.weight)),
      assisted ? Infinity : 0,
    )
    return [{ date: s.date, id: s.id, val }]
  })
  const at = points.findIndex((p) => p.id === pin)
  const idx = at >= 0 ? at : points.length - 1
  const point = points[idx],
    change = point.val - points[0].val
  return (
    <section className="panel pg-card yr-highlight">
      <div className="between">
        <select
          aria-label="Yearly exercise trend"
          className="pg-select"
          value={movementKey(m)}
          onChange={(e) => {
            choose(e.target.value)
            select('')
          }}
        >
          {options.map(({ m: e }) => (
            <option key={movementKey(e)} value={movementKey(e)}>
              {e.name}
              {e.load && e.load !== 'total'
                ? ' · ' +
                  { each: 'per hand', added: 'added', assisted: 'assisted', bodyweight: 'bodyweight' }[e.load]
                : ''}
            </option>
          ))}
        </select>
        <button className="pg-link" onClick={() => openTraining(movementKey(m))}>
          Details <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="between">
        <div className="pg-stat">
          {number(point.val)} <small>{suffix}</small>
        </div>
        {idx > 0 && (
          <div
            className="yr-change"
            style={{
              color:
                change === 0
                  ? 'var(--muted)'
                  : (assisted ? change < 0 : change > 0)
                    ? 'var(--green)'
                    : 'var(--amber)',
            }}
          >
            {change > 0 ? '+' : ''}
            {number(change)} {suffix} <span>since {dateText(points[0].date, true)}</span>
          </div>
        )}
      </div>
      <div className="pg-info">
        {metric} · {count(points.length)} with working sets
      </div>
      <Plot
        short
        title={metric + ' · ' + m.name}
        points={points}
        at={idx}
        pick={(i) => select(points[i].id)}
        accent="var(--green)"
      />
      <button className="pg-link" onClick={() => openSession(point.id)}>
        {dateText(point.date, true)} · Open workout <ArrowUpRight size={14} />
      </button>
    </section>
  )
}

function Rows({ list, unit, openSession }: Pick<Props, 'unit' | 'openSession'> & { list: Session[] }) {
  return (
    <div className="yr-rows">
      {list.map((s) => {
        const level = detailLevel(s)
        const stat = sessionSummary(s, unit)
        const n = stat.sets + unmeasuredSets(s)
        const cardio = timedSummary(s)
        const title =
          level === 'exercises' || (s.name === 'Gym visit' && n > 0 && !stat.sets)
            ? reportedExercises(s)
                .map((e) => e.name)
                .join(' · ')
            : activityLabel(s)
        const detail =
          level === 'activity'
            ? activitySummary(s)
            : level !== 'sets'
              ? levelLabels[level]
              : n
                ? n + (stat.sets ? ' work' : ' counted') + (n === 1 ? ' set' : ' sets')
                : 'Warm-ups only'
        return (
          <button key={s.id} onClick={() => openSession(s.id)}>
            <i style={{ background: colors[level] }} />
            <span>
              <b>{title}</b>
              <small>
                {dateText(s.date, true)}
                {cardio && ' · ' + cardio}
              </small>
            </span>
            <span>{detail}</span>
            <ChevronRight size={15} />
          </button>
        )
      })}
    </div>
  )
}

export default function Year({
  entries,
  sessions,
  unit,
  openSession,
  openTraining,
  openHistory,
  demo,
  years,
  setYears,
}: Props) {
  const data = useMemo(() => yearStats(sessions, unit, years), [sessions, unit, years])
  const [drill, show] = useState<Drill>()
  const [expanded, expand] = useState(false)
  const comparison = <AnnualCompare sessions={sessions} unit={unit} entries={entries} />
  if (!data)
    return (
      <section className="panel gl-empty stack">
        <h2>Your year in training</h2>
        <p>Use Log a visit on Train or finish a workout to see your first month.</p>
        {demo && (
          <button className="btn primary" onClick={demo}>
            Explore demo
          </button>
        )}
      </section>
    )
  const { list, first, end, sets, reps, volume, timed, seconds, hasWeightedSet, movements } = data
  const recent = list.slice().reverse()
  const minutes = Math.round(seconds / 60)
  const filtered = drill ? recent.filter((s) => drill.ids.has(s.id)) : []
  const summary = [
    {
      Icon: CalendarCheck2,
      title: 'Workouts',
      value: number(list.length),
      note: data.days + ' training ' + (data.days === 1 ? 'day' : 'days'),
    },
    {
      Icon: Layers3,
      title: 'Working sets',
      value: sets + data.unmeasured ? number(sets + data.unmeasured) : '—',
      note: data.unmeasured
        ? number(sets) + ' detailed · ' + number(data.unmeasured) + ' count only'
        : sets
          ? number(reps) + ' reps'
          : 'No working sets logged',
    },
    {
      Icon: Dumbbell,
      title: 'Volume · ' + unit,
      value: hasWeightedSet ? number(volume) : '—',
      note: 'External weight only',
    },
    {
      Icon: Clock3,
      title: 'Time logged',
      value: timed ? (minutes >= 60 ? Math.floor(minutes / 60) + 'h ' : '') + (minutes % 60) + 'm' : '—',
      note: timed ? 'From ' + count(timed) : 'No durations logged',
    },
  ]
  return (
    <>
      <div className="yr-period">
        <select
          className="pg-smallselect"
          aria-label="Training period"
          value={years}
          onChange={(e) => setYears(e.target.value === '3' ? 3 : 1)}
        >
          <option value={1}>1 year</option>
          <option value={3}>3 years</option>
        </select>
        <span>
          {dateText(first, true)} – {dateText(end, true)}
        </span>
      </div>
      <div className="panel yr-summary">
        {summary.map(({ title, value, note, Icon }) => (
          <div key={title}>
            <span>
              <Icon size={16} />
              {title}
            </span>
            <strong>{value}</strong>
            <small>{note}</small>
          </div>
        ))}
      </div>
      {comparison}
      <TrainingCalendar
        sessions={list}
        unit={unit}
        first={first}
        end={end}
        openSession={openSession}
        openDay={(title, ids) => show({ title, ids })}
      />
      <div className={'yr-grid' + (sets ? '' : ' yr-no-lifts')}>
        <Frequency data={data} show={show} />
        {sets > 0 && (
          <Milestone data={data} unit={unit} openSession={openSession} openTraining={openTraining} />
        )}
        <ActivityStats sessions={data.list} unit={unit} openSession={openSession} />
        <PeriodCompare sessions={data.list} unit={unit} openSession={openSession} />
        <TrainingRhythm sessions={list} first={first} end={end} />
        <RecordTimeline sessions={sessions} unit={unit} first={first} end={end} openSession={openSession} />
        <section className="panel pg-card">
          <div className="between">
            <h2>Recent workouts</h2>
            <button className="pg-link" onClick={openHistory}>
              History <ArrowUpRight size={15} />
            </button>
          </div>
          <Rows list={recent.slice(0, 6)} unit={unit} openSession={openSession} />
        </section>
        {!!movements.length && (
          <section className="panel pg-card yr-exercises">
            <div className="between">
              <h2>Exercise frequency</h2>
              <span className="pg-info">Workouts</span>
            </div>
            <p className="pg-info">
              Each exercise counts once per workout. Green shows visits where only its name was logged.
            </p>
            {movements.slice(0, expanded ? undefined : 6).map((row) => (
              <button
                key={row.name}
                onClick={() => show({ title: row.name, ids: row.ids, namesOnly: row.namesOnly })}
                aria-label={row.name + ', ' + count(row.count) + ', ' + row.namesOnly + ' name only'}
              >
                <span>
                  <b>{row.name}</b>
                  <strong>{number(row.count)}</strong>
                </span>
                <span className="yr-meter">
                  <i
                    style={{
                      background: colors.sets,
                      width: (100 * (row.count - row.namesOnly)) / movements[0].count + '%',
                    }}
                  />
                  <i
                    style={{
                      background: colors.exercises,
                      width: (100 * row.namesOnly) / movements[0].count + '%',
                    }}
                  />
                </span>
              </button>
            ))}
            {movements.length > 6 && (
              <button className="pg-link" onClick={() => expand(!expanded)}>
                {expanded ? 'Show fewer' : 'All ' + movements.length + ' exercises'}
              </button>
            )}
          </section>
        )}
      </div>
      <p className="pg-info">
        The period ends on the last completed workout. Every visit counts. Reps and volume use only detailed
        working sets. Time includes recorded cardio even if you started the workout timer late.
      </p>
      {drill && (
        <Modal title={drill.title} onClose={() => show(undefined)}>
          <p className="pg-info">
            {count(filtered.length)}
            {drill.namesOnly != null
              ? ' · ' +
                (filtered.length - drill.namesOnly) +
                ' with sets or time · ' +
                drill.namesOnly +
                ' name only'
              : ''}
          </p>
          <Rows
            list={filtered}
            unit={unit}
            openSession={(id) => {
              show(undefined)
              openSession(id)
            }}
          />
        </Modal>
      )}
    </>
  )
}
