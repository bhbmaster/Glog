import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, History, Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import type { Load, Log, Movement, Unit } from './model'
import { areas, loadFor } from './exercises'
import { exerciseChoices, loadNames, prepareMovement, recentMovements, type Choice } from './picker'
import { nfmt } from './training'
import Modal from './Modal'
import './picker.css'

type Options = {
  log: Log
  onClose: () => void
  onPick: (m: Movement) => void
  title?: string
}

const loadHelp: Record<Load, string> = {
  total: 'Enter the weight moved in one rep. For a single arm or leg, log each side separately.',
  each: 'Enter one dumbbell’s weight and reps per arm. Volume counts both dumbbells.',
  added: 'Enter only the extra weight you carry.',
  assisted: 'Enter the assistance shown on the machine. Less assistance means more work.',
  bodyweight: 'Log reps alone. Body weight stays out of lifting volume.',
}

export default function ExercisePicker({ log, onClose, onPick, title = 'Add exercise' }: Options) {
  const [query, search] = useState('')
  const [area, filter] = useState('')
  const [editing, configure] = useState<Choice>()
  const [unit, changeUnit] = useState(log.settings.unit)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const recent = useMemo(() => recentMovements(log), [log])
  const choices = useMemo(() => exerciseChoices(query.trim(), area, recent), [query, area, recent])
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [query, area])

  const pick = (c: Choice) => onPick(prepareMovement(c, unit, recent))
  const custom = () => configure({ name: query.trim(), load: loadFor(query) })
  const back = () => {
    configure(undefined)
    changeUnit(log.settings.unit)
  }

  if (editing) {
    const load = editing.load || 'total'
    return (
      <Modal title="Exercise options" onClose={back}>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (editing.name.trim()) pick({ ...editing, name: editing.name.trim() })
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
              <select
                value={load}
                onChange={(e) => configure({ ...editing, load: e.target.value as Load })}
              >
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
            placeholder="Search lifts, grips or equipment"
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
        <div className="ep-filters" role="group" aria-label="Body area">
          {['', ...areas].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === area}
              onClick={() => filter(area === name ? '' : name)}
            >
              {name || 'All'}
            </button>
          ))}
        </div>
        <div className="between ep-summary">
          <span className="eyebrow" aria-live="polite">
            {choices.length} {choices.length === 1 ? 'exercise' : 'exercises'}
          </span>
          <button type="button" className="gl-link" onClick={custom}>
            <Plus size={15} /> Custom
          </button>
        </div>
        <div ref={list} className="ep-results">
          {!choices.length && (
            <div className="gl-empty stack">
              <p>No matching exercises{area ? ' in ' + area : ''}.</p>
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
            const { name, recent: known } = choice
            const m = prepareMovement(choice, unit, recent)
            const mode = loadNames[m.load || 'total']
            return (
              <div key={JSON.stringify([name, m.load])} className="ep-row">
                <button type="button" className="ep-add" onClick={() => onPick(m)}>
                  <Plus size={19} />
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
      </div>
    </Modal>
  )
}
