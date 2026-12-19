import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, GalleryHorizontalEnd, Trash2 } from 'lucide-react'
import type { AnnualReport, Session, Unit } from './model'
import { localReports } from './recapStats'
import { number } from './Plot'
import Modal from './Modal'
import './recap.css'

type Props = {
  reports: AnnualReport[]
  sessions: Session[]
  unit: Unit
  onDelete: (id: string) => void
}
type Story = { report: AnnualReport; imported: boolean; key: string }
const months =
  'January February March April May June July August September October November December'.split(' ')
const plural = (n: number, word: string) => number(n) + ' ' + word + (n === 1 ? '' : 's')
const weight = (n: number, unit?: Unit) => number(n, 2) + (unit ? ' ' + unit : '')
function duration(hours: number) {
  if (hours > 0 && hours < 1 / 60) return '<1 min'
  if (hours > 0 && hours < 1) return Math.round(hours * 60) + ' min'
  const total = Math.round(hours * 60)
  return Math.floor(total / 60) + 'h' + (total % 60 ? ' ' + (total % 60) + 'm' : '')
}

// Missing months are gaps, distinct from a reported zero. Selecting a bar also
// gives the exact value on a phone where longer axis labels would overlap.
function Months({ report, metric }: { report: AnnualReport; metric: 'workouts' | 'volume' }) {
  const [pick, setPick] = useState<number>()
  const values = months.map((_, i) => report.months?.find((m) => m.month === i + 1)?.[metric])
  const highest = Math.max(...values.map((value) => value ?? -1))
  if (highest < 0) return null
  const current = pick ?? values.indexOf(highest)
  const label = (i: number) => {
    const n = values[i]
    return n == null ? 'No data' : metric === 'workouts' ? plural(n, 'workout') : weight(n, report.unit)
  }
  return (
    <div>
      <div className="rc-months" role="group" aria-label={'Monthly ' + metric}>
        {months.map((name, i) => {
          const n = values[i]
          return (
            <button
              key={name}
              type="button"
              onClick={() => setPick(i)}
              aria-label={name + ' · ' + label(i)}
              aria-pressed={current === i}
            >
              {n == null ? '–' : metric === 'workouts' && highest < 100 ? number(n) : ''}
              <i style={{ height: n ? Math.max(2, (n * 70) / highest) + '%' : n === 0 ? 2 : 0 }} />
              <span>{name.slice(0, 3)}</span>
            </button>
          )
        })}
      </div>
      <div className="between rc-reading" aria-live="polite">
        <span>
          {months[current]}
          {highest > 0 && values[current] === highest ? ' · peak' : ''}
        </span>
        <b>{label(current)}</b>
      </div>
    </div>
  )
}

function Hero({ value, label }: { value: number; label: string }) {
  const text = number(value, 2)
  return (
    <h3 className="rc-hero">
      <span style={{ fontSize: Math.min(17, 145 / text.length) + 'cqi' }}>{text}</span> {label}
    </h3>
  )
}

function slides({ report: r, imported }: Story) {
  const list: { title: string; content: ReactNode; accent: string }[] = []
  const add = (title: string, content: ReactNode, accent = 'var(--blue)') =>
    list.push({ title, content, accent })
  if (
    r.workouts != null ||
    r.months?.some((m) => m.workouts != null) ||
    r.streakWeeks != null ||
    r.hours != null ||
    r.calories != null
  ) {
    add(
      'Training rhythm',
      <>
        {r.workouts != null && (
          <Hero value={r.workouts} label={r.workouts === 1 ? 'workout' : 'workouts'} />
        )}
        <Months report={r} metric="workouts" />
        <div className="rc-facts">
          {r.hours != null && (
            <div>
              Time logged
              <b>{duration(r.hours)}</b>
            </div>
          )}
          {r.streakWeeks != null && (
            <div>
              Best streak<b>{plural(r.streakWeeks, 'week')}</b>
            </div>
          )}
          {r.calories != null && (
            <div>
              Calories<b>{number(r.calories)} kcal</b>
            </div>
          )}
        </div>
      </>,
    )
  }
  if (r.volume != null || r.months?.some((m) => m.volume != null)) {
    add(
      'Lifting volume',
      <>
        {r.volume != null && <Hero value={r.volume} label={r.unit ? r.unit + ' lifted' : 'lifted'} />}
        <Months report={r} metric="volume" />
        <p className="muted">
          {imported
            ? 'Volume as reported by ' + r.source + '.'
            : 'External weight × reps across measured working sets.'}
        </p>
      </>,
      'var(--green)',
    )
  }
  const { bestRep, topExercise, topEquipment } = r
  if (bestRep || topExercise || topEquipment) {
    add(
      'Lifting highlights',
      <div className="rc-highlights">
        {bestRep && (
          <div>
            <small>{imported ? 'Best rep' : 'Heaviest load'}</small>
            <h3>{bestRep.name}</h3>
            <b>{weight(bestRep.weight, r.unit)}</b>
          </div>
        )}
        {topExercise && (
          <div>
            <small>Most logged exercise</small>
            <h3>{topExercise.name}</h3>
            {topExercise.sets != null && <b>{plural(topExercise.sets, 'set')}</b>}
          </div>
        )}
        {topEquipment && (
          <div>
            <small>Most logged equipment</small>
            <h3>{topEquipment.name}</h3>
            {topEquipment.uses != null && <b>{plural(topEquipment.uses, imported ? 'use' : 'set')}</b>}
          </div>
        )}
      </div>,
      'var(--amber)',
    )
  }
  if (r.gains?.length) {
    const title = !imported
      ? 'Same-rep gains'
      : /^fitbod$/i.test(r.source)
        ? '1-rep max changes'
        : 'Strength gains'
    add(
      title,
      <>
        <div className="rc-lines">
          {r.gains.map(({ name, from, to, percent }, i) => (
            <div className="between" key={i}>
              <span>
                <b>{name}</b>
                <small>
                  {from != null && (to == null ? 'Start · ' : '') + weight(from, r.unit)}
                  {to != null && (from == null ? 'End · ' : ' → ') + weight(to, r.unit)}
                </small>
              </span>
              {percent != null && (
                <strong>
                  {percent > 0 && '+'}
                  {number(percent)}%
                </strong>
              )}
            </div>
          ))}
        </div>
        <p className="muted">
          {imported
            ? 'Changes reported by ' + r.source + '.'
            : 'Highest weight for the same reps in your first and latest comparable workouts.'}
        </p>
      </>,
      'var(--green)',
    )
  }
  const volume = r.muscles?.filter((row) => row.volume != null || row.percent != null)
  if (volume?.length) {
    add(
      'Volume by muscle group',
      <>
        <div className="rc-lines">
          {volume.map(({ name, volume, percent }, i) => (
            <div key={i}>
              <div className="between">
                <b>{name}</b>
                <span>
                  {volume != null && weight(volume, r.unit)}{' '}
                  {percent != null && <strong>{number(percent)}%</strong>}
                </span>
              </div>
              {percent != null && (
                <div className="rc-track">
                  <i style={{ width: Math.min(percent, 100) + '%' }} />
                </div>
              )}
            </div>
          ))}
        </div>
        {!imported && (
          <p className="muted">
            Each lift contributes to one primary area. Unmatched lifts stay uncategorized.
          </p>
        )}
      </>,
      '#c4a8ff',
    )
  }
  const scores = r.muscles?.filter((m) => m.score != null || m.start != null)
  if (scores?.length) {
    add(
      'Muscle scores',
      <>
        <p className="muted">
          Scores from {r.source}. Arrows show the change from the starting score where available.
        </p>
        <div className="rc-lines">
          {scores.map(({ name, start, score }, i) => (
            <div className="between" key={i}>
              <b>{name}</b>
              <span>
                {start != null && (score == null ? 'Start · ' : '') + number(start)}
                {start != null && score != null && ' → '}
                {score != null && <strong>{number(score)}</strong>}
              </span>
            </div>
          ))}
        </div>
      </>,
    )
  }
  if (!list.length)
    add(
      'Year in review',
      <h3>
        {r.source} · {r.year}
      </h3>,
    )
  return list
}

function Viewer({ story, close, remove }: { story: Story; close: () => void; remove: () => void }) {
  const [selected, show] = useState(0)
  const [confirm, ask] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const { report, imported } = story
  const pages = useMemo(() => slides(story), [story])
  const last = pages.length - 1
  const index = Math.min(selected, last)
  const page = pages[index]
  useEffect(() => {
    if (confirm) return
    function key(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key === 'ArrowLeft') show((i) => Math.max(0, Math.min(i, last) - 1))
      if (e.key === 'ArrowRight') show((i) => Math.min(last, i + 1))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [last, confirm])
  return (
    <Modal title={report.year + ' in review'} onClose={close}>
      {confirm ? (
        <div className="stack">
          <h3>
            Delete the {report.year} report from {report.source}?
          </h3>
          <p className="muted">Your workouts and other reports will stay in Glog.</p>
          <div className="gl-buttons">
            <button className="btn" onClick={() => ask(false)}>
              Cancel
            </button>
            <button className="btn danger" onClick={remove}>
              Delete report
            </button>
          </div>
        </div>
      ) : (
        <div className="rc-story" style={{ '--accent': page.accent } as React.CSSProperties}>
          <div className="rc-rail" role="group" aria-label="Recap pages">
            {pages.map((p, i) => (
              <button
                key={p.title}
                aria-current={index === i ? 'step' : undefined}
                aria-label={'Page ' + (i + 1) + ' · ' + p.title}
                onClick={() => show(i)}
              >
                <i className={i <= index ? 'rc-on' : ''} />
              </button>
            ))}
          </div>
          <div
            className="rc-stage"
            key={index}
            onTouchStart={(e) => {
              const t = e.touches[0]
              start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null
            }}
            onTouchCancel={() => {
              start.current = null
            }}
            onTouchEnd={(e) => {
              const origin = start.current
              start.current = null
              if (!origin) return
              const t = e.changedTouches[0]
              const dx = t.clientX - origin.x
              if (Math.abs(dx) > Math.max(48, Math.abs(t.clientY - origin.y) * 1.6))
                show(Math.min(last, Math.max(0, index + (dx < 0 ? 1 : -1))))
            }}
          >
            <h3 className="rc-title" aria-live="polite">
              {page.title}
            </h3>
            {page.content}
            {!index && report.note && <p className="rc-note">{report.note}</p>}
          </div>
          <div className="rc-foot">
            <div className="rc-origin">
              <span>
                {imported ? report.source + ' · Separate from your workout totals' : 'Glog · Calendar year'}
              </span>
              {imported && (
                <button className="icon-btn" aria-label="Delete imported report" onClick={() => ask(true)}>
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <div className="between">
              <button className="btn" disabled={!index} onClick={() => show(index - 1)}>
                <ArrowLeft size={17} /> Back
              </button>
              <span className="num muted" aria-live="polite">
                {index + 1} / {pages.length}
              </span>
              <button className="btn primary" onClick={index === last ? close : () => show(index + 1)}>
                {index === last ? (
                  'Done'
                ) : (
                  <>
                    Next <ArrowRight size={17} />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  )
}

export default function Recap({ reports, sessions, unit, onDelete }: Props) {
  const choices = useMemo(
    () => [
      ...[...reports]
        .sort((a, b) => b.year - a.year)
        .map((report) => ({ report, imported: true, key: 'import-' + report.id })),
      ...localReports(sessions, unit).map((report) => ({
        report,
        imported: false,
        key: 'local-' + report.id,
      })),
    ],
    [reports, sessions, unit],
  )
  const [selected, choose] = useState('')
  const [open, view] = useState(false)
  const story = choices.find((c) => c.key === selected) ?? choices[0]
  if (!story) return null
  const { report: r, imported } = story
  const summary = [
    r.workouts != null && plural(r.workouts, 'workout'),
    r.hours != null && duration(r.hours),
    r.volume != null && weight(r.volume, r.unit),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section className="panel rc-banner">
      <button
        className="rc-open"
        onClick={() => view(true)}
        aria-label={'View ' + r.year + ' recap from ' + r.source}
      >
        <GalleryHorizontalEnd size={25} />
        <span>
          <b>
            {r.year} in review <ChevronRight size={18} />
          </b>
          <span>{summary || r.source}</span>
        </span>
      </button>
      {choices.length > 1 && (
        <select
          aria-label="Recap year and source"
          value={story.key}
          onChange={(e) => choose(e.target.value)}
        >
          {choices.map(({ key, report, imported }) => (
            <option value={key} key={key}>
              {report.year} · {report.source}
              {imported ? ' (report)' : ''}
            </option>
          ))}
        </select>
      )}
      {imported && <p>{r.source} report · Kept separate from your workout totals.</p>}
      {open && (
        <Viewer
          key={story.key}
          story={story}
          close={() => view(false)}
          remove={() => {
            onDelete(r.id)
            view(false)
            choose('')
          }}
        />
      )}
    </section>
  )
}
