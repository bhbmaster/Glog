import { useEffect, useMemo, useRef, useState } from 'react'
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
  FolderOpen,
  Link2,
  Save,
  Share2,
  LockKeyhole,
  TriangleAlert,
} from 'lucide-react'
import { stringify as yaml } from 'yaml'
import type { Log, Props, Routine, Session } from './model'
import { blank, day } from './model'
import { MeasurementActions, type OpenMeasurements } from './MeasurementDialog'
import { canLink, createJournal, pickJournal, saveJournal, type LinkedFile } from './journalFile'
import {
  canRememberJournal,
  forgetJournal,
  getRememberedJournal,
  isSameFile,
  rememberJournal,
  reopenJournal,
} from './rememberedJournal'
import { stringifyBackup } from './yaml'
import { OpenRouterSetup, useAi } from './AiAction'
import { configuredModel, containsApiKey } from './aiRequest'
import { reportExample, reportPrompt } from './reportPrompt'
import { reportMatches, reportHighlights, resolveReports, type ReportAction } from './reports'
import { mergeWithOverlaps, type OverlapAction } from './overlap'
import { activitySummary, unmeasuredSets } from './stats'
import {
  backupStamp,
  reviewOverlaps,
  importSettings,
  settingsEqual,
  readTransfer,
  transferFile,
  partialYaml,
  cleanText,
  type Review,
} from './transfer'
import ReportReview from './ReportReview'
import OverlapReview from './OverlapReview'
import { routineExample, routinePrompt } from './routinePrompt'
import { conversionPrompt, example } from './sample'
import { isSealed, seal, unseal } from './protect'
import Modal from './Modal'
import HealthImport from './HealthImport'
import './data.css'

const errorText = (error: unknown) =>
  error instanceof Error && !containsApiKey(error.message) ? error.message : 'Unable to process this file.'
const count = (n: number, word: string) => n.toLocaleString() + ' ' + word + (n === 1 ? '' : 's')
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

const templates = {
  'Year report': {
    template: reportExample,
    instructions: reportPrompt,
    file: 'report.yaml',
    hint: 'For Fitbod Flex, paste the copied page text with the year. For screenshots or other recaps, give the images and prompt to an AI you trust. Paste its YAML here.',
  },
  Workouts: {
    template: example,
    instructions: conversionPrompt,
    file: 'workout.yaml',
    hint: 'Choose a Fitbod workout CSV directly. For other apps, give the export and prompt to an AI you trust, then paste its YAML here.',
  },
  Routine: {
    template: routineExample,
    instructions: routinePrompt,
    file: 'routine.yaml',
    hint: 'Describe your usual routine to an AI with this prompt. Paste its YAML, preview the targets and pin the routine to Train. This adds no workouts to your history.',
  },
}
type Format = keyof typeof templates
function Template({
  toast,
  format,
  choose,
}: {
  toast: Props['toast']
  format: Format
  choose: (format: Format) => void
}) {
  const { template, instructions, file, hint } = templates[format]
  const [prompt, setPrompt] = useState(false)
  const [manual, setManual] = useState('')
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast(text === template ? 'YAML copied' : 'Conversion prompt copied')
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
      <div className="gd-tabs" aria-label="Conversion format" role="group">
        {(Object.keys(templates) as Format[]).map((name) => (
          <button
            key={name}
            aria-pressed={format === name}
            onClick={() => {
              choose(name)
              setPrompt(false)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="muted">{hint}</p>
      <div className="row">
        <button className="btn" onClick={() => copy(instructions)}>
          <Clipboard size={16} />
          Copy AI prompt
        </button>
        <button className="btn ghost" onClick={() => copy(template)}>
          <Copy size={16} />
          Copy YAML
        </button>
      </div>
      <p className="gd-privacy">
        Remove private details before sharing. Glog processes imports on this device.
      </p>
      <div className="gd-code">
        <div className="between">
          <span className="num">{prompt ? 'AI instructions' : file}</span>
          <button className="btn ghost" onClick={() => setPrompt(!prompt)}>
            {prompt ? 'Show YAML' : 'View prompt'}
          </button>
        </div>
        {prompt ? (
          <pre tabIndex={0} className="gd-prompt">
            {instructions}
          </pre>
        ) : (
          <pre tabIndex={0}>
            {template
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

function shareable(data: string, name: string) {
  if (typeof navigator === 'undefined' || !navigator.canShare || !navigator.share) return
  for (const file of [
    new File([data], name, { type: 'application/yaml' }),
    new File([data], name + '.txt', { type: 'text/plain' }),
  ]) {
    if (navigator.canShare({ files: [file] })) return file
  }
}
function cancelled(e: unknown) {
  return e instanceof DOMException && e.name === 'AbortError'
}

function ExportForm({
  log,
  isDemo,
  before = false,
  onSaved,
  onLink,
}: {
  onLink?: (file: LinkedFile) => void
  log: Log
  isDemo?: boolean
  before?: boolean
  onSaved: () => void
}) {
  const [scope, setScope] = useState<'full' | 'workouts' | 'reports' | 'routines'>('full')
  const [manual, setManual] = useState('')
  const [copied, setCopied] = useState(false)
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const { model, session } = useAi()
  const [setup, setSetup] = useState(false)
  const [encryptedKey, setEncryptedKey] = useState(true)
  const [plainKey, setPlainKey] = useState(false)
  const [consent, setConsent] = useState(false)
  const includeKey = scope === 'full' && !!session && (protect ? encryptedKey : plainKey)
  const blocked = includeKey && !protect && !consent
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState<File>()
  const canShare = useMemo(() => !!shareable('glog: 1', 'glog.yaml'), [])
  const complete = log.workouts.filter((w) => !w.active).length
  const inFlight = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    setPlainKey(false)
    setConsent(false)
    setReady(undefined)
    setCopied(false)
    setManual('')
  }, [scope, protect, session])
  async function share(file: File) {
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      if (!cancelled(e)) setError('Sharing is unavailable here. Download the YAML and move it in Files.')
    }
  }
  async function save(mode: 'download' | 'copy' | 'share' | 'create' = 'download') {
    if (inFlight.current || blocked) return
    setError('')
    setCopied(false)
    if (protect && (password.length < 12 || !password.trim())) {
      setError('Enter a passphrase of at least 12 characters.')
      return
    }
    if (protect && password !== repeat) {
      setError('Passphrases must match.')
      return
    }
    inFlight.current = true
    setBusy(true)
    try {
      const text =
        scope === 'full'
          ? stringifyBackup(log, includeKey ? session?.key : undefined)
          : partialYaml(log, scope)
      if (mode === 'create' && onLink) {
        const file = await createJournal(text, protect ? password : undefined)
        if (mounted.current) onLink(file)
        return
      }
      const data = protect ? await seal(text, password) : text
      if (!mounted.current) return
      if (mode === 'copy') {
        try {
          await navigator.clipboard.writeText(data)
          setCopied(true)
        } catch {
          if (includeKey && !protect) throw Error('Clipboard unavailable. Download your backup instead.')
          setManual(data)
        }
        return
      }
      const name = before ? 'before-restore' : scope === 'full' ? 'backup' : scope
      const stamp = scope === 'full' ? backupStamp() : day()
      const filename =
        (isDemo ? 'glog-demo-' : 'glog-') + name + '-' + stamp + (protect ? '.locked' : '') + '.yaml'
      if (mode === 'share') {
        const file = shareable(data, filename)
        if (!file) throw Error('Sharing is unavailable for this file. Download it instead.')
        if (protect) setReady(file)
        else await share(file)
        return
      }
      download(data, filename)
      onSaved()
    } catch (e) {
      if (!cancelled(e)) setError(errorText(e))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return (
    <form
      className="gd-body stack"
      onChange={() => {
        setManual('')
        setReady(undefined)
        setCopied(false)
      }}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <fieldset className="stack gd-export-options" disabled={busy}>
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
                checked={scope === 'full'}
                onChange={() => setScope('full')}
              />
              <span>
                <b>Full backup</b>
                <small>
                  All workouts, year reports, daily records, routines, notes, settings and deletion history.
                  Includes private records.
                </small>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="gdScope"
                checked={scope === 'workouts'}
                disabled={!complete}
                onChange={() => setScope('workouts')}
              />
              <span>
                <b>Completed workouts only</b>
                <small>
                  {complete
                    ? count(complete, 'workout') +
                      ' with names, identifiers, dates, movements, sets, times and activity measurements such as heart rate. Omits year reports, notes, camera power estimates and all daily records including height and weight.'
                    : 'Finish a workout to enable this option.'}
                </small>
              </span>
            </label>
            {log.routines.length > 0 && (
              <label>
                <input
                  type="radio"
                  name="gdScope"
                  checked={scope === 'routines'}
                  onChange={() => setScope('routines')}
                />
                <span>
                  <b>Saved routines only</b>
                  <small>
                    {count(log.routines.length, 'routine')}, including targets and routine notes. Excludes
                    your workout history and daily records.
                  </small>
                </span>
              </label>
            )}
            {log.reports.length > 0 && (
              <label>
                <input
                  type="radio"
                  name="gdScope"
                  checked={scope === 'reports'}
                  onChange={() => setScope('reports')}
                />
                <span>
                  <b>Imported year reports only</b>
                  <small>
                    {count(log.reports.length, 'report')}, including source totals and report notes.
                  </small>
                </span>
              </label>
            )}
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
        {scope === 'full' && (
          <div className="gd-api">
            <div className="between">
              <b>OpenRouter</b>
              {session && <span className="muted">Key ••••{session.key.slice(-4)}</span>}
            </div>
            <code>aiModel: {model.id}</code>
            {session ? (
              <>
                <label className="gd-confirm">
                  <input
                    type="checkbox"
                    checked={includeKey}
                    onChange={(e) => {
                      if (protect) setEncryptedKey(e.target.checked)
                      else setPlainKey(e.target.checked)
                      setConsent(false)
                    }}
                  />
                  <span>Include OpenRouter API key</span>
                </label>
                {includeKey && !protect && (
                  <label className="gd-confirm gd-note">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>
                      I understand anyone with this file or copied text can read the key and spend my credits.
                    </span>
                  </label>
                )}
              </>
            ) : (
              <>
                <p className="muted">
                  No key connected in this tab. Only the model will be saved for OpenRouter.
                </p>
                {!before && (
                  <button type="button" className="gl-link" onClick={() => setSetup(true)}>
                    Set up OpenRouter
                  </button>
                )}
              </>
            )}
          </div>
        )}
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
            Plain YAML may include sensitive data. Keep files and your clipboard private.
          </p>
        )}
      </fieldset>
      {setup && <OpenRouterSetup close={() => setSetup(false)} />}
      {error && (
        <p className="gd-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy || blocked}>
        {protect ? <LockKeyhole size={17} /> : <Download size={17} />}
        {busy
          ? 'Preparing…'
          : before
            ? 'Download current backup'
            : protect
              ? 'Download encrypted YAML'
              : 'Download YAML'}
      </button>
      {!before && canShare && (
        <button
          className="btn"
          type="button"
          disabled={busy || blocked}
          onClick={() => void (ready ? share(ready) : save('share'))}
        >
          <Share2 size={16} />
          {protect && !ready ? 'Prepare to share' : 'Share file'}
        </button>
      )}
      {onLink && scope === 'full' && (
        <div className="stack gd-journal-create">
          {log.workouts.some((w) => w.active) ? (
            <p className="muted">
              Finish your workout to create a linked journal. You can still download a backup.
            </p>
          ) : (
            <>
              <button
                className="btn"
                type="button"
                disabled={busy || blocked}
                onClick={() => void save('create')}
              >
                <Save size={16} /> Create journal file
              </button>
              <p>
                Choose a new filename. Cancel if asked to replace a file. Use Open journal to merge an
                existing file.
              </p>
            </>
          )}
        </div>
      )}
      {!before && (
        <button className="btn" type="button" disabled={busy || blocked} onClick={() => void save('copy')}>
          <Copy size={16} />
          {copied
            ? 'Copied'
            : protect
              ? 'Copy encrypted YAML'
              : includeKey
                ? 'Copy YAML with key'
                : 'Copy YAML'}
        </button>
      )}
      {manual && (
        <label className="field">
          Select and copy this YAML
          <textarea
            className="gd-editor"
            readOnly
            autoFocus
            value={manual}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </form>
  )
}

function trainingSummary(w: Session | Routine) {
  if (!('date' in w)) return 'Routine · ' + count(w.exercises.length, 'exercise')
  if (w.activity) return activitySummary(w)
  const sets = w.exercises.reduce((n, m) => n + m.sets.length, 0) + unmeasuredSets(w)
  const label = sets
    ? count(w.exercises.length, 'exercise') + ' · ' + count(sets, 'set')
    : w.exercises.length
      ? w.exercises.map((m) => m.name).join(' · ')
      : 'Visit only'
  return label + (w.active ? ' · in progress' : '')
}

function Records({ incoming }: { incoming: Log }) {
  const [page, setPage] = useState(0)
  const all = useMemo(
    () => [...incoming.reports, ...incoming.workouts, ...incoming.entries, ...incoming.routines],
    [incoming],
  )
  if (!all.length) return null
  return (
    <div className="gd-list">
      {all.slice(page * 5, page * 5 + 5).map((item) => (
        <details key={item.id}>
          <summary>
            <span>
              <b>{'year' in item ? item.source + ' · ' + item.year + ' recap' : item.name}</b>
              <small>
                {'date' in item ? item.date + ' · ' : ''}
                {'year' in item ? reportHighlights(item) : 'kind' in item ? item.kind : trainingSummary(item)}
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

function ReadableLogWarning() {
  return (
    <p className="gd-note">
      <b>Your browser log is unencrypted.</b> This file is encrypted, but Glog will save imported records as
      readable YAML in this browser. For local encryption, close this window and choose Settings → Privacy
      &amp; storage → Encrypt local log before importing.
    </p>
  )
}

function Preview({
  review,
  log,
  update,
  toast,
  done,
  isDemo,
  linking,
  localEncrypted,
  protectionChanged,
}: {
  linking?: boolean
  isDemo?: boolean
  localEncrypted: boolean
  protectionChanged: boolean
  review: Review & { encrypted?: boolean }
  done: (pin?: boolean, replacing?: boolean, fileChanged?: boolean) => void
} & Props) {
  const { incoming, full, name, apiKey } = review
  const { session, model, acceptBackupKey } = useAi()
  const [useKey, takeKey] = useState(false)
  const differentSettings = full && !settingsEqual(log.settings, incoming.settings)
  const [useSettings, takeSettings] = useState(
    differentSettings &&
      settingsEqual(log.settings, blank().settings) &&
      !log.workouts.length &&
      !log.entries.length &&
      !log.routines.length &&
      !log.reports.length,
  )
  const [prefer, setPrefer] = useState<Preference>('local')
  const routine =
    !full &&
    incoming.routines.length === 1 &&
    !incoming.entries.length &&
    !incoming.workouts.length &&
    !incoming.reports.length &&
    !Object.keys(incoming.deleted).length
      ? incoming.routines[0]
      : undefined
  const [pin, setPin] = useState(!log.settings.pinnedRoutine && !!routine)
  const [restore, setRestore] = useState(false)
  const [backedUp, setBackedUp] = useState<Log>()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const [choices, choose] = useState(new Map<string, OverlapAction>())
  const [reports, chooseReport] = useState(new Map<string, ReportAction>())
  const overlaps = useMemo(() => reviewOverlaps(log, review), [log, review])
  const matches = useMemo(() => (full ? [] : reportMatches(log, incoming)), [log, incoming, full])
  const result = useMemo(() => {
    const plan = resolveReports(log, incoming, matches, reports)
    const result = mergeWithOverlaps(plan.current, plan.incoming, overlaps, choices, prefer)
    return {
      ...result,
      changed: result.changed + plan.changed,
      kept: result.kept + plan.kept,
      replaced: result.replaced + plan.replaced,
    }
  }, [log, incoming, prefer, choices, reports, matches, overlaps])
  const canPin =
    routine &&
    routine.exercises.length > 0 &&
    result.log.routines.some((r) => r.id === routine.id) &&
    !result.conflicts &&
    log.settings.pinnedRoutine !== routine.id
  const pinNow = !!canPin && pin
  const changed =
    useSettings || pinNow || result.added + result.removed + result.changed + result.tombstones > 0
  const replacing = restore && full
  const targetModel = configuredModel((replacing || useSettings ? incoming : log).settings.aiModel)
  const keyChoice = !!apiKey && (apiKey !== session?.key || targetModel.id !== model.id)
  const importingKey = keyChoice && useKey
  const active = log.workouts.find((w) => w.active)
  const losingActive =
    !replacing && active && !result.log.workouts.some((w) => w.id === active.id && w.active)
  const needsConfirmation =
    (linking && (result.conflicts > 0 || result.kept > 0 || result.merged > 0 || differentSettings)) ||
    replacing ||
    result.replaced > 0 ||
    result.removed > 0 ||
    (result.conflicts > 0 && prefer === 'incoming')
  function apply() {
    try {
      if (losingActive) return
      if (!changed && !replacing) {
        const fileChanged = linking && stringifyBackup(log) !== stringifyBackup(incoming)
        if (importingKey && apiKey) acceptBackupKey(apiKey, targetModel.id)
        done(false, false, fileChanged)
        toast(linking ? 'Journal opened' : 'OpenRouter key set in this tab')
        return
      }
      const data = replacing ? incoming : { ...result.log }
      if (!replacing) importSettings(data, useSettings ? incoming : log)
      // Multiple valid imports can together exceed the local document limit.
      const mergedYaml = stringifyBackup(data)
      if (
        !update((draft) => {
          Object.assign(draft, structuredClone(data))
          if (pinNow && routine) draft.settings.pinnedRoutine = routine.id
        })
      ) {
        setError('Could not apply the import. Review the file and try again.')
        return
      }
      if (importingKey && apiKey) acceptBackupKey(apiKey, data.settings.aiModel)
      done(pinNow, replacing, linking && mergedYaml !== stringifyBackup(incoming))
      toast(pinNow ? 'Routine pinned to Train' : replacing ? 'Backup restored' : 'Import applied')
    } catch (e) {
      setError(errorText(e))
    }
  }
  return (
    <div className="gd-body stack">
      <div>
        <h3>{name}</h3>
        <p className="muted">
          {[
            [incoming.workouts.length, 'workout'],
            [incoming.reports.length, 'year report'],
            [incoming.entries.length, 'daily record'],
            [incoming.routines.length, 'routine'],
          ]
            .filter(([n]) => n)
            .map(([n, kind]) => count(+n, String(kind)))
            .join(' · ') || 'No records'}
        </p>
      </div>
      {linking && (
        <p className={protectionChanged || (localEncrypted && !review.encrypted) ? 'gd-note' : 'gd-summary'}>
          <b>{review.encrypted ? 'Encrypted journal file.' : 'Unencrypted journal file.'}</b>{' '}
          {protectionChanged && 'Protection differs from the current link. '}
          {review.encrypted
            ? 'Save to file will use the passphrase you just entered.'
            : 'Save to file will write readable YAML, including all private records.'}
        </p>
      )}
      {review.encrypted && !localEncrypted && !isDemo && <ReadableLogWarning />}
      {!!incoming.reports.length && (
        <p className="gd-summary">
          Saved separately in <b>Progress → Year</b>. Recap totals never add workouts, sets or records to your
          log.
        </p>
      )}
      {review.warnings?.map((w) => (
        <p key={w} className="gd-note">
          {w}
        </p>
      ))}
      <Coverage incoming={incoming} />
      {full && (
        <p className="gd-summary">
          {linking && (
            <>
              <b>Open for this tab.</b> Save to file will write the combined log and settings you choose.{' '}
            </>
          )}
          Identical records are skipped. The same workout logged separately on two devices counts twice.
        </p>
      )}
      {full && !linking && (
        <label className="field">
          Import mode
          <select
            value={replacing ? 'replace' : 'merge'}
            onChange={(e) => {
              setRestore(e.target.value === 'replace')
              takeKey(false)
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
          This will replace all records and settings on this device, including any workout in progress. It
          also disconnects any open journal and forgets its saved shortcut.
        </p>
      ) : (
        <>
          {differentSettings && (
            <label className="gd-confirm">
              <input
                type="checkbox"
                checked={useSettings}
                onChange={(e) => {
                  takeSettings(e.target.checked)
                  takeKey(false)
                  setConfirm(false)
                }}
              />
              <span>
                <b>Use file settings</b>
                <br />
                Replace your name, units, goals, pinned routine, gyms, privacy and AI model. The API key is a
                separate choice. File has {count(incoming.settings.gyms?.length ?? 0, 'gym')} and uses{' '}
                {incoming.settings.unit}.
              </span>
            </label>
          )}
          <div className="gd-summary">
            <strong>
              {result.added} new · {result.duplicates} unchanged · {result.changed} updated · {result.removed}{' '}
              removed{result.kept > 0 && ' · ' + result.kept + ' kept'}
            </strong>
            <small>
              {result.tombstones > 0 ? count(result.tombstones, 'new deletion marker') + '. ' : ''}
              {pinNow
                ? 'Only your pinned routine changes in Settings.'
                : useSettings
                  ? 'File settings will replace this device’s settings.'
                  : 'Your current settings stay in place.'}
            </small>
          </div>
          <ReportReview
            matches={matches}
            choices={reports}
            change={(r) => {
              chooseReport(r)
              setConfirm(false)
            }}
          />
          {!!overlaps.length && (
            <OverlapReview
              overlaps={overlaps}
              choices={choices}
              onChange={(c) => {
                choose(c)
                setConfirm(false)
              }}
            />
          )}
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
      {full && (
        <div className="gd-api">
          <b>OpenRouter</b>
          <code>File model · {configuredModel(incoming.settings.aiModel).id}</code>
          {apiKey ? (
            <>
              {keyChoice ? (
                <>
                  <label className="gd-confirm">
                    <input type="checkbox" checked={useKey} onChange={(e) => takeKey(e.target.checked)} />
                    <span>
                      <b>
                        {session && session.key !== apiKey
                          ? 'Replace this tab’s key'
                          : 'Use this key in this tab'}
                      </b>{' '}
                      · ••••{apiKey.slice(-4)}
                    </span>
                  </label>
                  <p className="muted">
                    Only accept a key you trust. It will be used with {targetModel.id} until you leave or
                    reload. Import sends nothing to OpenRouter.
                  </p>
                </>
              ) : (
                <p className="muted">This tab already uses the file’s key.</p>
              )}
              {linking && (
                <p className={review.encrypted ? 'muted' : 'gd-note'}>
                  Save to file keeps the {review.encrypted ? 'encrypted' : 'readable'} key in this journal
                  even if you skip it here.
                </p>
              )}
            </>
          ) : (
            <p className="muted">No API key in this file.</p>
          )}
          {session && targetModel.id !== model.id && !importingKey && (
            <p className="gd-note">Changing the model will disconnect your current key.</p>
          )}
        </div>
      )}
      <Records incoming={incoming} />
      {canPin && (
        <label className="gd-confirm">
          <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} />
          <span>Pin {routine.name} to Train · Open this routine first</span>
        </label>
      )}
      {replacing && backedUp !== log ? (
        <ExportForm before isDemo={isDemo} log={log} onSaved={() => setBackedUp(log)} />
      ) : (
        <>
          {losingActive && (
            <p className="gd-note">
              Finish your current workout or keep this device’s version before merging.
            </p>
          )}
          {needsConfirmation && (
            <label className="gd-confirm">
              <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
              <span>
                {replacing
                  ? 'I saved my backup. Replace everything on this device.'
                  : linking
                    ? 'Use the selected records and settings. Saving to the file will overwrite the versions I skipped.'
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
            disabled={
              !!losingActive ||
              (needsConfirmation && !confirm) ||
              (!replacing && !changed && !linking && !importingKey)
            }
            onClick={apply}
          >
            <Check size={18} />
            {replacing
              ? 'Replace local data'
              : changed
                ? 'Confirm import'
                : importingKey && !linking
                  ? 'Use key'
                  : linking
                    ? 'Open journal'
                    : 'No changes to import'}
          </button>
        </>
      )}
    </div>
  )
}

export default function Data(
  props: Props & {
    openMeasurements: OpenMeasurements
    linked?: LinkedFile & { dirty?: boolean }
    setLinked: (file?: LinkedFile, dirty?: boolean, source?: Log) => void
    journalSaved: (file: LinkedFile, previous: LinkedFile, source: Log) => void
    localEncrypted: boolean
    localReady: boolean
    isDemo?: boolean
    openYear: () => void
    openTrain: () => void
  },
) {
  const [format, choose] = useState<Format>('Year report')
  const { log, toast } = props
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [review, setReview] = useState<Review & { file?: LinkedFile; encrypted?: boolean }>()
  const [exporting, setExporting] = useState(false)
  useEffect(() => {
    function clear() {
      setReview(undefined)
      setExporting(false)
      setSealed(undefined)
      setPassword('')
      setText('')
    }
    window.addEventListener('pagehide', clear)
    return () => window.removeEventListener('pagehide', clear)
  }, [])
  const { linked, setLinked, localReady } = props
  const fileSupport = !props.isDemo && canLink()
  const candidate = review?.file
  const [fileError, fileProblem] = useState('')
  const [retryHandle, setRetryHandle] = useState<FileSystemFileHandle>()
  const [job, setJob] = useState<'open' | 'save' | 'reconnect' | 'remember'>()
  const saving = !!job
  const [sealed, setSealed] = useState<{
    content: string
    name: string
    file?: LinkedFile
    reconnecting?: boolean
  }>()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = log.workouts.some((w) => w.active)
  const canRemember = fileSupport && canRememberJournal()
  const handle = linked?.handle
  const reconnectNeeded = !!handle && retryHandle === handle
  const [shortcutError, setShortcutError] = useState('')
  const [lookup, setLookup] = useState(0)
  const [shortcut, setShortcut] = useState<{
    file?: FileSystemFileHandle
    compared?: FileSystemFileHandle
    same: boolean
  }>()
  const checked = !!handle && shortcut?.compared === handle && shortcut.same
  const remembered = canRemember && !linked ? shortcut?.file : undefined
  const readyLog = useRef<Log | undefined>(undefined)
  useEffect(() => {
    if (!localReady) return
    readyLog.current = log
    return () => {
      readyLog.current = undefined
    }
  }, [log, localReady])
  const changingShortcut = job === 'remember'
  useEffect(() => {
    if (!canRemember || !localReady || changingShortcut) return
    let version = 0
    async function refresh() {
      const attempt = ++version
      try {
        const file = await getRememberedJournal()
        const same = !!file && !!handle && (await isSameFile(file, handle))
        if (version !== attempt) return
        setShortcut({ file, compared: handle, same })
        setShortcutError('')
      } catch (e) {
        if (version !== attempt) return
        setShortcut(undefined)
        setShortcutError(errorText(e))
      }
    }
    void refresh()
    window.addEventListener('focus', refresh)
    return () => {
      version++
      window.removeEventListener('focus', refresh)
    }
  }, [canRemember, handle, localReady, changingShortcut, lookup])
  async function remember(file?: FileSystemFileHandle, forgetOnly?: FileSystemFileHandle) {
    setJob('remember')
    fileProblem('')
    try {
      if (file) await rememberJournal(file)
      else await forgetJournal(forgetOnly)
      setShortcut({ file, compared: handle, same: !!file })
      setShortcutError('')
    } catch (e) {
      fileProblem(errorText(e))
    } finally {
      setJob(undefined)
    }
  }
  function disconnect(replacing = false) {
    setLinked(undefined)
    setRetryHandle(undefined)
    fileProblem('')
    if (canRemember) void remember(undefined, replacing ? undefined : handle)
  }
  async function journal(action: 'open' | 'save' | 'reconnect') {
    if (saving || busy || !localReady || active) return
    setJob(action)
    fileProblem('')
    try {
      if (action !== 'save') {
        let file: LinkedFile
        if (action === 'reconnect') {
          const target = handle ?? remembered
          if (!target) throw Error('Choose your file with Open journal.')
          file = await reopenJournal(target)
        } else file = await pickJournal()
        if (readyLog.current !== log) throw Error('Your local log changed. Open the journal again.')
        preview(file.raw, file.name, file, action === 'reconnect')
      } else if (linked) {
        const saved = await saveJournal(linked, stringifyBackup(log))
        props.journalSaved(saved, linked, log)
        if (readyLog.current !== log) return
        setRetryHandle(undefined)
        toast('Journal saved · Check your folder for upload status')
      }
    } catch (e) {
      if (action === 'save') setRetryHandle(handle)
      if (!cancelled(e)) fileProblem(errorText(e))
    } finally {
      setJob(undefined)
    }
  }
  function preview(raw: string, name?: string, file?: LinkedFile, reconnecting = false, encrypted = false) {
    setError('')
    try {
      const content = cleanText(raw)
      if (/^https?:\/\//i.test(content)) choose('Year report')
      if (isSealed(content)) {
        setPassword('')
        setSealed({ content, name: name || 'Pasted YAML', file, reconnecting })
        return
      }
      if (!name && containsApiKey(content)) setText('')
      const next = readTransfer(content, name, log)
      if (next.apiKey) setText('')
      if (file) file = { ...file, hasApiKey: !!next.apiKey }
      if (file && !next.full) throw Error('Open a full Glog backup. For other formats use Choose a file.')
      if (file && next.incoming.workouts.some((w) => w.active))
        throw Error(
          'Finish the workout on the other device first or use Choose a file to review this backup.',
        )
      if (
        file &&
        reconnecting &&
        !next.apiKey &&
        (!linked || linked.password === file.password) &&
        next.full &&
        !next.warnings?.length &&
        !active &&
        readyLog.current === log &&
        stringifyBackup(log) === stringifyBackup(next.incoming)
      ) {
        setLinked(file, false, log)
        setRetryHandle(undefined)
        toast('Journal reconnected · Up to date')
        return
      }
      setReview({ ...next, file, encrypted })
    } catch (e) {
      if (file) fileProblem(errorText(e))
      else setError(errorText(e))
    }
  }
  async function openFile(file: File) {
    if (busy || saving) return
    setError('')
    setBusy(true)
    try {
      preview(await transferFile(file), file.name)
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
      if (sealed.file && readyLog.current !== log) {
        fileProblem('Your local log changed. Open the journal again.')
        return
      }
      preview(
        plain,
        sealed.name,
        sealed.file ? { ...sealed.file, password } : undefined,
        sealed.reconnecting,
        true,
      )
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
      {!props.isDemo && (
        <section className="panel gd-journal stack">
          <div className="between">
            <div>
              <h2>{linked?.name ?? remembered?.name ?? 'One log on phone and PC'}</h2>
              <p className="muted">
                {linked
                  ? (linked.password ? 'Encrypted' : 'Readable YAML') +
                    ' · Open in this tab until reload. Save to file writes all records and settings. ' +
                    (linked.hasApiKey ? 'It keeps the key already in this file.' : 'No API key in this file.')
                  : remembered
                    ? 'Remembered in this browser. Reconnect to check the file and review any changes.'
                    : 'Use one device at a time. Save a full backup to Dropbox or Drive, wait for upload, then import it on the next device before logging. See Help → Quick start.'}
              </p>
            </div>
            <div className="row">
              {(remembered || reconnectNeeded) && (
                <button
                  className="btn primary"
                  type="button"
                  disabled={saving || busy || active || !localReady}
                  onClick={() => void journal('reconnect')}
                >
                  <Link2 size={17} />
                  {job === 'reconnect' ? 'Reconnecting…' : 'Reconnect'}
                </button>
              )}
              {linked && (
                <button
                  className={reconnectNeeded ? 'btn' : 'btn primary'}
                  type="button"
                  disabled={saving || busy || active || !localReady}
                  onClick={() => void journal('save')}
                >
                  <Save size={17} />
                  {job === 'save' ? 'Working…' : 'Save to file'}
                </button>
              )}
              <button
                className="btn"
                type="button"
                disabled={saving || busy || (fileSupport && (active || !localReady))}
                onClick={() => (fileSupport ? void journal('open') : input.current?.click())}
              >
                <FolderOpen size={17} />
                {fileSupport ? 'Open journal' : 'Choose backup'}
              </button>
              {(linked || remembered) && (
                <button
                  className="btn ghost"
                  type="button"
                  disabled={saving}
                  onClick={() => (linked ? disconnect() : void remember(undefined, remembered))}
                >
                  {linked ? 'Disconnect' : 'Forget'}
                </button>
              )}
            </div>
          </div>
          {canRemember && linked && !shortcutError && (
            <label className="gd-remember">
              <input
                type="checkbox"
                aria-label="Remember this file"
                aria-describedby="gd-remember-note"
                checked={checked}
                disabled={saving || !localReady || shortcut?.compared !== handle}
                onChange={(event) =>
                  void (event.target.checked ? remember(handle) : remember(undefined, handle))
                }
              />
              <span>
                <b>Remember this file</b>
                <small id="gd-remember-note">
                  This browser stores the file link and name. It may ask for permission again. Passphrases
                  stay in this tab.
                  {checked
                    ? ' Disconnect forgets this link.'
                    : shortcut?.file && ' This will replace the link to ' + shortcut.file.name + '.'}
                </small>
              </span>
            </label>
          )}
          <p className="gd-journal-info">
            {fileSupport
              ? active
                ? 'Finish your workout before linking or updating a file. Regular imports and backups still work.'
                : reconnectNeeded
                  ? 'Reconnect to check the latest file before saving.'
                  : linked
                    ? linked.dirty
                      ? 'You have local changes. Save to file before switching devices.'
                      : 'Local log matches the last file snapshot. Only this browser saves automatically.'
                    : remembered
                      ? 'You may need to allow access again. Forget removes the shortcut and leaves the file in place.'
                      : 'Use Export YAML → Create journal file to start. Then use Save to file after changes.'
              : 'This browser saves locally. Use Export YAML → Full backup each time you switch devices.'}
          </p>
          {shortcutError && (
            <div className="row">
              <p className="gd-error" role="alert">
                {shortcutError}
              </p>
              <button type="button" className="btn" disabled={saving} onClick={() => setLookup(lookup + 1)}>
                Retry lookup
              </button>
              <button type="button" className="btn ghost" disabled={saving} onClick={() => void remember()}>
                Forget saved shortcut
              </button>
            </div>
          )}
          {fileError && (
            <p className="gd-error" role="alert">
              {fileError}
            </p>
          )}
        </section>
      )}
      <div className="gd-grid">
        <section className="panel stack gd-import">
          <div className="row">
            <FileUp size={20} />
            <h2>Import data</h2>
          </div>
          <p className="muted">
            Import YAML, CSV or copied report text. For a photo or AI help, choose a measurement below.
          </p>
          <MeasurementActions open={props.openMeasurements} />
          <input
            ref={input}
            type="file"
            hidden
            accept=".yaml,.yml,.txt,.csv,.tsv,text/tab-separated-values,application/yaml,text/yaml,text/plain,text/csv"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void openFile(file)
            }}
          />
          <button
            type="button"
            className="gd-choose"
            disabled={busy || saving}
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
              <small>Or drop YAML, CSV or text here</small>
            </span>
          </button>
          <label className="field gd-input">
            Paste or type YAML, CSV or recap text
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
                setText(text.trim() ? '' : templates[format].template)
                setError('')
              }}
            >
              {text.trim() ? 'Clear' : 'Use example'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => preview(text)}
              disabled={!text.trim() || busy || saving}
            >
              Preview import
              <ArrowRight size={16} />
            </button>
          </div>
        </section>
        <Template toast={toast} format={format} choose={choose} />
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
            onLink={
              fileSupport && localReady && !saving
                ? (file) => {
                    setLinked(file, false, log)
                    setRetryHandle(undefined)
                    setExporting(false)
                    fileProblem('')
                    toast('Journal created')
                  }
                : undefined
            }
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
            {!props.localEncrypted && !props.isDemo && <ReadableLogWarning />}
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
            linking={!!candidate}
            protectionChanged={!!candidate && !!linked && candidate.password !== linked.password}
            done={(pinned, replacing, fileChanged) => {
              if (replacing) disconnect(true)
              if (candidate) {
                setLinked(candidate, fileChanged)
                setRetryHandle(undefined)
                fileProblem('')
              } else if (pinned) props.openTrain()
              else if (!review.full && review.incoming.reports.length) props.openYear()
              setReview(undefined)
              if (!candidate) setText('')
              setError('')
            }}
          />
        </Modal>
      )}
    </div>
  )
}
