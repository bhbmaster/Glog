import { useMemo, useState } from 'react'
import {
  Activity,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock3,
  SlidersHorizontal,
  PersonStanding,
  X,
} from 'lucide-react'
import type { Props as Shared, Movement, Routine } from './model'
import { names } from './exercises'
import { goals } from './planner'
import GymPicker from './GymPicker'
import Recovery from './RecoveryMap'
import {
  experienceLevels,
  exerciseKey,
  focuses,
  replacementOptions,
  suggestToday,
  todayDefaults,
  todayReason,
  type TodayPrefs,
} from './todayPlan'
import Modal from './Modal'
import './today.css'

type Props = Shared & {
  close: () => void
  useRoutine: (r: Routine, prefs: TodayPrefs, remember: boolean) => void
}
const exercises = [...names].sort((a, b) => a.localeCompare(b))
const label = (m: Movement) => {
  if (m.load === 'bodyweight') return 'Bodyweight'
  if (m.weight == null) return 'Choose weight'
  const suffix = { total: '', each: ' each', assisted: ' assist', added: ' added' }[m.load ?? 'total']
  return m.weight + ' ' + m.unit + suffix
}

function Choice({
  title,
  value,
  options,
  change,
}: {
  title: string
  value: string
  options: string[]
  change: (value: string) => void
}) {
  return (
    <label className="field">
      {title}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  )
}

type Recent = ReturnType<typeof suggestToday>['recent']

function MuscleHistory({ rows }: { rows: Recent }) {
  const max = Math.max(1, ...rows.map((row) => row.sets))
  if (!rows.some((row) => row.daysAgo != null)) return null
  return (
    <details className="tdy-detail">
      <summary>
        <Activity size={16} />
        Recent muscle activity
        <ChevronDown size={16} />
      </summary>
      <div className="tdy-history">
        <div>
          <span>Area</span>
          <span>Last trained</span>
          <span>Sets in 7 days</span>
        </div>
        {rows.map(({ area, daysAgo, sets }) => (
          <div key={area}>
            <b>{area}</b>
            <span>
              {daysAgo == null
                ? '—'
                : daysAgo === 0
                  ? 'Today'
                  : daysAgo === 1
                    ? 'Yesterday'
                    : daysAgo + 'd ago'}
            </span>
            <span>
              <i>
                <i style={{ width: (sets / max) * 100 + '%' }} />
              </i>
              {sets || '—'}
            </span>
          </div>
        ))}
      </div>
      <p className="tdy-hint">
        Only recorded working sets count. A visit with named exercises can still show when you trained an
        area.
      </p>
    </details>
  )
}

export default function Today({ log, update, toast, close, useRoutine }: Props) {
  const initial = useMemo(() => todayDefaults(log), [log])
  const [prefs, setPrefs] = useState(initial)
  const [remember, setRemember] = useState(false)
  const [showMap, setShowMap] = useState(false)
  const [swaps, setSwaps] = useState<Map<number, Movement>>(new Map())
  const [open, setOpen] = useState<{ index: number; panel: 'swap' | 'reason' }>()
  const plan = useMemo(() => suggestToday(log, prefs), [log, prefs])
  const routine = useMemo(
    () => ({
      ...plan.routine,
      exercises: plan.routine.exercises.map((m, i) => swaps.get(i) ?? m),
    }),
    [plan, swaps],
  )
  const lifts = routine.exercises
  const busiest = plan.recovery.filter((r) => r.daysAgo != null).sort((a, b) => a.score - b.score)[0]
  // A swap preserves the planned number of sets and rest intervals.
  const minutes = plan.minutes
  const sets = lifts.reduce((total, m) => total + (m.target ?? 0), 0)
  const times = [...new Set([15, 30, 45, 60, 90, initial.minutes])].sort((a, b) => a - b)
  const excluded = new Set(prefs.exclude.map(exerciseKey))
  const preferred = new Set(prefs.prefer.map(exerciseKey))
  const options = useMemo(() => {
    if (open?.panel !== 'swap' || !lifts[open.index]) return []
    return replacementOptions(
      log,
      lifts[open.index],
      prefs,
      lifts.map((m) => m.name),
    )
  }, [log, lifts, open, prefs])

  function change(patch: Partial<TodayPrefs>) {
    setPrefs({ ...prefs, ...patch })
    setOpen(undefined)
    setSwaps(new Map())
  }
  function exclude(name: string) {
    if (name && !excluded.has(exerciseKey(name)))
      change({
        exclude: [...prefs.exclude, name],
        prefer: prefs.prefer.filter((n) => exerciseKey(n) !== exerciseKey(name)),
      })
  }
  function swap(index: number, next: Movement) {
    const updated = new Map(swaps)
    if (next.name === plan.routine.exercises[index].name) updated.delete(index)
    else updated.set(index, next)
    setSwaps(updated)
    setOpen(undefined)
  }
  return (
    <Modal title="Today’s workout" onClose={close}>
      <div className="tdy">
        <div className="tdy-body">
          <div className="tdy-time" role="group" aria-label="Available minutes">
            <Clock3 size={17} aria-hidden="true" />
            {times.map((n) => (
              <button
                key={n}
                aria-label={n + ' minutes'}
                aria-pressed={n === prefs.minutes}
                onClick={() => n !== prefs.minutes && change({ minutes: n })}
              >
                {n}
              </button>
            ))}
            <span>min</span>
          </div>
          <div className="tdy-grid">
            <GymPicker
              log={log}
              update={update}
              toast={toast}
              equipment={prefs.equipment}
              gymId={prefs.gymId}
              onChange={(equipment, gymId) => change({ equipment, gymId })}
            />
            <Choice
              title="Focus"
              value={prefs.focus}
              options={focuses}
              change={(focus) => change({ focus })}
            />
          </div>
          <details className="tdy-detail tdy-map" onToggle={(e) => setShowMap(e.currentTarget.open)}>
            <summary>
              <PersonStanding size={17} />
              Muscle recovery
              <span>{busiest ? '7-day estimate' : 'Body map'}</span>
              <ChevronDown size={16} />
            </summary>
            {showMap && <Recovery log={log} compact />}
          </details>
          <details className="tdy-detail">
            <summary>
              <SlidersHorizontal size={16} />
              Preferences
              <span>
                {[
                  preferred.size && preferred.size + ' preferred',
                  excluded.size && excluded.size + ' excluded',
                ]
                  .filter(Boolean)
                  .join(' · ') || prefs.goal}
              </span>
              <ChevronDown size={16} />
            </summary>
            <div className="tdy-grid">
              <Choice title="Goal" value={prefs.goal} options={goals} change={(goal) => change({ goal })} />
              <Choice
                title="Experience"
                value={prefs.experience}
                options={experienceLevels}
                change={(experience) => change({ experience })}
              />
            </div>
            <label className="tdy-check">
              <input
                type="checkbox"
                checked={prefs.skipSquats}
                onChange={(e) => change({ skipSquats: e.target.checked })}
              />
              Skip squats
            </label>
            {(['prefer', 'exclude'] as const).map((kind) => {
              const favor = kind === 'prefer'
              return (
                <div key={kind} className="tdy-preference">
                  <label className="field">
                    {favor ? 'Preferred exercises' : 'Excluded exercises'}
                    <select
                      value=""
                      onChange={(e) => {
                        const n = e.target.value
                        if (!favor) exclude(n)
                        else if (n) change({ prefer: [...prefs.prefer, n] })
                      }}
                    >
                      <option value="">{favor ? 'Choose a favorite…' : 'Add an exclusion…'}</option>
                      {exercises
                        .filter(
                          (n) => !excluded.has(exerciseKey(n)) && !(favor && preferred.has(exerciseKey(n))),
                        )
                        .map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                    </select>
                  </label>
                  {!!prefs[kind].length && (
                    <div className="tdy-exclusions">
                      {prefs[kind].map((n, i) => (
                        <button
                          key={i}
                          aria-label={(favor ? 'Stop preferring ' : 'Allow ') + n}
                          onClick={() => change({ [kind]: prefs[kind].filter((x) => x !== n) })}
                        >
                          {n}
                          <X size={14} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            <p className="tdy-hint">
              Favorites get priority when they fit your workout and equipment. Turn on{' '}
              <b>Remember settings</b> to keep these choices.
            </p>
          </details>
          {!!swaps.size && (
            <p className="tdy-hint">Changing settings will refresh the list and reset swaps.</p>
          )}
          {lifts.length ? (
            <>
              <div className="tdy-summary" aria-live="polite">
                <h3>
                  {lifts.length} {lifts.length === 1 ? 'exercise' : 'exercises'} · {sets}{' '}
                  {sets === 1 ? 'set' : 'sets'}
                </h3>
                <span>~{minutes} min</span>
                <p>
                  {prefs.focus === 'Fresh muscles' && busiest && !swaps.size
                    ? 'You worked your ' +
                      busiest.muscle.toLowerCase() +
                      ' ' +
                      (busiest.daysAgo === 0
                        ? 'today'
                        : busiest.daysAgo === 1
                          ? 'yesterday'
                          : busiest.daysAgo + ' days ago') +
                      '. Suggestions favor muscles with less work this week.'
                    : plan.summary}
                </p>
              </div>
              <ol className="tdy-lifts">
                {lifts.map((m, i) => {
                  const reasons = open?.index === i && open.panel === 'reason'
                  const switching = open?.index === i && open.panel === 'swap'
                  return (
                    <li key={i}>
                      <div className="tdy-row">
                        <button
                          className="tdy-lift"
                          aria-label={
                            m.name +
                            ' · ' +
                            m.target +
                            ' sets of ' +
                            m.reps +
                            ' · ' +
                            label(m) +
                            ' · Why this target?'
                          }
                          aria-expanded={reasons}
                          onClick={() => setOpen(reasons ? undefined : { index: i, panel: 'reason' })}
                        >
                          <b>
                            {m.name}
                            <ChevronDown size={14} />
                          </b>
                          <span>
                            {m.target} × {m.reps} · {label(m)}
                          </span>
                        </button>
                        <button
                          className="tdy-swap"
                          aria-label={'Swap ' + m.name}
                          aria-expanded={switching}
                          onClick={() => setOpen(switching ? undefined : { index: i, panel: 'swap' })}
                        >
                          <ArrowLeftRight size={16} />
                          Swap
                        </button>
                      </div>
                      {reasons && (
                        <p className="tdy-reason">
                          {swaps.has(i) ? todayReason(log, m, prefs) : plan.reasons[i]}
                        </p>
                      )}
                      {switching && (
                        <div className="tdy-choices">
                          {!options.length && <p>No other choices for this area with your equipment.</p>}
                          {options.slice(0, 3).map((next) => (
                            <button key={next.name} onClick={() => swap(i, next)}>
                              <span>{next.name}</span>
                              <small>
                                {next.target} × {next.reps} · {label(next)}
                              </small>
                            </button>
                          ))}
                          {options.length > 3 && (
                            <select
                              aria-label={'All alternatives for ' + m.name}
                              value=""
                              onChange={(e) => {
                                const next = options.find((o) => o.name === e.target.value)
                                if (next) swap(i, next)
                              }}
                            >
                              <option value="">All {options.length} alternatives…</option>
                              {options.map((next) => (
                                <option key={next.name} value={next.name}>
                                  {next.name} · {label(next)}
                                </option>
                              ))}
                            </select>
                          )}
                          <button className="tdy-omit" onClick={() => exclude(m.name)}>
                            <X size={15} />
                            Exclude {m.name}
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </>
          ) : (
            <p className="tdy-empty">No exercises fit these settings. {plan.summary}</p>
          )}
          <MuscleHistory rows={plan.recent} />
        </div>
        <div className="tdy-foot">
          <label className="tdy-check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Remember settings
          </label>
          <button
            className="btn primary"
            disabled={!lifts.length}
            onClick={() => useRoutine(routine, prefs, remember)}
          >
            <Check size={17} />
            Use workout
          </button>
        </div>
      </div>
    </Modal>
  )
}
