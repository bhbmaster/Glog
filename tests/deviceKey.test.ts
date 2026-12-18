import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openDeviceKey, resumeDeviceKey, sealDeviceKey } from '../src/deviceKey'
import { models } from '../src/aiRequest'
import { isSealedEnvelope, seal, unseal } from '../src/protect'
import { blank } from '../src/model'
import { stringifyBackup, parseBackup } from '../src/yaml'

const password = 'sample log passphrase'
const key = ['sk', 'or', 'fictional-key-for-tests'].join('-')
const model = {
  id: 'vendor/photo:free',
  name: 'My photo model',
  vision: true,
  maxOutput: 4096,
  inputPrice: 1,
}
const sample = { key, model }

test('a device key resumes the selected photo model on unlock, offline and untested', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('unexpected request')
  })
  const value = await sealDeviceKey(sample, password)
  assert.ok(isSealedEnvelope(value))
  assert.ok(!value.includes(key) && !value.includes(model.id) && !value.includes(password))
  const opened = await openDeviceKey(value, password)
  assert.deepEqual(resumeDeviceKey(opened, model.id), {
    key,
    model: { id: model.id, name: model.id, vision: true, maxOutput: 4096 },
    tested: false,
  })
  assert.equal(resumeDeviceKey(opened, models[0].id), undefined)
  assert.equal(resumeDeviceKey(opened, undefined), undefined)
  assert.equal(resumeDeviceKey(null, model.id), undefined)
  assert.equal(network.mock.callCount(), 0)
  const plain = await unseal(value, password)
  assert.ok(!plain.includes('inputPrice'))
  assert.throws(() => parseBackup(plain))
})

test('damaged, wrong-password and unrelated envelopes cannot establish a connection', async () => {
  const value = await sealDeviceKey(sample, password)
  assert.equal(await openDeviceKey(value, 'not the right passphrase'), null)
  assert.equal(await openDeviceKey(value.slice(0, -5), password), null)
  assert.equal(await openDeviceKey(await seal(stringifyBackup(blank(), key), password), password), null)
  assert.equal(
    await openDeviceKey(await seal(JSON.stringify({ key, id: model.id }), password), password),
    null,
  )
  await assert.rejects(sealDeviceKey({ ...sample, key: 'invalid' }, password))
  await assert.rejects(sealDeviceKey({ key, model: { ...model, id: 'ab/auto:online' } }, password))
  await assert.rejects(sealDeviceKey(sample, ''))
})

test('default model is restored without carrying a test result or other app state', async () => {
  const data = { key, model: models[0], tested: true, catalog: [model] }
  const encrypted = await sealDeviceKey(data, password)
  const restored = resumeDeviceKey(await openDeviceKey(encrypted, password))
  assert.deepEqual(restored, { key, model: models[0], tested: false })
})
