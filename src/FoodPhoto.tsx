import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, Check, ChevronDown, ChevronUp, Copy, ImagePlus, ScanLine, X } from 'lucide-react'
import type { Entry } from './model'
import AiAction from './AiAction'
import { foods } from './foods'
import {
  analyzeMeal,
  estimateMeal,
  mealPrompt,
  photoCapability,
  portionWeight,
  readMeal,
  readPortions,
  type Portion,
} from './food'
import './foodphoto.css'

type FoodProps = { onEstimate: (entry: Partial<Entry>) => void }
type Draft = { items: Portion[]; meal?: Partial<Entry> }
const nutrients = ['calories', 'protein', 'carbs', 'fat', 'fiber'] as const
const labels = { calories: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat', fiber: 'Fiber' }
const sources = {
  label: 'Label',
  estimate: 'AI estimate',
  USDA: 'USDA estimate',
  manual: 'Edited',
  mixed: 'Mixed',
}
const names = new Set(foods.map((food) => food.name))
const choices = foods.map((f) => (
  <option key={f.fdc} value={f.name}>
    {f.name}
  </option>
))
const example = [
  'ingredients:',
  '  - name: "Protein bar"',
  '    source: label',
  '    grams: 50',
  '    calories: 190',
  '    protein: 18',
  '    carbs: 17',
  '    fat: 6',
  '    fiber: 3',
].join('\n')

function brief(entry: Partial<Entry>) {
  return nutrients
    .filter((key) => entry[key] !== undefined)
    .slice(0, 2)
    .map((key) => entry[key] + (key === 'calories' ? ' kcal' : ' g ' + key))
    .join(' · ')
}

export default function FoodPhoto({ onEstimate }: FoodProps) {
  const [open, show] = useState(false)
  // Keep editable portions while the meal form is open, never the photo.
  const [draft, setDraft] = useState<Draft>({ items: [] })
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <div className="food-photo">
      <button
        ref={toggle}
        type="button"
        className="btn food-open"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Camera size={17} /> Photo or ingredients
        {draft.items.length > 0 && <span className="chip">{draft.items.length}</span>}
        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && (
        <Builder
          draft={draft}
          setDraft={setDraft}
          onEstimate={(entry) => {
            onEstimate(entry)
            show(false)
            toggle.current?.focus({ preventScroll: true })
            toggle.current?.scrollIntoView({ block: 'start' })
          }}
        />
      )}
    </div>
  )
}

function Builder({
  onEstimate,
  draft,
  setDraft,
}: FoodProps & { draft: Draft; setDraft: (draft: Draft) => void }) {
  const { items, meal } = draft
  const [image, setImage] = useState<File>()
  const [url, setUrl] = useState('')
  const [mode, setMode] = useState<'ready' | 'download' | 'manual' | 'checking'>('checking')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [response, setResponse] = useState('')
  const [description, describe] = useState('')
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle')
  const camera = useRef<HTMLInputElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const aiPrompt = useRef<HTMLDetailsElement>(null)
  const task = useRef<AbortController | null>(null)
  const total = estimateMeal(items, meal)
  const busy = !!progress

  useEffect(() => {
    if (!image) return
    let live = true
    const objectUrl = URL.createObjectURL(image)
    setUrl(objectUrl)
    photoCapability().then((state) => {
      if (live) setMode(state)
    })
    return () => {
      live = false
      URL.revokeObjectURL(objectUrl)
      task.current?.abort()
    }
  }, [image])

  function clearImage() {
    task.current?.abort()
    setProgress('')
    setImage(undefined)
    setUrl('')
    setMode('checking')
    setError('')
  }

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0]
    if (!file) return
    e.currentTarget.value = ''
    clearImage()
    if (!/^image\/(png|jpeg|webp|heic|heif|avif)$/i.test(file.type) || file.size > 24 * 1024 * 1024) {
      setError('Choose a photo under 24 MB, such as a JPEG or PNG.')
      return
    }
    setImage(file)
  }

  function review(next: Draft) {
    setDraft(next)
    setResponse('')
    if (aiPrompt.current) aiPrompt.current.open = false
    clearImage()
    const result = estimateMeal(next.items, next.meal)
    if (result) onEstimate(result)
    else setError('Check the ingredients below to finish filling your meal.')
  }

  function pasteResponse() {
    try {
      review(readMeal(response))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the reply and try again.')
    }
  }

  async function scan() {
    if (!image || busy) return
    const request = new AbortController()
    task.current = request
    setError('')
    setProgress('Preparing the local model…')
    try {
      const portions = await analyzeMeal(image, request.signal, setProgress)
      if (request.signal.aborted) return
      review({ items: portions })
    } catch {
      if (!request.signal.aborted)
        setError('Couldn’t read this meal. Try another photo or select the foods below.')
    } finally {
      if (task.current === request) {
        task.current = null
        setProgress('')
      }
    }
  }

  // Whole-meal fallback values only describe the original ingredients and portions.
  function change(next: Portion[]) {
    setDraft({ items: next })
    setError('')
  }
  function edit(index: number, portion: Portion) {
    change(items.map((item, i) => (i === index ? portion : item)))
  }

  return (
    <div className="food-builder">
      <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={choose} />
      <input hidden type="file" accept="image/*" ref={upload} onChange={choose} />
      {items.length > 0 || meal ? (
        <small>A new scan or AI reply replaces this draft. You can edit the ingredients below.</small>
      ) : (
        <small>Photograph a meal or a label to fill the form. Check the estimates before saving.</small>
      )}
      {url && image ? (
        <>
          <div className="food-preview">
            <img
              alt="Meal to review"
              src={url}
              onError={() => {
                clearImage()
                setError('Unable to display that photo. Try JPEG or PNG.')
              }}
            />
            <button type="button" className="icon-btn" aria-label="Remove photo" onClick={clearImage}>
              <X size={17} />
            </button>
          </div>
          {busy ? (
            <div className="between">
              <small role="status">{progress}</small>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  task.current?.abort()
                  setProgress('')
                }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <AiAction
                prompt={mealPrompt}
                image={image}
                onResult={(raw) => review(readMeal(raw))}
                purpose="meal"
              />
              {(mode === 'ready' || mode === 'download') && (
                <>
                  {mode === 'download' && (
                    <small>
                      Chrome needs to download its local AI model first. This can take several GB. Use Wi-Fi.
                    </small>
                  )}
                  <button type="button" className="btn" onClick={scan}>
                    <ScanLine size={17} />
                    {mode === 'download' ? 'Download model and analyze' : 'Analyze on this device'}
                  </button>
                </>
              )}
            </>
          )}
          <small>Glog leaves photos out of your log. Only share them with a service you trust.</small>
        </>
      ) : (
        <div className="food-buttons">
          <button type="button" className="btn" onClick={() => camera.current?.click()}>
            <Camera size={16} />
            Camera
          </button>
          <button type="button" className="btn" onClick={() => upload.current?.click()}>
            <ImagePlus size={16} />
            Choose photo
          </button>
        </div>
      )}
      {!image && (
        <details>
          <summary>Describe a meal</summary>
          <div className="food-assist">
            <label className="field">
              Type or dictate foods and portions for an AI estimate
              <textarea
                rows={2}
                maxLength={2000}
                placeholder="2 eggs, 1 slice of toast and a banana"
                value={description}
                onChange={(event) => describe(event.target.value)}
              />
            </label>
            {description.trim() && (
              <AiAction
                purpose="meal"
                prompt={mealPrompt}
                text={description}
                onResult={(raw) => review(readMeal(raw))}
              />
            )}
          </div>
        </details>
      )}
      {!busy && (
        <details ref={aiPrompt}>
          <summary>Paste an AI reply or copy a prompt</summary>
          <div className="food-assist">
            <small>
              Send the prompt and your photo to an AI app you trust. Paste its full YAML reply here.
            </small>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mealPrompt)
                  setCopy('done')
                } catch {
                  setCopy('manual')
                }
              }}
            >
              {copy === 'done' ? (
                <>
                  <Check size={16} /> Prompt copied
                </>
              ) : (
                <>
                  <Copy size={16} /> Copy meal prompt
                </>
              )}
            </button>
            {copy === 'manual' && (
              <textarea
                aria-label="Meal prompt to copy"
                readOnly
                value={mealPrompt}
                rows={5}
                onFocus={(event) => event.target.select()}
              />
            )}
            <textarea
              aria-label="Paste the AI meal response"
              value={response}
              rows={7}
              autoCapitalize="off"
              spellCheck={false}
              onChange={(event) => setResponse(event.target.value)}
              placeholder={example}
            />
            <button type="button" className="btn primary" disabled={!response.trim()} onClick={pasteResponse}>
              Fill meal form
            </button>
          </div>
        </details>
      )}
      {error && <small role="alert">{error}</small>}
      <span className="eyebrow">Ingredients</span>
      {meal && <small>Editing ingredients recalculates totals using only the foods below.</small>}
      {items.map((item, i) => {
        const unknown = !names.has(item.name) && !item.nutrition
        const invalid = !!item.grams.trim() && !portionWeight(item)
        const preview = estimateMeal([item])
        const supplied = item.nutrition?.source
        const showSupplied =
          supplied && !(supplied === 'estimate' && names.has(item.name) && portionWeight(item))
        return (
          <div key={i + ':' + item.name} className="food-part">
            <select
              aria-label={'Food ' + (i + 1)}
              disabled={busy}
              value={showSupplied ? 'provided' : unknown ? '' : item.name}
              onChange={(event) =>
                edit(i, {
                  name: event.target.value,
                  grams: item.grams,
                  gramsEstimated: item.gramsEstimated,
                })
              }
            >
              {showSupplied && (
                <option value="provided">
                  {item.name} · {sources[supplied]}
                </option>
              )}
              {unknown && (
                <option value="" disabled>
                  {item.name}
                </option>
              )}
              {choices}
            </select>
            <label className="food-grams">
              <input
                aria-label={item.name + ' in grams'}
                type="text"
                inputMode="decimal"
                value={item.grams}
                placeholder="—"
                maxLength={7}
                disabled={busy}
                aria-invalid={invalid}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => edit(i, { ...item, grams: event.target.value, gramsEstimated: false })}
              />
              g
            </label>
            <button
              type="button"
              className="icon-btn"
              disabled={busy}
              aria-label={'Remove ' + item.name}
              onClick={() => change(items.filter((_, j) => i !== j))}
            >
              <X size={17} />
            </button>
            {invalid ? (
              <small role="alert">Use 0.1 to 5,000 grams, or leave this blank.</small>
            ) : unknown ? (
              <small role="alert">Choose a match for “{item.name}” or enter label values.</small>
            ) : !item.grams && !item.nutrition ? (
              <small>Add grams to use USDA values.</small>
            ) : (
              preview && (
                <small>
                  {brief(preview)} · {preview.source}
                  {item.gramsEstimated ? ' · Estimated portion' : ''}
                </small>
              )
            )}
            {showSupplied && !item.nutrition?.grams && (
              <small>These values are for the whole portion. Grams won’t rescale them.</small>
            )}
            {!busy && <LabelEditor key={supplied} item={item} apply={(next) => edit(i, next)} />}
          </div>
        )
      })}
      {items.length < 20 && (
        <>
          <select
            aria-label="Add ingredient"
            value=""
            disabled={busy}
            onChange={(e) => {
              const selected = foods.find((f) => f.name === e.target.value)
              if (selected) change([...items, { name: selected.name, grams: String(selected.grams) }])
            }}
          >
            <option disabled value="">
              + Add ingredient
            </option>
            {choices}
          </select>
          {!busy && <LabelEditor apply={(next) => change([...items, next])} />}
        </>
      )}
      {(items.length > 0 || meal) && (
        <>
          {total ? (
            <div className="food-total" aria-live="polite">
              <strong>{total.name}</strong>
              {nutrients.map((key) => {
                const source = total.nutritionSources?.[key]
                return (
                  <div key={key}>
                    <span>{labels[key]}</span>
                    <small>
                      {source === 'mixed' && total.estimated
                        ? 'Mixed · estimated'
                        : source && sources[source]}
                    </small>
                    <b>
                      {total[key] === undefined ? '—' : total[key] + (key === 'calories' ? ' kcal' : ' g')}
                    </b>
                  </div>
                )
              })}
              {total.source && (
                <small>
                  {total.estimated && 'Includes estimates · '}
                  {total.source}
                </small>
              )}
              {nutrients.some((key) => total[key] === undefined) && (
                <small>Missing totals stay blank. You can add them on the meal form.</small>
              )}
            </div>
          ) : (
            <small>Check portions or add a nutrient for each ingredient to calculate totals.</small>
          )}
          <button
            className="btn primary"
            type="button"
            disabled={!total || busy}
            onClick={() => total && onEstimate(total)}
          >
            {total?.estimated === false ? 'Use values' : 'Use estimate'}
          </button>
        </>
      )}
    </div>
  )
}

function LabelEditor({ item, apply }: { item?: Portion; apply: (portion: Portion) => void }) {
  const [error, setError] = useState('')
  const details = useRef<HTMLDetailsElement>(null)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const numbers = Object.fromEntries(
      ['grams', ...nutrients].filter((key) => fields.get(key)).map((key) => [key, Number(fields.get(key))]),
    )
    if (!nutrients.some((key) => key in numbers)) {
      setError('Enter a value from the label to apply it.')
      return
    }
    try {
      const name = item?.name || String(fields.get('name') || '').trim() || 'Food'
      const [entry] = readPortions(JSON.stringify({ ingredients: [{ name, source: 'label', ...numbers }] }))
      if (item && portionWeight(item)) {
        entry.grams = item.grams
        entry.gramsEstimated = item.gramsEstimated
      }
      apply(entry)
      setError('')
      event.currentTarget.reset()
      if (details.current) details.current.open = false
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the serving size and label values.')
    }
  }
  return (
    <details ref={details}>
      <summary>{item ? 'Enter label values' : 'Add food from a label'}</summary>
      <form onSubmit={submit} className="food-label">
        {!item && (
          <label className="field">
            Food name
            <input name="name" placeholder="Food" maxLength={80} />
          </label>
        )}
        <small>
          Enter one serving and its weight, or leave grams blank and enter totals for the portion eaten.
          {item?.nutrition && ' These replace the supplied values.'}
        </small>
        <div className="food-label-fields">
          <label className="field">
            Serving (g)
            <input
              name="grams"
              type="number"
              inputMode="decimal"
              min="0.1"
              max="5000"
              step="0.01"
              placeholder="—"
            />
          </label>
          {nutrients.map((key) => (
            <label className="field" key={key}>
              {labels[key]} {key === 'calories' ? '(kcal)' : '(g)'}
              <input name={key} type="number" inputMode="decimal" min="0" step="any" placeholder="—" />
            </label>
          ))}
        </div>
        {error && <small role="alert">{error}</small>}
        <button type="submit" className="btn">
          {item ? 'Apply label' : 'Add food'}
        </button>
      </form>
    </details>
  )
}
