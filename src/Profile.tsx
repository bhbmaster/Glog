import { useState, type FormEvent } from 'react'
import { Check, Eye, Ruler, Scale } from 'lucide-react'
import Modal from './Modal'
import { containsApiKey } from './aiRequest'
import { heightCm, latestBody, weightIn, formatHeight } from './body'
import { convert, day, iso, uid, type Entry, type Props, type Unit } from './model'
import './profile.css'

const rounded = (n: number) => Number(n.toFixed(4))
const clock = (d: Date) =>
  String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
const shortDate = (entry?: Entry) =>
  entry
    ? new Date(entry.date + 'T12:00:00').toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'No reading yet'

export default function Profile({
  log,
  update,
  toast,
  onClose,
  initialDate,
}: Props & { onClose: () => void; initialDate?: string }) {
  const [reveal, setReveal] = useState(false)
  const [name, setName] = useState(log.settings.displayName ?? '')
  const [date, setDate] = useState(() => (initialDate && initialDate < day() ? initialDate : day()))
  const [time, setTime] = useState(() => clock(new Date()))
  const [unit, setUnit] = useState(log.settings.unit)
  const [metric, setMetric] = useState(log.settings.unit === 'kg')
  const [weight, setWeight] = useState('')
  const [cm, setCm] = useState('')
  const [feet, setFeet] = useState('')
  const [inches, setInches] = useState('')
  const [error, setError] = useState('')
  if (log.settings.hidePrivate && !reveal)
    return (
      <Modal title="Profile" onClose={onClose}>
        <div className="stack">
          <p className="muted">
            Private entries are hidden. Show your name and measurements until you close this window.
          </p>
          <button className="btn" onClick={() => setReveal(true)}>
            <Eye size={17} /> Show profile once
          </button>
        </div>
      </Modal>
    )

  const latest = latestBody(log.entries)
  const lastWeight = latest.weight && weightIn(latest.weight, unit)
  const lastHeight = latest.height && heightCm(latest.height)
  const hasHeight = metric ? !!cm : !!(feet || inches)
  const hasReading = !!weight || hasHeight
  const displayName = name.trim()
  const nameChanged = displayName !== (log.settings.displayName ?? '')
  const enteredHeight = metric ? Number(cm) : rounded((Number(feet) * 12 + Number(inches)) * 2.54)
  function changeUnit(next: Unit) {
    if (next === unit) return
    if (weight) setWeight(String(rounded(convert(Number(weight), unit, next))))
    setUnit(next)
    setError('')
  }
  function changeHeight(next: boolean) {
    if (metric === next) return
    if (next) setCm(hasHeight ? String(enteredHeight) : '')
    else {
      const total = rounded(enteredHeight / 2.54)
      setFeet(hasHeight ? String(Math.floor(total / 12)) : '')
      setInches(hasHeight ? String(rounded(total % 12)) : '')
    }
    setMetric(next)
    setError('')
  }
  function commit(rows: Entry[]) {
    if (!rows.length && !nameChanged) return setError('These measurements are already logged for that date.')
    const saved = update((draft) => {
      if (nameChanged) {
        if (displayName) draft.settings.displayName = displayName
        else delete draft.settings.displayName
      }
      draft.entries.push(...rows)
    })
    if (!saved) return setError('Could not save. Your changes are still here.')
    toast(
      nameChanged ? 'Profile saved' : rows.length === 2 ? 'Weight and height saved' : rows[0].name + ' saved',
    )
    onClose()
  }
  function save(event: FormEvent) {
    event.preventDefault()
    if (containsApiKey(displayName)) return setError('Remove the API key from your display name.')
    if (!hasReading) {
      if (nameChanged) commit([])
      return
    }
    if (!date || date > day()) return setError('Choose today or an earlier date.')
    if ((weight && Number(weight) <= 0) || (hasHeight && enteredHeight <= 0))
      return setError('Enter a positive measurement or leave the field blank.')
    const updated = iso()
    const now = new Date(updated)
    const recorded = date === day(now) && time === clock(now) ? now : new Date(date + 'T' + time)
    if (clock(recorded) !== time || day(recorded) !== date)
      return setError('This time is unavailable on that date. Choose a different local time.')
    if (recorded > now) return setError('Choose a time that has already passed.')
    const previous = latestBody(log.entries, date, recorded.toISOString())
    const rows: Entry[] = []
    function add(name: string, amount: number, unit: string) {
      rows.push({
        kind: 'body',
        name,
        date,
        time: recorded.toISOString(),
        updated,
        id: uid(),
        amount,
        unit,
      })
    }
    if (weight && !(previous.weight?.date === date && same(weightIn(previous.weight, unit), Number(weight))))
      add('Body weight', Number(weight), unit)
    if (hasHeight && !(previous.height?.date === date && same(heightCm(previous.height), enteredHeight)))
      add('Height', enteredHeight, 'cm')
    commit(rows)
  }
  return (
    <Modal title="Profile" onClose={onClose}>
      <form className="pf-form stack" onSubmit={save} onChange={() => setError('')}>
        <label className="field">
          Display name (optional)
          <input
            type="text"
            autoComplete="nickname"
            maxLength={60}
            value={name}
            placeholder="Name or nickname"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="pf-latest" aria-label="Latest measurements">
          <div>
            <span>
              <Scale size={16} /> Body weight
            </span>
            <strong>
              {lastWeight == null
                ? '—'
                : lastWeight.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' ' + unit}
            </strong>
            <small>{shortDate(latest.weight)}</small>
          </div>
          <div>
            <span>
              <Ruler size={16} /> Height
            </span>
            <strong>{lastHeight == null ? '—' : formatHeight(lastHeight, metric ? 'kg' : 'lb')}</strong>
            <small>{shortDate(latest.height)}</small>
          </div>
        </div>
        <div className="pf-row">
          <label className="field">
            Body weight
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              max="100000"
              value={weight}
              placeholder={unit}
              onChange={(e) => setWeight(e.target.value)}
            />
          </label>
          <div className="pf-units" role="group" aria-label="Weight unit">
            {(['lb', 'kg'] as const).map((u) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => changeUnit(u)}>
                {u}
              </button>
            ))}
          </div>
        </div>
        <div className="pf-row">
          {metric ? (
            <label className="field">
              Height (cm)
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max="10000"
                value={cm}
                placeholder="cm"
                onChange={(e) => setCm(e.target.value)}
              />
            </label>
          ) : (
            <div className="pf-height">
              <label className="field">
                Feet
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="328"
                  value={feet}
                  placeholder="ft"
                  onChange={(e) => setFeet(e.target.value)}
                />
              </label>
              <label className="field">
                Inches
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max="11.9999"
                  value={inches}
                  placeholder="in"
                  onChange={(e) => setInches(e.target.value)}
                />
              </label>
            </div>
          )}
          <div className="pf-units" role="group" aria-label="Height unit">
            <button type="button" aria-pressed={!metric} onClick={() => changeHeight(false)}>
              ft/in
            </button>
            <button type="button" aria-pressed={metric} onClick={() => changeHeight(true)}>
              cm
            </button>
          </div>
        </div>
        {hasReading && (
          <div className="pf-date">
            <label className="field">
              Measurement date
              <input
                type="date"
                min="0001-01-01"
                max={day()}
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="field">
              Time
              <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
        )}
        <p className="muted pf-note">
          Your name is saved in settings. Weight and height are optional readings you can edit in Daily.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={!nameChanged && !hasReading}>
          <Check size={18} /> {nameChanged || !hasReading ? 'Save profile' : 'Save measurements'}
        </button>
      </form>
    </Modal>
  )
}

function same(previous: number | undefined, current: number) {
  return previous !== undefined && Math.abs(previous - current) < 0.0005
}
