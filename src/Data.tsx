import { useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Code2,
  Copy,
  Download,
  FileCheck2,
  FileUp,
  LockKeyhole,
  TriangleAlert,
} from 'lucide-react'
import { stringify as yaml } from 'yaml'
import type { Log, Props } from './model'
import { day } from './model'
import { parse, stringify, merge } from './yaml'
import { conversionPrompt, example, publicWorkouts } from './sample'
import { isSealed, MAX_SEALED_BYTES, seal, unseal } from './protect'
import Modal from './Modal'
import HealthImport from './HealthImport'
import './data.css'

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Unable to process this file.'
const count = (n: number, word: string) => n.toLocaleString() + ' ' + word + (n === 1 ? '' : 's')
type Review = { incoming: Log; name: string; full: boolean }
type Preference = 'local' | 'incoming'

function download(data: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/yaml;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  try {
    a.click()
  } finally {
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
}

function Template({ toast }: { toast: Props['toast'] }) {
  const [prompt, setPrompt] = useState(false)
  const [manual, setManual] = useState('')
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast(text === example ? 'YAML copied' : 'Conversion prompt copied')
    } catch {
      setManual(text)
    }
  }
  return (
    <section className="panel stack gd-sample">
      <div className="row">
        <Code2 size={20} />
        <h2>From another app</h2>
      </div>
      <p className="muted">
        Give the prompt and your old log to an AI you trust. Paste its YAML here to review. Remove private
        details before sharing.
      </p>
      <p className="muted">
        Partial logs work too. Omit missing times, power or notes. Use a date alone for a visit or include
        exercise names without sets. Measured sets need weight and unit unless marked bodyweight.
      </p>
      <div className="gd-code">
        <div className="between">
          <span className="num">{prompt ? 'AI instructions' : 'example.yaml'}</span>
          <button className="btn ghost" onClick={() => setPrompt(!prompt)}>
            {prompt ? 'Show YAML' : 'View prompt'}
          </button>
        </div>
        {prompt ? (
          <pre tabIndex={0} className="gd-prompt">
            {conversionPrompt}
          </pre>
        ) : (
          <pre tabIndex={0}>
            {example
              .trimEnd()
              .split(/("[^"]*"|\b\d+\b|\w+(?=:))/)
              .map((s, i) =>
                i % 2 === 0 ? (
                  s
                ) : (
                  <span key={i} className={/^"/.test(s) ? 'gd-str' : /^\d/.test(s) ? 'gd-no' : 'gd-key'}>
                    {s}
                  </span>
                ),
              )}
          </pre>
        )}
      </div>
      <div className="row">
        <button className="btn" onClick={() => copy(conversionPrompt)}>
          <Clipboard size={16} />
          Copy AI prompt
        </button>
        <button className="btn ghost" onClick={() => copy(example)}>
          <Copy size={16} />
          Copy YAML
        </button>
      </div>
      {manual && (
        <Modal title="Copy text" onClose={() => setManual('')}>
          <div className="gd-body stack">
            <p>Clipboard access is unavailable. Select and copy this text.</p>
            <textarea
              className="gd-editor"
              readOnly
              autoFocus
              aria-label="Text to copy"
              value={manual}
              onFocus={(e) => e.target.select()}
            />
          </div>
        </Modal>
      )}
    </section>
  )
}

function ExportForm({
  log,
  isDemo,
  before = false,
  onSaved,
}: {
  log: Log
  isDemo?: boolean
  before?: boolean
  onSaved: () => void
}) {
  const [workoutsOnly, setWorkoutsOnly] = useState(false)
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const complete = log.workouts.filter((w) => !w.active).length
  const inFlight = useRef(false)
  async function save() {
    if (inFlight.current) return
    setError('')
    if (protect && password !== repeat) {
      setError('Passphrases must match.')
      return
    }
    inFlight.current = true
    setBusy(true)
    try {
      const text = workoutsOnly
        ? yaml(publicWorkouts(log), {
            lineWidth: 0,
            aliasDuplicateObjects: false,
            defaultKeyType: 'PLAIN',
            defaultStringType: 'QUOTE_DOUBLE',
          })
        : stringify(log)
      const data = protect ? await seal(text, password) : text
      const name = before ? 'before-restore' : workoutsOnly ? 'workouts' : 'backup'
      download(
        data,
        (isDemo ? 'glog-demo-' : 'glog-') + name + '-' + day() + (protect ? '.locked' : '') + '.yaml',
      )
      onSaved()
    } catch (e) {
      setError(errorText(e))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <form
      className="gd-body stack"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      {before ? (
        <p>
          Download a complete backup of the data on this device before replacing it. Keep the file until
          you’ve checked the restored log.
        </p>
      ) : (
        <div className="gd-choices" role="group" aria-label="What to export">
          <label>
            <input
              type="radio"
              name="gdScope"
              checked={!workoutsOnly}
              onChange={() => setWorkoutsOnly(false)}
            />
            <span>
              <b>Full backup</b>
              <small>
                All workouts, daily records, routines, notes, settings and deletion history. Includes
                private records.
              </small>
            </span>
          </label>
          <label>
            <input
              type="radio"
              name="gdScope"
              checked={workoutsOnly}
              disabled={!complete}
              onChange={() => setWorkoutsOnly(true)}
            />
            <span>
              <b>Completed workouts only</b>
              <small>
                {complete
                  ? count(complete, 'workout') +
                    ' with names, identifiers, dates, movements, sets, times and activity measurements such as heart rate. Omits notes, camera power estimates and all daily records including height and weight.'
                  : 'Finish a workout to enable this option.'}
              </small>
            </span>
          </label>
        </div>
      )}
      <label className="row gd-lock">
        <input
          type="checkbox"
          checked={protect}
          onChange={(e) => {
            setProtect(e.target.checked)
            setError('')
          }}
        />
        Protect with a passphrase
      </label>
      {protect ? (
        <>
          <p className="muted">
            Your YAML is encrypted inside a .yaml file. A lost passphrase cannot be recovered.
          </p>
          <label className="field">
            Passphrase · 12 characters minimum
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={1024}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label className="field">
            Confirm passphrase
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={1024}
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
          </label>
        </>
      ) : (
        <p className="gd-note">
          Plain YAML is readable by anyone with the file. Keep it in a private folder.
        </p>
      )}
      {error && (
        <p className="gd-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        {protect ? <LockKeyhole size={17} /> : <Download size={17} />}
        {busy
          ? 'Preparing…'
          : before
            ? 'Download current backup'
            : protect
              ? 'Download encrypted YAML'
              : 'Download YAML'}
      </button>
    </form>
  )
}

function Records({ incoming }: { incoming: Log }) {
  const [page, setPage] = useState(0)
  const all = useMemo(() => [...incoming.workouts, ...incoming.entries, ...incoming.routines], [incoming])
  if (!all.length) return null
  return (
    <div className="gd-list">
      {all.slice(page * 5, page * 5 + 5).map((item) => (
        <details key={item.id}>
          <summary>
            <span>
              <b>{item.name}</b>
              <small>
                {'date' in item ? item.date + ' · ' : ''}
                {'kind' in item
                  ? item.kind
                  : 'date' in item
                    ? (item.exercises.some((m) => m.sets.length)
                        ? count(item.exercises.length, 'exercise') +
                          ' · ' +
                          count(
                            item.exercises.reduce((n, m) => n + m.sets.length, 0),
                            'set',
                          )
                        : item.exercises.length
                          ? item.exercises.map((m) => m.name).join(' · ')
                          : 'Visit only') + ('active' in item && item.active ? ' · in progress' : '')
                    : 'Routine'}
              </small>
            </span>
            <ChevronDown size={17} />
          </summary>
          <RecordDetails item={item} />
        </details>
      ))}
      {all.length > 5 && (
        <div className="between gd-pages">
          <button
            className="icon-btn"
            aria-label="Previous records"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <span>
            {page * 5 + 1}–{Math.min(all.length, page * 5 + 5)} of {all.length}
          </span>
          <button
            className="icon-btn"
            aria-label="Next records"
            disabled={(page + 1) * 5 >= all.length}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  )
}

function RecordDetails({ item }: { item: unknown }) {
  const text = useMemo(() => yaml(item), [item])
  return <pre tabIndex={0}>{text}</pre>
}

function Coverage({ incoming }: { incoming: Log }) {
  const { workouts } = incoming
  const { summaries, duration, sets, time, power } = useMemo(() => {
    let summaries = 0,
      duration = 0,
      sets = 0,
      time = 0,
      power = 0
    for (const w of workouts) {
      if (!w.exercises.some((m) => m.sets.length)) summaries++
      if (w.seconds != null || (w.start && w.end)) duration++
      for (const m of w.exercises)
        for (const s of m.sets) {
          sets++
          if (s.time) time++
          if (s.watts != null) power++
        }
    }
    return { summaries, duration, sets, time, power }
  }, [workouts])
  if (!workouts.length || (!summaries && duration === workouts.length && time === sets && power === sets))
    return null
  return (
    <details className="gd-coverage">
      <summary>
        {sets ? count(sets, 'set') + ' · Recorded details' : count(summaries, 'workout') + ' without sets'}
      </summary>
      <p>
        {duration} of {workouts.length} workouts include duration.
        {summaries > 0 && ' ' + count(summaries, 'workout') + ' without sets will count toward attendance.'}
      </p>
      {!!sets && (
        <p>
          {time} of {sets} sets have a time and {power} have power readings.
        </p>
      )}
      <p>You can still import this log. Stats use the available measurements.</p>
    </details>
  )
}

function Preview({
  review,
  log,
  update,
  toast,
  done,
  isDemo,
}: { isDemo?: boolean; review: Review; done: () => void } & Props) {
  const { incoming, full, name } = review
  const [prefer, setPrefer] = useState<Preference>('local')
  const [restore, setRestore] = useState(false)
  const [backedUp, setBackedUp] = useState<Log>()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const result = useMemo(() => merge(log, incoming, prefer), [log, incoming, prefer])
  const changed = result.added + result.removed + result.changed + result.tombstones > 0
  const replacing = restore && full
  const needsConfirmation =
    replacing || result.removed > 0 || (result.conflicts > 0 && prefer === 'incoming')
  function apply() {
    try {
      const data = replacing ? incoming : result.log
      // Multiple valid imports can together exceed the local document limit.
      stringify(data)
      if (
        !update((draft) => {
          Object.assign(draft, structuredClone(data))
        })
      ) {
        setError('Could not apply the import. Review the file and try again.')
        return
      }
      done()
      toast(replacing ? 'Backup restored' : 'Import applied')
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <div className="gd-body stack">
      <div>
        <h3>{name}</h3>
        <p className="muted">
          {count(incoming.workouts.length, 'workout')} · {count(incoming.entries.length, 'daily record')} ·{' '}
          {count(incoming.routines.length, 'routine')}
        </p>
      </div>
      <Coverage incoming={incoming} />
      {full && (
        <label className="field">
          Import mode
          <select
            value={replacing ? 'replace' : 'merge'}
            onChange={(e) => {
              setRestore(e.target.value === 'replace')
              setConfirm(false)
            }}
          >
            <option value="merge">Merge with my log</option>
            <option value="replace">Replace my log and settings</option>
          </select>
        </label>
      )}
      {replacing ? (
        <p className="gd-note">
          This will replace all records and settings on this device, including any workout in progress.
        </p>
      ) : (
        <>
          <div className="gd-summary">
            <strong>
              {result.added} new · {result.duplicates} unchanged · {result.changed} updated ·{' '}
              {result.removed} removed
            </strong>
            <small>
              {result.tombstones > 0 ? count(result.tombstones, 'new deletion marker') + '. ' : ''}Your
              current settings stay in place.
            </small>
          </div>
          {result.conflicts > 0 && (
            <div className="stack">
              <details className="gd-conflict">
                <summary>
                  <TriangleAlert size={16} />
                  {count(result.conflicts, 'conflict')} to review
                  <ChevronDown size={16} />
                </summary>
                <ul>
                  {result.conflictDetails.map((description, i) => (
                    <li key={i}>{description}</li>
                  ))}
                </ul>
              </details>
              <label className="field">
                Resolve conflicts
                <select
                  value={prefer}
                  onChange={(e) => {
                    setPrefer(e.target.value as Preference)
                    setConfirm(false)
                  }}
                >
                  <option value="local">Keep this device’s version</option>
                  <option value="incoming">Use the file’s version</option>
                </select>
              </label>
              {prefer === 'incoming' && (
                <p className="gd-note">
                  Each conflicting record will be replaced in full. Local details omitted from the file,
                  including notes, will be lost.
                </p>
              )}
            </div>
          )}
        </>
      )}
      <Records incoming={incoming} />
      {replacing && backedUp !== log ? (
        <ExportForm before isDemo={isDemo} log={log} onSaved={() => setBackedUp(log)} />
      ) : (
        <>
          {needsConfirmation && (
            <label className="gd-confirm">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
              <span>
                {replacing
                  ? 'I saved my backup. Replace everything on this device.'
                  : 'Apply the changes above, including overwrites or removals.'}
              </span>
            </label>
          )}
          {error && (
            <p className="gd-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className={'btn ' + (replacing ? 'danger' : 'primary')}
            disabled={(needsConfirmation && !confirm) || (!replacing && !changed)}
            onClick={apply}
          >
            <Check size={18} />
            {replacing ? 'Replace local data' : changed ? 'Confirm import' : 'No changes to import'}
          </button>
        </>
      )}
    </div>
  )
}

export default function Data(props: Props & { isDemo?: boolean }) {
  const { log, toast } = props
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [review, setReview] = useState<Review>()
  const [exporting, setExporting] = useState(false)
  const [sealed, setSealed] = useState<{ content: string; name: string }>()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function preview(raw: string, name = 'Pasted YAML') {
    setError('')
    try {
      const content = raw
        .trim()
        .replace(/^\x60{3}(?:ya?ml)?\s*\n([\s\S]+?)\n\x60{3}$/i, '$1')
        .trim()
      if (isSealed(content)) {
        setPassword('')
        setSealed({ content, name })
        return
      }
      let full = false
      const incoming = parse(content, (value) => {
        full = value
      })
      setReview({ incoming, name, full })
    } catch (e) {
      setError(errorText(e))
    }
  }
  async function openFile(file: File) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (file.size > MAX_SEALED_BYTES)
        throw new Error('Choose a YAML file up to 12 MiB before encryption.')
      preview(await file.text(), file.name)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  async function unlock() {
    if (!sealed || busy) return
    setError('')
    setBusy(true)
    try {
      const plain = await unseal(sealed.content, password)
      setSealed(undefined)
      setPassword('')
      preview(plain, sealed.name)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="gd-page stack">
      <div className="page-title">
        <div>
          <h1>Data & transfer</h1>
          <p className="muted">
            {props.isDemo
              ? 'Fictional sample. Changes disappear when you reload or exit the demo.'
              : 'Saved in this browser as YAML. Download a backup before clearing site data.'}
          </p>
        </div>
        <button className="btn primary" onClick={() => setExporting(true)}>
          <Download size={18} />
          Export YAML
        </button>
      </div>
      <div className="gd-grid">
        <section className="panel stack gd-import">
          <div className="row">
            <FileUp size={20} />
            <h2>Import YAML</h2>
          </div>
          <p className="muted">
            Bring in a backup or a converted workout log. Review the changes before saving.
          </p>
          <input
            ref={input}
            type="file"
            hidden
            accept=".yaml,.yml,.txt,application/yaml,text/yaml"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void openFile(file)
            }}
          />
          <button
            type="button"
            className="gd-choose"
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files[0]
              if (file) void openFile(file)
            }}
          >
            <FileCheck2 size={24} strokeWidth={1.6} />
            <span>
              <b>{busy ? 'Reading…' : 'Choose a file'}</b>
              <small>Or drop a .yaml or .yml file here</small>
            </span>
          </button>
          <label className="field gd-input">
            Or paste YAML
            <textarea
              className="gd-editor"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setError('')
              }}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={'glog: 1\nworkouts:\n  - date: …'}
            />
          </label>
          {error && !sealed && (
            <p className="gd-error" role="alert">
              {error}
            </p>
          )}
          <div className="between gd-actions">
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setText(text.trim() ? '' : example)
                setError('')
              }}
            >
              {text.trim() ? 'Clear' : 'Use example'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => preview(text)}
              disabled={!text.trim() || busy}
            >
              Preview import
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
        <Template toast={toast} />
      </div>
      <HealthImport
        workouts={log.workouts}
        onImport={(incoming: Log) => setReview({ incoming, name: 'Health records', full: false })}
      />
      {exporting && (
        <Modal title="Export YAML" onClose={() => setExporting(false)}>
          <ExportForm
            isDemo={props.isDemo}
            log={log}
            onSaved={() => {
              setExporting(false)
              toast('Download requested')
            }}
          />
        </Modal>
      )}
      {sealed && (
        <Modal
          title="Unlock backup"
          onClose={() => {
            if (!busy) {
              setSealed(undefined)
              setPassword('')
              setError('')
            }
          }}
        >
          <form
            className="gd-body stack"
            onSubmit={(e) => {
              e.preventDefault()
              void unlock()
            }}
          >
            <label className="field">
              Backup passphrase
              <input
                type="password"
                autoComplete="off"
                autoFocus
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p className="gd-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary" disabled={busy}>
              <LockKeyhole size={16} />
              {busy ? 'Opening…' : 'Unlock and preview'}
            </button>
          </form>
        </Modal>
      )}
      {review && (
        <Modal title="Review import" onClose={() => setReview(undefined)}>
          <Preview
            {...props}
            review={review}
            done={() => {
              setReview(undefined)
              setText('')
              setError('')
            }}
          />
        </Modal>
      )}
    </div>
  )
}
