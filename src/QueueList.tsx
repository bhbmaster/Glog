import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronRight,
  PencilLine,
  Plus,
  Trash2,
  Undo2,
} from 'lucide-react'
import type { Movement } from './model'
import { loadNames } from './picker'
import { done, fmt } from './training'
import { complete, arrange, type Queue } from './queue'

function subtitle(e: Movement) {
  if (e.targetSeconds)
    return (e.completedSeconds ? 'Logged · ' : 'Cardio · ') + fmt(e.completedSeconds ?? e.targetSeconds)
  const target = e.target ?? 3
  return [
    e.group,
    e.load && e.load !== 'total' && loadNames[e.load],
    done(e)
      ? done(e) + ' / ' + target + ' sets'
      : target + (target === 1 ? ' set × ' : ' sets × ') + (e.reps ?? 8) + ' reps',
  ]
    .filter(Boolean)
    .join(' · ')
}

type Props = Queue & {
  active: boolean
  dirty: boolean
  select: (i: number) => void
  add: () => void
  edit: (i: number) => void
  editActive: () => void
  change: (q: Queue) => void
  save: () => void
}
export default function QueueList(props: Props) {
  const { exercises, current, active, dirty } = props
  const [editing, toggle] = useState(false)
  const [undo, restore] = useState<{ before: Queue; after: Movement[]; label: string }>()
  function move(i: number, by: -1 | 0 | 1) {
    const before = { exercises, current }
    const next = arrange(before, i, by)
    props.change(next)
    if (!active)
      restore({ before, after: next.exercises, label: (by ? 'Moved ' : 'Removed ') + exercises[i].name })
  }
  return (
    <section className="panel t-queue">
      <div className="between tq-heading">
        <h3>
          {active ? 'In workout' : 'In routine'} <span>{exercises.length}</span>
        </h3>
        <div className="row">
          <button
            className="gl-link"
            aria-label={editing ? 'Done editing' : active ? 'Edit workout list' : 'Edit routine'}
            onClick={() => toggle(!editing)}
          >
            {editing ? <Check size={16} /> : <PencilLine size={15} />}
            {editing ? 'Done' : 'Edit'}
          </button>
          <button className="gl-link t-add-top" aria-label="Add exercise" onClick={props.add}>
            <Plus size={17} /> Add
          </button>
        </div>
      </div>
      {active && editing && (
        <button className="gl-link tq-edit" onClick={props.editActive}>
          Edit workout &amp; logged sets <ChevronRight size={16} />
        </button>
      )}
      {!active && (editing || dirty) && (
        <button className="btn tq-save" onClick={props.save} disabled={!exercises.length}>
          <Bookmark size={16} />
          Save routine
        </button>
      )}
      {undo?.after === exercises && (
        <div className="tq-undo" role="status">
          <span>{undo.label}</span>
          <button
            className="gl-link"
            onClick={() => {
              props.change(undo.before)
              restore(undefined)
            }}
          >
            <Undo2 size={15} />
            Undo
          </button>
        </div>
      )}
      <div className="t-list">
        {exercises.map((e, i) => {
          const locked = !!(e.sets.length || e.unmeasured || e.completedSeconds)
          const name = e.name + ' at position ' + (i + 1)
          return (
            <div key={i} className={'tq-row' + (editing ? ' tq-editing' : '')}>
              <button
                className={'tq-open' + (current === i ? ' here' : '')}
                onClick={() => (editing ? props.edit(i) : props.select(i))}
              >
                <div className="t-index">
                  {complete(e) ? <Check size={16} /> : String(i + 1).padStart(2, '0')}
                </div>
                <div>
                  <strong>{e.name}</strong>
                  <small>{subtitle(e)}</small>
                </div>
                {editing ? <PencilLine size={14} /> : <ChevronRight size={17} />}
              </button>
              {editing && (
                <div className="tq-tools">
                  <button
                    className="icon-btn"
                    aria-label={'Move up ' + name}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={18} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={'Move down ' + name}
                    disabled={i === exercises.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={18} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={locked ? 'Review logged ' + name : 'Remove ' + name}
                    onClick={() => (locked ? props.editActive() : move(i, 0))}
                  >
                    {locked ? <PencilLine size={17} /> : <Trash2 size={17} />}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
