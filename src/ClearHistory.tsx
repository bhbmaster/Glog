import { useRef, useState } from 'react'
import { History, Trash2 } from 'lucide-react'
import type { Log } from './model'
import { historyCount } from './historyReset'
import Modal from './Modal'
import './clearhistory.css'

type Props = {
  log: Log
  busy: boolean
  hasArchive: boolean
  onClear: () => Promise<void>
  onRestore: () => Promise<void>
}
type Action = 'clear' | 'restore'

function count(n: number, label: string) {
  return n.toLocaleString() + ' ' + label + (n === 1 ? '' : 's')
}

export default function ClearHistory({ log, busy, hasArchive, onClear, onRestore }: Props) {
  const [action, setAction] = useState<Action>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const working = useRef(false)
  const total = historyCount(log)
  const workouts = log.workouts.filter((w) => !w.active).length
  const summary =
    count(workouts, 'completed workout') + ' · ' + count(total - workouts, 'Daily activity record')
  const clearing = action === 'clear'

  function close() {
    if (working.current) return
    setAction(undefined)
    setError('')
  }

  async function confirm() {
    if (working.current || busy || !action || (clearing ? !total : !hasArchive)) return
    working.current = true
    setSaving(true)
    setError('')
    try {
      if (clearing) await onClear()
      else await onRestore()
      setAction(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update workout history. Try again.')
    } finally {
      working.current = false
      setSaving(false)
    }
  }

  return (
    <section className="gl-history-settings stack">
      <h3>Workout history</h3>
      <p className="muted">{summary}</p>
      {hasArchive && (
        <>
          <button
            type="button"
            className="btn"
            onClick={() => setAction('restore')}
            disabled={saving || busy}
          >
            <History size={17} /> Restore history
          </button>
          <p className="muted">
            This device keeps one undo copy. Clearing again or changing local encryption removes that copy.
          </p>
        </>
      )}
      {(!hasArchive || total > 0) && (
        <button
          type="button"
          className="btn ghost gl-history-clear"
          disabled={saving || busy || !total}
          onClick={() => setAction('clear')}
        >
          <Trash2 size={16} /> Clear workout history
        </button>
      )}
      {action && (
        <Modal title={clearing ? 'Clear workout history?' : 'Restore workout history?'} onClose={close}>
          <div className="gl-history-confirm stack">
            {clearing ? (
              <>
                <strong>{summary}</strong>
                <p>
                  This clears completed workouts, visits, and activities from your history and charts. Your
                  current workout, routines, settings, health entries, rest days, plans and imported year
                  reports stay in place.
                </p>
                <p className={hasArchive ? 'gl-history-warning' : 'muted'}>
                  {hasArchive && 'This replaces your previous undo copy. '}
                  Restore this history in Settings on this device until you clear again or change local
                  encryption. For a permanent copy, export a full backup in Data first.
                </p>
              </>
            ) : (
              <p>
                Add back missing workouts and Daily activities from the last clear. Your current records and
                edits take priority. Restoring uses up the undo copy.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="gl-buttons">
              <button type="button" className="btn" disabled={saving} onClick={close}>
                Cancel
              </button>
              <button
                type="button"
                className={'btn ' + (clearing ? 'danger' : 'primary')}
                disabled={saving || busy || (clearing ? !total : !hasArchive)}
                onClick={confirm}
              >
                {saving ? 'Saving…' : clearing ? 'Clear ' + count(total, 'record') : 'Confirm restore'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}
