import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, KeyRound, ScanLine, Settings2, Wifi } from 'lucide-react'
import Modal from './Modal'
import EncryptionDialog from './EncryptionDialog'
import { resumeDeviceKey, type DeviceKey } from './deviceKey'
import type { Update } from './model'
import {
  configuredModel,
  isJournalText,
  requestDraft,
  testConnection,
  validApiKey,
  type Model,
} from './aiRequest'
import { discoverModels, type RouterModel } from './openRouterModels'
import ModelChoices from './ModelChoices'
import './ai.css'

type Connection = { key: string; model: Model; tested: boolean; catalog?: RouterModel[] }
type DevicePreferences = {
  encrypted: boolean
  hasArchive: boolean
  busy: boolean
  protect: (password: string) => Promise<void>
  remembered?: DeviceKey | null
  save: (value?: DeviceKey, modelId?: string) => Promise<void>
}

type AiState = {
  playground?: boolean
  device?: DevicePreferences
  connect: (connection?: Connection) => void
  model: Model
  session?: Connection
  apply: (model: Model, connection?: Connection) => boolean
  acceptBackupKey: (key: string, modelId?: string) => void
}
const AiContext = createContext<AiState | null>(null)
export function useAi() {
  const state = useContext(AiContext)
  if (!state) throw Error('Missing AI preferences')
  return state
}

// Only the model ID lives in Log. An import can set a tab key only after
// explicit consent, independently of the records and settings merge.
export function AiProvider({
  selected,
  playground,
  device,
  update,
  children,
}: {
  selected?: string
  playground?: boolean
  device?: DevicePreferences
  update: Update
  children: ReactNode
}) {
  const saved = configuredModel(selected)
  // Only the initial unlock can restore a connection. Importing a different
  // model later never silently activates the key for that provider.
  const [session, connect] = useState<Connection | undefined>(() =>
    resumeDeviceKey(device?.remembered, selected),
  )
  const wasEncrypted = useRef(device?.encrypted)
  const priorKey = useRef(device?.remembered)
  useEffect(() => {
    if (priorKey.current && device?.remembered === undefined) connect(undefined)
    priorKey.current = device?.remembered
  }, [device?.remembered])
  useEffect(() => {
    if (wasEncrypted.current && !device?.encrypted) connect(undefined)
    wasEncrypted.current = device?.encrypted
  }, [device?.encrypted])
  const current = session?.model.id === saved.id ? session : undefined
  const model = current?.model ?? saved
  useEffect(() => {
    const disconnect = () => connect(undefined)
    window.addEventListener('pagehide', disconnect)
    return () => window.removeEventListener('pagehide', disconnect)
  }, [])
  useEffect(() => {
    if (session && session.model.id !== saved.id) connect(undefined)
  }, [saved.id, session])
  function acceptBackupKey(key: string, modelId?: string) {
    // Import already committed the chosen settings. Do not write the log twice.
    const next = configuredModel(modelId)
    if (validApiKey(key) && (session?.key !== key || session.model.id !== next.id))
      connect({ key, model: next, tested: false })
  }
  function apply(next: Model, connection?: Connection) {
    if (next.id !== selected && (connection || model.id !== next.id)) {
      if (
        !update((draft) => {
          draft.settings.aiModel = next.id
        })
      )
        return false
    }
    connect(connection)
    return true
  }
  return (
    <AiContext.Provider
      value={{ model, session: current, apply, acceptBackupKey, device, connect, playground }}
    >
      {children}
    </AiContext.Provider>
  )
}

export function OpenRouterSetup({ close }: { close: () => void }) {
  const { session, model: saved, apply, device, connect, playground } = useAi()
  const stored = device?.remembered
  const hasCopy = stored !== undefined
  const [enabling, setEnabling] = useState(false)
  const [remember, setRemember] = useState(false)
  const [reuse, setReuse] = useState(false)
  const [model, choose] = useState(saved)
  const [key, change] = useState('')
  const [error, warn] = useState('')
  const [catalog, setCatalog] = useState(session?.catalog)
  const [lookupError, report] = useState('')
  const [job, working] = useState<'test' | 'lookup' | 'save' | 'forget'>()
  const testing = job === 'test'
  const loading = job === 'lookup'
  const [testFailed, setTestFailed] = useState(false)
  const [passed, setPassed] = useState(!!session?.tested)
  const active = useRef<AbortController | null>(null)
  const saving = job === 'save' || job === 'forget'
  const token = key.trim() || (reuse ? stored?.key : session?.key)
  const usingSaved = !!stored && token === stored.key && (reuse || stored.model.id === saved.id)
  const saveHere =
    !!device?.encrypted &&
    !!token &&
    (remember || usingSaved) &&
    (!stored ||
      stored.key !== token ||
      stored.model.id !== model.id ||
      stored.model.vision !== model.vision ||
      stored.model.maxOutput !== model.maxOutput)
  const replacing = !!session && token !== session.key
  const modelOnly = !token && model.id !== saved.id
  const changed = replacing || model.id !== saved.id || !session
  const action =
    job === 'save'
      ? 'Saving…'
      : saveHere && session && !replacing && model.id === saved.id
        ? 'Save key'
        : modelOnly
          ? 'Save model'
          : replacing
            ? 'Replace key'
            : !session
              ? 'Connect'
              : model.id !== saved.id
                ? 'Apply model'
                : 'Done'

  useEffect(() => {
    const clear = () => {
      active.current?.abort()
      active.current = null
    }
    const leave = () => {
      clear()
      change('')
      setRemember(false)
      setReuse(false)
      setEnabling(false)
      setCatalog(undefined)
      report('')
      warn('')
      setPassed(false)
      working(undefined)
    }
    window.addEventListener('pagehide', leave)
    return () => {
      clear()
      window.removeEventListener('pagehide', leave)
    }
  }, [])

  function reset() {
    warn('')
    setPassed(false)
    setTestFailed(false)
  }
  async function save() {
    if (active.current || saving || (testFailed && (changed || saveHere))) return
    if (!modelOnly && (!token || !validApiKey(token))) {
      warn('Use an OpenRouter API key starting with sk-or-.')
      return
    }
    const next = token ? { key: token, model, tested: passed, catalog } : undefined
    if (saveHere && device && next) {
      working('save')
      try {
        await device.save({ key: next.key, model }, model.id)
        connect(next)
      } catch (err) {
        warn(err instanceof Error ? err.message : 'Could not save this key.')
        return
      } finally {
        working(undefined)
      }
    } else if (!apply(model, next)) {
      warn('Could not save the model. Try again.')
      return
    }
    change('')
    close()
  }

  async function disconnect(forget: boolean) {
    if (job) return
    if (forget && device) {
      working('forget')
      try {
        await device.save()
      } catch (err) {
        warn(err instanceof Error ? err.message : 'Could not forget this key.')
        return
      } finally {
        working(undefined)
      }
    }
    connect(undefined)
    change('')
    close()
  }

  function cancel() {
    active.current?.abort()
    active.current = null
    working(undefined)
  }

  async function check(mode: 'test' | 'lookup') {
    if (active.current) return
    const finding = mode === 'lookup'
    const fail = finding ? report : warn
    report('')
    warn('')
    if (!finding) setPassed(false)
    if (!token || !validApiKey(token)) {
      fail('Use an OpenRouter API key starting with sk-or-.')
      return
    }
    const request = new AbortController()
    active.current = request
    working(mode)
    function result(tested: boolean) {
      if (finding) return
      setPassed(tested)
      setTestFailed(!tested)
      if (!changed && session) apply(model, { ...session, model, tested, catalog })
    }
    const timeout = window.setTimeout(() => {
      if (active.current !== request) return
      cancel()
      result(false)
      fail('No reply after 30 seconds. Check your connection and try again.')
    }, 30000)
    try {
      const signal = request.signal
      if (finding) {
        const available = await discoverModels({ key: token, signal })
        if (signal.aborted) return
        setCatalog(available)
        const existing = available.find((m) => m.id === model.id)
        // Never replace an active choice on the basis of price alone.
        choose(existing ?? available[0])
        if (!existing) reset()
      } else {
        await testConnection({ key: token, model: model.id, signal })
        if (!signal.aborted) result(true)
      }
    } catch (e) {
      if (request.signal.aborted) return
      result(false)
      fail(e instanceof Error ? e.message : 'Could not verify this connection.')
    } finally {
      window.clearTimeout(timeout)
      if (active.current === request) {
        working(undefined)
        active.current = null
      }
    }
  }

  if (playground)
    return (
      <Modal title="3-year demo" onClose={close}>
        <p>OpenRouter is off in this demo. Close this tab to use your own log.</p>
      </Modal>
    )
  return createPortal(
    <Modal
      title="OpenRouter"
      onClose={() => {
        if (!saving && !enabling) close()
      }}
    >
      <div className="stack ai-setup">
        <p>Read meals, lab results and weigh-ins with AI. OpenRouter bills separately from your chat apps.</p>
        <details className="ai-key-help">
          <summary>How to get a key</summary>
          <p>An API key is a private code that lets Glog use your OpenRouter credits.</p>
          <ol>
            <li>
              <a href="https://openrouter.ai/" target="_blank" rel="noreferrer">
                Sign up or sign in
              </a>{' '}
              to OpenRouter. Check{' '}
              <a href="https://openrouter.ai/settings/credits" target="_blank" rel="noreferrer">
                Credits
              </a>
              . Sending uses credits, even if you discard the draft. A key limit doesn’t add funds.
            </li>
            <li>
              In{' '}
              <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
                API keys
              </a>
              , choose <b>Create</b>. Name it <b>Glog</b>. Keep <b>Owner → Me</b>. Set a small{' '}
              <b>Credit limit</b> (for example, $1) with reset <b>N/A</b>. A request in progress can exceed
              the limit.
            </li>
            <li>
              Tap <b>Create</b> and save the key in a password manager. You’ll see the full key once. Never
              paste it into a chat.
            </li>
            <li>
              Paste the key here. Tap <b>Find models</b>, choose a model, then <b>Test connection</b> and{' '}
              <b>Connect</b>.
            </li>
          </ol>
          <p>
            Prefer your usual chat app? See <b>Help → Quick start</b> for the no-key option.
          </p>
        </details>
        <label className="field">
          OpenRouter API key
          <input
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={reuse || session ? 'Key set · Paste to replace' : 'sk-or-…'}
            value={key}
            maxLength={280}
            disabled={!!job}
            onChange={(e) => {
              const value = e.target.value
              change(value)
              if (usingSaved) setRemember(false)
              setReuse(false)
              const original = !value.trim() || value.trim() === session?.key
              setCatalog(original ? session?.catalog : undefined)
              const restoreModel = catalog || (original && session?.catalog)
              if (restoreModel) choose(saved)
              report('')
              reset()
              if (original && (restoreModel || saved.id === model.id)) setPassed(!!session?.tested)
            }}
          />
        </label>
        {device && (
          <div className="ai-remember">
            {!device.encrypted ? (
              <>
                <p>Want to remember your key? Protect this browser’s log with a passphrase first.</p>
                <button
                  type="button"
                  className="gl-link"
                  disabled={!!job || device.busy}
                  onClick={() => setEnabling(true)}
                >
                  <KeyRound size={16} /> Encrypt local log
                </button>
              </>
            ) : usingSaved && stored ? (
              <p className="ai-success">
                <Check size={17} /> Remembered on this device · ••••{stored.key.slice(-4)}
              </p>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    disabled={!!job}
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Remember on this device
                </label>
                <p className="muted">Unlock your local log to reuse this key in this browser.</p>
                {stored && (
                  <>
                    <p>
                      {remember ? 'Saving will replace' : 'This won’t replace'} the saved key ending in{' '}
                      {stored.key.slice(-4)} for {stored.model.id}.
                    </p>
                    <button
                      className="gl-link"
                      type="button"
                      disabled={!!job}
                      onClick={() => {
                        setReuse(true)
                        setRemember(false)
                        change('')
                        setCatalog(undefined)
                        choose(stored.model)
                        report('')
                        reset()
                      }}
                    >
                      Use saved key &amp; model
                    </button>
                  </>
                )}
                {stored === null && (
                  <p className="ai-error">Couldn’t open your saved key. Save a replacement or forget it.</p>
                )}
              </>
            )}
          </div>
        )}
        {enabling && device && (
          <EncryptionDialog
            hasArchive={device.hasArchive}
            busy={device.busy}
            protect={device.protect}
            close={() => setEnabling(false)}
            done={() => setEnabling(false)}
          />
        )}
        <ModelChoices
          selected={model}
          catalog={catalog}
          onSelect={(choice) => {
            choose(choice)
            reset()
            report('')
          }}
          lookup={() => void check('lookup')}
          cancel={cancel}
          loading={loading}
          disabled={testing || saving}
          canLookup={!!token}
          lookupError={lookupError}
        />
        <div className="ai-check">
          <p className="muted">
            The test checks access with Glog’s privacy settings by asking for “OK”. It may use credits. No log
            data is sent.
          </p>
          <div role="status">
            {testing
              ? 'Waiting for ' + model.name + '…'
              : passed && (
                  <p className="ai-success">
                    <Check size={17} />{' '}
                    <span>
                      {model.name} replied “OK”.{changed ? ' Tap ' + action + ' to use it.' : ''}
                    </span>
                  </p>
                )}
          </div>
          {error && (
            <p className="ai-error" role="alert">
              {error}
            </p>
          )}
          <div className="gl-buttons">
            {testing ? (
              <button type="button" className="btn" onClick={cancel}>
                Cancel test
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                disabled={!token || loading || saving}
                onClick={() => void check('test')}
              >
                <Wifi size={16} /> Test connection
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              disabled={
                !!job ||
                (!token && !modelOnly) ||
                (testFailed && (changed || saveHere)) ||
                (saveHere && device?.busy)
              }
              onClick={save}
            >
              {action}
            </button>
          </div>
        </div>
        <p className="muted">
          {device?.encrypted && (remember || usingSaved)
            ? 'Your key is encrypted separately with your log passphrase.'
            : 'This key lasts until you leave, reload or disconnect.'}{' '}
          Encrypted full backups include the connected key by default. You can change this in Export YAML.
        </p>
        <p className="muted">
          Use a trusted browser. Page scripts can access the key. Each import you send shares your selection
          and prompt with OpenRouter and a model provider. Remove personal details first.
        </p>
        {(session || hasCopy) && (
          <div className="between ai-disconnect">
            <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
              Manage keys
            </a>
            {session && (!hasCopy || stored?.key !== session.key) && (
              <button type="button" className="btn" disabled={!!job} onClick={() => void disconnect(false)}>
                Disconnect
              </button>
            )}
            {hasCopy && (
              <button
                type="button"
                className="btn"
                disabled={!!job || device?.busy}
                onClick={() => void disconnect(true)}
              >
                {job === 'forget' ? 'Forgetting…' : 'Forget & disconnect'}
              </button>
            )}
          </div>
        )}
      </div>
    </Modal>,
    document.body,
  )
}

export function AiSettings() {
  const { session, model, device } = useAi()
  const stored = device?.remembered
  const [open, show] = useState(false)
  return (
    <>
      <button type="button" className="btn gl-profile ai-settings" onClick={() => show(true)}>
        <KeyRound size={21} />
        <span>
          OpenRouter
          <small>
            {session
              ? model.name +
                (session.key === stored?.key && model.id === stored.model.id
                  ? ' · Remembered'
                  : session.tested
                    ? ' · Test passed'
                    : ' · Key set')
              : stored
                ? 'Saved key · Choose model'
                : 'API key & model · Optional AI imports'}
          </small>
        </span>
        <ChevronRight size={17} />
      </button>
      {open && <OpenRouterSetup close={() => show(false)} />}
    </>
  )
}

// Re-encode only the visible pixels, without the file name or original EXIF.
async function prepareImage(file: File) {
  if (file.size > 24 * 1024 * 1024 || !/^image\/(png|jpeg|webp|heic|heif|avif)$/i.test(file.type))
    throw Error('Choose a JPEG, PNG or camera image under 24 MB.')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.91)
  } catch {
    throw Error('Could not read this photo. Try a JPEG or screenshot.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

type Action = {
  prompt: string
  text?: string
  image?: File
  purpose: 'meal' | 'lab' | 'weight'
  onResult: (raw: string) => void
}

export default function AiAction({ prompt, text, image, purpose, onResult }: Action) {
  const { session, playground } = useAi()
  const [setup, show] = useState(false)
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  const active = useRef<AbortController | null>(null)
  function cancel() {
    active.current?.abort()
    active.current = null
    working(false)
  }
  useEffect(() => {
    warn('')
    working(false)
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [session, text, image, prompt])

  async function send() {
    if (!session || active.current) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const timeout = window.setTimeout(() => {
      if (active.current !== controller) return
      cancel()
      warn('No reply after 90 seconds. Check your connection or try a smaller selection.')
    }, 90000)
    working(true)
    warn('')
    try {
      const jpeg = image ? await prepareImage(image) : undefined
      if (signal.aborted) return
      const reply = await requestDraft({
        key: session.key,
        model: session.model.id,
        maxOutput: session.model.maxOutput,
        prompt,
        text,
        image: jpeg,
        signal,
      })
      if (!signal.aborted) onResult(reply)
    } catch (e) {
      if (!signal.aborted) warn(e instanceof Error ? e.message : 'Could not read the response.')
    } finally {
      window.clearTimeout(timeout)
      if (active.current === controller) {
        working(false)
        active.current = null
      }
    }
  }

  if (playground) return null
  if (text && isJournalText(text)) return <p className="muted">Use Data to open a journal locally.</p>
  const input = image ? 'photo' : 'text'
  return (
    <div className="ai-action">
      {busy ? (
        <div className="between">
          <span role="status">Reading {input}…</span>
          <button type="button" className="btn" onClick={cancel}>
            Cancel
          </button>
        </div>
      ) : session && image && !session.model.vision ? (
        <>
          <p>
            {session.model.vision === false
              ? 'This model only accepts text.'
              : 'Photo support is unverified.'}{' '}
            Use Find models to choose one with photo support.
          </p>
          <button type="button" className="btn" onClick={() => show(true)}>
            <Settings2 size={18} />
            OpenRouter settings
          </button>
        </>
      ) : session ? (
        <>
          <p>
            Share this {input} and the {purpose} prompt with OpenRouter and a model provider. Remove personal
            details first. Fees may apply.
          </p>
          <div className="ai-send">
            <button type="button" className="btn primary" onClick={send}>
              <ScanLine size={17} /> Send {input} to {session.model.name}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="OpenRouter settings"
              onClick={() => show(true)}
            >
              <Settings2 size={19} />
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn" onClick={() => show(true)}>
          <ScanLine size={17} /> Set up OpenRouter for this {input}
        </button>
      )}
      {error && (
        <p role="alert" className="ai-error">
          {error}
        </p>
      )}
      {setup && <OpenRouterSetup close={() => show(false)} />}
    </div>
  )
}
