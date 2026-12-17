import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { MAX_SEALED_BYTES } from '../src/protect'
import {
  canRememberJournal,
  forgetJournal,
  getRememberedJournal,
  isSameFile,
  rememberJournal,
  reopenJournal,
} from '../src/rememberedJournal'
import { read, write } from '../src/vault'

function disk() {
  return {
    file: new File(['first'], 'journal.yaml'),
    events: [] as string[],
    permission: 'granted' as PermissionState,
    error: '',
  }
}

// Model the browser's structured clone of a handle. Rehydrating the reference
// yields another object pointing at the same file, without reading its contents.
class Handle {
  readonly kind = 'file'
  #disk: ReturnType<typeof disk>
  constructor(entry = disk()) {
    this.#disk = entry
  }
  get name() {
    return this.#disk.file.name
  }
  clone() {
    return new Handle(this.#disk)
  }
  async requestPermission({ mode }: { mode: string }) {
    this.#disk.events.push(mode)
    return this.#disk.permission
  }
  async getFile() {
    this.#disk.events.push('getFile')
    if (this.#disk.error) throw new DOMException('Read failed', this.#disk.error)
    return this.#disk.file
  }
  async isSameEntry(other: FileSystemHandle): Promise<boolean> {
    return other instanceof Handle && other.#disk === this.#disk
  }
  async createWritable(): Promise<FileSystemWritableFileStream> {
    assert.fail('Reconnecting must never open a writer')
  }
}

function browser(t: TestContext) {
  const win = { isSecureContext: true, showOpenFilePicker() {}, showSaveFilePicker() {} }
  function install(name: string, value: unknown) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original)
      else Reflect.deleteProperty(globalThis, name)
    })
  }
  install('window', win)
  install('FileSystemFileHandle', Handle)
  install('indexedDB', new IDBFactory())
  const clone = structuredClone
  t.mock.method(globalThis, 'structuredClone', (value: unknown) =>
    value instanceof Handle ? value.clone() : clone(value),
  )
  return win
}

test('remembering persists only a handle and startup neither prompts nor opens a file', async (t) => {
  browser(t)
  assert.ok(canRememberJournal())
  const entry = disk()
  const handle = new Handle(entry)
  const put = t.mock.method(IDBObjectStore.prototype, 'put')
  assert.equal(await getRememberedJournal(), undefined)
  assert.equal(put.mock.callCount(), 0)
  await rememberJournal(handle)
  assert.equal(put.mock.callCount(), 1)
  assert.equal(put.mock.calls[0].arguments[0], handle)
  const remembered = await getRememberedJournal()
  assert.ok(remembered)
  assert.notEqual(remembered, handle)
  assert.equal(remembered.name, handle.name)
  assert.equal(await isSameFile(remembered, handle), true)
  assert.equal(await isSameFile(remembered, new Handle()), false)
  assert.deepEqual(entry.events, [])
  const link = { handle, name: handle.name, raw: 'snapshot', password: 'test only' }
  await assert.rejects(rememberJournal(link as unknown as FileSystemFileHandle), /remember/)
  assert.equal(put.mock.callCount(), 1)
})

test('the reconnect click asks for read access first and returns the latest exact bytes', async (t) => {
  browser(t)
  const entry = disk()
  await rememberJournal(new Handle(entry))
  const remembered = (await getRememberedJournal())!
  const raw = '\uFEFFglog_backup: 1\r\n# café\r\n'
  entry.file = new File([raw], remembered.name)
  const opening = reopenJournal(remembered)
  assert.deepEqual(entry.events, ['read'])
  assert.deepEqual(await opening, { handle: remembered, name: remembered.name, raw })
  assert.deepEqual(entry.events, ['read', 'getFile'])
  entry.file = new File([], remembered.name)
  Object.defineProperty(entry.file, 'size', { value: MAX_SEALED_BYTES + 1 })
  await assert.rejects(reopenJournal(remembered), /12 MiB/)
})

test('permission and missing-file failures can be retried without losing the reference', async (t) => {
  browser(t)
  const entry = disk()
  await rememberJournal(new Handle(entry))
  entry.permission = 'denied'
  const remembered = (await getRememberedJournal())!
  await assert.rejects(reopenJournal(remembered), /read access/)
  assert.deepEqual(entry.events, ['read'])
  entry.permission = 'granted'
  entry.error = 'NotFoundError'
  await assert.rejects(reopenJournal(remembered), /moved or deleted/)
  entry.error = 'NotAllowedError'
  await assert.rejects(reopenJournal(remembered), /access was blocked/)
  entry.error = ''
  assert.equal((await reopenJournal((await getRememberedJournal())!)).raw, 'first')
})

test('an unsuccessful replacement keeps the old handle, and forgetting leaves the log intact', async (t) => {
  browser(t)
  const log = 'glog: 1\nworkouts: []\n'
  await write(log, 0)
  const old = new Handle()
  const next = new Handle()
  await rememberJournal(old)
  const put = t.mock.method(IDBObjectStore.prototype, 'put', () => {
    throw new DOMException('Cannot clone', 'DataCloneError')
  })
  await assert.rejects(rememberJournal(next), /Couldn’t remember/)
  put.mock.restore()
  assert.ok(await isSameFile((await getRememberedJournal())!, old))
  await rememberJournal(next)
  assert.ok(await isSameFile((await getRememberedJournal())!, next))
  await forgetJournal()
  await forgetJournal()
  assert.equal(await getRememberedJournal(), undefined)
  assert.deepEqual(await read(), { yaml: log, rev: 1 })
})

test('forgetting waits for transaction commit even if the delete request succeeds', async (t) => {
  browser(t)
  const handle = new Handle()
  await rememberJournal(handle)
  const remove = IDBObjectStore.prototype.delete
  t.mock.method(IDBObjectStore.prototype, 'delete', function (this: IDBObjectStore, key: IDBValidKey) {
    const request = remove.call(this, key)
    request.onsuccess = () => this.transaction.abort()
    return request
  })
  await assert.rejects(forgetJournal(), /Couldn’t forget/)
  assert.ok(await isSameFile(handle, (await getRememberedJournal())!))
})

test('disconnect checks file identity even when a different tab remembered the same filename', async (t) => {
  browser(t)
  const old = new Handle()
  const current = new Handle()
  await rememberJournal(old)
  await rememberJournal(current)
  await forgetJournal(old)
  assert.ok(await isSameFile(current, (await getRememberedJournal())!))
  await forgetJournal(current)
  assert.equal(await getRememberedJournal(), undefined)
})

test('read and comparison failures stay distinguishable from an empty shortcut and allow retry', async (t) => {
  browser(t)
  const handle = new Handle()
  await rememberJournal(handle)
  const read = t.mock.method(IDBObjectStore.prototype, 'get', () => {
    throw new DOMException('Storage unavailable', 'InvalidStateError')
  })
  await assert.rejects(getRememberedJournal(), /check your saved shortcut/)
  await assert.rejects(forgetJournal(handle), /may still remember/)
  read.mock.restore()
  const stored = (await getRememberedJournal())!
  const compare = t.mock.method(Handle.prototype, 'isSameEntry', async () => {
    throw new DOMException('Inaccessible', 'NotAllowedError')
  })
  await assert.rejects(isSameFile(stored, handle), /verify/)
  await assert.rejects(forgetJournal(handle), /may still remember/)
  compare.mock.restore()
  assert.ok(await isSameFile(handle, (await getRememberedJournal())!))
  await forgetJournal()
  assert.equal(await getRememberedJournal(), undefined)
})

test('unsupported or blocked browser storage does not disrupt startup or falsely report success', async (t) => {
  assert.equal(canRememberJournal(), false)
  assert.equal(await getRememberedJournal(), undefined)
  const win = browser(t)
  win.isSecureContext = false
  assert.equal(canRememberJournal(), false)
  await assert.rejects(rememberJournal(new Handle()), /browser/)
  win.isSecureContext = true
  Object.defineProperty(globalThis, 'indexedDB', {
    get() {
      throw new DOMException('Storage blocked', 'SecurityError')
    },
  })
  assert.equal(canRememberJournal(), false)
  assert.equal(await getRememberedJournal(), undefined)
  await assert.rejects(rememberJournal(new Handle()), /browser/)
  await assert.rejects(forgetJournal(), /Couldn’t forget/)
})
