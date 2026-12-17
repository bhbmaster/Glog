import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { day, type Session } from './model'
import { batchPlan } from './batch'
import Modal from './Modal'
import { loadNames } from './picker'

export type Confirmation = {
  plan: ReturnType<typeof batchPlan>
  date: string
  seconds?: number
  counted?: boolean
}
type Options = {
  workout: Session
  running: boolean
  target: number | 'day'
  override?: { weight: number; reps: number }
  duplicate: (date: string) => boolean
  onSave: (data: Confirmation) => boolean
  close: () => void
}
const sets = (n: number) => n + ' ' + (n === 1 ? 'set' : 'sets')

export default function BatchLog({
  workout: w,
  running,
  target,
  override,
  duplicate,
  onSave,
  close,
}: Options) {
  const whole = target === 'day'
  const [rows, setRows] = useState(() => batchPlan(w, target, override).rows)
  const [date, setDate] = useState(running ? w.date : day())
  const [minutes, time] = useState('')
  const [error, issue] = useState('')
  const lock = useRef(false)
  const [skipped, skip] = useState<number[]>([])
  const included = rows.filter((row) => !skipped.includes(row.index))
  const total = included.reduce((v, r) => v + r.count, 0)
  const submit = (counted = false) => {
    if (lock.current) return
    lock.current = true
    if (
      !onSave({
        plan: { rows: included, total },
        date,
        seconds: minutes ? Number(minutes) * 60 : undefined,
        counted,
      })
    ) {
      lock.current = false
      issue('Check the numbers and try again.')
    }
  }
  function change(index: number, key: 'reps' | 'weight', value: string) {
    setRows((rows) =>
      rows.map((r, i) =>
        i === index
          ? { ...r, [key]: value ? Number(value) : key === 'reps' ? NaN : undefined, error: undefined }
          : r,
      ),
    )
  }
  return (
    <Modal title={whole ? 'Log day' : 'Log exercise'} onClose={close}>
      <form
        className="stack batch-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="batch-intro">
          {whole && <h3>{w.name}</h3>}
          <p>
            Confirm only the sets you completed. Existing sets stay as logged.{' '}
            {whole
              ? 'Uncheck any lifts you skipped. This finishes the workout.'
              : 'The workout stays open.'}
          </p>
        </div>
        {whole && !running && (
          <div className="gl-grid2">
            <label className="field">
              Workout date
              <input
                type="date"
                min="0001-01-01"
                max={day()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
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
                onChange={(e) => time(e.target.value)}
              />
            </label>
          </div>
        )}
        {whole && duplicate(date) && (
          <p className="batch-warn">
            You already logged {w.name} on this date. Confirm only if this is a separate workout.
          </p>
        )}
        <div className="batch-list">
          {rows.map((row, i) => {
            const m = w.exercises[row.index]
            const omit = skipped.includes(row.index)
            return (
              <div key={row.index} className={'batch-row' + (omit ? ' batch-skip' : '')}>
                <label className="batch-lift">
                  {whole && (
                    <input
                      type="checkbox"
                      checked={!omit}
                      aria-label={'Include ' + row.name}
                      onChange={() =>
                        skip(omit ? skipped.filter((v) => v !== row.index) : [...skipped, row.index])
                      }
                    />
                  )}
                  <span>
                    <b>{row.name}</b>
                    <small>
                      {omit ? 'Skip remaining sets' : sets(row.count)}
                      {!omit && m.load && m.load !== 'total' ? ' · ' + loadNames[m.load] : ''}
                    </small>
                  </span>
                </label>
                {m.load === 'bodyweight' ? (
                  <span />
                ) : (
                  <label className="field">
                    {m.unit}
                    <input
                      disabled={omit}
                      type="number"
                      step="any"
                      min={m.weight === 0 ? 0 : 0.001}
                      max={100000}
                      inputMode="decimal"
                      aria-label={row.name + ' weight (' + m.unit + ')'}
                      placeholder="Weight"
                      value={row.weight ?? ''}
                      required
                      onChange={(e) => change(i, 'weight', e.target.value)}
                    />
                  </label>
                )}
                <label className="field">
                  Reps
                  <input
                    disabled={omit}
                    type="number"
                    inputMode="numeric"
                    required
                    min={1}
                    max={10000}
                    aria-label={row.name + ' reps per set'}
                    value={Number.isFinite(row.reps) ? row.reps : ''}
                    onChange={(e) => change(i, 'reps', e.target.value)}
                  />
                </label>
              </div>
            )
          })}
        </div>
        <small className="muted">
          Each set will use the numbers shown. Individual set times stay blank.
        </small>
        {error && <p role="alert">{error}</p>}
        <div className="batch-save">
          <button type="submit" className="btn primary" disabled={!total}>
            <Check size={17} />
            {whole ? 'Finish day' : 'Log exercise'} · {sets(total)}
          </button>
          {!whole && (
            <button type="button" className="gl-link" disabled={!total} onClick={() => submit(true)}>
              Just count {sets(total)} without details
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
