import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BookmarkPlus,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
  X,
} from 'lucide-react'
import Modal from './Modal'
import ActivityLog from './ActivityLog'
import { paceText, speedText } from './activityMetrics'
import ExercisePicker from './ExercisePicker'
import { loadNames, renamedMovement } from './picker'
import {
  iso,
  uid,
  type LiftSet,
  type Load,
  type Movement,
  type Props,
  type Session,
  type Start,
  type Unit,
} from './model'
import { fmt, nfmt, template } from './training'
import {
  recordedMovements,
  activityLabel,
  detailLevel,
  elapsedSeconds,
  loggedSeconds,
  sessionSummary,
  timedCardioSeconds,
  unmeasuredSets,
} from './stats'
import './sessiondetail.css'

type DetailProps = Props & { id: string; start: Start; onClose: () => void }
type SessionProps = DetailProps & { session: Session }
const clock = (time: string) =>
  new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
const dateText = (date: string) =>
  new Date(date + 'T12:00').toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
const hasTime = (w: Session) => w.seconds != null || Boolean(w.start && (w.end || w.active))
const optional = (value: string) => (value === '' ? undefined : Number(value))
const num = (n: number) => (Number.isFinite(n) ? n : '')
const withoutEstimate = (note?: string) =>
  note?.replace(/Estimated mean bar power,[^\n]*?on one ascent\.?/g, '').trim() || undefined
function localStamp(timestamp?: string) {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}
function clearEstimate(s: LiftSet) {
  if (s.note?.includes('Estimated mean bar power')) {
    s.watts = undefined
    s.note = withoutEstimate(s.note)
  }
}

function setLabel(m: Movement, s: LiftSet) {
  return m.load === 'bodyweight'
    ? s.reps + (s.reps === 1 ? ' rep' : ' reps')
    : nfmt(s.weight) + ' ' + m.unit + ' × ' + s.reps
}
function labelWithoutWorkSets(s: Session) {
  if (timedCardioSeconds(s)) return 'Cardio'
  const level = detailLevel(s)
  if (level === 'sets') return 'Warm-ups only'
  if (s.active) return 'No sets yet'
  if (level === 'exercises') return 'Exercises only'
  return s.start || s.end || hasTime(s) ? 'Timing only' : 'Visit only'
}
function ActivitySummary({ s }: { s: Session }) {
  const activity = s.activity!
  const duration = loggedSeconds(s)
  const facts: [string, string][] = []
  function show(label: string, value?: number, unit = '') {
    if (value != null) facts.push([label, nfmt(value) + unit])
  }
  if (duration != null) {
    const fraction = String(duration).match(/\.\d+$/)?.[0] ?? ''
    facts.push(['Duration', fmt(duration) + fraction])
  }
  show(
    'Distance',
    activity.distance,
    activity.distanceUnit ? ' ' + activity.distanceUnit : ' (unit unknown)',
  )
  const pace = paceText(activity, duration)
  const speed = speedText(activity, duration)
  if (pace) facts.push(['Pace', pace])
  if (speed) facts.push(['Speed', speed])
  show('Calories', activity.calories, ' kcal')
  show('Avg heart rate', activity.avgHeartRate, ' bpm')
  show('Effort', activity.effort, '/10')
  show(
    'Elevation gain',
    activity.elevation,
    activity.elevationUnit ? ' ' + activity.elevationUnit : ' (unit unknown)',
  )
  show('Steps', activity.steps)
  show('Floors', activity.floors)
  show('Level', activity.level)
  show('Intervals', activity.intervals)
  show('Power', activity.watts, ' W')
  if (!facts.length) return null
  return (
    <div className="sd-summary sd-activity">
      {facts.map(([label, value]) => (
        <div key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
function Summary({ s, unit }: { s: Session; unit: Unit }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!s.active || s.pausedAt) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [s.active, s.pausedAt])
  const stats = sessionSummary(s, unit)
  const counted = unmeasuredSets(s)
  const seconds = loggedSeconds(s, now)
  const durationLabel = (seconds ?? 0) > (elapsedSeconds(s, now) ?? 0) ? 'Cardio time' : 'Duration'
  if (!stats.sets) {
    const count = recordedMovements(s).length
    return (
      <div className="sd-summary sd-brief">
        <b>
          {counted
            ? nfmt(counted) + (counted === 1 ? ' set' : ' sets') + ' · Count only'
            : labelWithoutWorkSets(s)}
        </b>
        {count > 0 && (
          <span>
            {count} {count === 1 ? 'exercise' : 'exercises'}
          </span>
        )}
        {seconds != null && (
          <div>
            <span>{durationLabel}</span>
            <strong>{fmt(seconds)}</strong>
          </div>
        )}
      </div>
    )
  }
  const working = s.exercises.filter((m) => m.sets.some((t) => t.type !== 'warmup'))
  const external = working.some((m) => m.load !== 'bodyweight' && m.load !== 'assisted')
  const exerciseCount = s.exercises.filter(
    (m) => m.unmeasured || m.completedSeconds || m.sets.some((t) => t.type !== 'warmup'),
  ).length
  return (
    <div className="sd-summary">
      <div>
        <span>{durationLabel}</span>
        <strong>{seconds != null ? fmt(seconds) : '—'}</strong>
      </div>
      <div>
        <span>Work sets</span>
        <strong>{nfmt(stats.sets + counted)}</strong>
      </div>
      <div>
        <span>{counted ? 'Known reps' : 'Reps'}</span>
        <strong>{stats.reps}</strong>
      </div>
      <div>
        <span>{external ? 'Volume · ' + unit : 'Exercises'}</span>
        <strong>{external ? nfmt(stats.volume) : exerciseCount}</strong>
      </div>
      {counted > 0 && (
        <p className="sd-wide muted">
          {nfmt(counted)} {counted === 1 ? 'set counts' : 'sets count'} toward work sets only. Reps and
          volume use recorded details.
        </p>
      )}
      {external && working.some((m) => m.load === 'bodyweight' || m.load === 'assisted') && (
        <p className="sd-wide muted">Volume includes only external weight lifted in work sets.</p>
      )}
    </div>
  )
}
function LiftRecord({ m }: { m: Movement }) {
  return (
    <section className="sd-record">
      <div className="between">
        <h3>{m.name}</h3>
        <span className="muted">
          {m.completedSeconds
            ? 'Cardio · ' + fmt(m.completedSeconds)
            : m.targetSeconds
              ? 'Target · ' + fmt(m.targetSeconds)
              : m.sets.length
                ? loadNames[m.load ?? 'total']
                : m.unmeasured
                  ? 'Count only'
                  : 'Sets not recorded'}
          {m.group ? ' · Group ' + m.group : ''}
        </span>
      </div>
      {m.note && <p className="sd-note">{m.note}</p>}
      {m.sets.map((s, i) => {
        const extra = [
          s.type === 'warmup' ? 'Warm-up' : '',
          s.planned ? 'Completed as planned' : '',
          s.effort == null ? '' : 'RPE ' + s.effort,
          s.rir == null ? '' : s.rir + ' reps left',
          s.seconds == null ? '' : nfmt(s.seconds) + ' s',
          s.watts == null
            ? ''
            : (s.note?.includes('Estimated mean bar power') ? '≈ ' : '') + nfmt(s.watts) + ' W',
        ].filter(Boolean)
        return (
          <div className="sd-fact" key={s.id}>
            <span className="sd-badge">{i + 1}</span>
            <strong>{setLabel(m, s)}</strong>
            {s.time && <time dateTime={s.time}>{clock(s.time)}</time>}
            {extra.length > 0 && <small>{extra.join(' · ')}</small>}
            {s.note && <p className="sd-note">{s.note}</p>}
          </div>
        )
      })}
      {!!m.unmeasured && (
        <p className="sd-counted">
          {nfmt(m.unmeasured)} {m.sets.length ? 'additional ' : ''}
          {m.unmeasured === 1 ? 'set' : 'sets'}
          <span className="muted">
            {m.load === 'bodyweight' ? 'Reps not recorded' : 'Weight and reps not recorded'}
          </span>
        </p>
      )}
    </section>
  )
}

function TimedEditor({ m, patch }: { m: Movement; patch: (f: (movement: Movement) => void) => void }) {
  const [input, setInput] = useState<string>()
  return (
    <div className="sd-count-edit">
      <label className="field">
        Minutes completed
        <input
          aria-label={m.name + ' minutes completed'}
          type="number"
          inputMode="decimal"
          min={1 / 60}
          max={1440}
          step="any"
          placeholder="Skipped"
          value={input ?? (m.completedSeconds != null ? +(m.completedSeconds / 60).toFixed(5) : '')}
          onChange={(e) => {
            const value = e.target.value
            setInput(value)
            patch((d) => {
              d.targetSeconds ??= d.completedSeconds
              d.completedSeconds = value ? Math.round(+value * 60) : undefined
            })
          }}
          onBlur={() => setInput(undefined)}
        />
      </label>
      {!!m.targetSeconds && (
        <button
          type="button"
          className="btn"
          onClick={() =>
            patch((d) => {
              d.completedSeconds = d.targetSeconds
            })
          }
        >
          Use target · {fmt(m.targetSeconds)}
        </button>
      )}
      <p className="muted">
        {m.completedSeconds ? fmt(m.completedSeconds) + ' logged' : 'Leave blank to skip this activity.'}
      </p>
    </div>
  )
}

function SetEditor({
  m,
  set: s,
  index,
  patch,
  remove,
}: {
  m: Movement
  set: LiftSet
  index: number
  patch: (f: (s: LiftSet) => void) => void
  remove: () => void
}) {
  const [open, setOpen] = useState(false)
  const label = m.name + ' set ' + (index + 1)
  return (
    <div className="sd-set-edit">
      <div className="sd-set-row">
        <span>{index + 1}</span>
        {m.load === 'bodyweight' ? (
          <span className="muted">Body</span>
        ) : (
          <input
            aria-label={label + ' weight in ' + m.unit}
            type="number"
            inputMode="decimal"
            step="any"
            required
            min="0"
            max="100000"
            value={num(s.weight)}
            onChange={(e) => {
              const w = e.currentTarget.valueAsNumber
              patch((row) => {
                if (w !== row.weight) {
                  clearEstimate(row)
                  delete row.planned
                }
                row.weight = w
              })
            }}
          />
        )}
        <input
          type="number"
          min="1"
          max="10000"
          inputMode="numeric"
          required
          aria-label={label + ' reps'}
          value={num(s.reps)}
          onChange={(e) => {
            const reps = e.currentTarget.valueAsNumber
            patch((row) => {
              if (row.reps !== reps) delete row.planned
              row.reps = reps
            })
          }}
        />
        <select
          aria-label={label + ' type'}
          value={s.type ?? 'work'}
          onChange={(e) =>
            patch((row) => {
              row.type = e.target.value as LiftSet['type']
              delete row.planned
            })
          }
        >
          <option value="work">Work</option>
          <option value="warmup">Warm-up</option>
        </select>
        <button type="button" aria-label={'Remove ' + label} className="icon-btn" onClick={remove}>
          <X size={16} />
        </button>
      </div>
      <button
        type="button"
        className="sd-extras"
        aria-label={label + ' details'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {s.time ? clock(s.time) + ' · ' : ''}Details
        {s.planned ? ' · As planned' : ''}
        {s.watts != null ? ' · ' + nfmt(s.watts) + ' W' : ''}
        <ChevronDown size={14} />
      </button>
      <div hidden={!open} className="sd-columns sd-extra-fields">
        <label className="field">
          Reps left
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            inputMode="numeric"
            value={s.rir ?? ''}
            onChange={(e) =>
              patch((row) => {
                row.rir = optional(e.target.value)
              })
            }
          />
        </label>
        <label className="field">
          RPE (0–10)
          <input
            type="number"
            min={0}
            max={10}
            step="any"
            inputMode="decimal"
            value={s.effort ?? ''}
            onChange={(e) =>
              patch((row) => {
                row.effort = optional(e.target.value)
              })
            }
          />
        </label>
        <label className="field">
          Seconds
          <input
            type="number"
            min={0}
            max={Number.MAX_SAFE_INTEGER}
            step="any"
            inputMode="decimal"
            value={s.seconds ?? ''}
            onChange={(e) =>
              patch((row) => {
                row.seconds = optional(e.target.value)
              })
            }
          />
        </label>
        <label className="field">
          Watts
          <input
            type="number"
            min={0}
            max={1e6}
            step="any"
            inputMode="decimal"
            value={s.watts ?? ''}
            onChange={(e) =>
              patch((row) => {
                row.watts = optional(e.target.value)
                row.note = withoutEstimate(row.note)
              })
            }
          />
        </label>
        <label className="field sd-wide">
          Recorded time (local)
          <input
            type="datetime-local"
            min="0001-01-01T00:00"
            max="9999-12-31T23:59:59"
            step="1"
            value={localStamp(s.time)}
            onChange={(e) => {
              const value = e.target.value
              if (!value || Number.isFinite(Date.parse(value)))
                patch((row) => {
                  row.time = value ? new Date(value).toISOString() : undefined
                })
            }}
          />
        </label>
        <label className="field sd-wide">
          Set note
          <input
            maxLength={16384}
            value={s.note ?? ''}
            onChange={(e) =>
              patch((row) => {
                row.note = e.target.value || undefined
              })
            }
          />
        </label>
      </div>
    </div>
  )
}

function Detail({ session, log, update, start, toast, onClose }: SessionProps) {
  const [draft, setDraft] = useState<Session | null>(null)
  const [remove, setRemove] = useState(false)
  const [savingRoutine, setSavingRoutine] = useState(false)
  const [routineName, setRoutineName] = useState(session.name)
  const [pickIndex, setPickIndex] = useState<number | null>(null)
  const [error, setError] = useState('')
  const top = useRef<HTMLDivElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const filled = useRef(new Set<string>())
  const current = session.active
  const s = draft || session
  const canRepeat = !s.activity && s.exercises.length > 0
  // Identify previous loads by set ID so reordering or removing exercises cannot
  // attach a correction to the wrong lift. The editor does not move sets across lifts.
  const originalBySet = useMemo(
    () => new Map(session.exercises.flatMap((m) => m.sets.map((t) => [t.id, { m, t }] as const))),
    [session],
  )
  function relabeled(m: Movement) {
    const old = originalBySet.get(m.sets[0]?.id)?.m
    if (!old) return m.load === 'bodyweight' && m.sets.some((t) => t.weight > 0)
    return old.unit !== m.unit || (old.load ?? 'total') !== (m.load ?? 'total')
  }
  const remaining = draft && new Set(draft.exercises.flatMap((m) => m.sets.map((t) => t.id)))
  const removed = remaining
    ? session.exercises.reduce((total, m) => total + m.sets.filter((t) => !remaining.has(t.id)).length, 0)
    : 0
  const fewerCounted = draft
    ? unmeasuredSets(session) -
      unmeasuredSets(draft) -
      [...filled.current].filter((id) => remaining?.has(id)).length
    : 0
  const fewerTimed = draft
    ? session.exercises.filter((m) => m.completedSeconds).length -
      draft.exercises.filter((m) => m.completedSeconds).length
    : 0
  const otherActive = log.workouts.some((w) => w.active && w.id !== session.id)
  function change(f: (copy: Session) => void) {
    if (!draft) return
    const copy = structuredClone(draft)
    f(copy)
    setError('')
    setDraft(copy)
  }
  function focusTop() {
    top.current?.closest('dialog')?.scrollTo({ top: 0 })
  }
  function edit() {
    setDraft(structuredClone(session))
    setSavingRoutine(false)
    setRemove(false)
    setError('')
    focusTop()
  }
  function cancel() {
    filled.current.clear()
    setDraft(null)
    setPickIndex(null)
    setError('')
    focusTop()
  }
  function save() {
    if (!draft) return
    if (!draft.name.trim() || draft.exercises.some((m) => !m.name.trim())) {
      setError('Give the workout and each exercise a name.')
      return
    }
    const saved = structuredClone(draft)
    saved.name = saved.name.trim()
    saved.exercises.forEach((m) => {
      m.name = m.name.trim()
      if (relabeled(m)) {
        m.sets.forEach((t) => {
          clearEstimate(t)
          delete t.planned
        })
      }
      if (m.load === 'bodyweight' && m.sets.length) {
        if (originalBySet.get(m.sets[0]?.id)?.m.load !== 'bodyweight') m.weight = 0
        for (const t of m.sets) {
          const old = originalBySet.get(t.id)
          t.weight = old?.m.load === 'bodyweight' ? old.t.weight : 0
        }
      }
      if (saved.active) {
        const last = m.sets.findLast((t) => t.type !== 'warmup')
        if (!last) return
        const previous = originalBySet.get(last.id)?.m.sets.findLast((t) => t.type !== 'warmup')
        if (previous?.id !== last.id || previous.weight !== last.weight) m.weight = last.weight
      }
    })
    if (saved.active && saved.restAt) {
      const anchor = session.exercises.flatMap((m) => m.sets).find((t) => t.time === saved.restAt)
      if (anchor)
        saved.restAt = saved.exercises.flatMap((m) => m.sets).find((t) => t.id === anchor.id)?.time
    }
    saved.updated = iso()
    if (
      !update((l) => {
        const i = l.workouts.findIndex((w) => w.id === session.id)
        if (i >= 0) l.workouts[i] = saved
      })
    ) {
      setError('Could not save this workout. Your draft is still here.')
      return
    }
    cancel()
    toast('Workout updated')
  }
  function makeRoutine() {
    if (!routineName.trim()) return
    const routine = {
      id: uid(),
      name: routineName.trim(),
      updated: iso(),
      block: s.block,
      exercises: template(s, log),
    }
    if (
      !update((l) => {
        l.routines.push(routine)
      })
    ) {
      setError('Could not save this routine.')
      return
    }
    setSavingRoutine(false)
    toast('Routine saved to Plan')
    onClose()
  }
  function erase() {
    if (
      !update((l) => {
        l.workouts = l.workouts.filter((w) => w.id !== session.id)
        l.deleted[session.id] = iso()
      })
    ) {
      setError('Could not delete this workout.')
      return
    }
    onClose()
    toast(session.activity ? 'Activity deleted' : 'Workout deleted')
  }
  function move(i: number, direction: number) {
    change((copy) => {
      const next = i + direction
      if (next < 0 || next >= copy.exercises.length) return
      const selected = copy.exercises[copy.current ?? 0]
      const [m] = copy.exercises.splice(i, 1)
      copy.exercises.splice(next, 0, m)
      if (copy.current != null || copy.active) copy.current = copy.exercises.indexOf(selected)
    })
  }
  function drop(i: number) {
    change((copy) => {
      copy.exercises.splice(i, 1)
      if (copy.current != null) {
        if (copy.current > i) copy.current--
        copy.current = Math.max(0, Math.min(copy.current, copy.exercises.length - 1))
      }
    })
  }
  function appendSet(m: Movement, fromCount = false) {
    const id = uid()
    if (fromCount) {
      if (!m.unmeasured) return
      m.unmeasured = m.unmeasured - 1 || undefined
      filled.current.add(id)
    }
    // Never assume a previous weight, rep count or time for a count-only set.
    const previous = fromCount ? undefined : (m.sets.at(-1) ?? (current ? m : undefined))
    m.sets.push({
      id,
      weight: m.load === 'bodyweight' ? 0 : (previous?.weight ?? NaN),
      reps: previous?.reps ?? (current && !fromCount ? 8 : NaN),
    })
  }
  function pick(movement: Movement) {
    if (pickIndex == null) return
    const previous = s.exercises[pickIndex]
    setPickIndex(null)
    if (previous?.sets.length || previous?.unmeasured || previous?.completedSeconds) return
    // A picker suggestion is a target for training, never a historical result.
    const chosen: Movement =
      current || movement.targetSeconds
        ? movement
        : { name: movement.name, load: movement.load, unit: movement.unit, sets: [] }
    change((w) => {
      w.exercises[pickIndex] =
        previous && !chosen.targetSeconds
          ? {
              ...chosen,
              target: previous.target ?? chosen.target,
              group: previous.group,
              note: previous.note,
            }
          : chosen
    })
    if (!previous)
      requestAnimationFrame(() =>
        addButton.current?.previousElementSibling?.scrollIntoView({ block: 'center' }),
      )
  }
  if (draft && session.activity) {
    return (
      <ActivityLog
        log={log}
        update={update}
        toast={toast}
        choice={{ name: session.name, ...session.activity }}
        existing={session}
        onClose={cancel}
      />
    )
  }
  const details = (
    <Modal
      title={draft ? 'Edit workout' : s.activity ? 'Activity details' : 'Workout details'}
      onClose={onClose}
      wide
    >
      <div className="sd-root" ref={top}>
        {!draft ? (
          <div className="stack">
            <div className="between sd-heading">
              <div>
                <div className="eyebrow">
                  {dateText(s.date)}
                  {s.activity && (s.activity.category === 'cardio' ? ' · Cardio' : ' · Sport')}
                  {current ? (s.pausedAt ? ' · Paused' : ' · Active') : ''}
                </div>
                <h2>{s.activity ? activityLabel(s) : s.name}</h2>
                {(s.block || s.source) && (
                  <p className="muted">{[s.block, s.source].filter(Boolean).join(' · ')}</p>
                )}
              </div>
              <button type="button" className="btn" onClick={edit}>
                <Pencil size={16} />
                {s.activity ? 'Edit activity' : 'Edit workout'}
              </button>
            </div>
            {s.activity ? <ActivitySummary s={s} /> : <Summary s={s} unit={log.settings.unit} />}
            {error && (
              <p role="alert" className="sd-warning">
                {error}
              </p>
            )}
            {(s.start || s.end) && (
              <div className="between muted sd-times">
                {s.start && <span>Started {clock(s.start)}</span>}
                {s.end && <span>Finished {clock(s.end)}</span>}
              </div>
            )}
            {s.note && <p className="sd-note">{s.note}</p>}
            {canRepeat && (
              <div className="row sd-actions">
                {!current && !otherActive && (
                  <button
                    className="btn primary"
                    type="button"
                    onClick={() => {
                      start(session)
                      onClose()
                    }}
                  >
                    <Repeat2 size={17} />
                    Repeat workout
                  </button>
                )}
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    setSavingRoutine(!savingRoutine)
                    setRoutineName(session.name)
                    setRemove(false)
                  }}
                >
                  <BookmarkPlus size={17} />
                  Save as routine
                </button>
                {otherActive && !current && (
                  <span className="muted">Finish the active workout to repeat this one.</span>
                )}
              </div>
            )}
            {savingRoutine && (
              <form
                className="sd-box stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  makeRoutine()
                }}
              >
                <label className="field">
                  Routine name
                  <input
                    required
                    maxLength={2048}
                    value={routineName}
                    onChange={(e) => setRoutineName(e.target.value)}
                  />
                </label>
                <p className="muted">
                  The routine keeps your exercise order and uses the first working set where available. You
                  can adjust targets in Plan.
                </p>
                <div className="row">
                  <button className="btn primary" disabled={!routineName.trim()}>
                    Save routine
                  </button>
                  <button className="btn ghost" type="button" onClick={() => setSavingRoutine(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
            {(s.active ? s.exercises : recordedMovements(s)).map((m, i) => (
              <LiftRecord key={i} m={m} />
            ))}
            {!s.activity && !s.exercises.length && (
              <p className="muted">Use Edit workout to add exercises whenever you like.</p>
            )}
            {!remove ? (
              <div>
                <button
                  type="button"
                  className="btn ghost sd-delete"
                  onClick={() => {
                    setRemove(true)
                    setSavingRoutine(false)
                  }}
                >
                  <Trash2 size={16} />
                  {s.activity ? 'Delete activity' : 'Delete workout'}
                </button>
              </div>
            ) : (
              <div className="sd-box stack" role="alert">
                <strong>
                  Delete {s.name}
                  {detailLevel(s) === 'sets' ? ' and all its sets' : ''}?
                </strong>
                <div className="row">
                  <button className="btn danger" type="button" onClick={erase}>
                    Confirm deletion
                  </button>
                  <button className="btn" type="button" onClick={() => setRemove(false)}>
                    {s.activity ? 'Keep activity' : 'Keep workout'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
            onInvalid={(e) => {
              const section = (e.target as HTMLElement).closest('.sd-extra-fields')
              if (section?.hasAttribute('hidden'))
                (section.previousElementSibling as HTMLButtonElement)?.click()
            }}
          >
            <div className="sd-columns">
              <label className="field">
                Workout name
                <input
                  required
                  maxLength={2048}
                  value={s.name}
                  onChange={(e) =>
                    change((w) => {
                      w.name = e.target.value
                    })
                  }
                />
              </label>
              <label className="field">
                Log date
                <input
                  type="date"
                  required
                  disabled={!!current}
                  min="0001-01-01"
                  max="9999-12-31"
                  value={s.date}
                  onChange={(e) =>
                    change((w) => {
                      w.date = e.target.value
                    })
                  }
                />
              </label>
              <label className="field">
                Training block
                <input
                  maxLength={2048}
                  placeholder="Optional"
                  value={s.block ?? ''}
                  onChange={(e) =>
                    change((w) => {
                      w.block = e.target.value || undefined
                    })
                  }
                />
              </label>
              {current ? (
                <label className="field">
                  Duration
                  <input disabled value="From timer" />
                </label>
              ) : (
                <label className="field">
                  Elapsed seconds
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={Number.MAX_SAFE_INTEGER}
                    step="any"
                    placeholder={hasTime(s) ? String(elapsedSeconds(s)) : 'Unknown'}
                    value={s.seconds ?? ''}
                    onChange={(e) =>
                      change((w) => {
                        w.seconds = optional(e.target.value)
                      })
                    }
                  />
                </label>
              )}
              {s.date !== session.date && (
                <p className="sd-wide muted">
                  Only the log date changes. Recorded timestamps will stay intact.
                </p>
              )}
              <label className="field sd-wide">
                Workout note
                <textarea
                  maxLength={16384}
                  value={s.note ?? ''}
                  onChange={(e) =>
                    change((w) => {
                      w.note = e.target.value || undefined
                    })
                  }
                />
              </label>
            </div>
            {s.exercises.map((m, i) => {
              const patch = (f: (m: Movement) => void) => change((w) => f(w.exercises[i]))
              const timed = !!(m.targetSeconds || m.completedSeconds)
              return (
                <section key={i} className="sd-box sd-movement stack">
                  <div className="between">
                    <span className="eyebrow">
                      Exercise {i + 1}
                      {current && (s.current ?? 0) === i ? ' · Current' : ''}
                    </span>
                    <div className="sd-moves">
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label={'Move ' + m.name + ' up'}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={18} />
                      </button>
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label={'Move ' + m.name + ' down'}
                        disabled={i === s.exercises.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={18} />
                      </button>
                      <button
                        className="icon-btn sd-delete"
                        type="button"
                        aria-label={'Remove ' + m.name}
                        disabled={!!current && s.exercises.length === 1}
                        onClick={() => drop(i)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="sd-columns">
                    <div className="field sd-wide">
                      <div className="between">
                        <label htmlFor={'sd-name-' + i}>Exercise</label>
                        {!m.sets.length && !m.unmeasured && !m.completedSeconds && (
                          <button
                            type="button"
                            className="gl-link sd-swap"
                            aria-label={'Swap exercise ' + (i + 1)}
                            onClick={() => setPickIndex(i)}
                          >
                            <ArrowLeftRight size={15} /> Swap
                          </button>
                        )}
                      </div>
                      <input
                        id={'sd-name-' + i}
                        required
                        maxLength={2048}
                        value={m.name}
                        onChange={(e) =>
                          patch((d) => {
                            if (timed) d.name = e.target.value
                            else Object.assign(d, renamedMovement(d, e.target.value))
                          })
                        }
                      />
                    </div>
                    {!timed && (
                      <>
                        <label className="field">
                          Load type
                          <select
                            value={m.load ?? 'total'}
                            onChange={(e) =>
                              patch((d) => {
                                d.load = e.target.value as Load
                                if (!d.sets.length)
                                  d.weight = current && d.load === 'bodyweight' ? 0 : undefined
                              })
                            }
                          >
                            {Object.entries(loadNames).map(([v, label]) => (
                              <option key={v} value={v}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field">
                          Unit label
                          <select
                            value={m.unit}
                            disabled={m.load === 'bodyweight'}
                            onChange={(e) =>
                              patch((d) => {
                                d.unit = e.target.value as Unit
                                if (!d.sets.length) {
                                  d.weight = undefined
                                  if (current) d.step = d.unit === 'lb' ? 5 : 2.5
                                }
                              })
                            }
                          >
                            <option>lb</option>
                            <option>kg</option>
                          </select>
                        </label>
                        {relabeled(m) && (
                          <label
                            className="sd-wide sd-correction"
                            key={[m.sets[0].id, m.load, m.unit].join('/')}
                          >
                            <input type="checkbox" required />
                            <span>
                              {m.load === 'bodyweight'
                                ? 'Clear recorded weights for this bodyweight exercise.'
                                : 'Keep the entered numbers and apply these labels without converting weights.'}
                              {m.sets.some((t) => t.note?.includes('Estimated mean bar power')) &&
                                ' Estimated power will be cleared.'}
                            </span>
                          </label>
                        )}
                      </>
                    )}
                  </div>
                  {timed ? (
                    <TimedEditor m={m} patch={patch} />
                  ) : (
                    <>
                      <div>
                        {m.sets.length > 0 && (
                          <div className="sd-set-row sd-labels">
                            <span>#</span>
                            <span>{m.load === 'bodyweight' ? 'Load' : m.unit}</span>
                            <span>Reps</span>
                            <span>Type</span>
                          </div>
                        )}
                        {m.sets.map((t, j) => (
                          <SetEditor
                            m={m}
                            set={t}
                            key={t.id}
                            index={j}
                            patch={(f) => patch((d) => f(d.sets[j]))}
                            remove={() =>
                              patch((d) => {
                                if (filled.current.delete(t.id)) d.unmeasured = (d.unmeasured ?? 0) + 1
                                d.sets.splice(j, 1)
                              })
                            }
                          />
                        ))}
                        <button type="button" className="btn" onClick={() => patch((d) => appendSet(d))}>
                          <Plus size={16} />
                          {m.unmeasured ? 'Add another set' : 'Add set'}
                        </button>
                      </div>
                      <div className="sd-count-edit">
                        <label className="field">
                          Sets without details
                          <input
                            aria-label={m.name + ' sets without details'}
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max={Number.MAX_SAFE_INTEGER}
                            placeholder="Optional"
                            value={m.unmeasured ?? ''}
                            onChange={(e) =>
                              patch((d) => {
                                d.unmeasured = e.target.valueAsNumber || undefined
                              })
                            }
                          />
                        </label>
                        {Number.isSafeInteger(m.unmeasured) && (m.unmeasured ?? 0) > 0 && (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => patch((d) => appendSet(d, true))}
                          >
                            <Pencil size={15} /> Fill in one set
                          </button>
                        )}
                        <p className="muted">Count only sets without a row above.</p>
                      </div>
                    </>
                  )}
                </section>
              )
            })}
            <button
              ref={addButton}
              className="btn"
              type="button"
              onClick={() => setPickIndex(s.exercises.length)}
            >
              <Plus size={16} />
              Add exercise
            </button>
            <footer className="sd-commit">
              {error && <p role="alert">{error}</p>}
              {removed > 0 && (
                <p className="sd-warning">
                  {removed} {removed === 1 ? 'set' : 'sets'} will be removed on save.
                </p>
              )}
              {fewerCounted > 0 && (
                <p className="sd-warning">
                  {nfmt(fewerCounted)} fewer {fewerCounted === 1 ? 'set' : 'sets'} without details.
                </p>
              )}
              {fewerTimed > 0 && (
                <p className="sd-warning">
                  {fewerTimed} timed {fewerTimed === 1 ? 'activity' : 'activities'} will be removed on save.
                </p>
              )}
              <div className="between">
                <button className="btn ghost" type="button" onClick={cancel}>
                  Cancel
                </button>
                <button className="btn primary" type="submit">
                  <Check size={18} />
                  Save changes
                </button>
              </div>
            </footer>
          </form>
        )}
      </div>
    </Modal>
  )
  return (
    <>
      {details}
      {pickIndex != null && (
        <ExercisePicker
          title={pickIndex === s.exercises.length ? 'Add exercise' : 'Swap exercise'}
          log={log}
          onPick={pick}
          onTimed={pick}
          onClose={() => setPickIndex(null)}
        />
      )}
    </>
  )
}

export default function SessionDetail(props: DetailProps) {
  const session = props.log.workouts.find((w) => w.id === props.id)
  if (!session) return null
  return <Detail key={props.id} {...props} session={session} />
}
