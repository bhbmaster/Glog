import { X } from 'lucide-react'
import { names } from './exercises'
import { goals } from './planner'
import { experienceLevels, exerciseKey, type TodayPrefs } from './todayPlan'
import './today.css'

const exercises = [...names].sort((a, b) => a.localeCompare(b))

export function Choice({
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

export function withoutExercise(prefs: TodayPrefs, name: string) {
  return {
    exclude: [...prefs.exclude, name],
    prefer: prefs.prefer.filter((n) => exerciseKey(n) !== exerciseKey(name)),
  }
}

export function ExercisePreferences({
  prefs,
  change,
}: {
  prefs: TodayPrefs
  change: (values: Partial<TodayPrefs>) => void
}) {
  const excluded = new Set(prefs.exclude.map(exerciseKey))
  const preferred = new Set(prefs.prefer.map(exerciseKey))
  return (
    <>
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
                  if (n) change(favor ? { prefer: [...prefs.prefer, n] } : withoutExercise(prefs, n))
                }}
              >
                <option value="">{favor ? 'Choose a favorite…' : 'Add an exclusion…'}</option>
                {exercises
                  .filter((n) => !excluded.has(exerciseKey(n)) && !(favor && preferred.has(exerciseKey(n))))
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
            </label>
            {!!prefs[kind].length && (
              <div className="tdy-exclusions">
                {prefs[kind].map((n, i) => (
                  <button
                    type="button"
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
    </>
  )
}
