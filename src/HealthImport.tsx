import { useEffect, useMemo, useRef, useState } from 'react'
import { Apple, ChevronLeft, ChevronRight, FileSpreadsheet, FolderOpen } from 'lucide-react'
import Modal from './Modal'
import type { Entry, Log, Session } from './model'
import type { HealthFile, HealthOptions, HealthPreview, HealthResponse } from './health'
import './health.css'

type Props = { onImport: (log: Log) => void; workouts?: Session[] }
type Kind = HealthFile['kind']
const pageSize = 8
const names = { apple: 'Apple Health', lab: 'Lab CSV' }
const defaults: HealthOptions = {
  from: '',
  to: '',
  workouts: true,
  weight: true,
  height: true,
  sleep: true,
}

export default function HealthImport({ onImport, workouts = [] }: Props) {
  const [kind, setKind] = useState<Kind>()
  return (
    <section className="panel health-files">
      <div>
        <h2>Health files</h2>
        <p className="muted">Review records on this device before adding them.</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => setKind('apple')}>
          <Apple size={17} />
          Apple Health
        </button>
        <button className="btn" onClick={() => setKind('lab')}>
          <FileSpreadsheet size={17} />
          Lab CSV
        </button>
      </div>
      {kind && (
        <HealthDialog
          kind={kind}
          workouts={workouts}
          onImport={(log) => {
            setKind(undefined)
            onImport(log)
          }}
          close={() => setKind(undefined)}
        />
      )}
    </section>
  )
}

function HealthDialog({ kind, workouts = [], onImport, close }: Props & { kind: Kind; close: () => void }) {
  const apple = kind === 'apple'
  const [options, setOptions] = useState(defaults)
  const [lab, setLab] = useState('')
  const [file, setFile] = useState<File>()
  const [percent, setPercent] = useState<number>()
  const [preview, setPreview] = useState<HealthPreview>()
  const [problem, setProblem] = useState('')
  const [excluded, setExcluded] = useState(new Set<string>())
  const [overlap, setOverlap] = useState(new Set<string>())
  const [page, setPage] = useState(0)
  const worker = useRef<Worker | null>(null)
  const rows = useMemo(
    () =>
      preview
        ? [...preview.log.workouts, ...preview.log.entries].sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [preview],
  )
  const count = rows.length - excluded.size
  const running = percent !== undefined
  useEffect(() => () => worker.current?.terminate(), [])
  function stop() {
    worker.current?.terminate()
    worker.current = null
    setPercent(undefined)
  }
  function scan() {
    if (!file) return
    if (apple && !options.sleep && !options.workouts && !options.weight && !options.height)
      return setProblem('Choose at least one category.')
    if (apple && options.from && options.to && options.from > options.to)
      return setProblem('Choose an end date on or after the start date.')
    setProblem('')
    setPercent(0)
    try {
      const w = new Worker(new URL('./health.worker.ts', import.meta.url), { type: 'module' })
      worker.current = w
      w.onerror = () => {
        stop()
        setProblem('Could not read this file. Try a smaller export or reload Glog.')
      }
      w.onmessage = (event: MessageEvent<HealthResponse>) => {
        const r = event.data
        if ('percent' in r) return setPercent(r.percent)
        stop()
        if ('error' in r) return setProblem(r.error)
        if (!r.preview.log.entries.length && !r.preview.log.workouts.length) {
          setProblem(['No records matched.', ...r.preview.issues].join(' '))
          return
        }
        const possible = findOverlaps(r.preview.log.workouts, workouts)
        setOverlap(possible)
        setExcluded(new Set(possible))
        setPage(0)
        setPreview(r.preview)
      }
      w.postMessage({ kind, file, lab, options } satisfies HealthFile)
    } catch {
      stop()
      setProblem('This browser could not start the file reader.')
    }
  }
  function select(id: string) {
    const updated = new Set(excluded)
    if (excluded.has(id)) updated.delete(id)
    else updated.add(id)
    setExcluded(updated)
  }
  function send() {
    if (!preview || !count) return
    const { log } = preview
    onImport({
      ...log,
      entries: log.entries.filter((e) => !excluded.has(e.id)),
      workouts: log.workouts.filter((s) => !excluded.has(s.id)),
    })
  }
  return (
    <Modal title={names[kind]} onClose={close} wide>
      <div className="health-reader stack">
        {!preview ? (
          <>
            {apple ? (
              <>
                <p>
                  In Health on iPhone, open your profile and choose <strong>Export All Health Data</strong>.
                  Select the ZIP or its <strong>export.xml</strong> file here.
                </p>
                <div className="row">
                  {(['workouts', 'weight', 'height', 'sleep'] as const).map((key) => (
                    <label key={key} className="health-check">
                      <input
                        type="checkbox"
                        disabled={running}
                        checked={options[key]}
                        onChange={() => setOptions({ ...options, [key]: !options[key] })}
                      />
                      {{ workouts: 'Workouts', weight: 'Weight', height: 'Height', sleep: 'Sleep' }[key]}
                    </label>
                  ))}
                </div>
                <div className="health-dates">
                  <label className="field">
                    From
                    <input
                      type="date"
                      disabled={running}
                      value={options.from}
                      onChange={(e) => setOptions({ ...options, from: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Through
                    <input
                      type="date"
                      disabled={running}
                      value={options.to}
                      onChange={(e) => setOptions({ ...options, to: e.target.value })}
                    />
                  </label>
                </div>
                <p className="muted">
                  Leave dates blank for all available history. Workouts include duration and activity type.
                  Sleep combines overlapping asleep stages by wake date.
                </p>
              </>
            ) : (
              <>
                <p>
                  Choose a CSV or TSV with one numeric result per row. Use YYYY-MM-DD or US month/day/year
                  dates.
                </p>
                <div className="health-example">
                  <span className="eyebrow">Example columns</span>
                  <code>Date,Biomarker,Result,Unit,Reference Range,Lab,Method,Flag</code>
                </div>
                <label className="field">
                  Lab name for rows without one
                  <input
                    placeholder="Optional, e.g. Rythm"
                    maxLength={128}
                    value={lab}
                    disabled={running}
                    onChange={(e) => setLab(e.target.value)}
                  />
                </label>
              </>
            )}
            <label className="health-file">
              <input
                type="file"
                disabled={running}
                accept={apple ? '.xml,.zip' : '.csv,.tsv'}
                onChange={(e) => {
                  setFile(e.target.files?.[0])
                  setProblem('')
                }}
              />
              <FolderOpen size={20} />
              <span>{file?.name || (apple ? 'Choose ZIP or XML' : 'Choose CSV or TSV')}</span>
            </label>
            {problem && (
              <p role="alert" className="health-warning">
                {problem}
              </p>
            )}
            {running ? (
              <div className="between">
                <span role="status">Reading file · {percent}%</span>
                <button className="btn" onClick={stop}>
                  Cancel
                </button>
              </div>
            ) : (
              <button className="btn primary" disabled={!file} onClick={scan}>
                Review records
              </button>
            )}
          </>
        ) : (
          <>
            <div className="between">
              <b>
                {count} of {rows.length} selected
              </b>
              <button
                className="btn ghost"
                onClick={() => setExcluded(count ? new Set(rows.map((r) => r.id)) : new Set())}
              >
                {count ? 'Clear selection' : 'Select all'}
              </button>
            </div>
            {preview.skipped > 0 && (
              <details className="health-warning">
                <summary>{preview.skipped} skipped · See details</summary>
                {preview.issues.map((s, i) => (
                  <p key={i}>{s}</p>
                ))}
              </details>
            )}
            {overlap.size > 0 && (
              <p className="health-warning">
                {overlap.size} possible workout overlaps started unchecked. Review before including them.
              </p>
            )}
            <div className="health-records">
              {rows.slice(page * pageSize, (page + 1) * pageSize).map((r) => (
                <label key={r.id} className="health-record">
                  <input type="checkbox" checked={!excluded.has(r.id)} onChange={() => select(r.id)} />
                  <span>
                    <b>{r.name}</b>
                    <span className="muted">
                      {r.date}
                      {overlap.has(r.id) ? ' · Possible overlap' : ''}
                    </span>
                  </span>
                  <span className="health-value">
                    {summary(r)}
                    {'kind' in r && r.kind === 'lab' && (
                      <span className="muted">
                        {[r.range, r.flag, r.lab, r.method].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
            {rows.length > pageSize && (
              <div className="between">
                <button
                  className="icon-btn"
                  aria-label="Previous page"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="muted">
                  Page {page + 1} of {Math.ceil(rows.length / pageSize)}
                </span>
                <button
                  className="icon-btn"
                  aria-label="Next page"
                  disabled={(page + 1) * pageSize >= rows.length}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
            <div className="between">
              <button className="btn" onClick={() => setPreview(undefined)}>
                Back
              </button>
              <button className="btn primary" onClick={send} disabled={!count}>
                Preview merge
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}

function summary(item: Session | Entry) {
  return 'kind' in item
    ? (item.qualifier || '') + String(item.amount) + ' ' + (item.unit || '')
    : (item.start?.slice(11, 16) || '') + ' · ' + Math.round((item.seconds || 0) / 60) + ' min'
}

function findOverlaps(incoming: Session[], existing: Session[]) {
  const ids = new Set(existing.map((s) => s.id))
  const intervals = (sessions: Session[]) =>
    sessions
      .map((s) => {
        const start = Date.parse(s.start || '')
        const end = s.end ? Date.parse(s.end) : start + (s.seconds || 0) * 1000
        return { id: s.id, start, end }
      })
      .filter((s) => s.end > s.start)
      .sort((a, b) => a.start - b.start)
  const prior = intervals(existing)
  let index = 0,
    latestEnd = -Infinity
  const overlaps = new Set<string>()
  // Compare instants, including sessions across local midnight. Identical IDs
  // still reach the normal duplicate and correction review in the next step.
  for (const s of intervals(incoming)) {
    if (ids.has(s.id)) continue
    while (index < prior.length && prior[index].start <= s.start)
      latestEnd = Math.max(latestEnd, prior[index++].end)
    if (latestEnd > s.start || (index < prior.length && prior[index].start < s.end)) overlaps.add(s.id)
    else latestEnd = s.end
  }
  return overlaps
}
