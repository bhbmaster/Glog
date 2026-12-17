import { useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, CopyCheck } from 'lucide-react'
import { stringify as yaml } from 'yaml'
import type { Session } from './model'
import type { Overlap, OverlapAction } from './overlap'
import {
  activityLabel,
  activitySummary,
  loggedSeconds,
  reportedExercises,
  sessionSummary,
  unmeasuredSets,
} from './stats'
import './overlapreview.css'

type Props = {
  overlaps: Overlap[]
  choices: Map<string, OverlapAction>
  onChange: (next: Map<string, OverlapAction>) => void
}

const pageSize = 3
const actions: OverlapAction[] = ['keep', 'merge', 'replace', 'both']
const titles = {
  keep: 'Keep existing',
  merge: 'Merge details',
  replace: 'Replace existing',
  both: 'Keep both',
}
const guidance = {
  keep: 'Skip this incoming workout.',
  merge: 'Fill gaps and keep existing values when they disagree. Matching sets count once.',
  replace: 'This replaces the whole workout. Any details missing from the import will be lost.',
  both: 'Both workouts will count. Choose this for separate sessions.',
}
function allowed(row: Overlap, action: OverlapAction) {
  switch (action) {
    case 'keep':
      return true
    case 'merge':
      return row.canMerge
    case 'replace':
      return row.canReplace
    case 'both':
      return row.canKeepBoth
  }
}

function summary(s: Session) {
  if (s.activity) return activitySummary(s)
  const names = reportedExercises(s).map((m) => m.name)
  const unit = s.exercises.find((m) => m.sets.length)?.unit ?? 'lb'
  const measured = sessionSummary(s, unit)
  const warmups = s.exercises.reduce((n, m) => n + m.sets.length, 0) - measured.sets
  const counted = unmeasuredSets(s)
  const seconds = loggedSeconds(s)
  return [
    names.length
      ? names.slice(0, 2).join(', ') + (names.length > 2 ? ' +' + (names.length - 2) : '')
      : !s.active && 'Visit only',
    measured.sets > 0 && measured.sets + (measured.sets === 1 ? ' set' : ' sets'),
    counted > 0 && counted + ' count only',
    warmups > 0 && warmups + (warmups === 1 ? ' warm-up' : ' warm-ups'),
    measured.reps > 0 && measured.reps + (measured.reps === 1 ? ' rep' : ' reps'),
    measured.volume > 0 &&
      measured.volume.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' ' + unit + ' lifted',
    seconds != null && (seconds < 60 ? seconds + ' s' : Math.round(seconds / 6) / 10 + ' min'),
  ]
    .filter(Boolean)
    .join(' · ')
}

function Match({
  row,
  action,
  choose,
}: {
  row: Overlap
  action: OverlapAction
  choose: (value: OverlapAction) => void
}) {
  const [expanded, expand] = useState(false)
  const { local, incoming, merged } = row
  const versions: [string, Session][] = [
    ['Existing', local],
    ['Incoming', incoming],
  ]
  if (action === 'merge' && merged) versions.push(['Merged', merged])
  return (
    <article className="or-match">
      <div className="or-reason">
        <strong>{incoming.date}</strong>
        <span>{row.reason}</span>
      </div>
      <dl>
        {versions.map(([label, s]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <b>
                {s.date !== incoming.date && s.date + ' · '}
                {activityLabel(s)}
              </b>
              <span>
                {[
                  s.active && 'In progress',
                  s.start &&
                    new Date(s.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
                  summary(s),
                  s.note && 'Has note',
                  s.source,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <details onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>
          Compare all fields <ChevronDown size={15} />
        </summary>
        {expanded &&
          versions.map(([label, s]) => (
            <div key={label}>
              <b>{label}</b>
              <pre tabIndex={0}>{yaml(s)}</pre>
            </div>
          ))}
      </details>
      <select
        aria-label={'Action for ' + incoming.name + ' on ' + incoming.date}
        value={action}
        onChange={(e) => choose(e.target.value as OverlapAction)}
      >
        {actions.map((a) => (
          <option key={a} value={a} disabled={!allowed(row, a)}>
            {titles[a]}
          </option>
        ))}
      </select>
      <p className={action === 'replace' ? 'or-warn' : 'muted'}>
        {guidance[action]}
        {row.canReplace && !row.canMerge && ' No compatible details to merge.'}
      </p>
    </article>
  )
}

export default function OverlapReview({ overlaps, choices, onChange }: Props) {
  const [page, setPage] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const n = overlaps.length
  if (!n) return null
  const start = Math.min(page, Math.ceil(n / pageSize) - 1) * pageSize
  const change = (rows: Overlap[], action: OverlapAction) => {
    const next = new Map(choices)
    for (const row of rows) {
      if (allowed(row, action)) next.set(row.incoming.id, action)
    }
    onChange(next)
  }
  const turn = (offset: number) => {
    setPage(start / pageSize + offset)
    list.current?.scrollIntoView({ block: 'start' })
  }
  const counts = { keep: 0, merge: 0, replace: 0, both: 0 }
  for (const row of overlaps) counts[choices.get(row.incoming.id) ?? 'keep']++
  return (
    <section className="or-review">
      <h3>
        <CopyCheck size={18} />
        {n} possible {n === 1 ? 'match' : 'matches'}
      </h3>
      {n > 1 && (
        <>
          <label className="field">
            Apply to eligible matches{n > pageSize && ' across all pages'}
            <select value="" onChange={(e) => change(overlaps, e.target.value as OverlapAction)}>
              <option value="" disabled>
                Choose a bulk action
              </option>
              {actions.map((a) => {
                const eligible = overlaps.filter((row) => allowed(row, a)).length
                return (
                  <option key={a} value={a} disabled={!eligible}>
                    {titles[a]} ({eligible})
                  </option>
                )
              })}
            </select>
          </label>
          <p className="muted" aria-live="polite">
            {actions
              .filter((a) => counts[a])
              .map((a) => titles[a] + ' × ' + counts[a])
              .join(' · ')}
          </p>
        </>
      )}
      <div ref={list} className="or-list">
        {overlaps.slice(start, start + pageSize).map((row) => (
          <Match
            key={row.incoming.id}
            row={row}
            action={choices.get(row.incoming.id) ?? 'keep'}
            choose={(a) => change([row], a)}
          />
        ))}
        {n > pageSize && (
          <div className="between gd-pages">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous matches"
              disabled={!start}
              onClick={() => turn(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span aria-live="polite">
              {start + 1}–{Math.min(start + pageSize, n)} of {n}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next matches"
              disabled={start + pageSize >= n}
              onClick={() => turn(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      {counts.replace > 0 && n > 1 && (
        <p className="or-warn">
          {counts.replace} existing {counts.replace === 1 ? 'workout' : 'workouts'} will be replaced in
          full.
        </p>
      )}
    </section>
  )
}
