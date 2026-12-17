import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Check, ChevronDown, ChevronUp, Copy, ImagePlus, ScanLine, X } from 'lucide-react'
import type { Entry } from './model'
import { foods } from './foods'
import {
  analyzeMeal,
  estimateMeal,
  mealPrompt,
  photoCapability,
  portionWeight,
  readPortions,
  type Portion,
} from './food'
import './foodphoto.css'

type FoodProps = { onEstimate: (entry: Partial<Entry>) => void }
const names = new Set(foods.map((food) => food.name))
const choices = foods.map((f) => (
  <option key={f.fdc} value={f.name}>
    {f.name}
  </option>
))

export default function FoodPhoto({ onEstimate }: FoodProps) {
  const [open, show] = useState(false)
  // Preserve edits while reviewing the meal form, without keeping the photo.
  const [items, setItems] = useState<Portion[]>([])
  return (
    <div className="food-photo">
      <button type="button" className="btn food-open" aria-expanded={open} onClick={() => show(!open)}>
        <Camera size={17} /> Photo or ingredients{' '}
        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && (
        <Builder
          items={items}
          setItems={setItems}
          onEstimate={(entry) => {
            onEstimate(entry)
            show(false)
          }}
        />
      )}
    </div>
  )
}

function Builder({
  onEstimate,
  items,
  setItems,
}: FoodProps & { items: Portion[]; setItems: (rows: Portion[]) => void }) {
  const [image, setImage] = useState<File>()
  const [url, setUrl] = useState('')
  const [mode, setMode] = useState<'ready' | 'download' | 'manual' | 'checking'>('checking')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const [response, setResponse] = useState('')
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle')
  const camera = useRef<HTMLInputElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const aiPrompt = useRef<HTMLDetailsElement>(null)
  const task = useRef<AbortController | null>(null)
  const total = estimateMeal(items)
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
    setReviewed(false)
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

  function addPortions(rows: Portion[]) {
    if (items.length + rows.length > 20) {
      setError('Keep this meal to 20 ingredients or fewer.')
      return false
    }
    setItems([...items, ...rows])
    setError('')
    setResponse('')
    if (aiPrompt.current) aiPrompt.current.open = false
    return true
  }

  function pasteResponse() {
    try {
      addPortions(readPortions(response))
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
      setMode('ready')
      setReviewed(addPortions(portions))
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

  function edit(index: number, change: Partial<Portion>) {
    setItems(items.map((item, i) => (i === index ? { ...item, ...change } : item)))
    setError('')
  }

  return (
    <div className="food-builder">
      <input hidden type="file" accept="image/*" capture="environment" ref={camera} onChange={choose} />
      <input hidden type="file" accept="image/*" ref={upload} onChange={choose} />
      {url ? (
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
          ) : reviewed ? (
            <small role="status">Review the suggested foods and portions below.</small>
          ) : mode === 'manual' ? (
            <small>
              Automatic recognition is unavailable in this browser. Choose foods below or use the AI prompt.
            </small>
          ) : mode === 'checking' ? (
            <small role="status">Checking for on-device analysis…</small>
          ) : (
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
      <small>Glog keeps the photo on this device and discards it when you close the helper.</small>
      {!busy && (
        <details ref={aiPrompt}>
          <summary>Use an AI app with the photo</summary>
          <div className="food-assist">
            <small>
              Share your picture and this prompt with an app you trust. That service will receive the
              picture. Paste its YAML response here to review.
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
                  <Check size={16} />
                  Prompt copied
                </>
              ) : (
                <>
                  <Copy size={16} />
                  Copy meal prompt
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
              rows={3}
              maxLength={12000}
              onChange={(event) => setResponse(event.target.value)}
              placeholder={'ingredients:\n  - name: "Banana"\n    grams: 118'}
            />
            <button type="button" className="btn" disabled={!response.trim()} onClick={pasteResponse}>
              Add to ingredient list
            </button>
          </div>
        </details>
      )}
      {error && <small role="alert">{error}</small>}
      <span className="eyebrow">Ingredients · grams</span>
      {items.map((item, i) => {
        const unknown = !names.has(item.name)
        return (
          <div key={i} className="food-part">
            {unknown && <small>Choose a match for “{item.name}” or remove it.</small>}
            <select
              aria-label={'Food ' + (i + 1)}
              disabled={busy}
              value={unknown ? '' : item.name}
              onChange={(event) => edit(i, { name: event.target.value })}
            >
              {unknown && (
                <option value="" disabled>
                  Choose a match
                </option>
              )}
              {choices}
            </select>
            <input
              aria-label={item.name + ' in grams'}
              type="text"
              inputMode="decimal"
              value={item.grams}
              maxLength={7}
              disabled={busy}
              aria-invalid={!portionWeight(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => edit(i, { grams: event.target.value })}
            />
            <button
              type="button"
              className="icon-btn"
              disabled={busy}
              aria-label={'Remove ' + item.name}
              onClick={() => {
                setItems(items.filter((_, j) => i !== j))
                setError('')
              }}
            >
              <X size={17} />
            </button>
          </div>
        )
      })}
      {items.length < 20 && (
        <select
          aria-label="Add ingredient"
          value=""
          disabled={busy}
          onChange={(e) => {
            const selected = foods.find((f) => f.name === e.target.value)
            if (selected) addPortions([{ name: selected.name, grams: String(selected.grams) }])
          }}
        >
          <option disabled value="">
            + Add ingredient
          </option>
          {choices}
        </select>
      )}
      {!!items.length && (
        <>
          {items.some((i) => !portionWeight(i)) && (
            <small role="alert">Use 0.1 to 5,000 grams per ingredient.</small>
          )}
          {total && (
            <div className="food-total" aria-live="polite">
              <strong>
                {total.calories} kcal · {total.protein} g protein
              </strong>
              <small>
                {total.carbs} g carbs · {total.fat} g fat · {total.fiber} g fiber
              </small>
            </div>
          )}
          <small>Check portions, cooking oils and sauces. Estimates use USDA SR Legacy values.</small>
          <button
            className="btn primary"
            type="button"
            disabled={!total || busy}
            onClick={() => {
              if (total) onEstimate(total)
            }}
          >
            Use estimate
          </button>
        </>
      )}
    </div>
  )
}
