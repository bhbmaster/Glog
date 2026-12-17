import { useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Timer } from 'lucide-react'
import type { ActivityChoice } from './activities'
import { paceText, speedText } from './activityMetrics'
import { day, iso, uid, type ActivityDetails, type Props, type Session } from './model'
import Modal from './Modal'
import './activitylog.css'

type ActivityLogProps = Props & {
  choice: ActivityChoice
  initialDate?: string
  existing?: Session
  onClose: () => void
}
type Measure = Exclude<keyof ActivityDetails, 'category' | 'mode' | 'distanceUnit' | 'elevationUnit'>
type Format = NonNullable<ActivityDetails['mode']>
const titles: Record<Format, string> = {
  practice: 'Practice',
  game: 'Game',
  race: 'Race',
  training: 'Training',
}
const intervals = ['steps', 'floors', 'intervals']
const maxValue = Number.MAX_SAFE_INTEGER

export default function ActivityLog({
  choice,
  initialDate,
  existing,
  onClose,
  log,
  update,
  toast,
}: ActivityLogProps) {
  const prior = existing?.activity
  const [name, setName] = useState(existing?.name ?? choice.name)
  const [date, setDate] = useState(
    existing?.date ?? (initialDate && initialDate < day() ? initialDate : day()),
  )
  const [note, setNote] = useState(existing?.note ?? '')
  const [info, setInfo] = useState<ActivityDetails>(
    () =>
      prior ?? {
        category: choice.category,
        ...(choice.mode ? { mode: choice.mode } : {}),
      },
  )
  const duration = existing?.seconds
  const [minutes, setMinutes] = useState(duration == null ? '' : String(Math.floor(duration / 60)))
  const [seconds, setSeconds] = useState(duration == null ? '' : String(Number((duration % 60).toFixed(9))))
  const metric = log.settings.unit === 'kg'
  const [distanceUnit, setDistanceUnit] = useState<ActivityDetails['distanceUnit']>(
    prior?.distanceUnit ??
      (prior?.distance != null
        ? undefined
        : /sprint|swimm|rowing/i.test(choice.name)
          ? 'm'
          : metric
            ? 'km'
            : 'mi'),
  )
  const [elevationUnit, setElevationUnit] = useState<ActivityDetails['elevationUnit']>(
    prior?.elevationUnit ?? (prior?.elevation != null ? undefined : metric ? 'm' : 'ft'),
  )
  const [error, setError] = useState('')
  const saved = useRef(false)
  const sport = info.category === 'sport'
  const title = name.trim() || choice.name.trim()
  const stairs = /stair|stepper/i.test(title)
  const bike = /cycl|bik/i.test(title)
  const machine = stairs || /elliptical|machine|treadmill|stationary|air bike|row/i.test(title)
  const onFoot = /run|jog|walk|sprint|hiking|ruck|obstacle|treadmill/i.test(title)
  const focusDistance = !sport && !stairs && !/^(jump rope|hiit|dance)$/i.test(title)
  const formats: Format[] = sport ? ['practice', 'game', 'training'] : ['training', 'race']
  const priorMode = prior?.mode ?? choice.mode
  if (priorMode && !formats.includes(priorMode)) formats.push(priorMode)

  const activity = { ...info }
  if (activity.distance != null && distanceUnit) activity.distanceUnit = distanceUnit
  else delete activity.distanceUnit
  if (activity.elevation != null && elevationUnit) activity.elevationUnit = elevationUnit
  else delete activity.elevationUnit
  const elapsed = minutes || seconds ? Number(minutes) * 60 + Number(seconds) : undefined
  const rate = bike ? speedText(activity, elapsed) : paceText(activity, elapsed)

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saved.current) return
    if (!title) return setError('Enter an activity name.')
    if (!date || date > day()) return setError('Choose today or an earlier date.')
    if (elapsed != null && (!Number.isFinite(elapsed) || elapsed > maxValue))
      return setError('Check the duration or leave it blank.')
    if (existing && !log.workouts.some((s) => s.id === existing.id))
      return setError('This activity no longer exists. Close the form and reopen the log.')
    const next: Session = {
      ...existing,
      id: existing?.id ?? uid(),
      date,
      name: title,
      activity,
      exercises: existing?.exercises ?? [],
      updated: iso(),
    }
    if (elapsed == null) delete next.seconds
    else next.seconds = elapsed
    if (note.trim()) next.note = note.trim()
    else delete next.note
    if (
      !update((draft) => {
        if (existing) {
          const index = draft.workouts.findIndex((s) => s.id === existing.id)
          if (index < 0) throw new Error('Activity no longer exists.')
          draft.workouts[index] = next
        } else draft.workouts.push(next)
      })
    ) {
      setError('Couldn’t save. Your activity details are still here.')
      return
    }
    saved.current = true
    onClose()
    toast(existing ? 'Activity updated' : 'Activity logged')
  }

  function field(key: Measure, label: string) {
    const whole = intervals.includes(key)
    return (
      <label className="field" key={key}>
        {label}
        <input
          type="number"
          inputMode={whole ? 'numeric' : 'decimal'}
          min={key === 'avgHeartRate' ? 1 : 0}
          max={key === 'effort' ? 10 : key === 'watts' ? 1000000 : maxValue}
          step={whole ? 1 : 'any'}
          placeholder="—"
          value={info[key] ?? ''}
          onInvalid={(e) => e.currentTarget.closest('details')?.setAttribute('open', '')}
          onChange={(e) => {
            const value = e.target.valueAsNumber
            const next = { ...info }
            if (Number.isFinite(value)) next[key] = value
            else delete next[key]
            setInfo(next)
          }}
        />
      </label>
    )
  }

  const distance = (
    <div className="al-unit">
      {field('distance', 'Distance')}
      <label className="field">
        Unit
        <select
          aria-label="Distance unit"
          value={distanceUnit ?? ''}
          required={info.distance != null}
          onChange={(e) => setDistanceUnit(e.target.value as ActivityDetails['distanceUnit'])}
          onInvalid={(e) => e.currentTarget.closest('details')?.setAttribute('open', '')}
        >
          {!distanceUnit && <option value="">—</option>}
          {['mi', 'km', 'm', 'yd'].map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </label>
    </div>
  )
  const mode = (
    <div className="al-mode" role="group" aria-label="Session type">
      {formats.map((format) => (
        <button
          className="btn"
          type="button"
          key={format}
          aria-pressed={info.mode === format}
          onClick={() => {
            const next = { ...info }
            if (next.mode === format) delete next.mode
            else next.mode = format
            setInfo(next)
          }}
        >
          {titles[format]}
        </button>
      ))}
    </div>
  )

  return (
    <Modal title={existing ? 'Edit activity' : sport ? 'Log a sport' : 'Log cardio'} onClose={onClose}>
      <form className="al-form stack" onSubmit={save} onChange={() => setError('')}>
        <div className="al-basics">
          <label className="field">
            Activity
            <input
              value={name}
              maxLength={160}
              placeholder={choice.name || 'Activity name'}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            Date
            <input
              type="date"
              required
              min="0001-01-01"
              max={day()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        {sport && mode}
        <div className="al-time">
          <div className="between">
            <h3>
              <Timer size={16} /> Duration
            </h3>
            <span className="muted">Optional</span>
          </div>
          <div className="al-clock">
            <label>
              <input
                type="number"
                inputMode="numeric"
                aria-label="Minutes"
                value={minutes}
                placeholder="—"
                min="0"
                max={Math.floor(maxValue / 60)}
                step="1"
                onChange={(e) => setMinutes(e.target.value)}
              />
              <span>min</span>
            </label>
            <label>
              <input
                type="number"
                inputMode="decimal"
                aria-label="Seconds"
                value={seconds}
                placeholder="—"
                min="0"
                max="59.999999999"
                step="any"
                onChange={(e) => setSeconds(e.target.value)}
              />
              <span>sec</span>
            </label>
          </div>
          <div className="al-shortcuts">
            {[15, 30, 45, 60].map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={Number(minutes) === n && !Number(seconds)}
                onClick={() => {
                  setMinutes(Number(minutes) === n && !Number(seconds) ? '' : String(n))
                  setSeconds('')
                  setError('')
                }}
              >
                {n} min
              </button>
            ))}
          </div>
        </div>
        {focusDistance && distance}
        {stairs && (
          <div className="gl-grid2">
            {field('floors', 'Floors')}
            {field('steps', 'Steps')}
          </div>
        )}
        {rate && (
          <div className="al-rate between" role="status">
            <span>{bike ? 'Average speed' : 'Average pace'}</span>
            <strong className="num">{rate}</strong>
          </div>
        )}
        <details className="al-more">
          <summary>
            More details &amp; notes <ChevronDown size={17} />
          </summary>
          <div className="stack">
            {!sport && mode}
            {!focusDistance && distance}
            <div className="gl-grid2">
              {field('calories', 'Calories (kcal)')}
              {field('avgHeartRate', 'Avg. heart rate (bpm)')}
              {field('effort', 'Effort (0–10)')}
              {field('intervals', 'Intervals')}
              {!stairs && (onFoot || info.steps != null) && field('steps', 'Steps')}
              {!stairs && info.floors != null && field('floors', 'Floors')}
              {(machine || info.level != null) && field('level', 'Machine level')}
              {(bike || machine || onFoot || info.watts != null) && field('watts', 'Power (W)')}
            </div>
            {(!sport || info.elevation != null) && (
              <div className="al-unit">
                {field('elevation', 'Elevation gain')}
                <label className="field">
                  Unit
                  <select
                    aria-label="Elevation unit"
                    value={elevationUnit ?? ''}
                    required={info.elevation != null}
                    onChange={(e) => setElevationUnit(e.target.value as ActivityDetails['elevationUnit'])}
                    onInvalid={(e) => e.currentTarget.closest('details')?.setAttribute('open', '')}
                  >
                    {!elevationUnit && <option value="">—</option>}
                    <option>ft</option>
                    <option>m</option>
                  </select>
                </label>
              </div>
            )}
            <label className="field">
              Notes
              <textarea value={note} rows={2} maxLength={4000} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
        </details>
        <div className="al-save">
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="btn primary">
            <Check size={18} />
            {existing ? 'Save changes' : 'Save activity'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
