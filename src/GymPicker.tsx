import { useId, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { uid, type GymProfile, type Props } from './model'
import { equipmentTypes } from './planner'
import { availableAt, equipmentGroups, presetGear } from './equipment'
import { names } from './exercises'
import Modal from './Modal'
import './gympicker.css'

type PickerProps = Props & {
  equipment: string
  gymId?: string
  onChange: (equipment: string, gymId?: string) => void
}

const presets = ['Home gym', ...equipmentTypes]
const items = new Set(equipmentGroups.flatMap((group) => group.items))
const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

function Editor({
  profile,
  close,
  log,
  update,
  toast,
  onChange,
  equipment,
  gymId,
}: PickerProps & {
  profile?: GymProfile
  close: () => void
}) {
  const [name, rename] = useState(profile?.name ?? '')
  const [gear, setGear] = useState(() => new Set(profile?.gear ?? presetGear(equipment)))
  const [query, search] = useState('')
  const [confirm, ask] = useState(false)
  const [error, report] = useState('')
  const gyms = log.settings.gyms ?? []
  const filter = normalize(query)
  const selected = [...items].filter((item) => gear.has(item))
  const available = names.filter((n) => availableAt(n, selected)).length
  const visible = equipmentGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => normalize(item).includes(filter)) }))
    .filter((group) => group.items.length)
  function toggle(list: string[], checked: boolean) {
    const next = new Set(gear)
    for (const item of list) {
      if (checked) next.add(item)
      else next.delete(item)
    }
    setGear(next)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    if (!name.trim()) return report('Enter a gym name.')
    if (!profile && gyms.length >= 50)
      return report('You have 50 gyms. Remove one before creating another.')
    if (gyms.some((g) => g.id !== profile?.id && normalize(g.name) === normalize(name)))
      return report('That name is already used. Choose another gym name.')
    const next: GymProfile = {
      id: profile?.id ?? uid(),
      name: name.trim().replace(/\s+/g, ' '),
      gear: selected,
    }
    const ok = update(({ settings }) => {
      const list = (settings.gyms ??= [])
      if (profile) {
        const index = list.findIndex((g) => g.id === profile.id)
        if (index < 0) throw Error('Gym no longer exists.')
        list[index] = next
      } else list.push(next)
    })
    if (!ok) return report('Unable to save your gym. Your choices are still here.')
    onChange(equipment, next.id)
    close()
    toast('Gym saved')
  }

  function remove() {
    if (!profile || !confirm) return
    const ok = update(({ settings }) => {
      settings.gyms = settings.gyms?.filter((g) => g.id !== profile.id)
      if (!settings.gyms?.length) delete settings.gyms
      if (settings.gymId === profile.id) {
        delete settings.gymId
        settings.equipment = 'Bodyweight'
      }
    })
    if (!ok) return report('Unable to delete this gym.')
    if (gymId === profile.id) onChange('Bodyweight')
    close()
    toast('Gym deleted')
  }
  if (confirm && profile)
    return (
      <Modal title="Delete gym?" onClose={() => ask(false)}>
        <div className="stack">
          <p>
            Remove <b>{profile.name}</b> from saved gyms? Equipment will switch to Bodyweight. Your routines
            and recorded workouts stay in place.
          </p>
          {error && (
            <p role="alert" className="gym-error">
              {error}
            </p>
          )}
          <div className="gl-buttons">
            <button type="button" className="btn" onClick={() => ask(false)}>
              Cancel
            </button>
            <button type="button" className="btn danger" onClick={remove}>
              Delete gym
            </button>
          </div>
        </div>
      </Modal>
    )
  return (
    <Modal title={profile ? 'Edit gym' : 'New gym'} onClose={close}>
      <form className="gym-form" onSubmit={save}>
        <div className="gym-body">
          <label className="field">
            Gym name
            <input
              required
              maxLength={60}
              value={name}
              autoComplete="off"
              placeholder="Home, downtown, hotel…"
              onChange={(e) => {
                rename(e.target.value)
                report('')
              }}
            />
          </label>
          <div role="group" aria-label="Equipment presets">
            <p className="gym-caption">Start with a preset</p>
            <div className="gym-presets">
              {presets.map((p) => {
                const gearList = presetGear(p)
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={gearList.length === gear.size && gearList.every((item) => gear.has(item))}
                    onClick={() => {
                      setGear(new Set(gearList))
                      search('')
                    }}
                  >
                    {p}
                  </button>
                )
              })}
            </div>
          </div>
          <p className="gym-note">
            Floor exercises are always included. For an adjustable bench, select each angle it supports.
          </p>
          <label className="gym-search">
            <Search size={16} />
            <input
              type="search"
              autoComplete="off"
              aria-label="Find equipment"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Find equipment"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
            />
          </label>
          {!visible.length && <p className="gym-note">No equipment found. Try a shorter name.</p>}
          {visible.map((group) => {
            const all = group.items.every((item) => gear.has(item))
            return (
              <div key={group.name} className="gym-group" role="group" aria-label={group.name}>
                <div className="between">
                  <h3>{group.name}</h3>
                  <button
                    type="button"
                    aria-label={(all ? 'Clear ' : 'Select ') + (filter ? 'matching ' : '') + group.name}
                    onClick={() => toggle(group.items, !all)}
                  >
                    {all ? 'Clear' : 'Select all'}
                  </button>
                </div>
                <div className="gym-list">
                  {group.items.map((item) => (
                    <label key={item}>
                      <input
                        type="checkbox"
                        checked={gear.has(item)}
                        onChange={(e) => toggle([item], e.target.checked)}
                      />
                      {item}
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <div className="gym-actions">
          {error && (
            <p role="alert" className="gym-error">
              {error}
            </p>
          )}
          <div className="gym-footer">
            {profile && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Delete gym"
                onClick={() => {
                  report('')
                  ask(true)
                }}
              >
                <Trash2 size={17} />
              </button>
            )}
            <span aria-live="polite">
              <b>{available} exercises</b>
              {gear.size} selected
            </span>
            <button type="submit" className="btn primary">
              <Check size={17} />
              Save gym
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

export default function GymPicker(props: PickerProps) {
  const { log, equipment, gymId, onChange } = props
  const id = useId()
  const gyms = log.settings.gyms ?? []
  const selected = gyms.find((g) => g.id === gymId)
  const [editor, edit] = useState<'new' | GymProfile>()
  const value = selected ? 'gym-' + selected.id : gymId ? 'Bodyweight' : equipment
  return (
    <div className="gym-picker">
      <div className="gym-label">
        <label htmlFor={id}>Equipment</label>
        <div>
          {selected && (
            <button type="button" aria-label="Edit gym" onClick={() => edit(selected)}>
              <Pencil size={14} />
              <span>Edit gym</span>
            </button>
          )}
          <button type="button" aria-label="New gym" onClick={() => edit('new')}>
            <Plus size={16} />
            <span>New gym</span>
          </button>
        </div>
      </div>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          const value = e.target.value
          if (value === 'new') edit('new')
          else if (value === 'edit' && selected) edit(selected)
          else if (value.startsWith('gym-')) onChange(equipment, value.slice(4))
          else onChange(value)
        }}
      >
        {gyms.length > 0 && (
          <optgroup label="My gyms">
            {gyms.map((g) => (
              <option key={g.id} value={'gym-' + g.id}>
                {g.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Presets">
          {equipmentTypes.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </optgroup>
        {selected && <option value="edit">Edit gym…</option>}
        <option value="new">＋ New gym…</option>
      </select>
      {editor &&
        createPortal(
          <Editor
            {...props}
            profile={editor === 'new' ? undefined : editor}
            close={() => edit(undefined)}
          />,
          document.body,
        )}
    </div>
  )
}
