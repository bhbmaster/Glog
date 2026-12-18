import assert from 'node:assert/strict'
import { test } from 'node:test'
import { models } from '../src/aiRequest'
import { blank } from '../src/model'
import { importSettings, partialYaml, readTransfer, settingsEqual } from '../src/transfer'
import { merge, parse, parseBackup, stringify, stringifyBackup } from '../src/yaml'

test('the display name and AI model travel in full backups only and never create a reading', () => {
  const phone = blank()
  phone.settings.displayName = '  Zoë 🌱  '
  phone.settings.aiModel = models[1].id
  phone.settings.hidePrivate = true
  const { incoming, full } = readTransfer(stringify(phone))
  assert.equal(full, true)
  assert.equal(incoming.settings.displayName, 'Zoë 🌱')
  assert.equal(incoming.settings.aiModel, models[1].id)
  assert.deepEqual(incoming.entries, [])
  for (const scope of ['workouts', 'reports', 'routines'] as const) {
    const text = partialYaml(phone, scope)
    assert.doesNotMatch(text, /settings|aiModel|displayName|Zoë/)
    assert.ok(!text.includes(phone.settings.aiModel))
  }
})

test('a default merge keeps local preferences and applying file settings changes them together', () => {
  const laptop = blank()
  laptop.settings.displayName = 'Local'
  laptop.settings.aiModel = models[0].id
  const phone = blank()
  phone.settings.displayName = 'Remote'
  phone.settings.aiModel = models[1].id
  phone.settings.hidePrivate = true
  const { incoming } = readTransfer(stringify(phone))
  const merged = merge(laptop, incoming).log
  assert.deepEqual(merged.settings, laptop.settings)
  importSettings(merged, incoming)
  assert.deepEqual(merged.settings, phone.settings)
  assert.deepEqual(parse(stringify(merged)), phone)
})

test('the same preferences in a different order never prompt for a settings change', () => {
  const log = blank()
  log.settings.gyms = [{ gear: ['Rack'], name: 'Home', id: 'home' }]
  log.settings.aiModel = models[1].id
  log.settings.displayName = 'Taylor'
  const copy = parse(stringify(log))
  assert.ok(settingsEqual(log.settings, copy.settings))
  assert.ok(!settingsEqual(log.settings, { ...copy.settings, displayName: 'Sam' }))
  assert.ok(!settingsEqual(log.settings, { ...copy.settings, aiModel: models[0].id }))
  copy.settings.gyms![0].gear.push('Barbell')
  assert.ok(!settingsEqual(log.settings, copy.settings))
  importSettings(log, copy)
  copy.settings.gyms![0].gear.pop()
  assert.deepEqual(log.settings.gyms[0].gear, ['Rack', 'Barbell'])
})

test('old backups and empty preferences remain valid, names are single-line and model IDs are validated', () => {
  const settings = (fields: string) => parse('glog: 1\nentries: []\nsettings: {' + fields + '}').settings
  assert.deepEqual(settings(''), blank().settings)
  assert.deepEqual(settings('displayName: "   ", aiModel: null'), blank().settings)
  assert.equal(settings('displayName: "' + 'A'.repeat(60) + '"').displayName?.length, 60)
  assert.throws(() => settings('displayName: "' + 'A'.repeat(61) + '"'), /displayName/)
  assert.throws(() => settings('displayName: "Two\\nlines"'), /displayName/)
  assert.throws(() => settings('aiModel: unknown'), /aiModel/)
  assert.deepEqual(settings('aiModel: "retired/model-v1", unit: kg'), {
    ...blank().settings,
    unit: 'kg',
    aiModel: 'retired/model-v1',
  })
  assert.equal(settings('aiModel: "vendor/image-v2:free"').aiModel, 'vendor/image-v2:free')
  for (const id of ['vendor/model:online', 'vendor/../model', 'vendor/model?extra=true', 'openrouter/auto']) {
    assert.throws(() => settings('aiModel: "' + id + '"'), /aiModel/)
  }
  for (const model of models) assert.equal(settings('aiModel: "' + model.id + '"').aiModel, model.id)
})

test('credential fields and keys pasted as profile values are rejected without echoing them', () => {
  const example = 'sk-or-fake-test-only'
  for (const field of ['apiKey', 'openRouterKey', 'key', 'displayName', 'aiModel']) {
    const log = blank()
    Object.assign(log.settings, { [field]: example })
    const safe = (e: unknown) =>
      e instanceof Error && e.message.includes(field) && !e.message.includes(example)
    assert.throws(() => stringify(log), safe)
    assert.throws(() => readTransfer(JSON.stringify(log)), safe)
    assert.throws(() => importSettings(blank(), log), safe)
  }
})

test('full backups show the effective model without changing local preferences or causing a false edit', () => {
  const log = blank()
  log.settings.hidePrivate = true
  const text = stringifyBackup(log)
  assert.ok(text.includes('aiModel: "' + models[0].id + '"'))
  assert.doesNotMatch(text, /openRouterApiKey/)
  assert.equal(log.settings.aiModel, undefined)
  const review = readTransfer(text)
  assert.equal(review.apiKey, undefined)
  assert.ok(settingsEqual(log.settings, review.incoming.settings))
  assert.equal(stringifyBackup(review.incoming), text)
  assert.equal(stringify(log).includes('aiModel:'), false)
  log.settings.aiModel = 'vendor/photo-2:free'
  assert.equal(readTransfer(stringifyBackup(log)).incoming.settings.aiModel, log.settings.aiModel)
})

test('only full transfers can carry a key, always separate from the local log and file preferences', () => {
  const key = 'sk-or-fake-test-only'
  const log = blank()
  log.settings.aiModel = models[1].id
  const text = stringifyBackup(log, key)
  assert.ok(text.includes('openRouterApiKey: "' + key + '"'))
  assert.deepEqual(readTransfer(text), { name: 'Pasted YAML', full: true, incoming: log, apiKey: key })
  parseBackup(text, (doc) => assert.ok(!JSON.stringify(doc).includes(key)))
  const { incoming } = readTransfer(text)
  const merged = merge(blank(), incoming).log
  importSettings(merged, incoming)
  for (const candidate of [log, incoming, merged]) {
    assert.ok(!stringify(candidate).includes(key))
    assert.ok(!stringifyBackup(candidate).includes(key))
  }
  assert.throws(() => parse(text), /openRouterApiKey/)
  Object.assign(log.settings, { openRouterApiKey: key })
  assert.throws(() => stringify(log), /openRouterApiKey/)
  assert.throws(() => stringifyBackup(log), /openRouterApiKey/)
  assert.throws(() => importSettings(blank(), log), /openRouterApiKey/)
})

test('invalid, duplicate, partial and malformed transfers fail without exposing credentials', () => {
  const key = 'sk-or-fake-test-only'
  const text = stringifyBackup(blank(), key)
  const safe = (e: unknown) => e instanceof Error && !e.message.includes(key)
  for (const value of ['', 'sk-or-short', key + ' ', key + '\n', key + '!', key + 'A'.repeat(256)]) {
    assert.throws(() => stringifyBackup(blank(), value), safe)
    assert.throws(() => readTransfer(text.replace(JSON.stringify(key), JSON.stringify(value))), safe)
  }
  for (const invalid of [
    text.replace(JSON.stringify(key), 'null'),
    text.replace(JSON.stringify(key), '123'),
    text.replace(JSON.stringify(key), JSON.stringify([key])),
    text.replace(JSON.stringify(key), '"' + key),
    text.replace('openRouterApiKey:', key + ':'),
    text.replace('openRouterApiKey:', 'openRouterApiKey: ' + key + '\n  openRouterApiKey:'),
    text.replace('workouts: []\n', ''),
    'glog: 1\nentries: []\nsettings: {openRouterApiKey: "' + key + '"}',
  ])
    assert.throws(() => readTransfer(invalid), safe)
})
