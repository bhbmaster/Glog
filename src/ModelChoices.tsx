import { useEffect, useState } from 'react'
import { ListFilter } from 'lucide-react'
import { models, type Model } from './aiRequest'
import type { RouterModel } from './openRouterModels'

const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 5 })

function details(m: Model) {
  const support =
    m.vision === false ? 'Text only' : m.vision ? 'Photos + text' : 'Check photo support with Find models'
  if (m.inputPrice == null || m.outputPrice == null) return support
  return (
    support +
    ' · ' +
    price.format(m.inputPrice) +
    ' in / ' +
    price.format(m.outputPrice) +
    ' out per million text tokens'
  )
}

type Options = {
  selected: Model
  catalog?: RouterModel[]
  onSelect: (model: Model) => void
  lookup: () => void
  cancel: () => void
  loading: boolean
  disabled: boolean
  canLookup: boolean
  lookupError: string
}

export default function ModelChoices({
  selected,
  catalog,
  onSelect,
  lookup,
  cancel,
  loading,
  disabled,
  canLookup,
  lookupError,
}: Options) {
  const [query, setQuery] = useState('')
  useEffect(() => setQuery(''), [catalog])
  const recommended = catalog?.[0]
  const options: Model[] =
    catalog ?? (models.some((m) => m.id === selected.id) ? models : [selected, ...models])
  const filter = query.toLowerCase().trim()
  const matches = filter
    ? options.filter((m) => (m.id + ' ' + m.name).toLowerCase().includes(filter))
    : options
  const keep = !matches.some((m) => m.id === selected.id)
  function pick(model: Model) {
    onSelect(model)
    setQuery('')
  }
  return (
    <div className="ai-models">
      <div className="between">
        <label className="field" htmlFor="ai-model">
          Model
        </label>
        <button
          type="button"
          className="gl-link"
          disabled={disabled || !canLookup}
          onClick={loading ? cancel : lookup}
        >
          <ListFilter size={16} />
          {loading ? 'Cancel lookup' : catalog ? 'Refresh models' : 'Find models'}
        </button>
      </div>
      {loading && (
        <p className="muted" role="status">
          Checking OpenRouter for this key…
        </p>
      )}
      {lookupError && (
        <p role="alert" className="ai-error">
          {lookupError}
        </p>
      )}
      {catalog && recommended && (
        <div className="ai-suggest" role="status">
          <p>
            {catalog.length.toLocaleString()} {catalog.length === 1 ? 'model' : 'models'} on your account
          </p>
          <b>Suggested · {recommended.name}</b>
          <p>{details(recommended)}</p>
          <p className="muted">Ranked by photo support, then listed text prices. Image fees can vary.</p>
          {selected.id !== recommended.id && (
            <button
              type="button"
              className="gl-link"
              disabled={loading || disabled}
              onClick={() => pick(recommended)}
            >
              Use suggestion
            </button>
          )}
        </div>
      )}
      {catalog && catalog.length > 8 && (
        <input
          aria-label="Filter models"
          type="search"
          placeholder="Search models or providers"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={loading || disabled}
        />
      )}
      {filter && !matches.length && (
        <p className="muted" role="status">
          No matches. Try a different name.
        </p>
      )}
      <select
        id="ai-model"
        disabled={loading || disabled}
        value={selected.id}
        onChange={(e) => {
          const next = options.find((m) => m.id === e.target.value)
          if (next) pick(next)
        }}
      >
        {keep && <option value={selected.id}>{selected.name} (current)</option>}
        {matches.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
            {m.vision === false ? ' · Text only' : ''}
          </option>
        ))}
      </select>
      {catalog ? (
        <>
          {selected.id !== recommended?.id && <p className="muted">{details(selected)}</p>}
          <p className="muted ai-model-id">{selected.id}</p>
        </>
      ) : (
        <p className="muted">Find models checks your key with OpenRouter. It sends no log data.</p>
      )}
    </div>
  )
}
