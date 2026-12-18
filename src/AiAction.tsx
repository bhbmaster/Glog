import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, KeyRound, ScanLine, Settings2, Wifi } from 'lucide-react'
import Modal from './Modal'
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
type AiState = {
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
  update,
  children,
}: {
  selected?: string
  update: Update
  children: ReactNode
}) {
  const saved = configuredModel(selected)
  const [session, connect] = useState<Connection>()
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
    <AiContext.Provider value={{ model, session: current, apply, acceptBackupKey }}>
      {children}
    </AiContext.Provider>
  )
}

export function OpenRouterSetup({ close }: { close: () => void }) {
  const { session, model: saved, apply } = useAi()
  const [model, choose] = useState(saved)
  const [key, change] = useState('')
  const [error, warn] = useState('')
  const [catalog, setCatalog] = useState(session?.catalog)
  const [lookupError, report] = useState('')
  const [job, working] = useState<'test' | 'lookup'>()
  const testing = job === 'test'
  const loading = job === 'lookup'
  const [passed, setPassed] = useState(!!session?.tested)
  const active = useRef<AbortController | null>(null)
  const token = key.trim() || session?.key
  const replacing = !!session && token !== session.key
  const modelOnly = !token && model.id !== saved.id
  const changed = replacing || model.id !== saved.id || !session
  const action = modelOnly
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
  }
  function save() {
    if (active.current) return
    if (!modelOnly && (!token || !validApiKey(token))) {
      warn('Use an OpenRouter API key starting with sk-or-.')
      return
    }
    if (!apply(model, token ? { key: token, model, tested: passed, catalog } : undefined)) {
      warn('Could not save the model. Try again.')
      return
    }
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
        if (!existing) setPassed(false)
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

  return createPortal(
    <Modal title="OpenRouter" onClose={close}>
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
            placeholder={session ? 'Key set · Paste to replace' : 'sk-or-…'}
            value={key}
            maxLength={280}
            disabled={!!job}
            onChange={(e) => {
              const value = e.target.value
              change(value)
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
          disabled={testing}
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
                disabled={!token || loading}
                onClick={() => void check('test')}
              >
                <Wifi size={16} /> Test connection
              </button>
            )}
            <button
              type="button"
              className="btn primary"
              disabled={!!job || (!token && !modelOnly) || (!!error && changed)}
              onClick={save}
            >
              {action}
            </button>
          </div>
        </div>
        <p className="muted">
          Glog remembers your model. The key stays in this tab until you leave, reload or disconnect.
          Encrypted full backups include it by default. You can change this in Export YAML.
        </p>
        <p className="muted">
          Use a trusted browser. Page scripts can access the key. Each import you send shares your selection
          and prompt with OpenRouter and a model provider. Remove personal details first.
        </p>
        {session && (
          <div className="between">
            <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
              Manage keys
            </a>
            <button
              type="button"
              className="btn"
              disabled={!!job}
              onClick={() => {
                apply(saved)
                change('')
                close()
              }}
            >
              Disconnect
            </button>
          </div>
        )}
      </div>
    </Modal>,
    document.body,
  )
}

export function AiSettings() {
  const { session, model } = useAi()
  const [open, show] = useState(false)
  return (
    <>
      <button type="button" className="btn gl-profile ai-settings" onClick={() => show(true)}>
        <KeyRound size={21} />
        <span>
          OpenRouter
          <small>
            {session
              ? model.name + (session.tested ? ' · Test passed' : ' · Key set')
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
  const { session } = useAi()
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
