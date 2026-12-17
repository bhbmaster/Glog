import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Plus, Search } from 'lucide-react'
import {
  day,
  iso,
  match,
  newestSession,
  uid,
  type Log,
  type Movement,
  type Props,
  type Session,
} from './model'
import { loadFor } from './exercises'
import { loadNames } from './picker'
import { movementKey, reportedExercises } from './stats'
import ExercisePicker from './ExercisePicker'
import Modal from './Modal'
import './quicklog.css'

type QuickLogProps = Props & { initialDate?: string; onClose: () => void }

// A picked exercise can include a load and rep target from a previous workout.
// Keep the identity only. A quick visit never implies those sets were done.
function movementOnly({ name, unit, load }: Movement): Movement {
  return { name: name.trim(), unit, load: load ?? 'total', sets: [] }
}

function suggestions(log: Log) {
  const unit = log.settings.unit
  const items: Movement[] = []
  const add = (name: string, load = loadFor(name)) => {
    if (items.some((m) => m.name.toLowerCase() === name.trim().toLowerCase())) return
    items.push(movementOnly({ name, load, unit, sets: [] }))
  }
  add('Bench press')
  add('Dumbbell curl')
  // Include previous visits with just exercise names. In a detailed workout,
  // skip planned movements with no completed sets.
  const history = log.workouts
    .filter((w) => !w.active)
    .reverse()
    .sort(newestSession)
  for (const w of history) {
    for (const m of reportedExercises(w)) {
      if (log.settings.skipSquats && /squat/i.test(m.name)) continue
      add(m.name, m.load ?? 'total')
      if (items.length === 4) return items
    }
  }
  for (const name of ['Pull-up', 'Leg press']) {
    if (items.length < 4) add(name)
  }
  return items
}

function visit(date: string, exercises: Movement[], name: string, minutes: string, note: string): Session {
  return {
    id: uid(),
    date,
    name: name.trim() || 'Gym visit',
    exercises: exercises.map(movementOnly),
    ...(minutes.trim() ? { seconds: Number(minutes) * 60 } : {}),
    ...(note.trim() ? { note: note.trim() } : {}),
    updated: iso(),
  }
}

export default function QuickLog({ log, update, toast, initialDate, onClose }: QuickLogProps) {
  const [date, setDate] = useState(initialDate && initialDate < day() ? initialDate : day())
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState('')
  const [note, setNote] = useState('')
  const [picker, setPicker] = useState(false)
  const [selected, setSelected] = useState<Movement[]>([])
  const [error, setError] = useState('')
  const saved = useRef(false)
  const common = useMemo(() => suggestions(log), [log])
  const choices = [...common, ...selected.filter((m) => !common.some((c) => match(m, c)))]

  function pick(m: Movement) {
    setSelected((previous) => {
      const index = previous.findIndex((s) => match(s, m))
      if (index === -1) return [...previous, movementOnly(m)]
      return previous.map((s, i) => (i === index ? movementOnly(m) : s))
    })
    setPicker(false)
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saved.current) return
    const session = visit(date, selected, name, minutes, note)
    if (!update((draft) => draft.workouts.push(session))) {
      setError('Couldn’t log the visit. Check your details and try again.')
      return
    }
    saved.current = true
    onClose()
    toast('Visit logged')
  }

  return (
    <>
      <Modal title="Log a visit" onClose={onClose}>
        <form className="stack ql-form" onSubmit={save}>
          <label className="ql-date field">
            Visit date
            <input
              type="date"
              required
              min="0001-01-01"
              max={day()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <div>
            <div className="ql-heading between">
              <h3>Exercises</h3>
              <span className="muted" aria-live="polite">
                {selected.length ? selected.length + ' selected' : 'Optional'}
              </span>
            </div>
            <div className="ql-choices" role="group" aria-label="Exercises">
              {choices.map((m) => {
                const chosen = selected.some((s) => match(s, m))
                const variant = choices.some(
                  (other) => other !== m && other.name.toLowerCase() === m.name.toLowerCase(),
                )
                return (
                  <button
                    className="btn"
                    type="button"
                    key={movementKey(m)}
                    aria-pressed={chosen}
                    onClick={() => (chosen ? setSelected(selected.filter((s) => !match(s, m))) : pick(m))}
                  >
                    {chosen ? <Check size={16} /> : <Plus size={16} />}
                    <span>
                      {m.name}
                      {variant && <small>{loadNames[m.load ?? 'total']}</small>}
                    </span>
                  </button>
                )
              })}
              <button type="button" className="btn ql-find" onClick={() => setPicker(true)}>
                <Search size={16} /> Find or create an exercise
              </button>
            </div>
          </div>
          <details className="ql-details">
            <summary>
              Name, duration &amp; notes <ChevronDown size={17} />
            </summary>
            <div className="ql-fields">
              <label className="field">
                Visit name
                <input
                  placeholder="Gym visit"
                  value={name}
                  maxLength={160}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field">
                Minutes
                <input
                  type="number"
                  min="1"
                  max="1440"
                  inputMode="numeric"
                  placeholder="—"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  onInvalid={(e) => e.currentTarget.closest('details')?.setAttribute('open', '')}
                />
              </label>
              <label className="field">
                Notes
                <textarea
                  rows={2}
                  value={note}
                  maxLength={4000}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </div>
          </details>
          {error && <p role="alert">{error}</p>}
          <div className="ql-save">
            <button type="submit" className="btn primary">
              <Check size={18} /> Save visit
            </button>
          </div>
        </form>
      </Modal>
      {picker && <ExercisePicker log={log} onPick={pick} onClose={() => setPicker(false)} />}
    </>
  )
}
