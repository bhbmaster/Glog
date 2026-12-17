import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, ScanLine, Settings2 } from 'lucide-react'
import Modal from './Modal'
import { isJournalText, models, requestDraft } from './aiRequest'
import './ai.css'

// Deliberately ephemeral. Keep credentials out of the journal, browser storage,
// URLs and the app's normal settings form.
type Connection = { key: string; model: (typeof models)[number] }
let connection: Connection | undefined
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function connect(value?: Connection) {
  connection = value
  listeners.forEach((notify) => notify())
}
const useConnection = () => useSyncExternalStore(subscribe, () => connection)
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => connect())

function Setup({ close }: { close: () => void }) {
  const session = useConnection()
  const [model, choose] = useState(session?.model || models[0])
  const [key, change] = useState('')
  const [error, warn] = useState('')
  function save() {
    const token = key.trim() || session?.key
    if (!token || !/^sk-or-[a-zA-Z0-9_-]{8,256}$/.test(token)) {
      warn('Use an OpenRouter API key starting with sk-or-.')
      return
    }
    connect({ key: token, model })
    change('')
    close()
  }
  return createPortal(
    <Modal title="AI imports" onClose={close}>
      <div className="stack ai-setup">
        <p>
          OpenRouter lets Glog read meals, lab reports and weigh-ins. It bills separately from ChatGPT, Claude
          and Gemini subscriptions.
        </p>
        {!session && (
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
                Return here, choose a model, paste the key below and tap <b>Connect</b>. Your first{' '}
                <b>Send</b> checks the key with OpenRouter.
              </li>
            </ol>
            <p>
              Prefer your usual chat app? See <b>Help → Quick start</b> for the no-key option.
            </p>
          </details>
        )}
        <label className="field">
          Model via OpenRouter
          <select value={model.id} onChange={(e) => choose(models.find((m) => m.id === e.target.value)!)}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {session ? 'Replace key (optional)' : 'OpenRouter API key'}
          <input
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={session ? 'Using this tab’s key' : 'sk-or-…'}
            value={key}
            maxLength={280}
            onChange={(e) => {
              change(e.target.value)
              warn('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                save()
              }
            }}
          />
        </label>
        {session && (
          <p>
            <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
              Manage keys and spending limits
            </a>
          </p>
        )}
        <p className="muted">
          Use a trusted browser. Page scripts can access the key. It stays in this tab until you disconnect,
          leave or reload. It never goes into a backup.
        </p>
        <p className="muted">
          Sending shares the selected input and prompt with OpenRouter and a model provider. Remove
          identifiers first. Local files and manual logging work without a key.
        </p>
        {error && (
          <p className="ai-error" role="alert">
            {error}
          </p>
        )}
        <div className="gl-buttons">
          {session && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                connect()
                close()
              }}
            >
              Disconnect
            </button>
          )}
          <button type="button" className="btn primary" onClick={save}>
            {session ? 'Apply' : 'Connect'}
          </button>
        </div>
      </div>
    </Modal>,
    document.body,
  )
}

export function AiSettings() {
  const session = useConnection()
  const [open, show] = useState(false)
  return (
    <>
      <button type="button" className="btn gl-profile" onClick={() => show(true)}>
        <ScanLine size={21} />
        <span>
          AI imports
          <small>{session ? session.model.name + ' · This tab' : 'Optional · Meals, labs and weight'}</small>
        </span>
        <ChevronRight size={17} />
      </button>
      {open && <Setup close={() => show(false)} />}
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
  const session = useConnection()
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
      if (session !== connection || signal.aborted) return
      const reply = await requestDraft({
        key: session.key,
        model: session.model.id,
        prompt,
        text,
        image: jpeg,
        signal,
      })
      if (session === connection && !signal.aborted) onResult(reply)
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
            <button type="button" className="icon-btn" aria-label="AI settings" onClick={() => show(true)}>
              <Settings2 size={19} />
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="btn" onClick={() => show(true)}>
          <ScanLine size={17} /> Set up AI to read this {input}
        </button>
      )}
      {error && (
        <p role="alert" className="ai-error">
          {error}
        </p>
      )}
      {setup && <Setup close={() => show(false)} />}
    </div>
  )
}
