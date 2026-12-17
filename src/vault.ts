import { isSealed } from './protect'

// The payload is the same YAML as an export (or its sealed YAML envelope).
// The revision is local concurrency metadata and never travels with a backup.
type Snapshot = { yaml: string; rev: number }
const database = 'Glog.private.v1'
const storeName = 'documents'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('Browser storage is unavailable. Enable site data and reopen Glog.'))
      return
    }
    const request = indexedDB.open(database, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Close other Glog tabs, then reopen this page to use local storage.'))
    }
    request.onerror = () => reject(request.error ?? new Error('Could not open local storage.'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
}

// Keep the read, revision check and both writes in one transaction. In
// particular, don't await serialization or encryption between get and put.
async function access<T>(
  key: 'current' | 'previous' | 'historyArchive',
  mode: 'readonly' | 'readwrite',
  apply: (value: unknown, store: IDBObjectStore) => T,
): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode, { durability: 'strict' })
      const store = tx.objectStore(storeName)
      let result: T
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Local storage transaction failed.'))
      const request = store.get(key)
      request.onsuccess = () => {
        try {
          result = apply(request.result, store)
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
    })
  } finally {
    db.close()
  }
}

function current(value: unknown): Snapshot {
  if (value === undefined) return { yaml: '', rev: 0 }
  const record = value as Partial<Snapshot> | null
  if (
    typeof record?.yaml !== 'string' ||
    !record.yaml ||
    typeof record.rev !== 'number' ||
    !Number.isSafeInteger(record.rev) ||
    record.rev < 1
  ) {
    throw new Error('Damaged local record. Try the previous copy or a YAML backup.')
  }
  return { yaml: record.yaml, rev: record.rev }
}

export async function read(): Promise<Snapshot> {
  return access('current', 'readonly', current)
}

export async function previous(): Promise<string> {
  return access('previous', 'readonly', (value) => {
    if (value === undefined) return ''
    if (typeof value !== 'string') throw new Error('Damaged recovery copy. Use a YAML backup.')
    return value
  })
}

type Archive = { yaml: string; stamp: string }
export async function historyArchive(): Promise<Archive | undefined> {
  return access('historyArchive', 'readonly', (value) => {
    const stored = value as Partial<Archive> | undefined
    return typeof stored?.yaml === 'string' && typeof stored.stamp === 'string'
      ? { yaml: stored.yaml, stamp: stored.stamp }
      : undefined
  })
}

// A clear and its undo snapshot always commit together, including for encrypted logs.
export async function write(
  yaml: string,
  expected: number,
  dropPrevious = false,
  history?: { clear: string } | 'restore',
): Promise<number> {
  if (!yaml.trim()) throw new Error('Cannot save an empty document.')
  return access('current', 'readwrite', (value, store) => {
    const old = current(value)
    if (old.rev !== expected) {
      throw new Error(
        'Local data changed in another tab. Export your unsaved YAML, reload, then merge the export.',
      )
    }
    const rev = old.rev + 1
    if (!Number.isSafeInteger(rev)) throw new Error('Revision limit reached. Export your YAML backup.')
    // The caller sets dropPrevious for key changes. Also detect transitions
    // between plain and sealed YAML so a plain copy never survives locking.
    if (!old.rev || dropPrevious || isSealed(old.yaml) !== isSealed(yaml)) {
      if (history) throw Error('Save the log before changing workout history.')
      store.delete('previous')
      store.delete('historyArchive')
    } else {
      store.put(old.yaml, 'previous')
      if (history === 'restore') store.delete('historyArchive')
      else if (history) store.put({ yaml: old.yaml, stamp: history.clear }, 'historyArchive')
    }
    store.put({ yaml, rev }, 'current')
    return rev
  })
}

export async function persist(): Promise<void> {
  try {
    await globalThis.navigator?.storage?.persist?.()
  } catch {
    // Persistence is optional. An explicit backup is still required.
  }
}
