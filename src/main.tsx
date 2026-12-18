import { useEffect, useRef, useState, useCallback, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Dumbbell,
  ChartNoAxesCombined,
  CalendarDays,
  ClipboardList,
  ArrowLeftRight,
  Settings2,
  CircleHelp,
  LockKeyhole,
  ShieldAlert,
  Download,
} from 'lucide-react'
import './style.css'
import { type Log, type Update, type Start, blank, day } from './model'
import { session } from './training'
import { threeYearDemo, threeYearDemoUrl } from './threeYearDemo'
import { mixedDemo } from './mixedDemo'
import exampleUrl from '../tests/fixtures/glog-demo-year.yaml?url'
import Help from './Help'
import { shift } from './stats'
import { parse, stringify } from './yaml'
import { seal, unseal, isSealed } from './protect'
import * as vault from './vault'
import { openDeviceKey, sealDeviceKey, type DeviceKey } from './deviceKey'
import { clearHistory, restoreHistory } from './historyReset'
import type { LinkedFile } from './journalFile'
import { forgetJournal } from './rememberedJournal'
import MeasurementImport from './MeasurementDialog'
import type { MeasurementKind } from './measurementImport'
import Train from './Train'
import Progress from './Progress'
import Daily from './Daily'
import Plan from './Plan'
import Data from './Data'
import Settings from './Settings'
import { AiProvider, OpenRouterSetup } from './AiAction'
import Profile from './Profile'
import QuickLog from './QuickLog'
import SessionDetail from './SessionDetail'

const nav = [
  ['Train', Dumbbell],
  ['Daily', CalendarDays],
  ['Progress', ChartNoAxesCombined],
  ['Plan', ClipboardList],
  ['Data', ArrowLeftRight],
] as const
type Page = (typeof nav)[number][0]
// A standalone demo never opens the private database, even on a locked device.
const params = new URLSearchParams(location.search)
const example = params.get('demo')
const savedYear = example === 'year'
const threeYears = example === 'mixed' && params.get('years') === '3'
if (threeYears) document.title = 'Glog · 3-year demo'
const demo = savedYear || example === 'mixed'
const defaultDate = () => (savedYear ? '2026-12-15' : demo ? shift(day(), -1) : day())
const getPage = (): Page =>
  location.hash === '#recovery'
    ? 'Progress'
    : nav.find(([p]) => p.toLowerCase() === location.hash.slice(1))?.[0] || (demo ? 'Progress' : 'Train')
const message = (e: unknown) => (e instanceof Error ? e.message : 'Unable to save changes')
function Brand() {
  return (
    <span className="gl-brand">
      <svg viewBox="0 0 40 40" fill="currentColor" aria-hidden="true">
        <g transform="translate(20 20) rotate(-27)">
          <rect x="-19" y="-2" width="38" height="4" rx="1.5" />
          <rect x="-16" y="-9" width="4.5" height="18" rx="1.5" />
          <rect x="11.5" y="-9" width="4.5" height="18" rx="1.5" />
          <rect x="-10" y="-14" width="5" height="28" rx="1.5" />
          <rect x="5" y="-14" width="5" height="28" rx="1.5" />
        </g>
      </svg>
      Glog
    </span>
  )
}
function rescue(yaml: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([yaml], { type: 'application/yaml' }))
  a.download = 'glog-recovery-' + day() + '.yaml'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function App() {
  const [log, setLog] = useState<Log | undefined>(() =>
      threeYears ? threeYearDemo() : example === 'mixed' ? mixedDemo() : undefined,
    ),
    [status, mark] = useState<'ready' | 'busy' | 'error'>('ready')
  const [page, setPage] = useState(getPage),
    [date, setDate] = useState(defaultDate),
    [hasArchive, setArchive] = useState(false),
    [suggestOnOpen, openSuggestion] = useState(false),
    [linked, setLinked] = useState<LinkedFile & { dirty?: boolean }>(),
    [show, setShow] = useState<'home' | 'units' | 'openrouter' | undefined>(
      location.hash === '#openrouter' ? 'openrouter' : undefined,
    ),
    [help, setHelp] = useState(false),
    [profile, setProfile] = useState(''),
    [view, setView] = useState(''),
    [alert, problem] = useState(''),
    [msg, flash] = useState(''),
    [locked, lock] = useState(''),
    [password, pass] = useState(''),
    [guard, setGuard] = useState(false),
    [safe, setSafe] = useState(false),
    [remembered, setRemembered] = useState<DeviceKey | null>(),
    [readingBatch, setReadingBatch] = useState(0),
    [measurement, measure] = useState<{ kind: MeasurementKind; date: string }>(),
    [visitDate, setVisitDate] = useState(''),
    [fallback, setFallback] = useState('')
  const rev = useRef(0),
    current = useRef<Log>(log ?? blank()),
    key = useRef(''),
    sequence = useRef(Promise.resolve()),
    seq = useRef(0),
    to = useRef(0),
    protecting = useRef(false)
  const deviceChanges = useRef<BroadcastChannel | undefined>(undefined)
  useEffect(() => {
    if (demo) return
    // No key material is sent. Other tabs drop their old connection and
    // must unlock again before using a replacement credential.
    if (typeof BroadcastChannel === 'undefined') return
    let channel: BroadcastChannel
    try {
      channel = new BroadcastChannel('Glog.private.v1.deviceKey')
    } catch {
      // Some browser profiles restrict messaging. Revisions still guard writes.
      return
    }
    deviceChanges.current = channel
    channel.onmessage = () => setRemembered(undefined)
    return () => {
      channel.close()
      deviceChanges.current = undefined
    }
  }, [])
  useEffect(() => {
    // Close credential-bearing snapshots when leaving, including cached pages.
    const closePrivateFile = () => {
      setLinked((file) => (file?.hasApiKey ? undefined : file))
      setRemembered(undefined)
    }
    window.addEventListener('pagehide', closePrivateFile)
    return () => window.removeEventListener('pagehide', closePrivateFile)
  }, [])
  useEffect(() => {
    // A cached page can resume without re-running the original unlock flow.
    const relock = (event: PageTransitionEvent) => {
      if (event.persisted && key.current && status === 'ready') location.reload()
    }
    window.addEventListener('pageshow', relock)
    return () => window.removeEventListener('pageshow', relock)
  }, [status])
  const toast = useCallback((m: string) => {
    flash(m)
    clearTimeout(to.current)
    to.current = window.setTimeout(() => flash(''), 3000)
  }, [])
  function go(p: Page, d?: string) {
    if (p === 'Daily') setDate(d || defaultDate())
    setPage(p)
    openSuggestion(false)
    location.hash = p.toLowerCase()
    window.scrollTo(0, 0)
  }
  function activate(data: Log, p = '') {
    key.current = p
    current.current = data
    setLog(data)
    setSafe(!!p)
    problem('')
    mark('ready')
    lock('')
    pass('')
  }
  useEffect(() => {
    if (savedYear) {
      fetch(exampleUrl)
        .then((r) => {
          if (!r.ok) throw Error('Unable to open the saved demo. Try again online.')
          return r.text()
        })
        .then((text) => activate(parse(text)))
        .catch((e) => problem(message(e)))
    } else if (!demo)
      vault
        .read()
        .then(({ yaml, rev: r }) => {
          rev.current = r
          void vault
            .historyArchive()
            .then((raw) => setArchive(!!raw))
            .catch(() => setArchive(false))
          setFallback(yaml)
          if (isSealed(yaml)) {
            lock(yaml)
            return
          }
          activate(yaml ? parse(yaml) : blank())
        })
        .catch((e) => problem(message(e)))
    const navigate = () => {
      if (location.hash === '#openrouter') {
        setShow('openrouter')
        return
      }
      setShow(undefined)
      openSuggestion(false)
      setPage(getPage())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    if (status === 'ready') return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])
  function save(yaml: string) {
    mark('busy')
    const id = ++seq.current,
      p = key.current
    sequence.current = sequence.current.then(async () => {
      try {
        const text = p ? await seal(yaml, p) : yaml
        rev.current = await vault.write(text, rev.current)
        if (id === seq.current) {
          mark('ready')
          problem('')
        }
      } catch (e) {
        if (id === seq.current) {
          mark('error')
          problem(message(e))
        }
      }
    })
  }
  const update: Update = (fn) => {
    if (protecting.current) return false
    const next = structuredClone(current.current)
    let yaml: string
    try {
      fn(next)
      yaml = stringify(next)
    } catch (e) {
      toast(message(e))
      problem(message(e))
      return false
    }
    current.current = next
    setLog(next)
    if (!demo) {
      setLinked((file) => (file && !file.dirty ? { ...file, dirty: true } : file))
      save(yaml)
      if (!rev.current) void vault.persist()
    }
    return true
  }
  function openMeasurements(kind: MeasurementKind, date = day()) {
    measure({ kind, date })
  }
  async function unlink() {
    setLinked(undefined)
    try {
      await forgetJournal()
      problem('')
    } catch {
      problem('Your local log was updated. Could not forget the journal shortcut. Open Data to remove it.')
    }
  }
  async function changeHistory(action: 'clear' | 'restore') {
    if (demo || protecting.current || status !== 'ready') throw Error('Wait for this log to finish saving.')
    protecting.current = true
    mark('busy')
    try {
      await sequence.current
      const draft = structuredClone(current.current)
      const p = key.current
      const change = action === 'clear' ? { clear: clearHistory(draft) } : 'restore'
      if (change === 'restore') {
        const snapshot = await vault.historyArchive()
        if (!snapshot) throw Error('The undo copy is unavailable.')
        restoreHistory(draft, parse(p ? await unseal(snapshot.yaml, p) : snapshot.yaml), snapshot.stamp)
      }
      const raw = stringify(draft)
      rev.current = await vault.write(p ? await seal(raw, p) : raw, rev.current, false, change)
      await unlink()
      current.current = draft
      setLog(draft)
      setArchive(action === 'clear')
      setView('')
      toast(action === 'clear' ? 'Workout history cleared' : 'Workout history restored')
    } finally {
      protecting.current = false
      mark('ready')
    }
  }
  async function saveDeviceKey(value?: DeviceKey, modelId?: string) {
    const password = key.current
    if (!password || demo) throw Error('Encrypt this browser’s log before saving a key.')
    if (protecting.current || status !== 'ready')
      throw Error('Wait for the log to finish saving and try again.')
    protecting.current = true
    mark('busy')
    try {
      await sequence.current
      // Commit a new model and the credential as one revision. A failed
      // request must leave the existing connection and model untouched.
      const draft =
        modelId && current.current.settings.aiModel !== modelId ? structuredClone(current.current) : undefined
      if (draft) draft.settings.aiModel = modelId
      const [sealed, yaml] = await Promise.all([
        value ? sealDeviceKey(value, password) : null,
        draft ? seal(stringify(draft), password) : undefined,
      ])
      rev.current = await vault.writeDeviceKey(sealed, rev.current, yaml)
      if (draft) {
        current.current = draft
        setLog(draft)
        setLinked((file) => file && { ...file, dirty: true })
      }
      setRemembered(value)
      deviceChanges.current?.postMessage('changed')
      toast(value ? 'OpenRouter key saved on this device' : 'Saved OpenRouter key removed')
    } finally {
      protecting.current = false
      mark('ready')
    }
  }
  async function protect(p: string) {
    if (protecting.current || demo) return
    protecting.current = true
    mark('busy')
    try {
      await sequence.current
      const text = stringify(current.current)
      rev.current = await vault.write(p ? await seal(text, p) : text, rev.current, true)
      key.current = p
      setRemembered(undefined)
      if (!p) deviceChanges.current?.postMessage('changed')
      setArchive(false)
      await unlink()
      setSafe(!!p)
      mark('ready')
      toast(p ? 'Local log encrypted' : 'Local encryption removed')
    } catch (e) {
      mark('error')
      problem(message(e))
      throw e
    } finally {
      protecting.current = false
    }
  }
  const swap = () => {
    if (status !== 'ready') {
      toast('Finish saving before switching logs')
      return
    }
    if (!demo) window.open(threeYearDemoUrl, '_blank', 'noopener,noreferrer')
    else if (threeYears) location.reload()
    else location.assign('./#train')
  }
  const start: Start = (r) => {
    setView('')
    if (current.current.workouts.some((w) => w.active)) {
      toast('Finish or discard the current workout first')
      go('Train')
      return
    }
    if (
      update((l) => {
        l.workouts.push(session(r, l))
      })
    )
      go('Train')
  }
  async function unlock(e: FormEvent) {
    e.preventDefault()
    setGuard(true)
    try {
      const data = parse(await unseal(locked, password))
      // Another tab may have forgotten the key while the lock screen was open.
      const latest = await vault.read()
      if (latest.rev !== rev.current || latest.yaml !== locked)
        throw Error('Local data changed in another tab. Reload Glog before unlocking.')
      if (latest.deviceKey !== undefined) {
        const saved = await openDeviceKey(latest.deviceKey, password)
        setRemembered(saved)
        if (!saved) toast('Could not unlock the OpenRouter key. Reconnect in Settings.')
      }
      activate(data, password)
    } catch (e) {
      problem(message(e))
    } finally {
      setGuard(false)
    }
  }
  if (!log)
    return (
      <section className="gl-login panel stack">
        <Brand />
        {locked ? (
          <form className="stack" onSubmit={unlock}>
            <h2>Unlock this log</h2>
            <input
              type="password"
              autoComplete="current-password"
              aria-label="Passphrase"
              placeholder="Passphrase"
              value={password}
              onChange={(e) => pass(e.target.value)}
              autoFocus
            />
            <button className="btn primary" disabled={guard}>
              <LockKeyhole size={17} /> Unlock
            </button>
            <a className="gl-link" href={threeYearDemoUrl} target="_blank" rel="noopener noreferrer">
              Explore 3-year demo ↗
            </a>
          </form>
        ) : (
          !alert && <p className="muted">{demo ? 'Opening sample year…' : 'Opening local log…'}</p>
        )}
        {alert && (
          <>
            <p role="alert">{alert}</p>
            {fallback && (
              <button className="btn" onClick={() => rescue(fallback)}>
                Save original YAML
              </button>
            )}
            <button className="btn" onClick={() => location.reload()}>
              Retry
            </button>
            {demo ? (
              <button className="btn" onClick={swap}>
                Exit demo
              </button>
            ) : (
              <button
                className="btn ghost"
                onClick={async () => {
                  const prev = await vault.previous()
                  if (prev) rescue(prev)
                  else problem('No recovery copy available.')
                }}
              >
                Download previous copy
              </button>
            )}
          </>
        )}
      </section>
    )
  const active = log.workouts.find((s) => s.active)
  const props = { log, update, toast }
  const storage = demo
    ? 'Demo'
    : status === 'error'
      ? 'Unsaved'
      : status === 'busy'
        ? 'Saving…'
        : linked?.dirty
          ? 'Local changes'
          : linked
            ? 'File linked'
            : 'On this device'
  const openProfile = () => setProfile(day())
  return (
    <AiProvider
      selected={log.settings.aiModel}
      playground={threeYears}
      update={update}
      device={
        demo
          ? undefined
          : {
              encrypted: safe,
              remembered,
              save: saveDeviceKey,
              busy: status !== 'ready',
              hasArchive,
              protect,
            }
      }
    >
      <header className="gl-top">
        <div className="gl-width gl-header">
          <button onClick={() => go('Train')} aria-label="Glog home">
            <Brand />
          </button>
          <nav className="gl-nav" aria-label="Main">
            {nav.map(([p, Icon]) => (
              <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => go(p)}>
                <Icon size={18} />
                {p}
              </button>
            ))}
          </nav>
          <div className="gl-account">
            <button
              onClick={() => go('Data')}
              aria-label={'Data · ' + storage}
              title={storage}
              className={'gl-status ' + (status === 'ready' && !linked?.dirty ? '' : 'warn')}
            >
              <i />
              {safe && !demo && <LockKeyhole size={13} />}
              <span>{storage}</span>
            </button>
            <button className="help-open" aria-label="Help" title="Help" onClick={() => setHelp(true)}>
              <CircleHelp size={20} />
              <span>Help</span>
            </button>
            <button
              className="gl-settings-open"
              aria-label="Settings"
              title="Settings"
              onClick={() => setShow('home')}
            >
              <Settings2 size={19} /> Settings
            </button>
          </div>
        </div>
      </header>
      {demo && (
        <div className="gl-banner">
          {threeYears
            ? '3-year demo · Nothing saved'
            : (savedYear ? 'Saved year' : 'Mixed demo') + ' · Resets on reload'}{' '}
          <button onClick={swap}>{threeYears ? 'Reset demo' : 'Exit demo'}</button>
        </div>
      )}
      {active && page !== 'Train' && (
        <div className="gl-banner">
          {active.name} {active.pausedAt ? 'paused' : 'in progress'}
          <button onClick={() => go('Train')}>Resume workout</button>
        </div>
      )}
      <div className="gl-width gl-main" key={String(demo)}>
        {alert && (
          <div className="panel gl-issue stack" role="alert">
            <div className="row">
              <ShieldAlert size={18} />
              {status === 'error' ? 'Unsaved changes. ' : ''}
              {alert}
            </div>
            <div className="row">
              {status === 'error' ? (
                <>
                  <button className="btn" onClick={() => save(stringify(current.current))}>
                    Retry
                  </button>
                  <button className="btn" onClick={() => go('Data')}>
                    <Download size={16} /> Export a copy
                  </button>
                </>
              ) : (
                <button className="btn" onClick={() => problem('')}>
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}
        {page === 'Train' && (
          <Train
            {...props}
            suggestOnOpen={suggestOnOpen}
            openVisit={() => setVisitDate(day())}
            start={start}
            openSession={setView}
            openPlan={() => go('Plan')}
            openData={() => go('Data')}
            openSettings={() => setShow('units')}
            demo={demo ? undefined : swap}
          />
        )}
        {page === 'Daily' && (
          <Daily
            openMeasurements={openMeasurements}
            openVisit={setVisitDate}
            key={date + '/' + readingBatch}
            {...props}
            initialDate={date}
            openSession={setView}
            openProfile={setProfile}
          />
        )}
        {page === 'Plan' && <Plan {...props} start={start} />}
        {page === 'Progress' && (
          <Progress
            {...props}
            recoveryDate={savedYear ? defaultDate() : day()}
            showRecovery={location.hash === '#recovery'}
            suggest={
              active
                ? undefined
                : () => {
                    go('Train')
                    openSuggestion(true)
                  }
            }
            isDemo={demo}
            threeYears={threeYears}
            openProfile={openProfile}
            openSession={setView}
            openDay={(d) => go('Daily', d)}
            demo={demo ? undefined : swap}
          />
        )}
        {page === 'Data' && threeYears && (
          <section className="panel stack">
            <h1>3-year demo</h1>
            <p>
              These workouts and daily records are fictional. Try logging a set or a meal, then check
              Progress.
            </p>
            <p className="muted">
              Changes stay in this tab. Imports, exports and linked files are off. Reload to reset the demo,
              or close the tab to return to your log.
            </p>
            <button type="button" className="btn primary" onClick={() => go('Progress')}>
              Explore progress
            </button>
          </section>
        )}
        {page === 'Data' && !threeYears && (
          <Data
            openMeasurements={openMeasurements}
            {...props}
            linked={linked}
            localEncrypted={safe}
            journalSaved={(file, previous, source) => {
              setLinked((prior) =>
                prior && prior.handle === previous.handle && prior.raw === previous.raw
                  ? { ...file, dirty: current.current !== source }
                  : prior,
              )
            }}
            setLinked={(file, dirty = false, source?) => {
              if (source && current.current !== source) return
              setLinked(file ? { ...file, dirty } : undefined)
            }}
            localReady={status === 'ready'}
            isDemo={demo}
            openYear={() => go('Progress')}
            openTrain={() => go('Train')}
          />
        )}
      </div>
      {measurement && (
        <MeasurementImport
          {...props}
          kind={measurement.kind}
          initialDate={measurement.date}
          close={() => measure(undefined)}
          done={(d) => {
            measure(undefined)
            setReadingBatch((n) => n + 1)
            go('Daily', d)
          }}
        />
      )}
      {help && <Help page={page} close={() => setHelp(false)} />}
      {show === 'openrouter' ? (
        <OpenRouterSetup
          close={() => {
            setShow(undefined)
            history.replaceState(history.state, '', '#' + page.toLowerCase())
          }}
        />
      ) : (
        show && (
          <Settings
            {...props}
            openProfile={openProfile}
            startAtUnits={show === 'units'}
            openData={() => {
              setShow(undefined)
              go('Data')
            }}
            close={() => setShow(undefined)}
            lock={() => {
              if (status === 'ready') location.reload()
            }}
            hasArchive={hasArchive}
            onClear={() => changeHistory('clear')}
            onRestore={() => changeHistory('restore')}
            protect={protect}
            encrypted={safe}
            busy={status !== 'ready'}
            demo={swap}
            isDemo={demo}
            threeYears={threeYears}
          />
        )
      )}
      {view && <SessionDetail {...props} id={view} start={start} onClose={() => setView('')} />}
      {visitDate && <QuickLog {...props} initialDate={visitDate} onClose={() => setVisitDate('')} />}
      {profile && <Profile {...props} initialDate={profile} onClose={() => setProfile('')} />}
      <div role="status" aria-live="polite" className={msg ? 'gl-toast' : ''}>
        {msg}
      </div>
    </AiProvider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => console.warn('Offline cache unavailable'))
