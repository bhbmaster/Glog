import { isSealed, seal, unseal } from './protect'
import { cleanText, transferFile } from './transfer'
import { parseBackup, stringifyBackup } from './yaml'

// Only the file handle can be remembered. The disk snapshot and any
// passphrase stay in memory for the current connection.
export type LinkedFile = {
  name: string
  handle: FileSystemFileHandle
  raw: string
  password?: string
  hasApiKey?: boolean
}

const options = {
  id: 'glog-journal',
  excludeAcceptAllOption: true,
  types: [{ description: 'Glog journal', accept: { 'application/yaml': ['.yaml', '.yml'] } }],
}
type Pickers = {
  showOpenFilePicker(opts: typeof options & { multiple: false }): Promise<FileSystemFileHandle[]>
  showSaveFilePicker(opts: typeof options & { suggestedName: string }): Promise<FileSystemFileHandle>
}
type WritableHandle = FileSystemFileHandle & {
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>
}

export function canLink(): boolean {
  if (typeof window === 'undefined' || window.isSecureContext === false) return false
  const w = window as Window & Partial<Pickers>
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function'
}

function pickers() {
  if (!canLink()) throw Error('Use Export YAML in this browser to save your journal.')
  return window as typeof window & Pickers
}

export async function exactText(file: File) {
  const raw = await transferFile(file)
  // File.text() strips a leading UTF-8 BOM and replaces invalid byte sequences.
  // Preserve the original text for change detection, even on Windows exports.
  if (raw.includes('\uFFFD') || new Blob([raw]).size !== file.size)
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
  return raw
}

export async function pickJournal(): Promise<LinkedFile> {
  const [handle] = await pickers().showOpenFilePicker({ ...options, multiple: false })
  if (!handle) throw new DOMException('Cancelled', 'AbortError')
  return { name: handle.name, handle, raw: await exactText(await handle.getFile()) }
}

export async function createJournal(plain: string, password?: string): Promise<LinkedFile> {
  // Some native save dialogs can clear an existing file before returning a
  // handle. Suggest a fresh name and tell the user to decline Replace in the UI.
  const suggestedName =
    'Glog-' + new Date().toISOString().replace(/[:.]/g, '-') + (password == null ? '.yaml' : '.locked.yaml')
  const handle = await pickers().showSaveFilePicker({ ...options, suggestedName })
  if (!handle) throw new DOMException('Cancelled', 'AbortError')
  if ((await handle.getFile()).size !== 0)
    throw Error('Choose a new filename or open the existing journal to merge it.')
  return writeJournal({ name: handle.name, handle, raw: '', password }, plain, true)
}

const pending = new WeakSet<FileSystemFileHandle>()

async function unchanged(file: LinkedFile) {
  const disk = await file.handle.getFile()
  if (disk.size !== new Blob([file.raw]).size || (await exactText(disk)) !== file.raw)
    throw Error('The journal file changed. Open it again and merge the changes before saving.')
}

export async function saveJournal(file: LinkedFile, plain: string): Promise<LinkedFile> {
  return writeJournal(file, plain, false)
}

async function writeJournal(file: LinkedFile, plain: string, creating: boolean): Promise<LinkedFile> {
  const handle: WritableHandle = file.handle
  if (pending.has(handle)) throw Error('This journal is already saving.')
  pending.add(handle)
  try {
    // Request write access on the click, before any slow work or encryption.
    if (handle.requestPermission && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted')
      throw Error('Allow write access to this journal or export a new YAML backup.')
    const next = parseBackup(plain)
    if (!next.full) throw Error('Save a full Glog backup to the journal file.')
    let apiKey = next.apiKey
    if (!creating) {
      // Keep the file's credential choice independent of this browser's key.
      let previous = cleanText(file.raw)
      if (isSealed(previous)) {
        if (!file.password) throw Error('Unlock the encrypted journal before saving changes.')
        previous = cleanText(await unseal(previous, file.password))
      }
      const original = parseBackup(previous)
      if (!original.full) throw Error('Only full Glog backups can be updated in place.')
      if (next.apiKey && next.apiKey !== original.apiKey)
        throw Error('Create a new journal to add or replace an API key.')
      apiKey = original.apiKey
      if (apiKey) plain = stringifyBackup(next.incoming, apiKey)
    }
    const raw = file.password == null ? plain : await seal(plain, file.password)
    await unchanged(file)
    // Writable streams stage the replacement until close. Ask for an exclusive
    // writer where supported and check again in case cloud sync edited the file.
    const writeOptions = { keepExistingData: false, mode: 'exclusive' } as const
    const stream = await handle.createWritable(writeOptions)
    try {
      await stream.write(raw)
      await unchanged(file)
      await stream.close()
    } catch (error) {
      try {
        await stream.abort()
      } catch {
        // A failed write or close may already have aborted the stream.
      }
      throw error
    }
    const saved = { ...file, raw, hasApiKey: !!apiKey }
    await unchanged(saved)
    return saved
  } catch (error) {
    // File picker cancellations propagate as AbortError. A storage abort
    // after the picker closes requires a visible save failure instead.
    if (error instanceof DOMException && error.name === 'AbortError')
      throw Error('The browser stopped this save. Reopen the file and check it before trying again.')
    throw error
  } finally {
    pending.delete(handle)
  }
}
