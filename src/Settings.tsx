import { useState, type FormEvent } from 'react'
import {
  ArrowLeftRight,
  ChevronRight,
  Dumbbell,
  FlaskConical,
  Landmark,
  LockKeyhole,
  ShieldCheck,
  Target,
  UserRound,
} from 'lucide-react'
import Modal from './Modal'
import { AiSettings } from './AiAction'
import GymPicker from './GymPicker'
import ClearHistory from './ClearHistory'
import type { Props } from './model'
import { Goals, Units } from './TrainingSettings'
import { todayDefaults } from './todayPlan'
import './settings.css'

type Options = Props & {
  hasArchive: boolean
  onClear: () => Promise<void>
  onRestore: () => Promise<void>
  openProfile: () => void
  openData: () => void
  startAtUnits: boolean
  close: () => void
  lock: () => void
  protect: (password: string) => Promise<void>
  encrypted: boolean
  busy: boolean
  demo: () => void
  isDemo: boolean
}

type Panel = 'units' | 'goals' | 'gym' | 'privacy'

export default function Settings(options: Options) {
  const { log, update, toast, openProfile, openData, close, encrypted, busy, demo, isDemo, startAtUnits } =
    options
  const [panel, open] = useState<Panel>()
  const initial = log.settings
  const prefs = todayDefaults(log)
  const gym = initial.gyms?.find((g) => g.id === prefs.gymId)?.name ?? prefs.equipment
  const back = () => open(undefined)
  const sectionProps = { log, update, toast, close: back }
  const goal = initial.weeklyGoal ?? initial.days ?? 3

  if (startAtUnits) return <Units {...sectionProps} close={close} />
  return (
    <Modal title={isDemo ? 'Demo settings' : 'Settings'} onClose={close}>
      <div className="gs-menu">
        <section aria-label="Personal settings">
          <button type="button" className="btn gl-profile" onClick={openProfile}>
            <UserRound size={21} />
            <span>
              Profile
              <small>
                {initial.hidePrivate
                  ? 'Private · Name, weight & height'
                  : (initial.displayName || 'Name') + ' · Weight & height'}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
          <AiSettings />
        </section>
        <section aria-label="Training settings">
          <button type="button" className="btn gl-profile" onClick={() => open('units')}>
            <Dumbbell size={21} />
            <span>
              Workout defaults
              <small>
                {initial.unit} · {initial.rest}s rest · Bar & pinned routine
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
          <button type="button" className="btn gl-profile" onClick={() => open('gym')}>
            <Landmark size={21} />
            <span>
              Default gym<small>{gym} · Equipment</small>
            </span>
            <ChevronRight size={17} />
          </button>
          <button type="button" className="btn gl-profile" onClick={() => open('goals')}>
            <Target size={21} />
            <span>
              Goals &amp; suggestions
              <small>
                {prefs.goal} · {goal} {goal === 1 ? 'day' : 'days'}/week · {prefs.minutes} min
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        </section>
        <section aria-label="Data settings">
          <button type="button" className="btn gl-profile" onClick={() => open('privacy')}>
            <ShieldCheck size={21} />
            <span>
              Privacy &amp; storage
              <small>
                {initial.hidePrivate ? 'Private entries hidden' : 'Private entries visible'}
                {!isDemo && (encrypted ? ' · Encrypted' : ' · Local log')}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
          <button type="button" className="btn gl-profile" onClick={openData}>
            <ArrowLeftRight size={21} />
            <span>
              Backups &amp; transfers<small>Open Data to import or export YAML</small>
            </span>
            <ChevronRight size={17} />
          </button>
        </section>
        <button
          type="button"
          className="gl-link"
          disabled={busy}
          onClick={() => {
            close()
            demo()
          }}
        >
          <FlaskConical size={16} />
          {isDemo ? 'Return to my log' : 'Explore a year of sample workouts'}
        </button>
        {isDemo && <p className="muted">Changes stay separate and disappear when you leave the demo.</p>}
      </div>
      {panel === 'units' && <Units {...sectionProps} />}
      {panel === 'goals' && <Goals {...sectionProps} />}
      {panel === 'gym' && (
        <Modal title="Default gym" onClose={back}>
          <div className="stack">
            <GymPicker
              log={log}
              update={update}
              toast={toast}
              equipment={prefs.equipment}
              gymId={prefs.gymId}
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
            <button type="button" className="btn primary" onClick={back}>
              Done
            </button>
          </div>
        </Modal>
      )}
      {panel === 'privacy' && <Privacy {...options} close={back} />}
    </Modal>
  )
}

function Privacy({
  log,
  update,
  toast,
  hasArchive,
  onClear,
  onRestore,
  close,
  lock,
  protect,
  encrypted,
  busy,
  isDemo,
}: Options) {
  const [action, setAction] = useState<'enable' | 'remove' | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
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
    <Modal title="Privacy & storage" onClose={close}>
      <div className="stack gs-form">
        <label className="tdy-check">
          <input
            type="checkbox"
            checked={!!log.settings.hidePrivate}
            onChange={(e) => {
              const checked = e.target.checked
              update((d) => {
                d.settings.hidePrivate = checked
              })
            }}
          />
          Hide private entries in Daily and Progress
        </label>
        <p className="muted">This changes what you see. The entries stay in your log and full backups.</p>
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
                  disabled={busy}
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
                disabled={busy}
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

        {!isDemo && (
          <ClearHistory
            log={log}
            busy={busy}
            hasArchive={hasArchive}
            onClear={onClear}
            onRestore={onRestore}
          />
        )}
        <button type="button" className="btn" onClick={close}>
          Done
        </button>
      </div>
    </Modal>
  )
}
