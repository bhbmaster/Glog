import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { day, type Session } from './model'
import { batchPlan, batchSummary, reviewRows, selectBatch } from './batch'
import Modal from './Modal'
import { loadNames } from './picker'
import './batch.css'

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
  const [rows, setRows] = useState(() => reviewRows(batchPlan(w, target, override)))
  const [date, setDate] = useState(running ? w.date : day())
  const [minutes, time] = useState('')
  const [error, issue] = useState('')
  const lock = useRef(false)
  const [skipped, skip] = useState<number[]>([])
  const [countMissing, setCountMissing] = useState(false)
  const plan = selectBatch(rows, skipped, countMissing)
  const canCount = whole && rows.some((row) => 'count' in row && w.exercises[row.index].load !== 'bodyweight')
  const { total, timed } = plan
  const submit = (counted = false) => {
    if (lock.current || (!total && !timed)) return
    lock.current = true
    if (
      !onSave({
        plan,
        date,
        seconds: minutes ? Number(minutes) * 60 : undefined,
        counted,
      })
    ) {
      lock.current = false
      issue('Check the numbers and try again.')
    }
  }
  function change(index: number, key: 'reps' | 'weight' | 'minutes', value: string) {
    setRows((rows) =>
      rows.map((r, i) => {
        if (i !== index) return r
        if ('minutes' in r) return { ...r, minutes: value }
        return { ...r, [key]: value ? Number(value) : key === 'reps' ? NaN : undefined, error: undefined }
      }),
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
            {whole
              ? 'Uncheck anything you skipped. This finishes the workout and keeps what you already logged.'
              : 'Confirm what you completed. The workout stays open.'}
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
              Total min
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
        {canCount && (
          <label className="batch-lift batch-toggle">
            <input
              type="checkbox"
              checked={countMissing}
              onChange={(e) => setCountMissing(e.target.checked)}
            />
            <span>
              Count sets if weight is blank
              <small>Skip reps and volume for those sets.</small>
            </span>
          </label>
        )}
        <div className="batch-list">
          {rows.map((row, i) => {
            const m = w.exercises[row.index]
            const omit = skipped.includes(row.index)
            const only = countMissing && 'count' in row && row.weight == null
            const single = 'minutes' in row || m.load === 'bodyweight'
            return (
              <div
                key={row.index}
                className={'batch-row' + (omit ? ' batch-skip' : '') + (single ? ' batch-single' : '')}
              >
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
                      {omit ? 'Skipped' : 'minutes' in row ? 'Timed exercise' : sets(row.count)}
                      {!omit &&
                        (only
                          ? ' · Count only'
                          : m.load && m.load !== 'total'
                            ? ' · ' + loadNames[m.load]
                            : '')}
                    </small>
                  </span>
                </label>
                {'minutes' in row ? (
                  <label className="field">
                    Minutes
                    <input
                      disabled={omit}
                      type="number"
                      step="any"
                      min={0.01}
                      max={1440}
                      inputMode="decimal"
                      aria-label={row.name + ' minutes'}
                      value={row.minutes}
                      required
                      onChange={(e) => change(i, 'minutes', e.target.value)}
                    />
                  </label>
                ) : (
                  <>
                    {m.load !== 'bodyweight' && (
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
                          placeholder="—"
                          value={row.weight ?? ''}
                          required={!only}
                          onChange={(e) => change(i, 'weight', e.target.value)}
                        />
                      </label>
                    )}
                    <label className="field">
                      Reps
                      <input
                        disabled={omit || only}
                        type="number"
                        inputMode="numeric"
                        required
                        min={1}
                        max={10000}
                        aria-label={row.name + ' reps per set'}
                        placeholder="—"
                        value={!only && Number.isFinite(row.reps) ? row.reps : ''}
                        onChange={(e) => change(i, 'reps', e.target.value)}
                      />
                    </label>
                  </>
                )}
              </div>
            )
          })}
        </div>
        <small className="muted">
          {total > 0 && 'Sets use the numbers shown. Individual set times stay blank. '}
          {timed && 'Timed exercises stay within this workout and add no lifting sets.'}
        </small>
        {error && <p role="alert">{error}</p>}
        <div className="batch-save">
          <button type="submit" className="btn primary" disabled={!total && !timed}>
            <Check size={17} />
            {whole ? 'Finish day' : 'Log exercise'} · {batchSummary(plan)}
          </button>
          {!whole && !timed && (
            <button type="button" className="gl-link" disabled={!total} onClick={() => submit(true)}>
              Just count {sets(total)} without details
            </button>
          )}
        </div>
      </form>
    </Modal>
  )
}
