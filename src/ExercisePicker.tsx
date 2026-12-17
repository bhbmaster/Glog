import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Activity, ArrowLeft, History, Plus, Search, SlidersHorizontal, Trophy, X } from 'lucide-react'
import { match } from './model'
import type { Load, Log, Movement, Unit } from './model'
import { areas, loadFor } from './exercises'
import { searchActivities, type ActivityChoice } from './activities'
import { exerciseChoices, loadNames, prepareMovement, recentMovements, type Choice } from './picker'
import { nfmt } from './training'
import Modal from './Modal'
import './picker.css'

type Options = {
  log: Log
  onClose: () => void
  onPick: (m: Movement) => void
  selected?: Movement[]
  onRemove?: (m: Movement) => void
  onActivity?: (item: ActivityChoice) => void
  onTimed?: (m: Movement) => void
  activitiesOnly?: boolean
  initialArea?: ActivityChoice['category']
  title?: string
}

const loadHelp: Record<Load, string> = {
  total: 'Enter the weight moved in one rep. For a single arm or leg, log each side separately.',
  each: 'Enter one dumbbell’s weight and reps per arm. Volume counts both dumbbells.',
  added: 'Enter only the extra weight you carry.',
  assisted: 'Enter the assistance shown on the machine. Less assistance means more work.',
  bodyweight: 'Log reps alone. Body weight stays out of lifting volume.',
}

export default function ExercisePicker({
  log,
  onClose,
  onPick,
  selected,
  onRemove,
  onActivity,
  onTimed,
  initialArea,
  activitiesOnly,
  title = 'Add exercise',
}: Options) {
  const [query, search] = useState('')
  const [area, filter] = useState<string>((onActivity || onTimed) && initialArea ? initialArea : '')
  const category = area === 'cardio' || area === 'sport' ? area : undefined
  const areaName = (s: string) => (s === 'cardio' ? 'Cardio' : s === 'sport' ? 'Sports' : s || 'All')
  const [editing, configure] = useState<Choice>()
  const [unit, changeUnit] = useState(log.settings.unit)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const recent = useMemo(() => recentMovements(log), [log])
  const includeActivities = !!onActivity || !!onTimed
  const timedOnly = !!onTimed && !onActivity
  const choices = useMemo<(Choice | ActivityChoice)[]>(() => {
    if (category || activitiesOnly) return searchActivities(query, timedOnly ? 'cardio' : category)
    const lifts = exerciseChoices(query.trim(), area, recent)
    if (!includeActivities || area) return lifts
    const other = searchActivities(query, timedOnly ? 'cardio' : undefined)
    if (query.trim()) {
      const first = other[0]
      if (first && (first.name.toLowerCase() === query.toLowerCase().trim() || first.mode || !lifts.length))
        return [...other, ...lifts]
      return [...lifts.slice(0, 4), ...other, ...lifts.slice(4)]
    }
    // Show a sample of each kind without requiring the user to change filters.
    const preview = [...other.slice(0, 2), ...other.filter((a) => a.category === 'sport').slice(0, 2)]
    return [...lifts.slice(0, 4), ...preview, ...lifts.slice(4), ...other.filter((a) => !preview.includes(a))]
  }, [query, area, category, recent, includeActivities, activitiesOnly, timedOnly])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [query, area])

  const [customCardio, setCustomCardio] = useState<string>()
  function pick(c: Choice | ActivityChoice) {
    if (!('category' in c)) return onPick(prepareMovement(c, unit, recent))
    if (onTimed && c.category === 'cardio') {
      if (!c.name) return setCustomCardio('')
      onTimed({ name: c.name, unit, targetSeconds: 300, sets: [] })
    } else onActivity?.(c)
  }
  const custom = () =>
    category || activitiesOnly
      ? pick({ name: query.trim(), category: category ?? 'cardio' })
      : configure({ name: query.trim(), load: loadFor(query) })
  const back = () => {
    configure(undefined)
    changeUnit(log.settings.unit)
  }

  if (customCardio != null)
    return (
      <Modal title="Custom cardio" onClose={() => setCustomCardio(undefined)}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            pick({ name: customCardio.trim(), category: 'cardio' })
          }}
        >
          <label className="field">
            Activity name
            <input
              required
              maxLength={120}
              value={customCardio}
              onChange={(e) => setCustomCardio(e.target.value)}
            />
          </label>
          <button className="btn primary" disabled={!customCardio.trim()}>
            Add timed exercise
          </button>
        </form>
      </Modal>
    )
  if (editing) {
    const load = editing.load || 'total'
    return (
      <Modal title="Exercise options" onClose={back}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (editing.name.trim()) {
              pick({ ...editing, name: editing.name.trim() })
              if (selected) {
                back()
                search('')
              }
            }
          }}
        >
          <label className="field">
            Exercise name
            <input
              required
              maxLength={120}
              value={editing.name}
              placeholder="Name your exercise"
              onChange={(e) => configure({ name: e.target.value, load: loadFor(e.target.value) })}
            />
          </label>
          <div className="gl-grid2">
            <label className="field">
              Load type
              <select value={load} onChange={(e) => configure({ ...editing, load: e.target.value as Load })}>
                {Object.entries(loadNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {load !== 'bodyweight' && (
              <label className="field">
                Unit
                <select value={unit} onChange={(e) => changeUnit(e.target.value as Unit)}>
                  <option>lb</option>
                  <option>kg</option>
                </select>
              </label>
            )}
          </div>
          <p className="muted">{loadHelp[load]}</p>
          <div className="gl-buttons">
            <button type="button" className="btn" onClick={back}>
              <ArrowLeft size={16} /> Back
            </button>
            <button type="submit" className="btn primary" disabled={!editing.name.trim()}>
              <Plus size={17} /> Use exercise
            </button>
          </div>
        </form>
      </Modal>
    )
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="ep-library">
        <div className="ep-search">
          <Search size={18} />
          <input
            ref={input}
            type="text"
            aria-label="Find exercise"
            autoComplete="off"
            autoCapitalize="none"
            maxLength={120}
            placeholder={
              category === 'sport'
                ? 'Try basketball practice'
                : category === 'cardio'
                  ? 'Try running or cycling'
                  : activitiesOnly
                    ? 'Search cardio or sports'
                    : timedOnly
                      ? 'Search lifts or cardio'
                      : onActivity
                        ? 'Search lifts, cardio or sports'
                        : 'Search lifts, grips or equipment'
            }
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && query.trim()) {
                e.preventDefault()
                if (choices.length) pick(choices[0])
                else custom()
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Clear search"
              onClick={() => {
                search('')
                input.current?.focus()
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <div
          className={'ep-filters' + (includeActivities ? ' ep-expanded' : '')}
          role="group"
          aria-label={includeActivities ? 'Activity or body area' : 'Body area'}
        >
          {[
            '',
            ...(onActivity ? ['cardio', 'sport'] : timedOnly ? ['cardio'] : []),
            ...(activitiesOnly ? [] : areas),
          ].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === area}
              onClick={() => filter(area === name && !activitiesOnly ? '' : name)}
            >
              {areaName(name)}
            </button>
          ))}
        </div>
        <div className="between ep-summary">
          <span className="eyebrow" aria-live="polite">
            {choices.length}{' '}
            {includeActivities
              ? choices.length === 1
                ? 'result'
                : 'results'
              : choices.length === 1
                ? 'exercise'
                : 'exercises'}
          </span>
          <button type="button" className="gl-link" onClick={custom}>
            <Plus size={15} /> {includeActivities && !area ? 'Custom lift' : 'Custom'}
          </button>
        </div>
        <div ref={list} className="ep-results">
          {!choices.length && (
            <div className="gl-empty stack">
              <p>No matches{area ? ' in ' + areaName(area) : ''}.</p>
              {area && (
                <button className="btn" type="button" onClick={() => filter('')}>
                  Search all areas
                </button>
              )}
              {query.trim() && (
                <button type="button" className="btn" onClick={custom}>
                  Create “{query.trim()}”
                </button>
              )}
            </div>
          )}
          {choices.slice(0, 300).map((choice) => {
            if ('category' in choice) {
              const Icon = choice.category === 'cardio' ? Activity : Trophy
              return (
                <div key={choice.category + choice.name} className="ep-row ep-activity">
                  <button type="button" className="ep-add" onClick={() => pick(choice)}>
                    <Icon size={19} />
                    <span>
                      <strong>
                        {choice.name}
                        {choice.mode && ' ' + choice.mode}
                      </strong>
                      <small>
                        {onTimed && choice.category === 'cardio'
                          ? 'Timed cardio · 5 min · adjustable'
                          : areaName(choice.category)}
                      </small>
                    </span>
                  </button>
                </div>
              )
            }
            const { name, recent: known } = choice
            const m = prepareMovement(choice, unit, recent)
            const picked = selected?.some((item) => match(item, m))
            const mode = loadNames[m.load || 'total']
            return (
              <div key={JSON.stringify([name, m.load])} className="ep-row">
                <button
                  type="button"
                  className="ep-add"
                  aria-pressed={picked}
                  onClick={() => (picked ? onRemove?.(m) : onPick(m))}
                >
                  {picked ? <Check size={19} /> : <Plus size={19} />}
                  <span>
                    <strong>{name}</strong>
                    <small>
                      {known && <History size={13} aria-label="Last time" />}
                      {mode}
                      {known && (
                        <>
                          {' '}
                          ·{' '}
                          {m.load === 'bodyweight'
                            ? m.reps + ' reps'
                            : nfmt(m.weight!) + ' ' + unit + ' × ' + m.reps}
                        </>
                      )}
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Change load type or unit"
                  aria-label={'Options for ' + name + ', ' + mode}
                  onClick={() => configure(choice)}
                >
                  <SlidersHorizontal size={17} />
                </button>
              </div>
            )
          })}
          {choices.length > 300 && (
            <p className="muted">Showing 300 results. Refine the search to see more.</p>
          )}
        </div>
        {selected && (
          <button type="button" className="btn primary ep-done" onClick={onClose}>
            <Check size={16} />
            Done · {selected.length} selected
          </button>
        )}
      </div>
    </Modal>
  )
}
