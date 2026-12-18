import { useState, type FormEvent } from 'react'
import Modal from './Modal'

type Props = {
  remove?: boolean
  hasArchive: boolean
  busy: boolean
  protect: (password: string) => Promise<void>
  close: () => void
  done: () => void
}

export default function EncryptionDialog({ remove = false, hasArchive, busy, protect, close, done }: Props) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function changeProtection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (saving || busy) return
    const fields = new FormData(event.currentTarget)
    const password = !remove ? String(fields.get('password') ?? '') : ''
    if (!remove && (password.length < 12 || !password.trim())) {
      setError('Use at least 12 characters, including something besides spaces.')
      return
    }
    if (!remove && password !== fields.get('confirmation')) {
      setError('The passphrases do not match.')
      return
    }
    setError('')
    setSaving(true)
    try {
      await protect(password)
      done()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change local protection. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const back = () => {
    if (!saving) close()
  }
  return (
    <Modal title={remove ? 'Remove encryption?' : 'Encrypt this device’s log'} onClose={back}>
      <form className="stack" onSubmit={changeProtection}>
        {remove ? (
          <p>
            This browser will store your log as readable YAML. Anyone with access to this browser profile can
            open it without a passphrase. This also forgets any saved OpenRouter key and disconnects this tab.
            Existing exported files stay unchanged.
          </p>
        ) : (
          <>
            <p>
              Use a unique passphrase to protect the saved log on this device. You’ll need it after locking
              Glog or reloading the page. This disconnects any linked journal and forgets its shortcut.
            </p>
            <label className="field">
              New passphrase
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={1024}
                placeholder="At least 12 characters"
              />
            </label>
            <label className="field">
              Confirm passphrase
              <input
                name="confirmation"
                type="password"
                autoComplete="new-password"
                required
                maxLength={1024}
              />
            </label>
            <p style={{ color: 'var(--amber)' }}>
              Glog cannot recover a lost passphrase. Keep it somewhere safe. Choose encrypted backups
              separately when exporting.
            </p>
          </>
        )}
        {hasArchive && (
          <p style={{ color: 'var(--amber)' }}>
            Changing protection removes the undo copy of your cleared workouts. Restore them first if you need
            them.
          </p>
        )}
        {error && (
          <p role="alert" style={{ color: 'var(--red)' }}>
            {error}
          </p>
        )}
        <div className="gl-buttons">
          <button className="btn" type="button" onClick={back} disabled={saving}>
            Cancel
          </button>
          <button className={'btn ' + (remove ? 'danger' : 'primary')} disabled={busy || saving}>
            {saving ? 'Saving…' : remove ? 'Remove encryption' : 'Encrypt log'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
