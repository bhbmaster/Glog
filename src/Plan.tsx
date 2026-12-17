import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronRight,
  Clock3,
  Dumbbell,
  ListPlus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { Log, Load, Movement, Props, Routine, Session, Start, Unit } from './model'
import { convert, iso, uid, newestSession } from './model'
import { buildPlan, equipmentTypes, estimate, goals, progress, shortVersion } from './planner'
import type { PlanPrefs } from './planner'
import { loadNames, renamedMovement } from './picker'
import ExercisePicker from './ExercisePicker'
import Modal from './Modal'
import './plan.css'

const quantity = (r: Routine) => r.exercises.reduce((sum, e) => sum + (e.target || 3), 0)
const size = (r: Routine, log: Log) => quantity(r) + ' sets · ~' + estimate(log, r) + ' min'
function weightText(m: Movement) {
  if (m.load === 'bodyweight') return 'Bodyweight'
  if (m.weight === undefined) return 'Pick weight'
  const suffix = { total: '', each: ' each', added: ' added', assisted: ' assist' }[m.load ?? 'total']
  return m.weight + ' ' + m.unit + suffix
}
function fromWorkout(w: Session): Routine {
  return {
    id: uid(),
    name: w.name,
    block: w.block,
    exercises: w.exercises.map((m) => {
      const work = m.sets.filter((s) => s.type !== 'warmup')
      const last = work.at(-1)
      return {
        ...m,
        unmeasured: undefined,
        target: Math.min(10_000, work.length + (m.unmeasured ?? 0)) || m.target || 3,
        reps: last?.reps || m.reps || 8,
        weight: last?.weight ?? m.weight,
        sets: [],
      }
    }),
  }
}
function newBlock(log: Log) {
  const n = new Set(log.routines.map((r) => r.block))
  let i = 1
  while (n.has('Block ' + i)) i++
  return 'Block ' + i
}
function defaultPrefs(log: Log): PlanPrefs {
  const { goal, days, minutes, equipment } = log.settings
  return {
    goal: goal && goals.includes(goal) ? goal : 'Strength',
    days: Math.min(days || 3, 6),
    minutes: Math.max(20, Math.min(90, 5 * Math.round((minutes || 45) / 5))),
    equipment: equipment && equipmentTypes.includes(equipment) ? equipment : 'Full gym',
    block: newBlock(log),
    exclude: log.settings.exclude ?? [],
    skipSquats: !!log.settings.skipSquats,
  }
}

function ExerciseList({
  routine,
  reasons,
  omit,
}: {
  routine: Routine
  reasons?: string[]
  omit?: (name: string) => void
}) {
  return (
    <ol className="pl-lifts">
      {routine.exercises.map((m, i) => (
        <li key={i}>
          <span className={'pl-index' + (m.group ? ' grouped' : '')}>
            {m.group || String(i + 1).padStart(2, '0')}
          </span>
          <div className="pl-desc">
            <b>{m.name}</b>
            <div className="muted">{weightText(m)}</div>
          </div>
          <span className="pl-prescription">
            {m.target || 3} × {m.reps || 8}
          </span>
          {omit && (
            <button
              className="icon-btn"
              type="button"
              aria-label={'Exclude ' + m.name + ' from this block'}
              title="Exclude from this block"
              onClick={() => omit(m.name)}
            >
              <X size={16} />
            </button>
          )}
          {reasons?.[i] && <small>{reasons[i]}</small>}
        </li>
      ))}
    </ol>
  )
}

function Generator({ log, update, toast, done }: { done: (id: string) => void } & Props) {
  const [prefs, setPrefs] = useState(() => defaultPrefs(log))
  const [index, setIndex] = useState(0)
  const routines = useMemo(() => buildPlan(log, prefs), [log, prefs])
  const pick = Math.min(index, routines.length - 1)
  const r = routines[pick]
  const hasEmpty = routines.some((x) => !x.exercises.length)
  const collision = log.routines.some((x) => x.block?.toLowerCase() === prefs.block.trim().toLowerCase())
  const history = log.workouts.some(
    (w) => !w.active && w.exercises.some((e) => e.sets.some((s) => s.type !== 'warmup')),
  )
  function save() {
    if (hasEmpty || !prefs.block.trim() || collision) return
    if (
      !update((next) => {
        next.routines.unshift(...routines.map((x) => ({ ...x, updated: iso() })))
        const { goal, equipment, days, minutes, skipSquats } = prefs
        Object.assign(next.settings, {
          goal,
          equipment,
          days,
          minutes,
          skipSquats: skipSquats || undefined,
        })
      })
    )
      return
    done(routines[0].id)
    toast(
      'Saved ' +
        prefs.block.trim() +
        ' · ' +
        routines.length +
        (routines.length === 1 ? ' routine' : ' routines'),
    )
  }
  return (
    <div className="pl-columns">
      <section className="panel pl-inputs">
        <div>
          <div className="eyebrow">Four-week block</div>
          <h2>Build your week</h2>
        </div>
        <label className="field">
          Training goal
          <select value={prefs.goal} onChange={(e) => setPrefs({ ...prefs, goal: e.target.value })}>
            <option value="Strength">Get stronger</option>
            <option value="Muscle">Build muscle</option>
            <option value="Consistency">Build a habit</option>
          </select>
        </label>
        <label className="field">
          Equipment
          <select
            value={prefs.equipment}
            onChange={(e) => setPrefs({ ...prefs, equipment: e.target.value })}
          >
            {equipmentTypes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="pl-skip">
          <input
            type="checkbox"
            checked={prefs.skipSquats}
            onChange={(e) => setPrefs({ ...prefs, skipSquats: e.target.checked })}
          />
          <span>
            Skip squats
            {prefs.skipSquats && <small className="pl-caption">Remembered when you save this block.</small>}
          </span>
        </label>
        <div>
          <div className="between">
            <span>Days per week</span>
            <span className="pl-caption">{prefs.days * 4} sessions in 4 weeks</span>
          </div>
          <div className="pl-choices" role="group" aria-label="Days per week">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={prefs.days === n}
                onClick={() => {
                  setPrefs({ ...prefs, days: n })
                  setIndex(0)
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span className="between">
            <span>Time per session</span>
            <strong className="pl-accent">{prefs.minutes} min</strong>
          </span>
          <input
            type="range"
            min="20"
            max="90"
            step="5"
            value={prefs.minutes}
            onChange={(e) => setPrefs({ ...prefs, minutes: e.target.valueAsNumber })}
          />
        </label>
        <label className="field">
          Block name
          <input
            maxLength={80}
            value={prefs.block}
            onChange={(e) => setPrefs({ ...prefs, block: e.target.value })}
            placeholder="e.g. Winter strength"
          />
          {collision && <small className="pl-error">Choose a new name to keep the blocks separate.</small>}
        </label>
        <div className="pl-caption">
          Repeat these routines in order for four weeks. A missed day leaves the next workout in place.
        </div>
      </section>
      <section className="panel pl-preview">
        <div className="between">
          <div>
            <div className="eyebrow">Weekly preview</div>
            <h2>{r.name}</h2>
          </div>
          <span className="chip">
            <Clock3 size={14} />
            {size(r, log)}
          </span>
        </div>
        {routines.length > 1 && (
          <div className="pl-choices" role="group" aria-label="Preview training day">
            {routines.map((x, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={pick === i}
                aria-label={x.name}
                onClick={() => setIndex(i)}
              >
                {String.fromCharCode(65 + i)}
              </button>
            ))}
          </div>
        )}
        <p className="pl-caption">
          {history
            ? 'Targets use your recent working sets.'
            : 'Pick a comfortable starting weight during your first session.'}{' '}
          Remove an exercise here to exclude it across the block.
        </p>
        <ExerciseList
          routine={r}
          omit={(name) => setPrefs({ ...prefs, exclude: [...prefs.exclude, name] })}
        />
        {!!prefs.exclude.length && (
          <div className="row pl-excluded">
            {prefs.exclude.map((name) => (
              <button
                type="button"
                key={name}
                className="btn"
                aria-label={'Restore ' + name}
                onClick={() => setPrefs({ ...prefs, exclude: prefs.exclude.filter((n) => n !== name) })}
              >
                <RotateCcw size={14} /> {name}
              </button>
            ))}
          </div>
        )}
        {hasEmpty && (
          <p className="pl-error">A day has no exercises. Restore a movement or change the schedule.</p>
        )}
        {routines.some((x) => estimate(log, x) > prefs.minutes) && (
          <p className="pl-error">
            A main lift may run past this time limit. Allow more time or edit its set count after saving.
          </p>
        )}
        <button
          type="button"
          className="btn primary"
          disabled={!prefs.block.trim() || hasEmpty || collision}
          onClick={save}
        >
          <Check size={17} /> Save block
        </button>
      </section>
    </div>
  )
}

function Editor({
  initial,
  log,
  save,
  close,
  remove,
}: {
  initial: Routine
  log: Log
  save: (r: Routine) => boolean
  close: () => void
  remove: () => boolean
}) {
  const [r, setR] = useState(initial)
  const [confirm, setConfirm] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pickIndex, setPickIndex] = useState<number | null>(null)
  const editing = log.routines.some((x) => x.id === r.id)
  function patch(i: number, change: Partial<Movement>) {
    setR({ ...r, exercises: r.exercises.map((x, j) => (i === j ? { ...x, ...change } : x)) })
  }
  function move(i: number, delta: number) {
    const a = [...r.exercises]
    const [item] = a.splice(i, 1)
    a.splice(i + delta, 0, item)
    setR({ ...r, exercises: a })
  }
  const invalid = !r.name.trim() || !r.exercises.length || r.exercises.some((m) => !m.name.trim())
  function submit(e: FormEvent) {
    e.preventDefault()
    if (invalid || confirm) return
    if (
      !save({
        ...r,
        name: r.name.trim(),
        block: r.block?.trim() || undefined,
        note: r.note?.trim() || undefined,
        exercises: r.exercises.map((m) => ({
          ...m,
          name: m.name.trim(),
          group: m.group?.trim() || undefined,
          sets: [],
        })),
      })
    )
      setFailed(true)
  }
  const editor = (
    <Modal title={editing ? 'Edit routine' : 'New routine'} onClose={close} wide>
      <form className="pl-editor stack" onSubmit={submit}>
        <div className="pl-pair">
          <label className="field">
            Routine name
            <input
              required
              maxLength={120}
              value={r.name}
              onChange={(e) => setR({ ...r, name: e.target.value })}
              placeholder="e.g. Upper A"
            />
          </label>
          <label className="field">
            Block (optional)
            <input
              list="pl-blocks"
              maxLength={80}
              value={r.block ?? ''}
              onChange={(e) => setR({ ...r, block: e.target.value })}
              placeholder="e.g. Strength"
            />
          </label>
        </div>
        <datalist id="pl-blocks">
          {[...new Set(log.routines.map((x) => x.block).filter(Boolean))].map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <p className="pl-caption">
          Use the same group letter for exercises in a superset. Leave weight blank to choose it during
          training.
        </p>
        {r.exercises.map((m, i) => (
          <section className="pl-movement" key={i}>
            <div className="between">
              <span className="eyebrow">Exercise {i + 1}</span>
              <div className="pl-tools">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Move exercise ' + (i + 1) + ' up'}
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Move exercise ' + (i + 1) + ' down'}
                  disabled={i === r.exercises.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={'Remove exercise ' + (i + 1)}
                  onClick={() => setR({ ...r, exercises: r.exercises.filter((_, j) => i !== j) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <div className="pl-rename">
              <input
                aria-label={'Exercise ' + (i + 1) + ' name'}
                value={m.name}
                required
                maxLength={150}
                placeholder="Exercise name"
                onChange={(e) => {
                  patch(i, renamedMovement(m, e.target.value))
                }}
              />
              <button
                className="gl-link"
                type="button"
                aria-label={'Swap exercise ' + (i + 1)}
                onClick={() => setPickIndex(i)}
              >
                <ArrowLeftRight size={15} /> Swap
              </button>
            </div>
            <div className={'pl-targets' + (m.load === 'bodyweight' ? ' pl-reps' : '')}>
              <label className="field">
                Sets
                <input
                  type="number"
                  required
                  min="1"
                  max="10000"
                  inputMode="numeric"
                  value={m.target ?? ''}
                  placeholder="3"
                  onChange={(e) =>
                    patch(i, { target: e.target.value ? e.target.valueAsNumber : undefined })
                  }
                />
              </label>
              <label className="field">
                Reps
                <input
                  type="number"
                  required
                  min="1"
                  max="10000"
                  inputMode="numeric"
                  value={m.reps ?? ''}
                  placeholder="8"
                  onChange={(e) => patch(i, { reps: e.target.value ? e.target.valueAsNumber : undefined })}
                />
              </label>
              {m.load !== 'bodyweight' && (
                <>
                  <label className="field">
                    {m.load && m.load !== 'total' ? loadNames[m.load] : 'Weight'}
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100000"
                      step="any"
                      value={m.weight ?? ''}
                      placeholder="—"
                      onChange={(e) =>
                        patch(i, { weight: e.target.value ? e.target.valueAsNumber : undefined })
                      }
                    />
                  </label>
                  <label className="field">
                    Unit
                    <select
                      value={m.unit}
                      onChange={(e) => {
                        const unit = e.target.value as Unit
                        patch(i, {
                          unit,
                          step: unit === 'lb' ? 5 : 2.5,
                          weight:
                            m.weight === undefined
                              ? undefined
                              : Math.round(convert(m.weight, m.unit, unit) * 100) / 100,
                        })
                      }}
                    >
                      <option>lb</option>
                      <option>kg</option>
                    </select>
                  </label>
                </>
              )}
            </div>
            <div className={'pl-modifiers' + (m.load === 'bodyweight' ? ' pl-reps' : '')}>
              <label className="field">
                Load
                <select
                  value={m.load ?? 'total'}
                  onChange={(e) =>
                    patch(i, { load: e.target.value as Load, weight: undefined, step: undefined })
                  }
                >
                  {Object.entries(loadNames).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {m.load !== 'bodyweight' && (
                <label className="field">
                  Step
                  <input
                    type="number"
                    min="0.001"
                    max="100000"
                    step="any"
                    inputMode="decimal"
                    value={m.step ?? ''}
                    placeholder="Auto"
                    onChange={(e) =>
                      patch(i, { step: e.target.value ? e.target.valueAsNumber : undefined })
                    }
                  />
                </label>
              )}
              <label className="field">
                Group
                <input
                  value={m.group || ''}
                  maxLength={16}
                  placeholder="—"
                  onChange={(e) => patch(i, { group: e.target.value.toUpperCase() })}
                />
              </label>
            </div>
          </section>
        ))}
        <button type="button" className="btn" onClick={() => setPickIndex(r.exercises.length)}>
          <Plus size={17} /> Add exercise
        </button>
        <label className="field">
          Notes (optional)
          <textarea
            maxLength={16384}
            value={r.note ?? ''}
            onChange={(e) => setR({ ...r, note: e.target.value })}
          />
        </label>
        {failed && (
          <p role="alert" className="pl-error">
            Could not save this change. Your draft is still here.
          </p>
        )}
        {confirm ? (
          <div className="between">
            <p>Delete this routine? Logged workouts will stay.</p>
            <div className="row">
              <button type="button" className="btn" onClick={() => setConfirm(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  if (!remove()) setFailed(true)
                }}
              >
                Delete routine
              </button>
            </div>
          </div>
        ) : (
          <div className="between">
            {editing ? (
              <button type="button" className="btn ghost danger" onClick={() => setConfirm(true)}>
                <Trash2 size={16} /> Delete
              </button>
            ) : (
              <span className="pl-caption">~{estimate(log, r)} min</span>
            )}
            <button type="submit" className="btn primary" disabled={invalid}>
              <Check size={16} /> Save routine
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
  return (
    <>
      {editor}
      {pickIndex !== null && (
        <ExercisePicker
          title={pickIndex === r.exercises.length ? 'Add exercise' : 'Swap exercise'}
          log={log}
          onClose={() => setPickIndex(null)}
          onPick={(movement) => {
            const exercises = [...r.exercises]
            const previous = exercises[pickIndex]
            exercises[pickIndex] = previous
              ? { ...movement, target: previous.target ?? movement.target, group: previous.group }
              : movement
            setR({ ...r, exercises })
            setPickIndex(null)
          }}
        />
      )}
    </>
  )
}

function RoutineView({ log, r, start, edit }: { log: Log; r: Routine; start: Start; edit: () => void }) {
  const [adapt, setAdapt] = useState(false)
  const [brief, setBrief] = useState(false)
  const [time, setTime] = useState(25)
  const adjusted = useMemo(() => r.exercises.map((m) => progress(log, m)), [log, r])
  const base = adapt ? { ...r, exercises: adjusted.map((x) => x.next) } : r
  const view = brief ? shortVersion(log, base, time) : base
  const removed = base.exercises.length - view.exercises.length
  const past = log.workouts
    .filter((w) => !w.active && w.name === r.name && w.block === r.block)
    .reverse()
    .sort(newestSession)[0]
  return (
    <section className="panel pl-preview">
      <div className="between">
        <div>
          <div className="eyebrow">{r.block || 'Saved routine'}</div>
          <h2>{r.name}</h2>
        </div>
        <button type="button" className="btn ghost" onClick={edit}>
          <Pencil size={16} /> Edit
        </button>
      </div>
      <div className="row pl-caption">
        <Clock3 size={15} />
        {size(view, log)}
        {past && ' · Last trained ' + past.date}
      </div>
      {r.note && <p className="pl-caption">{r.note}</p>}
      <div className="pl-options">
        <button type="button" className="btn" onClick={() => setAdapt(!adapt)} aria-pressed={adapt}>
          <Sparkles size={16} /> {adapt ? 'Using suggestions' : 'Suggest targets'}
        </button>
        {r.exercises.length > 1 && (
          <button type="button" className="btn" onClick={() => setBrief(!brief)} aria-pressed={brief}>
            <Scissors size={16} /> {brief ? 'Short version' : 'Shorten'}
          </button>
        )}
      </div>
      {brief && (
        <label className="field">
          <span className="between">
            Time today <strong className="pl-accent">{time} min</strong>
          </span>
          <input
            type="range"
            min="10"
            max="90"
            step="5"
            value={time}
            onChange={(e) => setTime(e.target.valueAsNumber)}
          />
          <small className="pl-caption">
            {estimate(log, view) > time
              ? 'Even the first lift may need more time.'
              : removed
                ? 'Leaving out ' + removed + (removed === 1 ? ' movement' : ' movements') + ' for today.'
                : 'The full routine fits.'}
          </small>
        </label>
      )}
      <ExerciseList routine={view} reasons={adapt ? adjusted.map((x) => x.reason) : undefined} />
      {(adapt || brief) && (
        <div className="pl-caption">
          Changes apply to this workout only. Your saved routine stays the same.
        </div>
      )}
      <div className="pl-start">
        <button
          className="btn primary"
          disabled={!view.exercises.length}
          type="button"
          onClick={() => start(view)}
        >
          <Play size={17} fill="currentColor" /> Start workout
        </button>
        {past && (
          <button type="button" className="btn ghost" onClick={() => start(past)}>
            <RotateCcw size={16} /> Repeat last
          </button>
        )}
      </div>
    </section>
  )
}

// Preserve the original week boundaries even when the calendar has gaps.
function BlockOverview({ sessions, count }: { sessions: Session[]; count: number }) {
  const week = 7 * 86400000
  const first = Date.parse(sessions.at(-1)?.date ?? '')
  const buckets = new Map<number, number>()
  for (const w of sessions) {
    const ix = Math.floor((Date.parse(w.date) - first) / week)
    buckets.set(ix, (buckets.get(ix) || 0) + 1)
  }
  const start = Math.max(0, Math.floor((Date.parse(sessions[0]?.date ?? '') - first || 0) / week) - 3)
  return (
    <div className="pl-overview">
      <div className="between pl-caption">
        <span>
          {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} logged
        </span>
        <span>{sessions.length ? 'From ' + sessions.at(-1)?.date : 'Four-week view'}</span>
      </div>
      <div className="pl-weeks" aria-label="Sessions by training week">
        {[start, start + 1, start + 2, start + 3].map((i) => {
          const total = buckets.get(i)
          return (
            <div key={i} aria-label={'Week ' + (i + 1) + ' · ' + (total ?? 'No') + ' logged'}>
              <span>W{i + 1}</span>
              <b>{total ?? '—'}</b>
              <div>
                <i style={{ width: Math.min(100, (100 * (total || 0)) / count) + '%' }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function Plan(props: Props & { start: Start }) {
  const { log, update, toast, start } = props
  const { routines } = log
  const [modal, setModal] = useState<Routine | null>(null)
  const [building, setBuilding] = useState(false)
  const [selected, setSelected] = useState('')
  const gen = building || routines.length === 0
  const blocks = [...new Set(routines.map((r) => r.block || ''))]
  const activeRoutine = routines.find((r) => r.id === selected)
  const block = activeRoutine ? activeRoutine.block || '' : blocks[0]
  const group = routines.filter((r) => (r.block || '') === block)
  const history = log.workouts
    .filter(
      (w) => !w.active && w.exercises.some((m) => m.unmeasured || m.sets.some((t) => t.type !== 'warmup')),
    )
    .reverse()
    .sort(newestSession)
  const done = history.filter((w) => (w.block || '') === block && group.some((r) => r.name === w.name))
  const next = group[(group.findIndex((x) => x.name === done[0]?.name) + 1) % Math.max(1, group.length)]
  const chosen = group.find((r) => r.id === selected) || next
  function show(id: string) {
    setModal(null)
    setSelected(id)
    setBuilding(false)
  }
  function save(r: Routine) {
    if (
      !update((draft) => {
        const index = draft.routines.findIndex((x) => x.id === r.id)
        const record = { ...r, updated: iso() }
        if (index < 0) draft.routines.unshift(record)
        else draft.routines[index] = record
      })
    )
      return false
    show(r.id)
    toast('Routine saved')
    return true
  }
  function remove() {
    if (!modal) return false
    if (
      !update((draft) => {
        draft.routines = draft.routines.filter((r) => r.id !== modal.id)
        draft.deleted[modal.id] = iso()
      })
    )
      return false
    show('')
    toast('Routine deleted')
    return true
  }
  function edit(r: Routine) {
    setModal({
      ...r,
      exercises: r.exercises.map((m) => ({ ...m, target: m.target ?? 3, reps: m.reps ?? 8 })),
    })
  }
  return (
    <main className="pl-root stack">
      <div className="page-title">
        <h1>Training plan</h1>
        <div className="row">
          {!!routines.length && (
            <button type="button" className="btn" onClick={() => setBuilding(!building)}>
              {building ? (
                <>
                  <Dumbbell size={17} /> My routines
                </>
              ) : (
                <>
                  <Sparkles size={17} /> Build block
                </>
              )}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => edit({ id: uid(), name: '', exercises: [] })}
          >
            <Plus size={17} /> New routine
          </button>
        </div>
      </div>
      {gen ? (
        <Generator log={log} update={update} toast={toast} done={show} />
      ) : (
        <div className="pl-columns">
          <section className="panel pl-library">
            <div className="between">
              <h2>My routines</h2>
              <span className="chip">{group.length}</span>
            </div>
            {blocks.length > 1 ? (
              <label className="field">
                Block
                <select
                  value={block}
                  onChange={(e) => {
                    const items = routines.filter((r) => (r.block || '') === e.target.value)
                    const last = history.find(
                      (w) => (w.block || '') === e.target.value && items.some((r) => r.name === w.name),
                    )
                    show(items[(items.findIndex((r) => r.name === last?.name) + 1) % items.length].id)
                  }}
                >
                  {blocks.map((b) => (
                    <option key={b} value={b}>
                      {b || 'Unassigned'}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {block && (
              <BlockOverview sessions={history.filter((w) => w.block === block)} count={group.length} />
            )}
            <div className="pl-menu">
              {group.map((x, i) => (
                <button
                  type="button"
                  key={x.id}
                  aria-pressed={x.id === chosen.id}
                  onClick={() => show(x.id)}
                >
                  <span className="pl-number">{String(i + 1).padStart(2, '0')}</span>
                  <span className="pl-name">
                    {x.name}
                    {x.id === next.id && <em>Next</em>}
                    <small>{size(x, log)}</small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          </section>
          <RoutineView key={chosen.id} log={log} r={chosen} start={start} edit={() => edit(chosen)} />
        </div>
      )}
      {history.length > 0 && (
        <section className="panel pl-recent">
          <h2>From recent workouts</h2>
          {history.slice(0, 3).map((w) => (
            <div key={w.id} className="between">
              <div>
                <b>{w.name}</b>
                <p className="pl-caption">
                  {w.date} · {w.exercises.length} {w.exercises.length === 1 ? 'exercise' : 'exercises'}
                </p>
              </div>
              <div className="row">
                <button type="button" className="btn ghost" onClick={() => edit(fromWorkout(w))}>
                  <ListPlus size={17} /> Save as routine
                </button>
                <button type="button" className="btn" onClick={() => start(w)}>
                  <RotateCcw size={16} /> Repeat
                </button>
              </div>
            </div>
          ))}
        </section>
      )}
      {modal && (
        <Editor initial={modal} log={log} close={() => setModal(null)} save={save} remove={remove} />
      )}
    </main>
  )
}
