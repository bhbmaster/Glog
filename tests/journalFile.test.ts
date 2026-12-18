import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { canLink, createJournal, pickJournal, saveJournal } from '../src/journalFile'
import { blank } from '../src/model'
import { isSealed, MAX_SEALED_BYTES, unseal } from '../src/protect'
import { readTransfer } from '../src/transfer'
import { stringify, stringifyBackup } from '../src/yaml'

const initial = stringify(blank())
const changed = initial.replace('rest: 120', 'rest: 150')
const password = 'synthetic journal test'

// Model the browser's temporary writer. Only close replaces the actual bytes.
function disk(raw = '') {
  return {
    raw,
    name: 'journal.yaml',
    permission: 'granted' as PermissionState,
    events: [] as string[],
    failure: '',
    async requestPermission({ mode }: { mode: string }) {
      this.events.push(mode)
      return this.permission
    },
    async getFile() {
      this.events.push('read')
      if (this.failure === 'read') throw new DOMException('File unavailable', 'NotFoundError')
      return new File([this.raw], this.name)
    },
    async createWritable({ mode }: { mode: string }) {
      this.events.push('create:' + mode)
      let staged = ''
      return {
        write: async (value: string) => {
          this.events.push('write')
          if (this.failure === 'write') throw Error('Write failed')
          if (this.failure === 'late edit') this.raw += '# Newer edits'
          staged = value
        },
        close: async () => {
          this.events.push('close')
          if (this.failure === 'close') throw Error('Close failed')
          if (this.failure === 'abort') throw new DOMException('Storage abort', 'AbortError')
          if (this.failure !== 'sync') this.raw = staged
        },
        abort: async () => {
          this.events.push('abort')
        },
      }
    },
  }
}

function fakeBrowser(t: TestContext, handle = disk()) {
  const browser = {
    isSecureContext: true,
    async showOpenFilePicker(opts: { multiple: boolean }) {
      assert.equal(opts.multiple, false)
      return [handle]
    },
    async showSaveFilePicker(opts: { suggestedName: string }) {
      assert.match(opts.suggestedName, /^Glog-.*\.yaml$/)
      return handle
    },
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser })
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'window', before)
    else Reflect.deleteProperty(globalThis, 'window')
  })
  return browser
}

test('journal linking requires both pickers in a secure browser and preserves cancellation', async (t) => {
  assert.equal(canLink(), false)
  const browser = fakeBrowser(t)
  assert.equal(canLink(), true)
  browser.showOpenFilePicker = async () => []
  browser.showSaveFilePicker = async () => {
    throw new DOMException('Dismissed', 'AbortError')
  }
  await assert.rejects(pickJournal(), { name: 'AbortError' })
  await assert.rejects(createJournal(initial), { name: 'AbortError' })
  browser.isSecureContext = false
  assert.equal(canLink(), false)
  browser.isSecureContext = true
  Reflect.deleteProperty(browser, 'showSaveFilePicker')
  assert.equal(canLink(), false)
  await assert.rejects(pickJournal(), /Export YAML/)
})

test('opening a journal is read-only and preserves all text including a BOM and line endings', async (t) => {
  const raw = '\uFEFF' + initial.replaceAll('\n', '\r\n') + '# café\r\n'
  const handle = disk(raw)
  fakeBrowser(t, handle)
  const linked = await pickJournal()
  assert.equal(linked.handle, handle)
  assert.equal(linked.name, handle.name)
  assert.equal(linked.raw, raw)
  assert.deepEqual(handle.events, ['read'])
  handle.raw = raw.slice(1)
  await assert.rejects(saveJournal(linked, changed), /changed.*merge/)
  assert.ok(!handle.events.includes('write'))
})

test('journal opening applies the normal transfer size limit before reading the content', async (t) => {
  const handle = disk()
  const oversized = new File([], handle.name)
  Object.defineProperty(oversized, 'size', { value: MAX_SEALED_BYTES + 1 })
  oversized.text = async () => assert.fail('must not read')
  handle.getFile = async () => oversized
  fakeBrowser(t, handle)
  await assert.rejects(pickJournal(), /12 MiB/)
})

test('creation requires an empty file and save refuses incomplete YAML, permission failures and stale snapshots', async (t) => {
  const handle = disk(initial)
  fakeBrowser(t, handle)
  await assert.rejects(createJournal(changed), /new filename/)
  assert.equal(handle.raw, initial)
  const link = await pickJournal()
  await assert.rejects(saveJournal(link, 'glog: 1\nworkouts: []\n'), /full Glog backup/)
  handle.permission = 'denied'
  await assert.rejects(saveJournal(link, changed), /write access/)
  handle.permission = 'granted'
  handle.raw = initial.replace('rest: 120', 'rest: 100')
  await assert.rejects(saveJournal(link, changed), /changed.*merge/)
  assert.ok(!handle.events.includes('write'))
  handle.failure = 'read'
  await assert.rejects(saveJournal(link, changed), { name: 'NotFoundError' })
  assert.ok(!handle.events.includes('write'))
})

test('an explicit save prompts first, commits one complete file and returns a fresh snapshot', async (t) => {
  const handle = disk()
  fakeBrowser(t, handle)
  const file = await createJournal(initial)
  assert.equal(file.raw, initial)
  assert.equal(handle.raw, initial)
  handle.events.length = 0
  const pending = saveJournal(file, changed)
  assert.deepEqual(handle.events, ['readwrite'])
  await assert.rejects(saveJournal(file, changed), /already saving/)
  const saved = await pending
  assert.equal(saved.raw, changed)
  assert.equal(handle.raw, changed)
  assert.equal(file.raw, initial)
  assert.deepEqual(handle.events, ['readwrite', 'read', 'create:exclusive', 'write', 'read', 'close', 'read'])
  await assert.rejects(saveJournal(file, initial), /changed.*merge/)
  assert.equal((await saveJournal(saved, initial)).raw, initial)
})

test('edits during a staged write abort the replacement, and the final bytes are checked after closing', async (t) => {
  const handle = disk(initial)
  fakeBrowser(t, handle)
  const file = await pickJournal()
  handle.failure = 'late edit'
  await assert.rejects(saveJournal(file, changed), /changed.*merge/)
  assert.equal(handle.raw, initial + '# Newer edits')
  assert.equal(handle.events.at(-1), 'abort')
  assert.ok(!handle.events.includes('close'))
  const opened = await pickJournal()
  handle.failure = 'sync'
  await assert.rejects(saveJournal(opened, changed), /changed.*merge/)
  assert.equal(handle.raw, opened.raw)
})

test('write and close failures abort safely and allow another save', async (t) => {
  const handle = disk(initial)
  fakeBrowser(t, handle)
  const file = await pickJournal()
  for (const step of ['write', 'close', 'abort']) {
    handle.failure = step
    await assert.rejects(saveJournal(file, changed), step === 'abort' ? /stopped this save/ : /failed/)
    assert.equal(handle.raw, initial)
    assert.equal(handle.events.at(-1), 'abort')
  }
  handle.failure = ''
  await saveJournal(file, changed)
  assert.equal(handle.raw, changed)
})

test('a sealed journal cannot be overwritten with plaintext or a stale key', async (t) => {
  const handle = disk()
  fakeBrowser(t, handle)
  const created = await createJournal(initial, password)
  assert.equal(created.raw, handle.raw)
  assert.ok(isSealed(handle.raw))
  assert.equal(await unseal(handle.raw, password), initial)
  const opened = await pickJournal()
  await assert.rejects(saveJournal(opened, changed), /Unlock/)
  await assert.rejects(saveJournal({ ...opened, password: password + 'wrong' }, changed), /passphrase/)
  assert.equal(handle.raw, created.raw)
  const saved = await saveJournal({ ...opened, password }, changed)
  assert.ok(isSealed(handle.raw))
  assert.equal(saved.raw, handle.raw)
  assert.equal(await unseal(handle.raw, password), changed)
  assert.ok(!handle.raw.includes(password))
})

test('a linked journal preserves its own API key across reopening and saving, including encrypted files', async (t) => {
  const key = 'sk-or-fake-test-only'
  const withKey = stringifyBackup(blank(), key)
  const handle = disk()
  fakeBrowser(t, handle)
  for (const passphrase of [undefined, password]) {
    handle.raw = ''
    const created = await createJournal(withKey, passphrase)
    assert.equal(created.hasApiKey, true)
    assert.ok(!Object.hasOwn(created, 'apiKey'))
    const opened = { ...(await pickJournal()), password: passphrase, hasApiKey: false }
    await assert.rejects(saveJournal(opened, stringifyBackup(blank(), key + '2')), /new journal/)
    assert.equal(handle.raw, created.raw)
    const saved = await saveJournal(opened, changed)
    assert.equal(saved.hasApiKey, true)
    assert.ok(!Object.hasOwn(saved, 'apiKey'))
    assert.equal(isSealed(handle.raw), !!passphrase)
    if (passphrase) assert.ok(!handle.raw.includes(key))
    const file = readTransfer(passphrase ? await unseal(handle.raw, passphrase) : handle.raw)
    assert.equal(file.apiKey, key)
    assert.equal(file.incoming.settings.rest, 150)
  }
})

test('existing key-free journals cannot silently acquire a credential', async (t) => {
  const handle = disk(initial)
  fakeBrowser(t, handle)
  const opened = { ...(await pickJournal()), hasApiKey: true }
  await assert.rejects(saveJournal(opened, stringifyBackup(blank(), 'sk-or-fake-test-only')), /new journal/)
  assert.equal(handle.raw, initial)
  assert.ok(!handle.events.includes('write'))
  const saved = await saveJournal(opened, changed)
  assert.equal(saved.hasApiKey, false)
  assert.equal(handle.raw, changed)
})
