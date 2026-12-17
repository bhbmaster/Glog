import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { type Session, type Unit } from './model'
import {
  activityLabel,
  detailLevel,
  levelLabels,
  loggedSeconds,
  sessionSummary,
  unmeasuredSets,
} from './stats'
import { comparePeriods, type Period } from './period'
import { dateText, number } from './Plot'
import Modal from './Modal'
import './periodcompare.css'

type Props = { sessions: Session[]; unit: Unit; openSession: (id: string) => void }
const range = (period: Period) =>
  dateText(period.start, period.start.slice(0, 4) !== period.end.slice(0, 4)) +
  ' – ' +
  dateText(period.end, true)

function duration(seconds: number) {
  if (seconds > 0 && seconds < 1) return '<1s'
  const n = Math.round(seconds)
  if (n < 60) return n + 's'
  const minutes = Math.round(n / 60)
  return (minutes >= 60 ? Math.floor(minutes / 60) + 'h ' : '') + (minutes % 60) + 'm'
}

function workoutLabel(session: Session, unit: Unit) {
  const count = sessionSummary(session, unit).sets + unmeasuredSets(session)
  const seconds = loggedSeconds(session)
  return [
    count
      ? count + (count === 1 ? ' set' : ' sets')
      : detailLevel(session) === 'sets'
        ? 'Warm-ups'
        : levelLabels[detailLevel(session)],
    seconds != null && duration(seconds),
  ]
    .filter(Boolean)
    .join(' · ')
}

export default function PeriodCompare({ sessions, unit, openSession }: Props) {
  const periods = useMemo(() => comparePeriods(sessions, unit), [sessions, unit])
  const [selected, choose] = useState<'previous' | 'current'>()
  if (!periods) return null
  const { previous, current } = periods
  const active = selected && periods[selected]
  const metrics = [
    ['days', 'Training days'],
    ['sets', 'Work sets'],
    ['reps', 'Reps'],
    ['volume', 'Volume · ' + unit],
    ['seconds', 'Time logged'],
  ] as const
  return (
    <section className="panel pg-card pc-card">
      <div className="between">
        <h2>28-day comparison</h2>
        <span className="pg-info">Through your last workout</span>
      </div>
      <div className="pc-ranges">
        {(['previous', 'current'] as const).map((key) => {
          const p = periods[key]
          return (
            <button key={key} disabled={!p.list.length} onClick={() => choose(key)}>
              <span>
                <b>{key === 'previous' ? 'Prior' : 'Latest'}</b>
                {range(p)}
              </span>
              <ChevronRight size={16} />
            </button>
          )
        })}
      </div>
      <table aria-label="Recorded totals for consecutive 28-day periods">
        <thead>
          <tr>
            <th>Recorded</th>
            <th>Prior</th>
            <th>Latest</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, label]) => {
            const a = previous[key],
              b = current[key]
            if (a == null && b == null) return null
            const fmt = (value: number) => (key === 'seconds' ? duration(value) : number(value))
            const change =
              a != null && b != null && previous.list.length ? Math.round((b - a) * 10) / 10 : undefined
            const coverage = (p: Period) => {
              if (key === 'days') return p.list.length + (p.list.length === 1 ? ' workout' : ' workouts')
              if (key === 'seconds') return p.timed + '/' + p.list.length + ' timed'
              if (key === 'reps' && p.measured !== p.sets) return p.measured + '/' + p.sets + ' sets'
              if (key === 'volume') return p.weighted + (p.weighted === 1 ? ' set' : ' sets')
            }
            return (
              <tr key={key}>
                <th scope="row">{label}</th>
                {[previous, current].map((p) => {
                  const value = p[key]
                  return (
                    <td key={p.end}>
                      {value == null ? (
                        '—'
                      ) : (
                        <>
                          {fmt(value)}
                          {coverage(p) && <small>{coverage(p)}</small>}
                        </>
                      )}
                    </td>
                  )
                })}
                <td>
                  {change == null
                    ? '—'
                    : change === 0
                      ? '0'
                      : (change > 0 ? '+' : '−') + fmt(Math.abs(change))}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="pg-info">
        {previous.list.length ? 'Dashes mean no data.' : 'No workouts logged in the prior period.'}
        {(previous.sets || current.sets) && ' Work sets exclude warm-ups.'}
        {((previous.sets ?? 0) > previous.measured || (current.sets ?? 0) > current.measured) &&
          ' Sets missing reps or load contribute only to the set count.'}
        {(previous.volume != null || current.volume != null) && ' Volume uses external weight only.'}
      </p>
      {active && (
        <Modal title={range(active)} onClose={() => choose(undefined)}>
          <div className="pc-list">
            {active.list.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  choose(undefined)
                  openSession(s.id)
                }}
              >
                <span>
                  <b>{activityLabel(s)}</b>
                  <small>
                    {dateText(s.date)} · {workoutLabel(s, unit)}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </Modal>
      )}
    </section>
  )
}
