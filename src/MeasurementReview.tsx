import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import { day, type Entry, type Props } from './model'
import type { MeasurementKind } from './measurementImport'
import { addMeasurements, editMeasurement, reviewMeasurements } from './measurementSelection'
import './measurementreview.css'

type Options = Props & {
  kind: MeasurementKind
  records: Entry[]
  warnings?: string[]
  back: () => void
  done: (date: string) => void
  fromAi?: boolean
  imageUrl?: string
  sourceText?: string
}
const pageSize = 8
const countText = (n: number) => n.toLocaleString() + (n === 1 ? ' reading' : ' readings')

function Source({ imageUrl, sourceText }: Pick<Options, 'imageUrl' | 'sourceText'>) {
  const [enlarged, enlarge] = useState(false)
  if (!imageUrl && !sourceText) return null
  return (
    <details className="mr-source">
      <summary>View source {imageUrl ? 'photo' : 'text'}</summary>
      {imageUrl ? (
        <div className="mr-image">
          <button
            type="button"
            aria-label={enlarged ? 'Fit photo to width' : 'Enlarge photo'}
            aria-pressed={enlarged}
            onClick={() => enlarge(!enlarged)}
          >
            <img src={imageUrl} alt="Original measurement" />
          </button>
        </div>
      ) : (
        <pre>{sourceText}</pre>
      )}
    </details>
  )
}

function Editor({
  kind,
  row,
  apply,
  close,
}: {
  kind: MeasurementKind
  row: Entry
  apply: (entry: Entry) => void
  close: () => void
}) {
  const [error, setError] = useState('')
  const lab = kind === 'lab'
  const editor = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    editor.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      apply(editMeasurement(row, kind, new FormData(event.currentTarget)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the reading.')
    }
  }
  function field(
    key: 'name' | 'time' | 'amount' | 'unit' | 'flag' | 'range' | 'lab' | 'method',
    label: string,
    wide = false,
  ) {
    return (
      <label className={'field' + (wide ? ' mr-wide' : '')}>
        {label}
        <input
          type="text"
          name={key}
          required={key === 'amount' || key === 'name' || (key === 'unit' && !lab)}
          defaultValue={row[key] ?? ''}
          maxLength={2048}
          inputMode={key === 'amount' ? 'decimal' : undefined}
          placeholder={
            key === 'time' ? 'HH:mm or ISO time' : key === 'unit' && !lab ? 'lb, kg, g or st' : undefined
          }
        />
      </label>
    )
  }
  return (
    <form className="mr-editor" ref={editor} onSubmit={submit} autoComplete="off">
      {lab && field('name', 'Test name', true)}
      <label className="field">
        Date
        <input name="date" type="date" defaultValue={row.date} required min="0001-01-01" max={day()} />
      </label>
      {field('time', 'Time (optional)')}
      {field('amount', lab ? 'Result' : 'Weight')}
      {field('unit', 'Unit')}
      {lab && (
        <>
          <label className="field">
            Qualifier
            <select name="qualifier" defaultValue={row.qualifier || ''}>
              <option value="">None</option>
              {['<', '>', '<=', '>=', '≤', '≥', '='].map((q) => (
                <option key={q}>{q}</option>
              ))}
            </select>
          </label>
          {field('flag', 'Flag')}
          {field('range', 'Reference range', true)}
          {field('lab', 'Lab')}
          {field('method', 'Method')}
        </>
      )}
      {error && (
        <p role="alert" className="mr-wide">
          {error}
        </p>
      )}
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
      <button type="submit" className="btn primary">
        Apply changes
      </button>
    </form>
  )
}

export default function MeasurementReview({
  kind,
  records,
  warnings = [],
  log,
  update,
  toast,
  back,
  done,
  fromAi,
  imageUrl,
  sourceText,
}: Options) {
  const [rows, setRows] = useState(records)
  const [requested, setRequested] = useState<Set<number>>()
  const { selected, skipped, taken } = useMemo(
    () => reviewMeasurements(log, kind, rows, requested),
    [log, kind, rows, requested],
  )
  const [page, setPage] = useState(0)
  const [editing, edit] = useState<number>()
  const [error, setError] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const dialog = list.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    return () => {
      if (dialog) dialog.scrollTop = 0
    }
  }, [])
  const lock = useRef(false)
  const start = page * pageSize
  const pages = Math.ceil(rows.length / pageSize)
  const busy = editing != null

  function changePage(n: number) {
    setPage(n)
    list.current?.scrollIntoView({ block: 'start' })
  }
  function toggle(index: number) {
    const next = new Set(selected)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setRequested(next)
    setError('')
  }
  function apply(index: number, entry: Entry) {
    setRows(rows.map((r, i) => (i === index ? entry : r)))
    setRequested(new Set(selected))
    edit(undefined)
    setError('')
  }
  function save() {
    if (!selected.size || busy || lock.current) return
    lock.current = true
    let date = ''
    try {
      const saved = update((draft) => {
        date = addMeasurements(draft, kind, rows, selected)
      })
      if (!saved || !date) throw Error('Could not add these readings. Check the selection and try again.')
    } catch (e) {
      lock.current = false
      setError(e instanceof Error ? e.message : 'Could not add readings.')
      return
    }
    toast('Added ' + countText(selected.size))
    done(date)
  }

  return (
    <section className="mr-review stack">
      <div>
        <h3>Review readings</h3>
        <p className="muted">
          {fromAi ? 'AI can misread numbers and units. Check each reading against the original. ' : ''}
          Only checked readings will be added. Existing entries stay unchanged.
        </p>
      </div>
      {fromAi && <Source imageUrl={imageUrl} sourceText={sourceText} />}
      {warnings.length > 0 && (
        <details className="mr-warning">
          <summary>Import warnings ({warnings.length})</summary>
          {warnings.map((warning, i) => (
            <p key={i}>{warning}</p>
          ))}
        </details>
      )}
      <div className="mr-list" ref={list}>
        <div className="mr-select">
          <span aria-live="polite">
            {selected.size.toLocaleString()} of {rows.length.toLocaleString()} selected
          </span>
          <button type="button" disabled={busy} onClick={() => setRequested(undefined)}>
            Select all
          </button>
          <button type="button" disabled={busy || !selected.size} onClick={() => setRequested(new Set())}>
            Clear
          </button>
        </div>
        {skipped.size > 0 && <p className="muted">{countText(skipped.size)} skipped automatically.</p>}
        {rows.slice(start, start + pageSize).map((row, i) => {
          const index = start + i
          const reason = skipped.get(index)
          const reading = (row.qualifier || '') + (row.amount ?? '—') + (row.unit ? ' ' + row.unit : '')
          const details = [
            row.lab,
            row.method,
            row.range && 'Range ' + row.range,
            row.flag && 'Flag ' + row.flag,
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <div className="mr-record" key={index}>
              <div className="mr-line">
                <label>
                  <input
                    type="checkbox"
                    aria-label={'Include ' + row.name + ' on ' + row.date + ', reading ' + (index + 1)}
                    checked={selected.has(index)}
                    disabled={busy || !!reason}
                    onChange={() => toggle(index)}
                  />
                  <span>
                    <span className="mr-value">
                      <b>{row.name}</b>
                      <strong>{reading}</strong>
                    </span>
                    <small>
                      {row.date}
                      {row.time && ' · ' + row.time.replace(row.date + 'T', '')}
                    </small>
                    {details && <small>{details}</small>}
                    {row.note && <small>{row.note}</small>}
                    {row.source && <small>{row.source}</small>}
                    {reason && <small className="mr-warning">{reason}</small>}
                  </span>
                </label>
                <button
                  type="button"
                  className="mr-edit"
                  aria-label={'Edit ' + row.name + ', reading ' + (index + 1)}
                  aria-expanded={editing === index}
                  disabled={busy || Object.hasOwn(log.deleted, row.id) || taken.has(row.id)}
                  onClick={() => edit(index)}
                >
                  <PencilLine size={16} /> Edit
                </button>
              </div>
              {editing === index && (
                <Editor kind={kind} row={row} apply={(e) => apply(index, e)} close={() => edit(undefined)} />
              )}
            </div>
          )
        })}
        {pages > 1 && (
          <div className="mr-pages">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous readings"
              disabled={busy || !page}
              onClick={() => changePage(page - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <span>
              Page {page + 1} of {pages}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next readings"
              disabled={busy || page + 1 >= pages}
              onClick={() => changePage(page + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
      </div>
      {!busy && (
        <div className="mr-confirm">
          {error && <p role="alert">{error}</p>}
          <button type="button" className="btn" onClick={back}>
            <ArrowLeft size={16} /> Back
          </button>
          <button type="button" className="btn primary" disabled={!selected.size} onClick={save}>
            <Check size={17} /> Add {countText(selected.size)}
          </button>
        </div>
      )}
    </section>
  )
}
