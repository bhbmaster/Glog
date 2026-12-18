import {
  recordedMovements,
  loggedSeconds,
  activityLabel,
  activitySummary,
  unmeasuredSets,
  timedSummary,
  timedCardioSeconds,
} from './stats'
import ActivityLog from './ActivityLog'
import ExercisePicker from './ExercisePicker'
import type { ActivityChoice } from './activities'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Activity,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Dumbbell,
  Eye,
  EyeOff,
  FlaskConical,
  Moon,
  NotebookPen,
  Pencil,
  Pill,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
  Utensils,
  type LucideIcon,
} from 'lucide-react'
import { day, iso, uid, volume, type Entry, type Props, type Session, type Unit } from './model'
import Modal from './Modal'
import FoodPhoto from './FoodPhoto'
import { editedNutrient } from './food'
import { MeasurementActions, type OpenMeasurements } from './MeasurementDialog'
import './daily.css'

type Kind = Entry['kind']
type JournalProps = Props & {
  openMeasurements: OpenMeasurements
  openVisit: (date: string) => void
  initialDate?: string
  openSession: (id: string) => void
  openProfile: (date: string) => void
}
const kinds: Record<Kind, { label: string; icon: LucideIcon; name: string; hint: string }> = {
  meal: { label: 'Meal', icon: Utensils, name: 'Meal or food', hint: 'Chicken rice bowl' },
  supplement: { label: 'Supplement', icon: Pill, name: 'Item name', hint: 'Add any item' },
  body: { label: 'Body', icon: Scale, name: 'Measurement', hint: 'Body weight' },
  sleep: { label: 'Sleep', icon: Moon, name: 'Sleep type', hint: 'Sleep' },
  lab: { label: 'Lab', icon: FlaskConical, name: 'Marker', hint: 'Ferritin' },
  cycle: { label: 'Cycle', icon: CalendarRange, name: 'Cycle or phase', hint: 'Any custom phase' },
  note: { label: 'Note', icon: NotebookPen, name: 'Title', hint: 'How did today feel?' },
  activity: { label: 'Activity note', icon: Activity, name: 'Activity', hint: 'Evening walk' },
}
const nutrients = ['calories', 'protein', 'carbs', 'fat', 'fiber'] as const
const nutrientNames = {
  calories: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  fiber: 'Fiber',
}
const originLabels = {
  manual: 'Edited',
  estimate: 'AI estimate',
  USDA: 'USDA estimate',
  label: 'Label',
  mixed: 'Mixed sources',
}
const publicKinds: Kind[] = ['meal', 'activity']
const shortcuts: Kind[] = ['meal', 'supplement', 'body']
const listFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
const pretty = (n: number) => listFormat.format(n)
const localDate = (date: string) => new Date(date + 'T12:00:00')
function move(date: string, n: number) {
  const d = localDate(date)
  d.setDate(d.getDate() + n)
  return day(d)
}
function clock(time?: string) {
  if (!time) return ''
  const d = new Date(time)
  if (!Number.isFinite(+d)) return ''
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}
function at(date: string, hhmm: string) {
  if (!hhmm) return undefined
  const d = new Date(date + 'T' + hhmm)
  return Number.isFinite(+d) ? d.toISOString() : undefined
}
function stamp(date: string) {
  return day() === date ? iso() : at(date, clock(iso()))
}
const dateTitle = (date: string) =>
  localDate(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
function blankEntry(kind: Kind, date: string, unit: Unit): Entry {
  const e: Entry = { id: uid(), date, kind, name: '', time: stamp(date) }
  if (kind === 'body') return { ...e, name: 'Body weight', unit }
  if (kind === 'sleep') return { ...e, name: 'Sleep', unit: 'h' }
  if (kind === 'activity') return { ...e, unit: 'min' }
  if (kind === 'supplement') return { ...e, status: date > day() ? 'planned' : 'taken' }
  return e
}
const key = (e: Entry) => e.name.trim().toLocaleLowerCase()
const quantity = (e: Entry) =>
  e.amount === undefined ? '' : [(e.qualifier || '') + String(e.amount), e.unit].filter(Boolean).join(' ')
const orderTime = (time?: string) => (time ? Date.parse(time) : -Infinity)
const recentFirst = (a: Entry, b: Entry) =>
  b.date.localeCompare(a.date) ||
  orderTime(b.time) - orderTime(a.time) ||
  orderTime(b.updated) - orderTime(a.updated)
function loggedMeal(e: Entry) {
  return e.kind === 'meal' && e.status !== 'planned' && e.status !== 'skipped'
}
function recent(entries: Entry[], kind: Kind, date: string) {
  const map = new Map<string, Entry>()
  const sorted = entries.filter((e) => e.date <= date && e.kind === kind).sort(recentFirst)
  for (const e of sorted) if (!map.has(key(e))) map.set(key(e), e)
  return Array.from(map.values())
}
function describe(e: Entry) {
  const details = [quantity(e)]
  if (e.kind === 'meal') {
    if (!loggedMeal(e)) details.push(e.status === 'skipped' ? 'Skipped' : 'Planned')
    if (e.calories !== undefined) details.push(pretty(e.calories) + ' kcal')
    if (e.protein !== undefined) details.push(pretty(e.protein) + ' g protein')
    if (e.estimated) details.push('Estimated')
  }
  if (e.kind === 'supplement')
    details.push(e.status === 'skipped' ? 'Skipped' : e.status === 'planned' ? 'Planned' : 'Taken')
  if (e.kind === 'cycle') details.push(e.endDate ? 'Through ' + dateTitle(e.endDate) : 'Open end')
  if (e.kind === 'lab')
    details.push(...[e.lab, e.range && 'Range ' + e.range, e.flag].filter((x): x is string => !!x))
  if (e.note) details.push(e.note)
  return details.filter(Boolean).join(' · ') || kinds[e.kind].label
}
function workoutDetails(s: Session, unit: Unit) {
  if (s.activity) return activitySummary(s)
  const extra = unmeasuredSets(s)
  const timed = timedSummary(s)
  const sets = s.exercises.flatMap((m) => m.sets.map((item) => volume(m, item, unit)))
  const v = sets.reduce((a, b) => a + b, 0)
  const seconds = loggedSeconds(s)
  const minutes = seconds == null ? undefined : Math.round(seconds / 60)
  return [
    s.active
      ? 'In progress'
      : sets.length
        ? 'Workout'
        : s.exercises.length
          ? recordedMovements(s)
              .filter((m) => !m.targetSeconds)
              .map((m) => m.name)
              .join(' · ')
          : 'Visit only',
    sets.length ? sets.length + ' set' + (sets.length === 1 ? '' : 's') : '',
    extra ? extra + (extra === 1 ? ' counted set' : ' counted sets') : '',
    v
      ? pretty(v) + ' ' + unit + ' lifted'
      : sets.length
        ? s.exercises.reduce((n, m) => n + m.sets.reduce((total, set) => total + set.reps, 0), 0) + ' reps'
        : '',
    s.exercises.some((m) => m.sets.some((row) => row.type === 'warmup')) ? 'incl. warm-ups' : '',
    timed,
    minutes && seconds !== timedCardioSeconds(s) ? minutes + (timed ? ' min total' : ' min') : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function Nutrition({
  meals,
  previous,
  repeat,
}: {
  meals: Entry[]
  previous: Entry[]
  repeat: (e: Entry) => void
}) {
  const [more, setMore] = useState(false)
  const incomplete = meals.some((e) => nutrients.some((n) => e[n] === undefined))
  return (
    <section className="panel dj-nutrition">
      <h2>Nutrition</h2>
      <div className="dj-totals">
        {nutrients.map((n) => {
          const values = meals.flatMap((e) => (e[n] === undefined ? [] : [e[n]!]))
          const total = values.reduce((a, b) => a + b, 0)
          return (
            <div className={'dj-total dj-' + n} key={n}>
              <span>{nutrientNames[n]}</span>
              <strong>
                {values.length ? pretty(total) : '—'} <small>{n === 'calories' ? 'kcal' : 'g'}</small>
              </strong>
              {values.length > 0 && values.length < meals.length && (
                <small className="muted">
                  {values.length}/{meals.length} meals
                </small>
              )}
            </div>
          )
        })}
      </div>
      {meals.length > 0 && (
        <p className="dj-sum muted">
          {meals.length} meal{meals.length === 1 ? '' : 's'} logged
          {meals.some((e) => e.estimated) ? ' · Includes estimates' : ''}
          {incomplete ? ' · Partial totals, some values missing' : ''}
        </p>
      )}
      {previous.length > 0 ? (
        <div className="dj-repeats">
          <div className="between">
            <span className="eyebrow">Repeat a meal</span>
            {previous.length > 3 && (
              <button className="dj-text" aria-expanded={more} onClick={() => setMore(!more)}>
                {more ? 'Show less' : 'Show all'}
              </button>
            )}
          </div>
          <div className="row">
            {previous.slice(0, more ? undefined : 3).map((e) => (
              <button
                key={e.id}
                className="btn dj-repeater"
                onClick={() => repeat(e)}
                aria-label={'Repeat ' + e.name + (quantity(e) ? ', ' + quantity(e) : '')}
              >
                <Plus size={16} />
                <span>
                  {e.name}
                  {quantity(e) && <small> · {quantity(e)}</small>}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="dj-foot muted">
          Tap <b>Meal</b> to add a name, photo or nutrition details. Tap a recent meal here to repeat it.
        </p>
      )}
    </section>
  )
}

function Supplements({
  items,
  date,
  edit,
  quick,
}: {
  items: Entry[]
  date: string
  edit: (e: Entry) => void
  quick: (e: Entry, status: 'taken' | 'skipped') => void
}) {
  const [more, setMore] = useState(false)
  return (
    <section className="panel">
      <h2>Supplements</h2>
      {!items.length ? (
        <p className="dj-foot muted">
          Tap <b>Supplement</b> to add an item. Next time, tap <b>Log</b> or <b>Skip</b> here.
        </p>
      ) : (
        <>
          <p className="dj-minor muted">Recent items · {dateTitle(date)}</p>
          {items.slice(0, more ? undefined : 5).map((e) => {
            const done = e.date === date && e.status !== 'planned'
            return (
              <div className="dj-checkline" key={e.id}>
                <div>
                  <strong>{e.name}</strong>
                  <div className="muted dj-small">
                    {[
                      quantity(e),
                      e.date === date ? clock(e.time) : '',
                      e.date === date && e.status === 'planned' ? 'Planned' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                {done ? (
                  <button
                    className={'btn ghost dj-check ' + (e.status === 'skipped' ? '' : 'taken')}
                    onClick={() => edit(e)}
                    aria-label={'Edit ' + e.name}
                  >
                    {e.status === 'skipped' ? (
                      'Skipped'
                    ) : (
                      <>
                        <CircleCheck size={17} /> Taken
                      </>
                    )}
                  </button>
                ) : date > day() ? (
                  <button
                    className="btn"
                    onClick={() =>
                      edit({
                        ...e,
                        id: e.date === date ? e.id : uid(),
                        date,
                        status: 'planned',
                        time: at(date, clock(e.time)),
                      })
                    }
                  >
                    Plan
                  </button>
                ) : (
                  <div className="dj-actions">
                    <button
                      className="btn ghost"
                      onClick={() => quick(e, 'skipped')}
                      aria-label={'Skip ' + e.name}
                    >
                      Skip
                    </button>
                    <button
                      className="btn"
                      onClick={() =>
                        e.amount !== undefined && !e.unit
                          ? edit({
                              ...e,
                              id: e.date === date ? e.id : uid(),
                              date,
                              status: 'taken',
                              time: stamp(date),
                            })
                          : quick(e, 'taken')
                      }
                      aria-label={'Log ' + e.name + ' ' + quantity(e)}
                    >
                      <Check size={16} /> Log
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          {items.length > 5 && (
            <button className="dj-text" aria-expanded={more} onClick={() => setMore(!more)}>
              {more ? 'Show less' : 'Show all ' + items.length}
            </button>
          )}
        </>
      )}
    </section>
  )
}

type Change = { entry: Entry; previous?: Entry; deleted?: boolean }
export default function Daily({
  log,
  update,
  toast,
  initialDate,
  openSession,
  openProfile,
  openMeasurements,
  openVisit,
}: JournalProps) {
  const [date, setDate] = useState(initialDate || day())
  const [picking, setPicking] = useState(false)
  const [library, browse] = useState(false)
  const [activity, setActivity] = useState<ActivityChoice>()
  const [editing, setEditing] = useState<Entry>()
  const [undo, setUndo] = useState<Change>()
  const lastTap = useRef({ id: '', at: 0 })
  const hidden = !!log.settings.hidePrivate
  const entries = useMemo(
    () => log.entries.filter((e) => e.date === date && (!hidden || publicKinds.includes(e.kind))),
    [log.entries, date, hidden],
  )
  const meals = entries.filter(loggedMeal)
  const previous = useMemo(() => recent(log.entries.filter(loggedMeal), 'meal', date), [log.entries, date])
  const items = useMemo(
    () => (hidden ? [] : recent(log.entries, 'supplement', date)),
    [log.entries, date, hidden],
  )
  const cycles = hidden
    ? []
    : log.entries
        .filter((e) => e.kind === 'cycle' && e.date <= date && (!e.endDate || date <= e.endDate))
        .sort(recentFirst)
  const workouts = log.workouts.filter((w) => w.date === date)
  const timeline = [
    ...entries.map((e) => ({ type: 'entry' as const, id: e.id, time: e.time || '', item: e })),
    ...workouts.map((s) => ({ type: 'workout' as const, id: s.id, time: s.start || '', item: s })),
  ].sort((a, b) => orderTime(b.time) - orderTime(a.time))
  useEffect(() => {
    if (initialDate) setDate(initialDate)
  }, [initialDate])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(undefined), 10000)
    return () => clearTimeout(t)
  }, [undo])
  function go(d: string) {
    if (!d || d < '0001-01-01' || d > '9999-12-31' || day(localDate(d)) !== d) return
    setDate(d)
    setUndo(undefined)
  }
  function create(kind: Kind) {
    setPicking(false)
    setEditing(blankEntry(kind, date, log.settings.unit))
  }
  function save(entry: Entry, deleted = false, quickAdd = false) {
    const previous = log.entries.find((e) => e.id === entry.id)
    const next = { ...entry, updated: iso() }
    if (
      !update((d) => {
        const row = d.entries.findIndex((e) => e.id === entry.id)
        if (deleted) {
          if (row >= 0) d.entries.splice(row, 1)
          d.deleted[entry.id] = iso()
        } else {
          if (row < 0) d.entries.push(next)
          else d.entries[row] = next
          delete d.deleted[entry.id]
        }
      })
    )
      return false
    setEditing(undefined)
    if (
      !deleted &&
      next.date !== date &&
      !(next.kind === 'cycle' && next.date <= date && (!next.endDate || next.endDate >= date))
    )
      setDate(next.date)
    if (deleted || quickAdd) setUndo({ entry: next, previous, deleted })
    else {
      setUndo(undefined)
      toast(previous ? 'Entry updated' : 'Entry logged')
    }
    return true
  }
  function quick(e: Entry, status?: 'taken' | 'skipped') {
    const tapKey = [e.kind, key(e), date].join('|')
    if (lastTap.current.id === tapKey && Date.now() - lastTap.current.at < 850) return
    lastTap.current = { id: tapKey, at: Date.now() }
    const plan = e.kind === 'supplement' && e.date === date && e.status === 'planned'
    if (
      status === 'taken' &&
      entries.some(
        (x) =>
          x.kind === 'supplement' && x.id !== e.id && key(x) === key(e) && (x.status || 'taken') === 'taken',
      )
    ) {
      setEditing({ ...e, id: plan ? e.id : uid(), date, time: stamp(date), status })
      return
    }
    const { id: _id, source: _source, updated: _updated, ...fields } = e
    save(
      {
        ...fields,
        id: plan ? e.id : uid(),
        note: e.kind === 'meal' || plan ? e.note : undefined,
        source: e.kind === 'meal' || plan ? e.source : undefined,
        date,
        time: stamp(date),
        status,
      },
      false,
      true,
    )
  }
  function revert() {
    if (!undo) return
    lastTap.current = { id: '', at: 0 }
    const { entry, previous } = undo
    if (
      !update((d) => {
        const i = d.entries.findIndex((e) => e.id === entry.id)
        if (previous) {
          const original = { ...previous, updated: iso() }
          if (i < 0) d.entries.push(original)
          else d.entries[i] = original
          delete d.deleted[entry.id]
        } else if (i >= 0) {
          d.entries.splice(i, 1)
          d.deleted[entry.id] = iso()
        }
      })
    )
      return
    setUndo(undefined)
  }
  function toggle() {
    if (
      !update((d) => {
        d.settings.hidePrivate = !hidden
      })
    )
      return
    setUndo(undefined)
    setEditing(undefined)
    setPicking(false)
  }
  const addKinds = hidden ? publicKinds : (Object.keys(kinds) as Kind[])
  return (
    <div className="dj stack">
      <div className="page-title dj-title">
        <h1>Daily log</h1>
        <div className="row">
          <button
            className="btn ghost"
            aria-pressed={hidden}
            aria-label={hidden ? 'Show private entries' : 'Hide private entries'}
            onClick={toggle}
          >
            {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
            <span>{hidden ? 'Show private' : 'Hide private'}</span>
          </button>
          <button className="btn primary" onClick={() => setPicking(true)}>
            <Plus size={18} /> Add entry
          </button>
        </div>
      </div>
      <div className="between dj-tools">
        <div className="between dj-date-row">
          <div className="dj-date-nav">
            <button className="icon-btn" aria-label="Previous day" onClick={() => go(move(date, -1))}>
              <ChevronLeft size={19} />
            </button>
            <label className="dj-date">
              <CalendarDays size={17} />
              <span>
                {localDate(date).toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              <input
                type="date"
                aria-label="Select date"
                value={date}
                min="0001-01-01"
                max="9999-12-31"
                onClick={(event) => {
                  try {
                    event.currentTarget.showPicker()
                  } catch {
                    /* Native date control fallback */
                  }
                }}
                onChange={(event) => go(event.target.value)}
              />
            </label>
            <button className="icon-btn" aria-label="Next day" onClick={() => go(move(date, 1))}>
              <ChevronRight size={19} />
            </button>
          </div>
          <button className="btn ghost" disabled={date === day()} onClick={() => go(day())}>
            Today
          </button>
        </div>
        <div className="dj-shortcuts" role="group" aria-label={'Log for ' + dateTitle(date)}>
          {shortcuts
            .filter((kind) => addKinds.includes(kind))
            .map((kind) => {
              const Icon = kinds[kind].icon
              return (
                <button className="btn" key={kind} onClick={() => create(kind)}>
                  <Icon size={17} />
                  {kind === 'body' ? 'Weight' : kinds[kind].label}
                </button>
              )
            })}
        </div>
      </div>
      {hidden && (
        <div className="dj-privacy">
          <EyeOff size={17} />
          <span>Only meals and training are visible. Hidden entries remain accessible in your data.</span>
        </div>
      )}
      {undo && (!hidden || publicKinds.includes(undo.entry.kind)) && (
        <div className="dj-undo between" role="status">
          <span>
            <Check size={16} />
            {undo.entry.name}{' '}
            {undo.deleted ? 'deleted' : undo.entry.status === 'skipped' ? 'skipped' : 'logged'}
          </span>
          <button className="btn ghost" onClick={revert}>
            <RotateCcw size={16} /> Undo
          </button>
        </div>
      )}
      <div className="dj-columns">
        <div className="dj-stream stack">
          <Nutrition meals={meals} previous={previous} repeat={quick} />
          {!hidden && <MeasurementActions open={openMeasurements} date={date} />}
          <section className="panel dj-timeline">
            <div className="between">
              <h2>Timeline</h2>
              <span className="muted dj-small">
                {timeline.length} {timeline.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            {!timeline.length && (
              <div className="dj-empty">
                <CalendarDays size={23} />
                <span>{date === day() ? 'Nothing logged yet today.' : 'No records for this day.'}</span>
              </div>
            )}
            {timeline.map((row) => {
              const item = row.item
              const Icon =
                row.type === 'entry' ? kinds[row.item.kind].icon : row.item.activity ? Activity : Dumbbell
              const inner = (
                <>
                  <span className="dj-clock">{clock(row.time) || '—'}</span>
                  <div className="dj-type">
                    <Icon size={17} />
                  </div>
                  <div className="dj-entry-text">
                    <strong>{row.type === 'workout' ? activityLabel(row.item) : item.name}</strong>
                    <span>
                      {row.type === 'entry'
                        ? describe(row.item)
                        : workoutDetails(row.item, log.settings.unit)}
                    </span>
                  </div>
                </>
              )
              return row.type === 'entry' ? (
                <button
                  className="dj-event"
                  key={'e' + row.id}
                  onClick={() => setEditing(row.item)}
                  aria-label={'Edit ' + item.name + ' ' + clock(row.time)}
                >
                  {inner}
                  <Pencil size={15} />
                </button>
              ) : (
                <button
                  className="dj-event dj-workout"
                  key={'w' + row.id}
                  onClick={() => openSession(row.id)}
                >
                  {inner}
                  <ChevronRight size={17} />
                </button>
              )
            })}
          </section>
        </div>
        <div className="stack dj-side">
          {!hidden && <Supplements items={items} date={date} edit={setEditing} quick={quick} />}
          <section className="panel">
            <div className="between">
              <h2>Quick log</h2>
              {!hidden && (
                <button className="gl-link" onClick={() => openProfile(date)}>
                  Profile <ChevronRight size={15} />
                </button>
              )}
            </div>
            <div className="dj-keypad">
              <button className="btn" onClick={() => openVisit(date)}>
                <Dumbbell size={17} /> Gym visit
              </button>
              <button className="btn" onClick={() => browse(true)}>
                <Activity size={16} />
                Cardio / sports
              </button>
              {addKinds
                .filter((k) => !shortcuts.includes(k))
                .map((k) => {
                  const Icon = kinds[k].icon
                  return (
                    <button className="btn" key={k} onClick={() => create(k)}>
                      <Icon size={17} />
                      {kinds[k].label}
                    </button>
                  )
                })}
            </div>
          </section>
          {cycles.length > 0 && (
            <section className="panel">
              <h2>Active phases</h2>
              {cycles.map((e) => (
                <button key={e.id} className="dj-phase" onClick={() => setEditing(e)}>
                  <div>
                    <strong>{e.name}</strong>
                    <span>
                      {dateTitle(e.date)} – {e.endDate ? dateTitle(e.endDate) : 'Ongoing'}
                    </span>
                  </div>
                  <Pencil size={15} />
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
      {library && (
        <ExercisePicker
          log={log}
          onClose={() => browse(false)}
          title="Cardio & sports"
          initialArea="cardio"
          activitiesOnly
          onPick={() => {}}
          onActivity={(item) => {
            browse(false)
            setActivity(item)
          }}
        />
      )}
      {activity && (
        <ActivityLog
          log={log}
          update={update}
          toast={toast}
          initialDate={date}
          choice={activity}
          onClose={() => setActivity(undefined)}
        />
      )}
      {picking && (
        <Modal title="Add entry" onClose={() => setPicking(false)}>
          <div className="dj-keypad dj-menu">
            <button
              className="btn"
              onClick={() => {
                setPicking(false)
                openVisit(date)
              }}
            >
              <Dumbbell size={18} /> Gym visit
            </button>
            <button
              className="btn"
              onClick={() => {
                setPicking(false)
                browse(true)
              }}
            >
              <Activity size={16} />
              Cardio / sports
            </button>
            {addKinds.map((k) => {
              const Icon = kinds[k].icon
              return (
                <button className="btn" key={k} onClick={() => create(k)}>
                  <Icon size={18} />
                  {kinds[k].label}
                </button>
              )
            })}
          </div>
        </Modal>
      )}
      {editing && (!hidden || publicKinds.includes(editing.kind)) && (
        <EntryForm
          key={editing.id}
          initial={editing}
          entries={log.entries}
          onClose={() => setEditing(undefined)}
          save={save}
        />
      )}
    </div>
  )
}

type FormProps = {
  initial: Entry
  entries: Entry[]
  onClose: () => void
  save: (e: Entry, deleted?: boolean) => boolean
}
function EntryForm({ initial, entries, onClose, save }: FormProps) {
  const [e, set] = useState(initial)
  const [time, setTime] = useState(clock(initial.time))
  const [confirm, setConfirm] = useState<'delete' | 'duplicate' | undefined>()
  const [error, setError] = useState('')
  const [estimate, setEstimate] = useState(false)
  const [offer, setOffer] = useState<Partial<Entry>>()
  const hasMealInput = useRef(
    !!initial.name || !!initial.note || initial.amount != null || nutrients.some((n) => initial[n] != null),
  )
  function fillMeal(data: Partial<Entry>) {
    patch({
      amount: undefined,
      unit: undefined,
      source: undefined,
      note: undefined,
      calories: undefined,
      protein: undefined,
      carbs: undefined,
      fat: undefined,
      fiber: undefined,
      nutritionSources: undefined,
      estimated: undefined,
      ...data,
    })
    setEstimate(true)
    setOffer(undefined)
  }
  function commit(value: Entry, deleted = false) {
    if (!save(value, deleted)) setError('Could not save this change. Your draft is still here.')
  }
  const { kind } = e
  const exists = entries.some((x) => x.id === initial.id)
  const meta = kinds[kind]
  const label =
    kind === 'body' ? (e.name === 'Body weight' ? 'weight' : 'measurement') : meta.label.toLowerCase()
  function patch(partial: Partial<Entry>) {
    if (kind === 'meal' && !('date' in partial)) hasMealInput.current = true
    set((old) => ({ ...old, ...partial }))
    setConfirm(undefined)
    setError('')
  }
  function text(
    field: 'name' | 'unit' | 'lab' | 'range' | 'method' | 'flag' | 'source',
    label: string,
    placeholder = '',
    required = false,
  ) {
    return (
      <label className="field">
        {label}
        <input
          type="text"
          placeholder={placeholder}
          value={e[field] || ''}
          maxLength={field === 'name' ? 160 : 180}
          required={required}
          onChange={(event) => patch({ [field]: event.target.value || (field === 'name' ? '' : undefined) })}
        />
      </label>
    )
  }
  function number(
    field: 'amount' | (typeof nutrients)[number],
    label: string,
    required = false,
    placeholder = '',
  ) {
    const source = field !== 'amount' ? e.nutritionSources?.[field] : undefined
    const attribution =
      kind === 'meal' && e[field] != null && field !== 'amount'
        ? source === 'mixed' && e.estimated
          ? 'Mixed · estimated'
          : source
            ? originLabels[source]
            : e.estimated
              ? 'Estimated'
              : ''
        : ''
    return (
      <label className="field" key={field}>
        {label}
        <input
          type="number"
          inputMode="decimal"
          min={field === 'amount' && kind === 'lab' ? -Number.MAX_SAFE_INTEGER : 0}
          max={Number.MAX_SAFE_INTEGER}
          step="any"
          placeholder={placeholder}
          value={e[field] ?? ''}
          required={required}
          onChange={(event) => {
            const value = Number.isFinite(event.target.valueAsNumber) ? event.target.valueAsNumber : undefined
            patch(field === 'amount' ? { amount: value } : editedNutrient(e, field, value))
          }}
        />
        {attribution && <span className="dj-attribution">{attribution}</span>}
      </label>
    )
  }
  const note = (
    <label className="field">
      {kind === 'note' ? 'Details' : 'Notes (optional)'}
      <textarea
        rows={kind === 'note' ? 4 : 2}
        value={e.note || ''}
        maxLength={4000}
        onChange={(event) => patch({ note: event.target.value || undefined })}
      />
    </label>
  )
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (
      !e.name.trim() &&
      (kind !== 'meal' || (!e.note?.trim() && e.amount == null && nutrients.every((n) => e[n] == null)))
    ) {
      setError(kind === 'meal' ? 'Add a name, note, portion or any nutrient to log a meal.' : 'Enter a name.')
      return
    }
    if (kind === 'cycle' && e.endDate && e.endDate < e.date) {
      setError('End date must be on or after the start date.')
      return
    }
    if (kind === 'sleep' && e.unit === 'h' && e.amount !== undefined && e.amount > 24) {
      setError('Use 24 hours or less, or change the unit.')
      return
    }
    if (
      ['body', 'sleep', 'supplement', 'activity'].includes(kind) &&
      e.amount !== undefined &&
      !e.unit?.trim()
    ) {
      setError('Enter the unit for this value.')
      return
    }
    if (
      kind === 'supplement' &&
      confirm !== 'duplicate' &&
      (e.status || 'taken') === 'taken' &&
      entries.some(
        (x) =>
          x.kind === 'supplement' &&
          x.date === e.date &&
          x.id !== e.id &&
          x.status !== 'skipped' &&
          x.status !== 'planned' &&
          key(e) === key(x),
      )
    ) {
      setConfirm('duplicate')
      return
    }
    const dtime = time === clock(initial.time) && e.date === initial.date ? initial.time : at(e.date, time)
    if (time && clock(dtime) !== time) {
      setError('This time is unavailable on that date. Choose a different local time.')
      return
    }
    commit({ ...e, name: e.name.trim() || 'Meal', unit: e.unit?.trim() || undefined, time: dtime })
  }
  return (
    <Modal title={(exists ? 'Edit ' : 'Add ') + label} onClose={onClose}>
      {kind === 'meal' && (
        <div className="dj-food">
          <FoodPhoto
            onEstimate={(data) => {
              // A slow scan can finish after a person has started typing.
              if (hasMealInput.current) setOffer(data)
              else fillMeal(data)
            }}
          />
          {offer && (
            <div className="dj-draft">
              <p>
                Replace the meal details with {offer.name || 'this draft'}? Your date and time will stay the
                same.
              </p>
              <div className="gl-buttons">
                <button type="button" className="btn" onClick={() => setOffer(undefined)}>
                  Keep mine
                </button>
                <button type="button" className="btn primary" onClick={() => fillMeal(offer)}>
                  Use draft
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      <form className="dj-form stack" onSubmit={submit}>
        {kind === 'activity' && (
          <button
            type="button"
            className="btn"
            onClick={() => patch({ name: 'Rest day', amount: undefined, unit: undefined })}
          >
            Mark as a rest day
          </button>
        )}
        {estimate && !offer && (
          <p className="dj-notice" role="status">
            Meal filled in. Check the portions and nutrition before saving.
          </p>
        )}
        {text('name', meta.name, meta.hint, kind !== 'meal')}
        {kind === 'meal' && (
          <>
            <div className="dj-field-grid">
              {nutrients.map((n) =>
                number(n, nutrientNames[n] + (n === 'calories' ? ' (kcal)' : ' (g)'), false, '—'),
              )}
            </div>
            <div className="dj-field-grid">
              {number('amount', 'Portion (optional)', false, '1')}
              {text('unit', 'Portion unit', 'serving or g')}
            </div>
            <div className="muted dj-small">
              Enter totals for the full portion. Changing portion details won’t rescale these numbers.
            </div>
            <label className="dj-checkbox">
              <input
                type="checkbox"
                checked={!!e.estimated}
                onChange={(event) => patch({ estimated: event.target.checked || undefined })}
              />{' '}
              Estimated values
            </label>
            {e.source && <span className="dj-small muted">{e.source}</span>}
          </>
        )}
        {kind === 'supplement' && (
          <div className="dj-status" role="group" aria-label="Supplement status">
            {(['taken', 'skipped', 'planned'] as const).map((status) => (
              <button
                type="button"
                key={status}
                className="btn"
                aria-pressed={(e.status || 'taken') === status}
                onClick={() => patch({ status })}
              >
                {status[0]?.toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        )}
        {['body', 'sleep', 'supplement', 'activity'].includes(kind) && (
          <div className="dj-field-grid">
            {number(
              'amount',
              kind === 'sleep'
                ? 'Duration'
                : kind === 'body'
                  ? 'Value'
                  : kind === 'supplement'
                    ? 'Amount (optional)'
                    : 'Amount',
              kind === 'body' || kind === 'sleep',
              kind === 'sleep' ? '7.5' : '',
            )}
            {text('unit', 'Unit', kind === 'supplement' ? 'g, mg, etc.' : '', e.amount !== undefined)}
          </div>
        )}
        {kind === 'lab' && (
          <>
            <div className="dj-lab-value">
              <label className="field">
                Qualifier
                <select
                  value={e.qualifier || ''}
                  onChange={(event) => patch({ qualifier: event.target.value || undefined })}
                >
                  <option value="">=</option>
                  {['<', '>', '≤', '≥', '<=', '>='].map((op) => (
                    <option key={op}>{op}</option>
                  ))}
                </select>
              </label>
              {number('amount', 'Value', true)}
              {text('unit', 'Unit', 'mg/dL')}
            </div>
            <div className="dj-field-grid">
              {text('lab', 'Lab', 'Lab name')}
              {text('range', 'Reference range', 'As printed')}
              {text('method', 'Method', 'As printed')}
              {text('flag', 'Flag', 'As printed')}
            </div>
            {text('source', 'Source (optional)', 'Report or record name')}
          </>
        )}
        {kind === 'note' && note}
        <div className="dj-field-grid dj-dates">
          <label className="field">
            {kind === 'cycle'
              ? 'Start date'
              : kind === 'sleep'
                ? 'Wake date'
                : kind === 'lab'
                  ? 'Collection date'
                  : 'Date'}
            <input
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              required
              value={e.date}
              onChange={(event) => patch({ date: event.target.value })}
            />
          </label>
          {kind === 'cycle' ? (
            <label className="field">
              End (optional)
              <input
                type="date"
                min={e.date}
                max="9999-12-31"
                value={e.endDate || ''}
                onChange={(event) => patch({ endDate: event.target.value || undefined })}
              />
            </label>
          ) : (
            <label className="field">
              Time
              <input
                type="time"
                value={time}
                onChange={(event) => {
                  setTime(event.target.value)
                  setConfirm(undefined)
                }}
              />
            </label>
          )}
        </div>
        {kind !== 'note' && note}
        <div className="dj-footer">
          {error && (
            <p className="dj-error" role="alert">
              {error}
            </p>
          )}
          {confirm === 'duplicate' && (
            <p className="dj-warning" role="alert">
              Already recorded as taken on this day. Save a separate entry?
            </p>
          )}
          {confirm === 'delete' ? (
            <div className="dj-delete">
              <p>Delete this entry?</p>
              <div className="row">
                <button type="button" className="btn" onClick={() => setConfirm(undefined)}>
                  Cancel
                </button>
                <button type="button" className="btn danger" onClick={() => commit(initial, true)}>
                  Delete entry
                </button>
              </div>
            </div>
          ) : (
            <div className="dj-submit">
              {exists && (
                <button
                  className="icon-btn dj-trash"
                  aria-label="Delete entry"
                  type="button"
                  onClick={() => setConfirm('delete')}
                >
                  <Trash2 size={18} />
                </button>
              )}
              <button className="btn ghost" type="button" onClick={onClose}>
                Cancel
              </button>
              <button className="btn primary" type="submit">
                {confirm === 'duplicate' ? 'Save another' : exists ? 'Save changes' : 'Save ' + label}
              </button>
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}
