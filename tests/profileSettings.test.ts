import assert from 'node:assert/strict'
import { test } from 'node:test'
import { models } from '../src/aiRequest'
import { blank } from '../src/model'
import { importSettings, partialYaml, readTransfer, settingsEqual } from '../src/transfer'
import { merge, parse, stringify } from '../src/yaml'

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

test('old backups and empty preferences remain valid, names are single-line and models are allowlisted', () => {
  const settings = (fields: string) => parse('glog: 1\nentries: []\nsettings: {' + fields + '}').settings
  assert.deepEqual(settings(''), blank().settings)
  assert.deepEqual(settings('displayName: "   ", aiModel: null'), blank().settings)
  assert.equal(settings('displayName: "' + 'A'.repeat(60) + '"').displayName?.length, 60)
  assert.throws(() => settings('displayName: "' + 'A'.repeat(61) + '"'), /displayName/)
  assert.throws(() => settings('displayName: "Two\\nlines"'), /displayName/)
  assert.throws(() => settings('aiModel: unknown'), /aiModel/)
  assert.deepEqual(settings('aiModel: "retired/model-v1", unit: kg'), { ...blank().settings, unit: 'kg' })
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
