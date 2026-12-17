import { useMemo, useState } from 'react'
import { ArrowLeftRight, ArrowUpRight, ChevronDown, Trophy } from 'lucide-react'
import type { Log, Movement } from './model'
import { liftHistory, movementGuide } from './liftGuideData'
import Modal from './Modal'
import Plot, { dateText, number } from './Plot'
import './liftguide.css'

type Props = {
  log: Log
  m: Movement
  close: () => void
  swap?: () => void
  applyTarget?: (weight: number, reps: number) => void
}
const loadLabels = {
  total: 'Total weight',
  each: 'Per hand',
  added: 'Added weight',
  bodyweight: 'Bodyweight',
  assisted: 'Assistance',
}
const count = (value: number, label: string) => number(value) + ' ' + label + (value === 1 ? '' : 's')

export default function LiftGuide({ log, m, close, swap, applyTarget }: Props) {
  const { visits, points, best, suggestion } = useMemo(() => liftHistory(log, m), [log, m])
  const { gear, area, cue } = movementGuide(m.name)
  const [selected, setSelected] = useState<number>()
  const [limit, show] = useState(5)
  const at = Math.min(selected ?? points.length - 1, points.length - 1)
  const point = points[at]
  const body = m.load === 'bodyweight',
    support = m.load === 'assisted'
  const title = body
    ? 'Most reps in one set'
    : support
      ? 'Least assistance'
      : m.load === 'each'
        ? 'Heaviest per hand'
        : m.load === 'added'
          ? 'Heaviest added load'
          : 'Heaviest set'
  const line = (load: number | undefined, reps: number) =>
    body || load == null ? count(reps, 'rep') : number(load, 2) + ' ' + m.unit + ' × ' + number(reps)
  const summary = [area, gear, loadLabels[m.load ?? 'total']].filter(Boolean).join(' · ')
  const { weight, reps } = suggestion?.next ?? {}
  return (
    <Modal title={m.name} onClose={close}>
      <div className="stack lg-guide">
        <div>
          <p className="lg-meta">{summary}</p>
          {cue && <p className="lg-cue">{cue.text}</p>}
          <div className="between lg-actions">
            {cue && (
              <a href={cue.link} target="_blank" rel="noreferrer noopener">
                {cue.label}
                <ArrowUpRight size={15} />
              </a>
            )}
            {swap && (
              <button type="button" onClick={swap}>
                <ArrowLeftRight size={15} /> Swap exercise
              </button>
            )}
          </div>
        </div>
        {suggestion && reps != null && weight != null && weight <= 100000 && (
          <div className="lg-next">
            <div className="between">
              <h3>Next target</h3>
              <strong>{line(weight, reps)}</strong>
            </div>
            <p>{suggestion.reason}</p>
            {applyTarget && (
              <button type="button" className="btn" onClick={() => applyTarget(weight, reps)}>
                Use target
              </button>
            )}
          </div>
        )}
        {best ? (
          <section className="lg-best">
            <div className="between">
              <h3>
                <Trophy size={16} />
                {title}
              </h3>
              <strong>{line(best.val, best.reps)}</strong>
            </div>
            <p>{dateText(best.date, true)} · Working sets only</p>
            {points.length > 1 && (
              <>
                <Plot
                  short
                  points={points}
                  at={at}
                  pick={setSelected}
                  title={'Daily best · ' + title + ' · ' + (body ? 'reps' : m.unit)}
                  precision={body ? 0 : 2}
                />
                <div className="between lg-point" aria-live="polite">
                  <span>{dateText(point.date, true)}</span>
                  <b>{line(point.val, point.reps)}</b>
                </div>
              </>
            )}
          </section>
        ) : (
          <p className="lg-empty">
            Log a working set with {body ? 'reps' : 'weight and reps'} to start tracking your best sets.
          </p>
        )}
        {!!visits.length && (
          <section>
            <div className="between">
              <h3>History</h3>
              <span className="lg-meta">{count(visits.length, 'workout')}</span>
            </div>
            {visits.slice(0, limit).map(({ id, date, name, rows, counted, reps, volume, warmups }, i) => (
              <details key={id} open={i === 0}>
                <summary>
                  <span>
                    <b>{dateText(date, true)}</b>
                    <small>
                      {[
                        rows.length && count(rows.length, 'set'),
                        reps && count(reps, 'rep'),
                        counted && number(counted) + ' count only',
                        warmups && count(warmups, 'warm-up'),
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Exercise only'}
                    </small>
                  </span>
                  <ChevronDown size={17} />
                </summary>
                <div className="lg-sets">
                  <p className="lg-meta">
                    {name}
                    {volume > 0 && ' · ' + number(volume, 2) + ' ' + m.unit + ' lifted'}
                  </p>
                  {rows.map(({ weight, set }, n) => (
                    <div className="between" key={set.id}>
                      <span>
                        Set {n + 1}
                        {set.effort != null && ' · ' + set.effort + '/10 effort'}
                      </span>
                      <b>{line(weight, set.reps)}</b>
                    </div>
                  ))}
                </div>
              </details>
            ))}
            {visits.length > limit && (
              <button type="button" className="btn ghost" onClick={() => show(limit + 5)}>
                Older workouts <ChevronDown size={15} />
              </button>
            )}
          </section>
        )}
      </div>
    </Modal>
  )
}
