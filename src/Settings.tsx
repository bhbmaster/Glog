import { useState } from 'react'
import EncryptionDialog from './EncryptionDialog'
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
  threeYears?: boolean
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
          {!options.threeYears && <AiSettings />}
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
              {options.threeYears ? (
                <>
                  Demo data<small>Temporary sample records</small>
                </>
              ) : (
                <>
                  Backups &amp; transfers<small>Open Data to import or export YAML</small>
                </>
              )}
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
          {options.threeYears ? 'Reset demo' : isDemo ? 'Return to my log' : 'Open 3-year demo ↗'}
        </button>
        <p className="muted">
          {isDemo
            ? 'Changes disappear on reload. Close this tab when you’re done.'
            : 'Opens fictional data in a new tab. Your log stays here.'}
        </p>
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
  if (action)
    return (
      <EncryptionDialog
        remove={action === 'remove'}
        hasArchive={hasArchive}
        busy={busy || isDemo}
        protect={protect}
        close={() => setAction(null)}
        done={close}
      />
    )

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
