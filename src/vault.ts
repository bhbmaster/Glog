import { isSealed, isSealedEnvelope } from './protect'

// Only yaml enters recovery copies. Revision metadata and the separately
// encrypted device credential stay on the current browser record.
type Snapshot = { yaml: string; rev: number; deviceKey?: string }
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

function sealedDeviceKey(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 4096 && isSealedEnvelope(value)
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
  const snapshot: Snapshot = { yaml: record.yaml, rev: record.rev }
  // An invalid optional credential must never lock someone out of their log.
  if (isSealed(record.yaml) && sealedDeviceKey(record.deviceKey)) snapshot.deviceKey = record.deviceKey
  return snapshot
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

function commit(
  expected: number,
  change: (old: Snapshot, store: IDBObjectStore) => Omit<Snapshot, 'rev'>,
): Promise<number> {
  return access('current', 'readwrite', (value, store) => {
    const old = current(value)
    if (old.rev !== expected) {
      throw new Error(
        'Local data changed in another tab. Export your unsaved YAML, reload, then merge the export.',
      )
    }
    const rev = old.rev + 1
    if (!Number.isSafeInteger(rev)) throw new Error('Revision limit reached. Export your YAML backup.')
    store.put({ ...change(old, store), rev }, 'current')
    return rev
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
  return commit(expected, (old, store) => {
    // The caller sets dropPrevious for key changes. Also detect transitions
    // between plain and sealed YAML so a plain copy never survives locking.
    if (!old.rev || dropPrevious || isSealed(old.yaml) !== isSealed(yaml)) {
      if (history) throw Error('Save the log before changing workout history.')
      store.delete('previous')
      store.delete('historyArchive')
      return { yaml }
    }
    store.put(old.yaml, 'previous')
    if (history === 'restore') store.delete('historyArchive')
    else if (history) store.put({ yaml: old.yaml, stamp: history.clear }, 'historyArchive')
    return old.deviceKey ? { yaml, deviceKey: old.deviceKey } : { yaml }
  })
}

// A model change can accompany Remember or Forget. A key-only update leaves
// both recovery slots intact but still invalidates stale writes in other tabs.
export async function writeDeviceKey(
  deviceKey: string | null,
  expected: number,
  yaml?: string,
): Promise<number> {
  if (deviceKey !== null && !sealedDeviceKey(deviceKey)) throw Error('Invalid encrypted device key.')
  if (yaml !== undefined && !isSealedEnvelope(yaml)) throw Error('The local log must be encrypted.')
  return commit(expected, (old, store) => {
    if (!isSealedEnvelope(old.yaml)) throw Error('Encrypt the local log first.')
    if (yaml !== undefined) store.put(old.yaml, 'previous')
    const log = yaml ?? old.yaml
    return deviceKey === null ? { yaml: log } : { yaml: log, deviceKey }
  })
}

export async function persist(): Promise<void> {
  try {
    await globalThis.navigator?.storage?.persist?.()
  } catch {
    // Persistence is optional. An explicit backup is still required.
  }
}
