import { canLink, exactText, type LinkedFile } from './journalFile'

const database = 'Glog.journal.v1'
const storeName = 'handles'
const key = 'journal'
const reconnect = 'Choose the file again with Open journal.'

type ReadHandle = FileSystemFileHandle & {
  requestPermission(options: { mode: 'read' }): Promise<PermissionState>
}

export function canRememberJournal(): boolean {
  try {
    return (
      canLink() &&
      !!globalThis.indexedDB &&
      typeof FileSystemFileHandle === 'function' &&
      typeof (FileSystemFileHandle.prototype as ReadHandle).requestPermission === 'function'
    )
  } catch {
    // A browser may expose IndexedDB but block even access to its getter.
    return false
  }
}

function valid(value: unknown): value is ReadHandle {
  return (
    typeof FileSystemFileHandle === 'function' &&
    value instanceof FileSystemFileHandle &&
    value.kind === 'file' &&
    typeof value.name === 'string' &&
    typeof value.getFile === 'function' &&
    typeof (value as ReadHandle).requestPermission === 'function'
  )
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(Error('Storage blocked.'))
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (blocked) db.close()
      else resolve(db)
    }
  })
}

// One independent key holds only the native handle. It is outside the log,
// its recovery snapshots and every export. Wait for commit before reporting success.
async function access(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest) {
  const db = await open()
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(storeName, mode)
      tx.onabort = () => reject(tx.error)
      const request = run(tx.objectStore(storeName))
      tx.oncomplete = () => resolve(request.result)
    })
  } finally {
    db.close()
  }
}

export async function getRememberedJournal(): Promise<FileSystemFileHandle | undefined> {
  if (!canRememberJournal()) return
  try {
    const value = await access('readonly', (store) => store.get(key))
    if (value === undefined) return
    if (valid(value)) return value
  } catch {
    throw Error('Couldn’t check your saved shortcut. Your browser may still remember the file.')
  }
  throw Error('The saved shortcut is unreadable. Forget the shortcut and open the journal again.')
}

// Comparing native handles is asynchronous. Keep another tab from replacing
// the shortcut between the comparison and removal.
function changeShortcut(action: () => Promise<void>) {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(database, action) : action()
}

export async function rememberJournal(handle: FileSystemFileHandle): Promise<void> {
  if (!canRememberJournal() || !valid(handle))
    throw Error('This browser can’t remember this file. ' + reconnect)
  try {
    await changeShortcut(async () => {
      await access('readwrite', (store) => store.put(handle, key))
    })
  } catch {
    throw Error('Couldn’t remember the journal. Check browser storage or use Open journal next time.')
  }
}

export async function forgetJournal(expected?: FileSystemFileHandle): Promise<void> {
  try {
    await changeShortcut(async () => {
      if (expected) {
        if (!canRememberJournal()) throw Error('Storage unavailable.')
        const saved = await getRememberedJournal()
        if (!saved || !(await isSameFile(saved, expected))) return
      }
      await access('readwrite', (store) => store.delete(key))
    })
  } catch {
    throw Error('Couldn’t forget the journal. Your browser may still remember it. Try Forget again.')
  }
}

export async function isSameFile(a: FileSystemFileHandle, b: FileSystemFileHandle): Promise<boolean> {
  if (a === b) return true
  try {
    return await a.isSameEntry(b)
  } catch {
    throw Error('Couldn’t verify the saved shortcut. Your browser may still remember the file.')
  }
}

// Call directly from the reconnect button. A saved reference alone does not
// grant read access, establish a fresh disk snapshot or authorize a write.
export async function reopenJournal(handle: FileSystemFileHandle): Promise<LinkedFile> {
  if (!valid(handle)) throw Error(reconnect)
  try {
    if ((await handle.requestPermission({ mode: 'read' })) !== 'granted')
      throw Error('Allow read access to reopen this journal or choose a different file.')
    const raw = await exactText(await handle.getFile())
    return { name: handle.name, handle, raw }
  } catch (error) {
    if (error instanceof DOMException) {
      if (error.name === 'NotFoundError') throw Error('The journal was moved or deleted. ' + reconnect)
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError')
        throw Error('Read access was blocked. ' + reconnect)
      throw Error('Couldn’t read the journal. Check that it’s available on this device and try again.')
    }
    throw error
  }
}
