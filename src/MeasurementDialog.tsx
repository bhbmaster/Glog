import { useEffect, useRef, useState } from 'react'
import { Camera, Check, Copy, FileUp, FlaskConical, Scale, X } from 'lucide-react'
import { day, type Props } from './model'
import Modal from './Modal'
import AiAction from './AiAction'
import { isJournalText } from './aiRequest'
import MeasurementReview from './MeasurementReview'
import {
  measurementExample,
  measurementPrompt,
  readMeasurements,
  type MeasurementKind,
} from './measurementImport'
import { localReadings, singleWeight, type ReadingDraft } from './readingInput'
import { isLabCsv } from './labcsv'
import { isScaleCsv } from './scaleCsv'
import { transferFile } from './transfer'
import './measurementdialog.css'

export type OpenMeasurements = (kind: MeasurementKind, date?: string) => void

export function MeasurementActions({ open, date }: { open: OpenMeasurements; date?: string }) {
  return (
    <div className="mi-actions">
      <button type="button" className="btn" onClick={() => open('weight', date)}>
        <Scale size={17} /> Import weight
      </button>
      <button type="button" className="btn" onClick={() => open('lab', date)}>
        <FlaskConical size={17} /> Import labs
      </button>
    </div>
  )
}

export default function MeasurementImport({
  kind,
  initialDate,
  close,
  done,
  ...props
}: Props & {
  kind: MeasurementKind
  initialDate: string
  close: () => void
  done: (date: string) => void
}) {
  const [date, setDate] = useState(initialDate)
  const [text, setText] = useState('')
  const [image, setImage] = useState<File>()
  const [url, setUrl] = useState('')
  const [draft, review] = useState<ReadingDraft>()
  const [error, warn] = useState('')
  const [busy, reading] = useState(false)
  const [copied, mark] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const photo = useRef<HTMLInputElement>(null)
  const lab = kind === 'lab'
  const prompt = measurementPrompt(kind, date)

  useEffect(() => {
    mark(false)
  }, [prompt])
  useEffect(() => {
    if (!image) return
    const src = URL.createObjectURL(image)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [image])

  function local(source: string) {
    warn('')
    try {
      review(localReadings(source, kind, date))
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Check this source and try again.')
    }
  }
  function reply(raw: string) {
    warn('')
    review({ records: readMeasurements(raw, kind, 'AI transcription'), fromAi: true })
  }
  async function open(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file || busy) return
    warn('')
    if (/^image\/(png|jpeg|webp|heic|heif|avif)$/i.test(file.type)) {
      if (file.size > 24 * 1024 * 1024) return warn('Choose a photo under 24 MB.')
      setImage(file)
      return
    }
    if (!/\.(csv|tsv|ya?ml|txt|json)$/i.test(file.name))
      return warn('Use a screenshot for a PDF or report. For data files, choose CSV, TSV or YAML.')
    reading(true)
    try {
      const raw = await transferFile(file)
      setText(raw)
      setImage(undefined)
      local(raw)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not open this file.')
    } finally {
      reading(false)
    }
  }
  const sample = lab
    ? 'Date,Marker,Result,Unit\n2025-03-10,Ferritin,45,ng/mL'
    : 'Date,Time,Weight (lb)\n2025-03-10,07:15,181.5'
  const example = measurementExample(kind)
  const message = lab
    ? 'Use a dated report with numeric results. Check collection dates, units and limits.'
    : 'Use a scale photo or export. For a shared scale, export only your readings.'
  const offerAI =
    !busy &&
    text.length <= 50000 &&
    text.trim() &&
    !isJournalText(text) &&
    !(kind === 'weight' && singleWeight.test(text.trim())) &&
    !isLabCsv(text) &&
    !isScaleCsv(text)
  return (
    <Modal title={lab ? 'Import labs' : 'Import weight'} onClose={close}>
      {draft ? (
        <MeasurementReview
          {...props}
          {...draft}
          imageUrl={url}
          sourceText={image ? undefined : text}
          kind={kind}
          back={() => review(undefined)}
          done={done}
        />
      ) : (
        <div className="stack mi-source">
          <p className="muted">{message}</p>
          <input
            ref={picker}
            type="file"
            hidden
            accept=".csv,.tsv,.yaml,.yml,.txt,.json,text/csv,text/plain,text/tab-separated-values,application/yaml"
            onChange={(e) => void open(e.currentTarget)}
          />
          <input
            ref={photo}
            type="file"
            hidden
            accept="image/*"
            onChange={(e) => void open(e.currentTarget)}
          />
          {image ? (
            <div className="mi-photo">
              {url && (
                <img
                  src={url}
                  alt="Selected measurement"
                  onError={() => {
                    setImage(undefined)
                    warn('Could not display this photo. Try JPEG or PNG.')
                  }}
                />
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove photo"
                onClick={() => {
                  setImage(undefined)
                  warn('')
                }}
              >
                <X size={18} />
              </button>
            </div>
          ) : (
            <>
              <div className="mi-actions">
                <button type="button" className="btn" disabled={busy} onClick={() => picker.current?.click()}>
                  <FileUp size={17} /> {busy ? 'Reading…' : 'Choose file'}
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => photo.current?.click()}>
                  <Camera size={17} /> Photo
                </button>
              </div>
              <label className="field">
                {lab ? 'Paste YAML, CSV or report text' : 'Paste a weight with units, YAML, CSV or text'}
                <textarea
                  rows={4}
                  disabled={busy}
                  value={text}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={lab ? sample : 'e.g. 181.5 lb or 82.3 kg'}
                  onChange={(e) => {
                    setText(e.target.value)
                    warn('')
                  }}
                />
              </label>
            </>
          )}
          {!lab && (
            <label className="field">
              Date for a single undated weight
              <input
                type="date"
                min="0001-01-01"
                max={day()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value)
                  warn('')
                }}
              />
            </label>
          )}
          {error && (
            <p className="mi-error" role="alert">
              {error}
            </p>
          )}
          {!image && (
            <>
              <button
                type="button"
                className="btn primary"
                disabled={!text.trim() || busy}
                onClick={() => local(text)}
              >
                Review readings
              </button>
              <p className="muted">
                YAML, CSV and TSV are read on this device. For a PDF, take a screenshot of the results.
              </p>
            </>
          )}
          {(image || offerAI) && (
            <AiAction
              prompt={prompt}
              purpose={kind}
              image={image}
              text={image ? undefined : text}
              onResult={reply}
            />
          )}
          <details className="mi-help">
            <summary>Copy AI prompt or see examples</summary>
            <div className="stack">
              <p>
                Remove personal details before sharing with another app. Send the source and prompt there.
                Paste its YAML here and check every value.
              </p>
              <button
                className="btn"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(prompt)
                    mark(true)
                  } catch {
                    warn('Select and copy the instructions below.')
                  }
                }}
              >
                {copied ? (
                  <>
                    <Check size={16} /> Prompt copied
                  </>
                ) : (
                  <>
                    <Copy size={16} /> Copy AI prompt
                  </>
                )}
              </button>
              <label className="field">
                AI instructions
                <textarea rows={3} readOnly value={prompt} onFocus={(e) => e.currentTarget.select()} />
              </label>
              <label className="field">
                Example YAML
                <textarea rows={6} readOnly value={example} onFocus={(e) => e.currentTarget.select()} />
              </label>
              <label className="field">
                Example CSV
                <textarea rows={3} readOnly value={sample} onFocus={(e) => e.currentTarget.select()} />
              </label>
            </div>
          </details>
        </div>
      )}
    </Modal>
  )
}
