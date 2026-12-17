import { strict as assert } from 'node:assert'
import { beforeEach, test } from 'node:test'
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { persist, previous, read, write } from '../src/vault'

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
  const { historyArchive } = await import('../src/vault')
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
