import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import Modal from './Modal'
import type { Props, Unit } from './model'
import { Choice, ExercisePreferences } from './ExercisePreferences'
import { focuses, todayDefaults, type TodayPrefs } from './todayPlan'

type Options = Props & { close: () => void }

function Save({ error }: { error: boolean }) {
  return (
    <div className="gs-save">
      {error && <p role="alert">Could not save settings. Your edits are still here.</p>}
      <button className="btn primary" type="submit">
        <Check size={17} />
        Save settings
      </button>
    </div>
  )
}

export function Units({ log, update, close }: Options) {
  const { unit, rest, barLb, barKg, pinnedRoutine } = log.settings
  const [error, fail] = useState(false)
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    if (
      !update(({ settings }) => {
        settings.unit = fields.get('unit') as Unit
        settings.rest = Number(fields.get('rest'))
        settings.barLb = Number(fields.get('lb'))
        settings.barKg = Number(fields.get('kg'))
        const pin = fields.get('pin')
        if (pin) settings.pinnedRoutine = String(pin)
        else delete settings.pinnedRoutine
      })
    )
      return fail(true)
    close()
  }

  return (
    <Modal title="Workout defaults" onClose={close}>
      <form className="stack gs-form" onSubmit={save}>
        <div className="gl-grid2">
          <label className="field">
            Default unit
            <select name="unit" defaultValue={unit}>
              <option value="lb">Pounds (lb)</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
          </label>
          <label className="field">
            Rest (seconds)
            <input
              name="rest"
              type="number"
              inputMode="numeric"
              min={0}
              max={86400}
              step="any"
              required
              defaultValue={rest}
            />
          </label>
          {(['lb', 'kg'] as const).map((u) => (
            <label className="field" key={u}>
              Empty bar ({u})
              <input
                name={u}
                type="number"
                inputMode="decimal"
                min={0}
                max={100000}
                step="any"
                required
                defaultValue={u === 'lb' ? barLb : barKg}
              />
            </label>
          ))}
        </div>
        <p className="muted">
          New lifts use this unit. Saved exercises keep theirs. The bar weight is used for plate calculations.
        </p>
        {log.routines.length > 0 ? (
          <label className="field">
            Pinned routine
            <select name="pin" defaultValue={pinnedRoutine ?? ''}>
              <option value="">Automatic</option>
              {log.routines.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.block ? r.block + ' · ' : ''}
                  {r.name}
                </option>
              ))}
            </select>
            Pin a routine to open first in Train. Your current workout stays as it is.
          </label>
        ) : (
          <p className="muted">Save a routine in Train or Plan to pin it here.</p>
        )}
        <Save error={error} />
      </form>
    </Modal>
  )
}

export function Goals({ log, update, close }: Options) {
  const initial = todayDefaults(log)
  const [changes, set] = useState<Partial<TodayPrefs>>({})
  const change = (values: Partial<TodayPrefs>) => set((current) => ({ ...current, ...values }))
  const prefs = { ...initial, ...changes }
  const [days, setDays] = useState(log.settings.days ?? 3)
  const [weekly, setWeekly] = useState(log.settings.weeklyGoal)
  const [error, fail] = useState(false)

  function save(e: FormEvent) {
    e.preventDefault()
    if (
      !update(({ settings }) => {
        Object.assign(settings, changes)
        if (days !== (log.settings.days ?? 3)) settings.days = days
        if (weekly) settings.weeklyGoal = weekly
        else delete settings.weeklyGoal
      })
    )
      return fail(true)
    close()
  }
  return (
    <Modal title="Goals & suggestions" onClose={close}>
      <form className="gs-form gs-goals stack" onSubmit={save}>
        <div className="gl-grid2">
          <label className="field">
            Plan days / week
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              {log.settings.days === 7 && <option value={7}>7 days</option>}
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Weekly goal
            <select value={weekly ?? ''} onChange={(e) => setWeekly(Number(e.target.value) || undefined)}>
              <option value="">Plan ({days})</option>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'day' : 'days'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Session length
            <select value={prefs.minutes} onChange={(e) => change({ minutes: Number(e.target.value) })}>
              {Array.from({ length: 16 }, (_, i) => 15 + i * 5).map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <Choice title="Focus" value={prefs.focus} options={focuses} change={(focus) => change({ focus })} />
        </div>
        <p className="muted">
          The weekly goal follows your plan unless you choose a different number. Changing it updates past
          streaks.
          {days === 7 && ' New plans support up to 6 days.'}
          {prefs.minutes === 15 && ' Plan uses a minimum of 20 minutes.'}
        </p>
        <div>
          <ExercisePreferences prefs={prefs} change={change} />
        </div>
        <p className="muted">
          Focus, experience and favorites guide Suggest. Exclusions also apply to new plans. Saved workouts
          stay the same.
        </p>
        <Save error={error} />
      </form>
    </Modal>
  )
}
