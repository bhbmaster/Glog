import { useState, type FormEvent } from 'react'
import { ChevronRight, FlaskConical, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react'
import Modal from './Modal'
import { AiSettings } from './AiAction'
import GymPicker from './GymPicker'
import ClearHistory from './ClearHistory'
import type { Props, Unit } from './model'

type Options = Props & {
  hasArchive: boolean
  onClear: () => Promise<void>
  onRestore: () => Promise<void>
  openProfile: () => void
  close: () => void
  lock: () => void
  protect: (password: string) => Promise<void>
  encrypted: boolean
  busy: boolean
  demo: () => void
  isDemo: boolean
}

export default function Settings({
  log,
  update,
  toast,
  hasArchive,
  onClear,
  onRestore,
  openProfile,
  close,
  lock,
  protect,
  encrypted,
  busy,
  demo,
  isDemo,
}: Options) {
  const initial = log.settings
  const [unit, setUnit] = useState(initial.unit)
  const [rest, setRest] = useState(String(initial.rest))
  const [lb, setLb] = useState(String(initial.barLb))
  const [kg, setKg] = useState(String(initial.barKg))
  const [hide, setHide] = useState(!!initial.hidePrivate)
  const [action, setAction] = useState<'enable' | 'remove' | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const dirty =
    unit !== initial.unit ||
    rest !== String(initial.rest) ||
    lb !== String(initial.barLb) ||
    kg !== String(initial.barKg) ||
    hide !== !!initial.hidePrivate

  function save(event: FormEvent) {
    event.preventDefault()
    if (dirty) {
      if (
        !update((draft) => {
          draft.settings = {
            ...draft.settings,
            unit,
            rest: Number(rest),
            barLb: Number(lb),
            barKg: Number(kg),
            hidePrivate: hide,
          }
        })
      ) {
        setError('Could not save settings. Your edits are still here.')
        return
      }
    }
    close()
  }

  async function changeProtection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || busy || isDemo || !action) return
    const fields = new FormData(event.currentTarget)
    const password = action === 'enable' ? String(fields.get('password') ?? '') : ''
    if (action === 'enable' && (password.length < 12 || !password.trim())) {
      setError('Use at least 12 characters, including something besides spaces.')
      return
    }
    if (action === 'enable' && password !== fields.get('confirmation')) {
      setError('The passphrases do not match.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await protect(password)
      close()
      toast(password ? 'Local log encrypted' : 'Local encryption removed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change local protection. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (action) {
    const back = () => {
      if (!saving) {
        setAction(null)
        setError('')
      }
    }
    const remove = action === 'remove'
    return (
      <Modal title={remove ? 'Remove encryption?' : 'Encrypt this device’s log'} onClose={back}>
        <form className="stack" onSubmit={changeProtection}>
          {remove ? (
            <p>
              This browser will store your log as readable YAML. Anyone with access to this browser profile
              can open it without a passphrase. Existing exported files stay unchanged.
            </p>
          ) : (
            <>
              <p>
                Use a unique passphrase to protect the saved log on this device. You’ll need it after locking
                Glog or reloading the page.
              </p>
              <label className="field">
                New passphrase
                <input
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={1024}
                  placeholder="At least 12 characters"
                />
              </label>
              <label className="field">
                Confirm passphrase
                <input
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  required
                  maxLength={1024}
                />
              </label>
              <p style={{ color: 'var(--amber)' }}>
                Glog cannot recover a lost passphrase. Keep it somewhere safe. Choose encrypted backups
                separately when exporting.
              </p>
            </>
          )}
          {hasArchive && (
            <p style={{ color: 'var(--amber)' }}>
              Changing protection removes the undo copy of your cleared workouts. Restore them first if you
              need them.
            </p>
          )}
          {error && (
            <p role="alert" style={{ color: 'var(--red)' }}>
              {error}
            </p>
          )}
          <div className="gl-buttons">
            <button className="btn" type="button" onClick={back} disabled={saving}>
              Cancel
            </button>
            <button className={'btn ' + (remove ? 'danger' : 'primary')} disabled={busy || saving || isDemo}>
              {saving ? 'Saving…' : remove ? 'Remove encryption' : 'Encrypt log'}
            </button>
          </div>
        </form>
      </Modal>
    )
  }

  return (
    <Modal title={isDemo ? 'Demo settings' : 'Settings'} onClose={close}>
      <form className="stack" onSubmit={save}>
        <button type="button" className="btn gl-profile" onClick={openProfile}>
          <UserRound size={21} />
          <span>
            Body profile<small>Height and weight</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <AiSettings />
        <section className="stack" style={{ gap: 8 }}>
          <h3>Default gym</h3>
          <GymPicker
            log={log}
            update={update}
            toast={toast}
            equipment={initial.equipment ?? 'Full gym'}
            gymId={initial.gymId}
            onChange={(equipment, gymId) =>
              update(({ settings }) => {
                settings.equipment = equipment
                settings.gymId = gymId
              })
            }
          />
          <p className="muted" style={{ fontSize: 13 }}>
            Gym changes save immediately. Suggestions and new plans use this equipment.
          </p>
        </section>
        <div className="gl-grid2">
          <label className="field">
            Default unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
              <option value="lb">Pounds (lb)</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
          </label>
          <label className="field">
            Rest (seconds)
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={86400}
              step="any"
              required
              value={rest}
              onChange={(e) => setRest(e.target.value)}
            />
          </label>
          <label className="field">
            Empty bar (lb)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100000}
              step="any"
              required
              value={lb}
              onChange={(e) => setLb(e.target.value)}
            />
          </label>
          <label className="field">
            Empty bar (kg)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100000}
              step="any"
              required
              value={kg}
              onChange={(e) => setKg(e.target.value)}
            />
          </label>
        </div>
        <label className="row" style={{ flexWrap: 'nowrap', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={hide}
            onChange={(e) => setHide(e.target.checked)}
            style={{ width: 19, height: 19, flexShrink: 0 }}
          />
          <span>Hide private entries in Daily and Progress</span>
        </label>
        {!isDemo && (
          <section className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: 16, gap: 10 }}>
            <div className="between">
              <h3>Local storage</h3>
              <span className="chip">
                {encrypted ? (
                  <>
                    <ShieldCheck size={15} />
                    Encrypted
                  </>
                ) : (
                  'Readable YAML'
                )}
              </span>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>
              {encrypted
                ? 'Reloading locks this log. Protect exported copies separately.'
                : 'Readable by this browser profile. Enable encryption before adding sensitive details. Keep a separate backup.'}
            </p>
            <div className="gl-buttons">
              {encrypted && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy || dirty}
                  onClick={() => {
                    close()
                    lock()
                  }}
                >
                  <LockKeyhole size={16} />
                  Lock now
                </button>
              )}
              <button
                type="button"
                className="btn"
                disabled={busy || dirty}
                onClick={() => setAction(encrypted ? 'remove' : 'enable')}
              >
                {encrypted ? (
                  'Remove encryption'
                ) : (
                  <>
                    <LockKeyhole size={16} />
                    Encrypt local log
                  </>
                )}
              </button>
            </div>
          </section>
        )}
        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
          <button
            type="button"
            className="gl-link"
            disabled={busy || dirty}
            onClick={() => {
              close()
              demo()
            }}
          >
            <FlaskConical size={16} />
            {isDemo ? 'Return to my log' : 'Explore a year of sample workouts'}
          </button>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            {dirty
              ? 'Save changes before switching logs or changing protection.'
              : 'Demo changes stay separate and disappear when you leave the demo.'}
          </p>
        </div>
        {!isDemo && (
          <ClearHistory
            log={log}
            busy={busy || dirty}
            hasArchive={hasArchive}
            onClear={onClear}
            onRestore={onRestore}
          />
        )}
        {error && (
          <p role="alert" style={{ color: 'var(--red)' }}>
            {error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={busy && dirty}>
          {dirty ? 'Save settings' : 'Done'}
        </button>
      </form>
    </Modal>
  )
}
