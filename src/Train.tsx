import { useState, useRef, useEffect, useMemo } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CirclePlay,
  Dumbbell,
  BookOpen,
  WandSparkles,
  History,
  Import,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Video,
  Settings2,
  Undo2,
  ClipboardList,
  Trash2,
  PencilLine,
  Flag,
  Bookmark,
} from 'lucide-react'
import {
  day,
  newestSession,
  iso,
  uid,
  type Log,
  type LiftSet,
  type Movement,
  type Props,
  type Session,
  type Start,
  type Routine,
  type Load,
} from './model'
import { session, starter, elapsed, sum, nfmt, fmt, history, done, addSet, end } from './training'
import ExercisePicker from './ExercisePicker'
import { loadNames, renamedMovement } from './picker'
import Bar from './Bar'
import Modal from './Modal'
import Capture from './Capture'
import { Search, Footprints, Trophy, CalendarCheck2, Layers3, ListChecks } from 'lucide-react'
import { catalog } from './exercises'
import { activities, type ActivityChoice } from './activities'
import ActivityLog from './ActivityLog'
import { unmeasuredSets } from './stats'
import BatchLog, { type Confirmation } from './BatchLog'
import { applyBatch } from './batch'
import Today from './Today'
import LiftGuide from './LiftGuide'
import { recordHint } from './lastSet'
import './train.css'
type TrainProps = Props & {
  start: Start
  openSession: (id: string) => void
  openPlan: () => void
  openData: () => void
  openVisit: () => void
  openSettings: () => void
  demo?: () => void
}
const cleanNote = (text?: string) =>
  text?.replace(/Estimated mean bar power,[^\n]*?on one ascent\.?/g, '').trim() || undefined
const label = (m: Movement, s: LiftSet) =>
  m.load === 'bodyweight' ? s.reps + ' reps' : nfmt(s.weight) + ' ' + m.unit + ' × ' + s.reps
const barbell = (m: Movement) =>
  (m.load || 'total') === 'total' &&
  /^(bench press|barbell|squat|deadlift|front squat|romanian deadlift|incline bench press|close-grip bench press|overhead press|hip thrust)/i.test(
    m.name,
  )
const dateName = (s: string) =>
  new Date(s + 'T12:00:00').toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
type Details = { rir?: number; seconds?: number; watts?: number; note?: string; effort?: number }
type Dialog =
  | 'today'
  | 'guide'
  | 'swap'
  | 'exercise'
  | 'day'
  | 'add'
  | 'quick'
  | 'edit'
  | 'finish'
  | 'choose'
  | 'capture'
  | 'details'
  | 'discard'
  | 'save'
function NumberStep({
  name,
  value,
  onChange,
  step,
  min = 0,
  max = 100000,
}: {
  name: string
  value: number
  onChange: (n: number) => void
  step: number
  min?: number
  max?: number
}) {
  const [raw, input] = useState<string | null>(null)
  const apply = (n: number) => onChange(Math.max(min, Math.min(max, Math.round(n * 1000) / 1000)))
  return (
    <label className="t-step">
      <span>{name}</span>
      <div>
        <button
          type="button"
          aria-label={'Decrease ' + name}
          onClick={() => apply(value - step)}
          disabled={value <= min}
        >
          <Minus size={22} />
        </button>
        <input
          aria-label={name}
          type="text"
          inputMode={min === 1 ? 'numeric' : 'decimal'}
          value={raw ?? value}
          onFocus={(e) => {
            input(String(value))
            e.target.select()
          }}
          onClick={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const str = e.target.value.replace(',', '.')
            if (/^[0-9]{0,6}(\.[0-9]{0,3})?$/.test(str)) {
              input(str)
              if (str && Number.isFinite(+str)) apply(min === 1 ? Math.floor(+str) : +str)
            }
          }}
          onBlur={() => input(null)}
        />
        <button
          type="button"
          aria-label={'Increase ' + name}
          onClick={() => apply(value + step)}
          disabled={value >= max}
        >
          <Plus size={22} />
        </button>
      </div>
    </label>
  )
}
function MovementForm({
  move,
  save,
  close,
  log,
}: {
  move: Movement
  save: (m: Movement) => void
  close: () => void
  log: Log
}) {
  const [m, set] = useState(move)
  const [swap, showPicker] = useState(false)
  const body = m.load === 'bodyweight'
  const patch = (p: Partial<Movement>) => set({ ...m, ...p })
  return (
    <>
      <Modal title="Edit exercise" onClose={close}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (m.name.trim()) save({ ...m, name: m.name.trim(), weight: body ? 0 : m.weight })
          }}
        >
          <label className="field">
            Exercise name
            <input
              value={m.name}
              required
              maxLength={120}
              onChange={(e) => patch(renamedMovement(m, e.target.value))}
            />
          </label>
          {!m.sets.length && !m.unmeasured ? (
            <button type="button" className="btn" onClick={() => showPicker(true)}>
              Swap exercise
            </button>
          ) : (
            <p className="muted">
              Load type and unit are locked for logged sets. Add a separate exercise to switch variations.
            </p>
          )}
          <div className="gl-grid2">
            <label className="field">
              Load type
              <select
                disabled={!!m.sets.length || !!m.unmeasured}
                value={m.load || 'total'}
                onChange={(e) => patch({ load: e.target.value as Load, weight: undefined })}
              >
                {Object.entries(loadNames).map(([v, k]) => (
                  <option value={v} key={v}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Unit
              <select
                disabled={body || !!m.sets.length || !!m.unmeasured}
                value={m.unit}
                onChange={(e) =>
                  patch({
                    unit: e.target.value as 'kg' | 'lb',
                    step: e.target.value === 'kg' ? 2.5 : 5,
                    weight: undefined,
                  })
                }
              >
                <option>lb</option>
                <option>kg</option>
              </select>
            </label>
            {(['target', 'reps', 'weight', 'step'] as const).map((k, i) =>
              body && i >= 2 ? null : (
                <label className="field" key={k}>
                  {['Working sets', 'Target reps', 'Starting load', 'Load increment'][i]}
                  <input
                    type="number"
                    min={i < 2 ? 1 : i === 2 ? 0 : 0.001}
                    max={i < 2 ? 1000 : 100000}
                    step={i < 2 ? 1 : 'any'}
                    value={m[k] ?? ''}
                    onChange={(e) => patch({ [k]: e.target.value ? +e.target.value : undefined })}
                  />
                </label>
              ),
            )}
          </div>
          <label className="field">
            Superset group
            <input
              value={m.group || ''}
              maxLength={30}
              placeholder="Use the same letter for paired exercises"
              onChange={(e) => patch({ group: e.target.value.trim() || undefined })}
            />
          </label>
          <button className="btn primary" disabled={!m.name.trim()}>
            Save exercise
          </button>
        </form>
      </Modal>
      {swap && (
        <ExercisePicker
          log={log}
          title="Swap exercise"
          onClose={() => showPicker(false)}
          onPick={(replacement) => {
            set({ ...replacement, target: m.target, group: m.group, note: m.note })
            showPicker(false)
          }}
        />
      )}
    </>
  )
}
export default function Train({
  log,
  update,
  toast,
  openSession,
  openPlan,
  openData,
  openVisit,
  openSettings,
  start,
  demo,
}: TrainProps) {
  const unit = log.settings.unit,
    active = log.workouts.find((w) => w.active)
  const recent = useMemo(
    () =>
      log.workouts
        .filter((w) => !w.active)
        .reverse()
        .sort(newestSession),
    [log.workouts],
  )
  // Keep a quick report in history without making it the next lifting
  // prescription. A named visit can still be repeated on explicit request.
  const repeatable = recent.filter((w) => w.exercises.length)
  const measured = recent.find((w) => w.exercises.some((m) => m.sets.some((t) => t.type !== 'warmup')))
  const [preview, setPreview] = useState<Routine>()
  useEffect(() => {
    if (active) setPreview(undefined)
  }, [active?.id])
  const fallback = useMemo(
    () => session(preview || measured || log.routines[0] || starter(unit), log),
    [preview, measured, unit, log],
  )
  const [area, setArea] = useState<ActivityChoice['category']>()
  const [activity, setActivity] = useState<ActivityChoice>()
  const [shortcut, setShortcut] = useState<{
    id: string
    version: string
    label: string
    previous?: Session
  }>()
  const [pick, choose] = useState(0),
    [dialog, modal] = useState<Dialog>(),
    [clock, tick] = useState(Date.now()),
    [savedName, rename] = useState('')
  const w = active || fallback,
    idx = Math.min((active ? w.current : pick) ?? 0, Math.max(w.exercises.length - 1, 0)),
    m = w.exercises[idx]
  function lastReps(exercise?: Movement) {
    return exercise?.sets.findLast((s) => s.type !== 'warmup')?.reps ?? exercise?.reps ?? 8
  }
  const [weight, weigh] = useState(m?.weight ?? 0),
    [reps, count] = useState(lastReps(m)),
    [warmup, warm] = useState(false),
    [details, extra] = useState<Details>({}),
    [editing, edit] = useState<LiftSet>()
  const [undo, revert] = useState<{ before: Session; id: string; set: LiftSet; name: string }>()
  const guard = useRef(0)
  const key = [w.id, idx, m?.name, m?.load, m?.unit, m?.reps, m?.weight, m?.sets.length, lastReps(m)].join(
    '/',
  )
  const reset = () => {
    weigh(m?.weight ?? 0)
    count(lastReps(m))
    warm(false)
    extra({})
  }
  const restoring = useRef(false)
  useEffect(() => {
    if (restoring.current) restoring.current = false
    else reset()
  }, [key])
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(t)
  }, [!!active])
  const close = () => {
    modal(undefined)
    setArea(undefined)
  }
  function browse(category?: ActivityChoice['category']) {
    setArea(category)
    modal(active ? 'add' : 'quick')
  }
  const change = (fn: (draft: Session) => void) =>
    update((l) => {
      let draft = l.workouts.find((x) => x.active)
      if (!draft) {
        draft = structuredClone(fallback)
        draft.start = iso()
        draft.current = idx
        l.workouts.push(draft)
      }
      fn(draft)
      draft.updated = iso()
    })
  const prev = useMemo(() => (m ? history(log, m)[0]?.e : undefined), [log, m])
  const before = prev?.sets.filter((s) => s.type !== 'warmup') || []
  const all = w.exercises.flatMap((e) => e.sets),
    simple = unmeasuredSets(w),
    n = all.length + simple
  const select = (i: number) => {
    if (active) change((x) => (x.current = i))
    else choose(i)
    if (window.innerWidth < 820) window.scrollTo(0, 0)
  }
  const [adjust, adjustRest] = useState<{ at: string; seconds: number }>()
  const restTarget = adjust && adjust.at === w.restAt ? adjust.seconds : log.settings.rest
  const rest = w.restAt ? Math.max(0, restTarget - Math.floor((clock - Date.parse(w.restAt)) / 1000)) : 0
  const shortcutValid =
    shortcut &&
    (!active || active.id === shortcut.id) &&
    log.workouts.some((s) => s.id === shortcut.id && s.updated === shortcut.version)
  function saveShortcut(data?: Confirmation) {
    const whole = dialog === 'day'
    const version = iso()
    let amount = 0
    if (
      !update((l) => {
        const x = active ? l.workouts.find((item) => item.id === w.id && item.active) : structuredClone(w)
        if (!x) throw Error('Workout changed. Review it and try again.')
        if (!active) {
          l.workouts.push(x)
          x.current = idx
          x.start = version
          x.date = day()
        }
        if (!data || data.counted) {
          const move = x.exercises[idx]
          amount = data?.plan.total ?? 1
          move.unmeasured = (move.unmeasured ?? 0) + amount
          if (!Number.isSafeInteger(move.unmeasured)) throw Error('Review the number of sets.')
          if (data) delete x.restAt
          else x.restAt = version
        } else {
          applyBatch(x, data.plan)
          amount = data.plan.total
        }
        if (whole && data) {
          if (active) end(x)
          else {
            // A retrospective confirmation supplies no start, end or individual set times.
            delete x.active
            delete x.start
            delete x.current
            x.date = data.date
            if (data.seconds != null) x.seconds = data.seconds
          }
        } else if (data) {
          const next = x.exercises.findIndex((move, i) => i !== idx && done(move) < (move.target || 3))
          if (next >= 0) x.current = next
        }
        x.updated = version
      })
    )
      return false
    const label =
      (whole ? 'Day saved' : m.name) +
      ' · ' +
      amount +
      (amount === 1 ? ' set' : ' sets') +
      (!data || data.counted ? ' counted' : ' logged')
    if (whole) setPreview(undefined)
    setShortcut({ previous: active, id: w.id, version, label })
    guard.current = Date.now()
    revert(undefined)
    tick(Date.now())
    reset()
    close()
    if (whole || window.innerWidth < 816) window.scrollTo(0, 0)
    return true
  }
  function undoShortcut() {
    if (!shortcut || !shortcutValid) return
    if (
      !update((l) => {
        const i = l.workouts.findIndex((s) => s.id === shortcut.id && s.updated === shortcut.version)
        if (i < 0 || l.workouts.some((s) => s.active && s.id !== shortcut.id))
          throw Error('Workout has changed.')
        if (shortcut.previous) l.workouts[i] = { ...shortcut.previous, updated: iso() }
        else {
          l.workouts.splice(i, 1)
          l.deleted[shortcut.id] = iso()
        }
      })
    )
      return
    setShortcut(undefined)
    guard.current = 0
    toast('Undone')
  }
  const submit = () => {
    if (!m || w.pausedAt || Date.now() - guard.current < 630) return
    if (weight === 0 && m.load !== 'bodyweight' && m.weight == null) {
      toast('Enter a starting weight or choose Bodyweight')
      return
    }
    guard.current = Date.now()
    const set: LiftSet = {
      id: uid(),
      weight: m.load === 'bodyweight' ? 0 : weight,
      reps,
      time: iso(),
      type: warmup ? 'warmup' : 'work',
      ...details,
    }
    const snap = structuredClone(w)
    snap.current = idx
    tick(Date.now())
    if (!change((x) => addSet(x, idx, set))) return
    revert({ before: snap, id: set.id, set, name: m.name })
    reset()
  }
  const last = w.restAt ? all.findLast((s) => s.time === w.restAt) : undefined
  const lastMove = last ? w.exercises.find((e) => e.sets.includes(last)) : undefined
  const record = useMemo(
    () => (last && lastMove ? recordHint(log, lastMove, last) : undefined),
    [log, last, lastMove],
  )
  function rateLast(rir: number) {
    if (!last) return
    change((draft) => {
      const s = draft.exercises.flatMap((e) => e.sets).find((row) => row.id === last.id)
      if (s) s.rir = s.rir === rir ? undefined : rir
    })
  }
  function undoLast() {
    if (!active || !last) return
    const use = undo?.id === last.id ? undo : undefined
    restoring.current = true
    change((x) => {
      if (use) {
        x.exercises = use.before.exercises
        x.current = use.before.current
        x.restAt = use.before.restAt
      } else {
        x.current = x.exercises.findIndex((e) => e.sets.some((t) => t.id === last.id))
        x.exercises[x.current].sets = x.exercises[x.current].sets.filter((t) => t.id !== last.id)
        x.restAt = undefined
      }
    })
    weigh(last.weight)
    count(last.reps)
    warm(last.type === 'warmup')
    extra({ watts: last.watts, seconds: last.seconds, effort: last.effort, rir: last.rir, note: last.note })
    guard.current = 0
    revert(undefined)
  }
  function pause() {
    change((x) => {
      if (x.pausedAt) {
        x.pausedSeconds = (x.pausedSeconds || 0) + Math.floor((Date.now() - Date.parse(x.pausedAt)) / 1000)
        delete x.pausedAt
      } else x.pausedAt = iso()
    })
    tick(Date.now())
  }
  function saveMovement(e: Movement) {
    if (dialog === 'swap') e = { ...e, target: m.target, group: m.group }
    if (!active && (dialog === 'edit' || dialog === 'swap' || dialog === 'add')) {
      const exercises = w.exercises.slice()
      const target = dialog === 'add' ? exercises.length : idx
      exercises[target] = e
      setPreview({ id: uid(), name: w.name, block: w.block, exercises })
      choose(target)
      close()
      if (dialog === 'add') window.scrollTo(0, 0)
      return
    }
    if (dialog === 'quick') {
      close()
      start({ id: uid(), name: 'Quick workout', exercises: [e] })
      return
    }
    if (
      !change((x) => {
        if (dialog === 'add') {
          x.current = x.exercises.length
          x.exercises.push(e)
        } else x.exercises[idx] = e
      })
    )
      return
    revert(undefined)
    close()
    if (dialog === 'add') window.scrollTo(0, 0)
  }
  const suggested = !active && !preview && !measured && !log.routines.length
  const next = w.exercises.findIndex((v, i) => i !== idx && done(v) < (v.target || 3))
  const completed = m && done(m) >= (m.target || 3)
  const openSet = (s?: LiftSet) => {
    edit(s)
    modal('details')
  }
  const onWeight = (n: number) => {
    if (details.watts != null) extra({ ...details, watts: undefined, note: cleanNote(details.note) })
    weigh(n)
  }
  const editActive = () => {
    revert(undefined)
    if (active) openSession(active.id)
  }
  const beginCurrent = () => {
    restoring.current = !!m && m.weight !== weight && (m.weight != null || !!weight)
    change((x) => {
      x.current = idx
      if (m && (m.weight != null || weight)) x.exercises[idx].weight = weight
    })
  }
  const begin = (r: Routine | Session) => {
    close()
    start(r)
  }
  const volume = sum(w, unit)
  const totalReps = all.reduce((n, s) => n + s.reps, 0)
  const totalLabel = volume
    ? nfmt(volume) + ' ' + unit
    : totalReps
      ? nfmt(totalReps) + (totalReps === 1 ? ' rep' : ' reps')
      : 'No reps recorded'
  const finish = () => {
    if (!change(end)) return
    close()
    toast('Workout finished · ' + n + (n === 1 ? ' set · ' : ' sets · ') + totalLabel)
  }
  const finishReport = (withExercises: boolean) => {
    if (
      !change((x) => {
        end(x)
        x.exercises = withExercises
          ? x.exercises.map(({ name, unit, load }) => ({ name, unit, load, sets: [] }))
          : []
        if (!withExercises) x.name = 'Gym visit'
      })
    )
      return
    close()
    toast(withExercises ? 'Exercises logged without sets' : 'Visit logged')
  }
  const doneTotal = w.exercises.reduce((t, e) => t + done(e), 0),
    targetTotal = w.exercises.reduce((t, e) => t + (e.target || 3), 0)
  return (
    <main className="t-page">
      <header className="page-title t-title">
        <div>
          <div className="eyebrow">
            {dateName(active ? w.date : day())} <span>/</span>{' '}
            {active
              ? w.pausedAt
                ? 'Paused'
                : 'In progress'
              : preview
                ? 'Today’s workout'
                : suggested
                  ? 'Starter routine'
                  : 'Ready to train'}
          </div>
          <button className="t-title-name" onClick={() => (active ? editActive() : modal('choose'))}>
            <h1>{w.name}</h1>
            {active ? <PencilLine size={17} /> : <ChevronDown size={20} />}
          </button>
        </div>
        <div className="t-actions">
          {active ? (
            <>
              <button
                className="btn t-duration"
                aria-label={w.pausedAt ? 'Resume workout' : 'Pause workout'}
                onClick={pause}
              >
                {w.pausedAt ? <Play size={17} /> : <Pause size={16} />} {fmt(elapsed(w, clock))}
              </button>
              <button className="btn primary" onClick={() => modal('finish')}>
                Finish <Flag size={15} />
              </button>
            </>
          ) : (
            <>
              <button className="btn t-change" onClick={() => modal('choose')}>
                <ClipboardList size={17} /> Change workout
              </button>
              <button className="btn t-suggest" aria-label="Suggest workout" onClick={() => modal('today')}>
                <WandSparkles size={16} /> Suggest<span> workout</span>
              </button>
              <button className="btn primary t-start" aria-label="Start workout" onClick={beginCurrent}>
                <Play size={16} fill="currentColor" /> Start<span> workout</span>
              </button>
            </>
          )}
        </div>
      </header>
      <div className="t-discover">
        <button type="button" onClick={() => browse()}>
          <Search size={18} />
          <span>Browse all {catalog.length + activities.length}</span>
        </button>
        <button type="button" onClick={() => browse('cardio')}>
          <Footprints size={17} />
          Cardio
        </button>
        <button type="button" onClick={() => browse('sport')}>
          <Trophy size={17} />
          Sports
        </button>
        {!active && (
          <button type="button" onClick={openVisit}>
            <CalendarCheck2 size={17} />
            Log a visit
          </button>
        )}
      </div>
      {shortcutValid && (
        <div className="t-shortcut-saved" role="status">
          <button
            onClick={() => {
              revert(undefined)
              openSession(shortcut.id)
            }}
          >
            {shortcut.label}
            <ChevronRight size={15} />
          </button>
          <button onClick={undoShortcut}>
            <Undo2 size={16} />
            Undo
          </button>
        </div>
      )}
      <div className="t-layout">
        <div className="t-focus">
          {m ? (
            <section className="panel t-log">
              <div className="between t-log-head">
                <div>
                  <div className="eyebrow">
                    {m.group ? 'Superset ' + m.group + ' · ' : ''}
                    {completed
                      ? 'Target complete'
                      : warmup
                        ? 'Warm-up'
                        : 'Set ' + (done(m) + 1) + ' of ' + (m.target || 3)}
                  </div>
                  <button className="t-name" onClick={() => modal('edit')}>
                    <h2>{m.name}</h2>
                    <ChevronDown size={18} />
                  </button>
                </div>
                <div className="row t-tools">
                  <button
                    className="icon-btn"
                    title="Review photo, video or camera"
                    aria-label="Review photo, video or camera"
                    onClick={() => modal('capture')}
                  >
                    <Video size={20} />
                  </button>
                  <button
                    title="Exercise guide and history"
                    aria-label="Exercise guide and history"
                    className="icon-btn"
                    onClick={() => modal('guide')}
                  >
                    <BookOpen size={20} />
                  </button>
                </div>
              </div>
              {m.weight == null && weight === 0 && m.load !== 'bodyweight' ? (
                <div className="t-line">
                  {m.load === 'each'
                    ? 'Enter weight per dumbbell and reps per arm'
                    : m.load === 'assisted'
                      ? 'Enter the assistance shown on the machine'
                      : m.load === 'added'
                        ? 'Enter only the added weight'
                        : 'Choose your starting weight below'}
                </div>
              ) : barbell(m) ? (
                <Bar move={m} weight={weight} settings={log.settings} />
              ) : (
                <div className="t-line">
                  <Dumbbell size={25} />
                  {loadNames[m.load || 'total']} · {m.target || 3} × {m.reps || 8}
                  {m.load === 'each' && ' per hand'}
                </div>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  submit()
                }}
              >
                <div className={'t-inputs ' + (m.load === 'bodyweight' ? 'single' : '')}>
                  {m.load !== 'bodyweight' && (
                    <NumberStep
                      name={
                        (m.load === 'each'
                          ? 'Each'
                          : m.load === 'added'
                            ? 'Added'
                            : m.load === 'assisted'
                              ? 'Assistance'
                              : 'Weight') +
                        ' (' +
                        m.unit +
                        ')'
                      }
                      value={weight}
                      onChange={onWeight}
                      step={m.step || (m.unit === 'kg' ? 2.5 : 5)}
                    />
                  )}
                  <NumberStep name="Reps" step={1} min={1} max={10000} value={reps} onChange={count} />
                </div>
                <div className="between t-options">
                  <button
                    type="button"
                    className={'t-warm ' + (warmup ? 'on' : '')}
                    aria-pressed={warmup}
                    onClick={() => warm(!warmup)}
                  >
                    <span>{warmup && <Check size={12} />}</span> Warm-up
                  </button>
                  <button type="button" className="gl-link" onClick={() => openSet()}>
                    {details.watts != null ? nfmt(details.watts) + ' W · ' : ''}
                    {details.seconds != null ? fmt(details.seconds) + ' · ' : ''}
                    {Object.values(details).some((v) => v != null) ? 'Edit details' : '+ Set details'}
                  </button>
                </div>
                {w.pausedAt ? (
                  <button type="button" className="btn primary t-submit" onClick={pause}>
                    <Play size={19} />
                    Resume workout
                  </button>
                ) : (
                  <button className="btn primary t-submit">
                    <Check size={21} strokeWidth={2.5} /> Log{' '}
                    {warmup ? 'warm-up' : completed ? 'extra set' : 'set'} <span>·</span>{' '}
                    {m.load !== 'bodyweight' &&
                      (m.weight == null && weight === 0 ? '—' : nfmt(weight)) + ' ' + m.unit + ' × '}
                    {reps}
                    {m.load === 'bodyweight' ? ' reps' : ''}
                  </button>
                )}
              </form>
              {!w.pausedAt && !warmup && (
                <div className="t-batch">
                  <button
                    onClick={() => {
                      if (Date.now() - guard.current >= 630) saveShortcut()
                    }}
                    title="Log a set without weight or reps"
                  >
                    <Plus size={16} />
                    Count only
                  </button>
                  <button onClick={() => modal('exercise')} disabled={completed}>
                    <Layers3 size={16} />
                    Log exercise
                  </button>
                  <button onClick={() => modal('day')} disabled={completed && next < 0}>
                    <ListChecks size={17} />
                    Log day
                  </button>
                </div>
              )}
              <div className="t-last">
                <button className="t-rest" onClick={openSettings}>
                  <Timer size={16} />
                  {w.restAt
                    ? rest
                      ? 'Rest ' + fmt(rest)
                      : 'Rest complete'
                    : 'Rest ' + fmt(log.settings.rest)}
                </button>
                {rest > 0 && w.restAt && (
                  <div className="t-rest-quick">
                    <button
                      type="button"
                      aria-label="Add 30 seconds to rest"
                      onClick={() => adjustRest({ at: w.restAt!, seconds: restTarget + 30 })}
                    >
                      +30s
                    </button>
                    <button
                      type="button"
                      aria-label="Skip rest"
                      onClick={() => adjustRest({ at: w.restAt!, seconds: 0 })}
                    >
                      Skip
                    </button>
                  </div>
                )}
                {active && last && !shortcutValid ? (
                  <button className="gl-link" aria-label="Undo last set" onClick={undoLast}>
                    <span className="t-saved">
                      {label(
                        w.exercises.find((e) => e.sets.includes(last))!,
                        last,
                      )}
                    </span>
                    <Undo2 size={15} /> Undo
                  </button>
                ) : (
                  <span>
                    {active
                      ? n
                        ? n + (n === 1 ? ' set logged' : ' sets logged')
                        : 'Ready for set 1'
                      : 'First set starts the clock'}
                  </span>
                )}
              </div>
              {rest > 0 && (
                <div className="t-restline">
                  <i style={{ width: Math.min(100, (100 * rest) / restTarget) + '%' }} />
                </div>
              )}
              {active && last && last.type !== 'warmup' && lastMove && !shortcutValid && (
                <>
                  {record && (
                    <p className="t-pr">
                      <Trophy size={15} />
                      {record}
                    </p>
                  )}
                  <div
                    className="t-rir"
                    role="group"
                    aria-label={'Reps in reserve on last set of ' + lastMove.name}
                  >
                    <span title="How many more reps could you have done?">
                      {m !== lastMove ? lastMove.name + ' · ' : ''}Reps left?
                    </span>
                    {[0, 1, 2, 3, 4].map((v) => (
                      <button
                        type="button"
                        key={v}
                        aria-pressed={v === 4 ? (last.rir ?? -1) >= 4 : last.rir === v}
                        onClick={() => rateLast(v)}
                      >
                        {v === 4 ? '4+' : v}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {completed && next >= 0 && (
                <button className="t-next" onClick={() => select(next)}>
                  Next · {w.exercises[next].name} <ArrowRight size={17} />
                </button>
              )}
            </section>
          ) : (
            <section className="panel gl-empty stack">
              <h2>Choose your first exercise</h2>
              <button className="btn primary" onClick={() => modal('add')}>
                <Plus size={17} /> Add exercise
              </button>
            </section>
          )}
          {m && (
            <section className="panel t-sheet">
              <div className="between">
                <h3>Set history</h3>
                {before.length > 0 && (
                  <span className="muted">Last time · {before.map((s) => s.reps).join(' / ')} reps</span>
                )}
              </div>
              {m.unmeasured ? (
                <button className="gl-link t-unknown" onClick={editActive}>
                  {m.unmeasured} {m.unmeasured === 1 ? 'set' : 'sets'} without details · Edit{' '}
                  <PencilLine size={13} />
                </button>
              ) : null}
              <div className="t-row t-label">
                <span>Set</span>
                <span>Previous</span>
                <span>Today</span>
                <span>Time</span>
              </div>
              {Array.from(
                {
                  length: Math.min(
                    100,
                    Math.max(m.sets.length, (m.target || 3) + m.sets.length - done(m), before.length),
                  ),
                },
                (_, i) => {
                  const s = m.sets[i],
                    a = i - m.sets.slice(0, i).filter((t) => t.type === 'warmup').length,
                    b = s?.type === 'warmup' ? undefined : before[a]
                  return (
                    <button
                      className={'t-row ' + (s ? 'actual' : i === m.sets.length ? 'soon' : '')}
                      key={i}
                      disabled={!s}
                      onClick={() => s && openSet(s)}
                    >
                      <span>{s?.type === 'warmup' ? 'W' : a + 1}</span>
                      <span>{b && prev ? label(prev, b) : '—'}</span>
                      <span>{s ? label(m, s) : i === m.sets.length ? 'Next' : '—'}</span>
                      <span>
                        {s?.time
                          ? new Date(s.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : s?.planned
                            ? 'Plan'
                            : '—'}
                        {s && <PencilLine size={13} />}
                      </span>
                    </button>
                  )
                },
              )}
            </section>
          )}
        </div>
        <aside className="t-side">
          {m && (
            <section className="panel t-queue">
              <div className="between">
                <h3>
                  {active ? 'In workout' : 'In routine'} <span>{w.exercises.length}</span>
                </h3>
                <div className="row">
                  {active && (
                    <button className="gl-link" onClick={editActive}>
                      Edit workout
                    </button>
                  )}
                  {m && (
                    <button
                      className="gl-link t-add-top"
                      aria-label="Add exercise"
                      onClick={() => modal('add')}
                    >
                      <Plus size={17} /> Add
                    </button>
                  )}
                </div>
              </div>
              <div className="t-list">
                {w.exercises.map((e, i) => (
                  <button key={i} className={idx === i ? 'here' : ''} onClick={() => select(i)}>
                    <div className="t-index">
                      {done(e) >= (e.target || 3) ? <Check size={16} /> : String(i + 1).padStart(2, '0')}
                    </div>
                    <div>
                      <strong>{e.name}</strong>
                      <small>
                        {e.group ? e.group + ' · ' : ''}
                        {e.load && e.load !== 'total' && loadNames[e.load] + ' · '}
                        {done(e) > 0
                          ? done(e) + ' / ' + (e.target || 3) + ' sets'
                          : (e.target || 3) +
                            (e.target === 1 ? ' set × ' : ' sets × ') +
                            (e.reps || 8) +
                            ' reps'}
                      </small>
                    </div>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            </section>
          )}
          {active ? (
            <section className="panel t-summary">
              <div className="between">
                <h3>Session totals</h3>
                <button
                  className="gl-link"
                  onClick={() => {
                    rename(w.name)
                    modal('save')
                  }}
                >
                  <Bookmark size={14} /> Save routine
                </button>
              </div>
              <div className="t-totals">
                <div>
                  <b>
                    {doneTotal}
                    <small> / {targetTotal}</small>
                  </b>
                  <p>Work sets</p>
                </div>
                <div>
                  <b>
                    {volume || totalReps ? nfmt(volume || totalReps) : '—'}
                    {volume > 0 && <small> {unit}</small>}
                  </b>
                  <p>{volume ? 'Volume' : 'Reps'} incl. warm-ups</p>
                </div>
              </div>
              <button className="gl-link t-discard" onClick={() => modal('discard')}>
                Discard workout
              </button>
            </section>
          ) : (
            <section className="panel t-shortcuts">
              <h3>Quick start</h3>
              <button onClick={() => start({ id: uid(), exercises: [], name: 'Quick workout' })}>
                <Plus size={18} />
                Empty workout
                <ChevronRight size={16} />
              </button>
              {recent.length > 0 ? (
                <button onClick={() => openSession(recent[0].id)}>
                  <History size={18} />
                  Last workout
                  <ChevronRight size={16} />
                </button>
              ) : (
                <button onClick={openPlan}>
                  <ClipboardList size={18} />
                  Build a plan
                  <ChevronRight size={16} />
                </button>
              )}
              <button onClick={openData}>
                <Import size={18} />
                Import a log
                <ChevronRight size={16} />
              </button>
              {demo && !log.workouts.length && (
                <button onClick={demo}>
                  <CirclePlay size={18} />
                  Explore sample stats
                  <ChevronRight size={16} />
                </button>
              )}
            </section>
          )}
        </aside>
      </div>
      {dialog === 'today' && !active && (
        <Today
          log={log}
          close={close}
          useRoutine={(r, prefs, remember) => {
            if (
              remember &&
              !update((l) => {
                const { goal, minutes, equipment, skipSquats, experience, focus, exclude } = prefs
                Object.assign(l.settings, {
                  goal,
                  minutes,
                  equipment,
                  skipSquats,
                  experience,
                  focus,
                  exclude,
                })
              })
            )
              return
            setPreview(r)
            choose(0)
            close()
            window.scrollTo(0, 0)
            toast('Workout ready · First set starts the clock')
          }}
        />
      )}
      {dialog === 'guide' && m && (
        <LiftGuide
          log={log}
          m={m}
          close={close}
          applyTarget={(nextWeight, nextReps) => {
            onWeight(nextWeight)
            count(nextReps)
            warm(false)
            close()
          }}
          swap={!m.sets.length && !m.unmeasured ? () => modal('swap') : undefined}
        />
      )}
      {dialog === 'swap' && m && (
        <ExercisePicker log={log} title="Swap exercise" onClose={close} onPick={saveMovement} />
      )}
      {dialog === 'choose' && (
        <Modal title="Choose a workout" onClose={close}>
          <div className="stack">
            <button
              className="btn primary"
              onClick={() => begin({ id: uid(), name: 'Quick workout', exercises: [] })}
            >
              Start empty workout
            </button>
            <button className="btn" onClick={() => modal('today')}>
              <WandSparkles size={16} /> Suggest workout
            </button>
            <button className="btn" onClick={openPlan}>
              Open planner
            </button>
            <p className="eyebrow">Routines</p>
            {[...log.routines, starter(unit)].map((r) => (
              <button className="btn between" key={r.id} onClick={() => begin(r)}>
                {r.name}
                <Play size={15} />
              </button>
            ))}
            {!!repeatable.length && <p className="eyebrow">Repeat a session</p>}
            {repeatable.slice(0, 6).map((r) => (
              <button className="btn between" key={r.id} onClick={() => begin(r)}>
                {r.name} · {r.date}
                <RotateCcw size={15} />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {(dialog === 'add' || dialog === 'quick') && (
        <ExercisePicker
          log={log}
          title={dialog === 'quick' ? 'Exercise library' : 'Add exercise'}
          onActivity={(item) => {
            close()
            setActivity(item)
          }}
          initialArea={area}
          onClose={close}
          onPick={saveMovement}
        />
      )}
      {activity && (
        <ActivityLog
          log={log}
          update={update}
          toast={toast}
          choice={activity}
          onClose={() => setActivity(undefined)}
        />
      )}
      {(dialog === 'exercise' || dialog === 'day') && m && (
        <BatchLog
          workout={w}
          running={!!active}
          target={dialog === 'day' ? 'day' : idx}
          override={{ weight, reps }}
          close={close}
          duplicate={(date) => recent.some((r) => r.date === date && r.name === w.name)}
          onSave={saveShortcut}
        />
      )}
      {dialog === 'edit' && <MovementForm close={close} save={saveMovement} move={m} log={log} />}
      {dialog === 'capture' && (
        <Capture
          name={m.name}
          unit={m.unit}
          load={m.load}
          initialWeight={weight}
          onClose={close}
          onApply={(d) => {
            if (d.reps) count(d.reps)
            if (d.weight != null) weigh(d.weight)
            extra({ seconds: d.seconds, watts: d.watts, note: d.note })
          }}
        />
      )}
      {dialog === 'details' && (
        <SetForm
          initial={editing || { id: 'draft', weight, reps, ...details, type: warmup ? 'warmup' : 'work' }}
          move={m}
          editing={!!editing}
          close={close}
          save={(s) => {
            if (editing) {
              if (
                !change((x) => {
                  const e = x.exercises[idx]
                  e.sets = s
                    ? e.sets.map((t) => (t.id === s.id ? s : t))
                    : e.sets.filter((t) => t.id !== editing.id)
                  if (!s && editing.time === x.restAt) delete x.restAt
                })
              )
                return
              revert(undefined)
            } else if (s) {
              weigh(s.weight)
              count(s.reps)
              warm(s.type === 'warmup')
              extra({ seconds: s.seconds, watts: s.watts, note: s.note, effort: s.effort, rir: s.rir })
            }
            close()
          }}
        />
      )}
      {dialog === 'finish' && (
        <Modal title="Finish workout?" onClose={close}>
          <div className="stack">
            <h3>{w.name}</h3>
            <p>
              {n ? n + (n === 1 ? ' set' : ' sets') + ' · ' + totalLabel : 'No sets recorded'} ·{' '}
              {fmt(elapsed(w, clock))}
            </p>
            {n ? (
              <button className="btn primary" onClick={finish}>
                <Check size={17} /> Finish workout
              </button>
            ) : (
              <>
                <button type="button" className="btn primary" onClick={() => finishReport(false)}>
                  Save visit only
                </button>
                {!!w.exercises.length && (
                  <>
                    <p className="muted">Did all of these? {w.exercises.map((e) => e.name).join(' · ')}</p>
                    <button type="button" className="btn" onClick={() => finishReport(true)}>
                      Save exercise names without sets
                    </button>
                  </>
                )}
                <button className="btn danger" onClick={() => modal('discard')}>
                  Discard empty workout
                </button>
              </>
            )}
            <button className="btn" onClick={close}>
              Keep training
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'discard' && (
        <Modal title="Discard this workout?" onClose={close}>
          <div className="stack">
            <p>This removes the current session and all {n} logged sets.</p>
            <button
              className="btn danger"
              onClick={() => {
                update((l) => {
                  l.workouts = l.workouts.filter((x) => x.id !== w.id)
                  l.deleted[w.id] = iso()
                })
                close()
              }}
            >
              Discard workout
            </button>
            <button className="btn" onClick={close}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'save' && (
        <Modal title="Save as routine" onClose={close}>
          <div className="stack">
            <label className="field">
              Routine name
              <input maxLength={100} value={savedName} onChange={(e) => rename(e.target.value)} />
            </label>
            <button
              className="btn primary"
              disabled={!savedName.trim() || !w.exercises.length}
              onClick={() => {
                if (
                  !update((l) =>
                    l.routines.push({
                      name: savedName.trim(),
                      id: uid(),
                      updated: iso(),
                      exercises: w.exercises.map(({ unmeasured, ...e }) => ({ ...e, sets: [] })),
                    }),
                  )
                )
                  return
                close()
                toast('Saved in Plan')
              }}
            >
              Save routine
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}
function SetForm({
  initial,
  move,
  editing,
  close,
  save,
}: {
  initial: LiftSet
  move: Movement
  editing: boolean
  close: () => void
  save: (s?: LiftSet) => void
}) {
  const [s, set] = useState(initial),
    [confirm, ask] = useState(false)
  return (
    <Modal title={editing ? 'Edit set' : 'Set details'} onClose={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({
            ...s,
            ...(editing &&
            (initial.weight !== s.weight || initial.reps !== s.reps || initial.type !== s.type)
              ? { planned: undefined }
              : {}),
            ...(move.load === 'bodyweight' ? { weight: 0 } : {}),
          })
        }}
      >
        <div className="gl-grid2">
          {(['weight', 'reps', 'seconds', 'watts', 'effort', 'rir'] as const).map((k, i) =>
            k === 'weight' && move.load === 'bodyweight' ? null : (
              <label className="field" key={k}>
                {
                  [
                    'Weight (' + move.unit + ')',
                    'Reps',
                    'Work (seconds)',
                    'Power (watts)',
                    'Effort (0–10)',
                    'Reps left (RIR)',
                  ][i]
                }
                <input
                  required={i < 2}
                  type="number"
                  min={i === 1 ? 1 : 0}
                  step={i === 1 || i === 5 ? 1 : 'any'}
                  max={[100000, 10000, 86400, 1000000, 10, 100][i]}
                  value={s[k] ?? ''}
                  onChange={(e) =>
                    set({
                      ...s,
                      [k]: e.target.value === '' ? undefined : +e.target.value,
                      ...(k === 'weight' && s.watts != null
                        ? { watts: undefined, note: cleanNote(s.note) }
                        : k === 'watts'
                          ? { note: cleanNote(s.note) }
                          : {}),
                    })
                  }
                />
              </label>
            ),
          )}
          <label className="field">
            Type
            <select
              value={s.type || 'work'}
              onChange={(e) => set({ ...s, type: e.target.value as LiftSet['type'] })}
            >
              <option value="work">Working</option>
              <option value="warmup">Warm-up</option>
            </select>
          </label>
        </div>
        <label className="field">
          Notes
          <textarea
            value={s.note || ''}
            maxLength={16384}
            onChange={(e) => set({ ...s, note: e.target.value || undefined })}
          />
        </label>
        <button className="btn primary">{editing ? 'Save changes' : 'Apply to next set'}</button>
        {editing && (
          <button type="button" className="btn danger" onClick={() => (confirm ? save() : ask(true))}>
            <Trash2 size={16} />
            {confirm ? 'Confirm removal' : 'Remove set'}
          </button>
        )}
      </form>
    </Modal>
  )
}
