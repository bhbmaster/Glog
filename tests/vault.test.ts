import { strict as assert } from 'node:assert'
import { beforeEach, test } from 'node:test'
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { seal } from '../src/protect'
import { historyArchive, persist, previous, read, write, writeDeviceKey } from '../src/vault'

const first = 'glog: 1\nworkouts: []\n'
const second = 'glog: 1\nentries: []\n'
const third = 'glog: 1\nroutines: []\n'

beforeEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: new IDBFactory() })
})

test('the local YAML round trips exactly and recovery keeps only the last committed copy', async () => {
  assert.deepEqual(await read(), { yaml: '', rev: 0 })
  assert.equal(await previous(), '')
  assert.equal(await write(first, 0), 1)
  assert.equal(await previous(), '')
  assert.equal(await write(second, 1), 2)
  assert.equal(await previous(), first)
  assert.equal(await write(third, 2), 3)
  assert.deepEqual(await read(), { yaml: third, rev: 3 })
  assert.equal(await previous(), second)
})

test('only one concurrent save with the same revision can win', async () => {
  await write(first, 0)
  const outcomes = await Promise.allSettled([write(second, 1), write(third, 1)])
  assert.equal(outcomes.filter((result) => result.status === 'fulfilled').length, 1)
  const rejected = outcomes.find((result) => result.status === 'rejected')
  assert.match(rejected?.reason.message, /another tab/)
  assert.deepEqual(await read(), { yaml: outcomes[0].status === 'fulfilled' ? second : third, rev: 2 })
  assert.equal(await previous(), first)
})

test('a quota failure while saving current data rolls back the recovery copy too', async () => {
  await write(first, 0)
  await write(second, 1)
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (value, key) {
    if (key === 'current') throw new DOMException('Out of space', 'QuotaExceededError')
    return put.call(this, value, key)
  }
  try {
    await assert.rejects(write(third, 2), { name: 'QuotaExceededError' })
  } finally {
    IDBObjectStore.prototype.put = put
  }
  assert.deepEqual(await read(), { yaml: second, rev: 2 })
  assert.equal(await previous(), first)
})

test('changing encryption modes or passphrase clears the recovery copy', async () => {
  const locked = 'glog_backup: 1\ndata: "fictional"\n'
  await write(first, 0)
  await write(second, 1)
  await write(locked, 2)
  assert.equal(await previous(), '')
  await write(locked, 3)
  assert.equal(await previous(), locked)
  await write(locked, 4, true)
  assert.equal(await previous(), '')
  await write(third, 5)
  assert.equal(await previous(), '')
})

test('cannot save an empty file and missing browser storage never appears as a new log', async () => {
  await assert.rejects(write(' ', 0), /empty document/)
  Object.defineProperty(globalThis, 'indexedDB', { value: undefined })
  await assert.rejects(read(), /unavailable/)
  await assert.rejects(write(first, 0), /unavailable/)
  await persist()
})

test('history undo persists independently through edits and is dropped on restore or a key change', async () => {
  await write(first, 0)
  await write(second, 1, false, { clear: 'time' })
  await write(third, 2)
  assert.equal((await historyArchive())?.yaml, first)
  await assert.rejects(write(second, 2, false, { clear: 'time' }), /another tab/)
  assert.equal((await historyArchive())?.yaml, first)
  await write(first, 3, false, 'restore')
  assert.equal(await historyArchive(), undefined)
  await write(second, 4, false, { clear: 'time' })
  assert.equal((await historyArchive())?.yaml, first)
  const sealed = 'glog_backup: 1\ndata: "ciphertext"\n'
  await write(sealed, 5, true)
  assert.equal(await historyArchive(), undefined)
  await write(sealed, 6, false, { clear: 'time' })
  assert.equal((await historyArchive())?.yaml, sealed)
  await write(sealed, 7, true)
  assert.equal(await historyArchive(), undefined)
})

const password = 'fictional local passphrase'
const sealedRecords = Promise.all([
  seal(first, password),
  seal(second, password),
  seal('fictional device credential', password),
])

test('remembering and forgetting a device key never puts it in log YAML or recovery copies', async () => {
  const [original, edited, deviceKey] = await sealedRecords
  await write(original, 0)
  assert.equal(await writeDeviceKey(deviceKey, 1), 2)
  assert.deepEqual(await read(), { yaml: original, rev: 2, deviceKey })
  assert.equal(await previous(), '')
  await write(edited, 2, false, { clear: 'today' })
  assert.deepEqual(await read(), { yaml: edited, rev: 3, deviceKey })
  assert.equal(await previous(), original)
  assert.deepEqual(await historyArchive(), { yaml: original, stamp: 'today' })
  assert.equal(await writeDeviceKey(null, 3), 4)
  assert.deepEqual(await read(), { yaml: edited, rev: 4 })
  assert.equal(await previous(), original)
  assert.deepEqual(await historyArchive(), { yaml: original, stamp: 'today' })
  await write(original, 4, false, 'restore')
  assert.deepEqual(await read(), { yaml: original, rev: 5 })
})

test('changing the local passphrase or removing encryption discards the remembered key', async () => {
  const [original, edited, deviceKey] = await sealedRecords
  await write(original, 0)
  await writeDeviceKey(deviceKey, 1)
  await write(edited, 2)
  assert.equal((await read()).deviceKey, deviceKey)
  await write(original, 3, true)
  assert.deepEqual(await read(), { yaml: original, rev: 4 })
  await writeDeviceKey(deviceKey, 4)
  await write(first, 5)
  assert.deepEqual(await read(), { yaml: first, rev: 6 })
  await write(edited, 6)
  assert.deepEqual(await read(), { yaml: edited, rev: 7 })
})

test('a device credential requires an encrypted log and a small, sealed envelope', async () => {
  const [original, , deviceKey] = await sealedRecords
  await assert.rejects(writeDeviceKey(deviceKey, 0), /Encrypt the local log/)
  await write(first, 0)
  await assert.rejects(writeDeviceKey(deviceKey, 1, original), /Encrypt the local log/)
  await write(original, 1)
  for (const invalid of [
    '',
    'glog_backup: 1\nplaintext',
    'raw secret',
    await seal('x'.repeat(4096), password),
  ]) {
    await assert.rejects(writeDeviceKey(invalid, 2), /Invalid encrypted device key/)
  }
  for (const invalid of [first, '', 'glog_backup: 1\nplaintext']) {
    await assert.rejects(writeDeviceKey(deviceKey, 2, invalid), /must be encrypted/)
  }
  assert.deepEqual(await read(), { yaml: original, rev: 2 })
})

test('a malformed optional device credential does not block the saved log', async () => {
  const [original, edited] = await sealedRecords
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (value, key) {
    if (key === 'current') value.deviceKey = 'glog_backup: 1\ncorrupt'
    return put.call(this, value, key)
  }
  try {
    await write(original, 0)
  } finally {
    IDBObjectStore.prototype.put = put
  }
  assert.deepEqual(await read(), { yaml: original, rev: 1 })
  await write(edited, 1)
  assert.deepEqual(await read(), { yaml: edited, rev: 2 })
})

test('model and credential edits share one transaction, including on quota errors', async () => {
  const [original, edited, deviceKey] = await sealedRecords
  await write(original, 0)
  assert.equal(await writeDeviceKey(deviceKey, 1, edited), 2)
  assert.deepEqual(await read(), { yaml: edited, rev: 2, deviceKey })
  assert.equal(await previous(), original)
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (value, key) {
    if (key === 'current') throw new DOMException('Out of space', 'QuotaExceededError')
    return put.call(this, value, key)
  }
  try {
    await assert.rejects(writeDeviceKey(null, 2, original), { name: 'QuotaExceededError' })
  } finally {
    IDBObjectStore.prototype.put = put
  }
  assert.deepEqual(await read(), { yaml: edited, rev: 2, deviceKey })
  assert.equal(await previous(), original)
})

test('device key and log writes cannot overwrite a concurrent edit or resurrect a forgotten key', async () => {
  const [original, edited, deviceKey] = await sealedRecords
  await write(original, 0)
  await writeDeviceKey(deviceKey, 1)
  const results = await Promise.allSettled([write(edited, 2), writeDeviceKey(null, 2)])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.match(results.find((r) => r.status === 'rejected')?.reason.message, /another tab/)
  if (results[0].status === 'fulfilled') {
    assert.deepEqual(await read(), { yaml: edited, rev: 3, deviceKey })
    await writeDeviceKey(null, 3)
  } else assert.deepEqual(await read(), { yaml: original, rev: 3 })
  await assert.rejects(writeDeviceKey(deviceKey, 2), /another tab/)
  assert.equal((await read()).deviceKey, undefined)
})
