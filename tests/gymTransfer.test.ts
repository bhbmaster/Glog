import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { blank } from '../src/model'
import { parse, stringify } from '../src/yaml'
import { importSettings, readTransfer, reviewOverlaps } from '../src/transfer'
import { mergeWithOverlaps } from '../src/overlap'

test('full backups preserve gym gear and allow explicit preferences when merging', () => {
  const local = blank()
  const remote = blank()
  remote.settings.gyms = [{ id: 'loft', name: 'Upstairs', gear: ['Dumbbells', 'Incline bench'] }]
  remote.settings.gymId = 'loft'
  const file = readTransfer(stringify(remote))
  assert.equal(file.full, true)
  assert.deepEqual(file.incoming, remote)
  const { log } = mergeWithOverlaps(local, file.incoming, [], new Map())
  assert.deepEqual(log.settings, local.settings)
  importSettings(log, file.incoming)
  assert.deepEqual(log.settings, remote.settings)
  remote.settings.pinnedRoutine = 'gone'
  importSettings(log, remote)
  assert.equal(log.settings.pinnedRoutine, undefined)
})

test('invalid gyms fail validation and missing gym reference falls back to bodyweight', () => {
  const log = blank()
  log.settings.gymId = 'missing'
  assert.equal(parse(stringify(log)).settings.equipment, 'Bodyweight')
  log.settings.gyms = [{ id: 'a', name: 'My gym', gear: [] }]
  const valid = stringify(log)
  assert.throws(() => parse(valid.replace('id: "a"', '')), /ID|mapping|indent/i)
  log.settings.gyms.push({ id: 'a', name: 'B', gear: [] })
  assert.throws(() => stringify(log), /unique ID/)
  log.settings.gyms[1] = { id: 'b', name: 'MY   gym', gear: [] }
  assert.throws(() => stringify(log), /unique name/)
  log.settings.gyms[1] = { id: 'b', name: 'B', gear: ['Nonexistent machine'] }
  assert.throws(() => stringify(log), /gear/)
})

test('two distinct same-day workouts survive a full file round trip', () => {
  const local = blank()
  local.workouts.push({ id: 'first', name: 'Gym', date: '2026-12-17', exercises: [] })
  const remote = structuredClone(local)
  remote.workouts.push({ ...local.workouts[0], id: 'second' })
  const file = readTransfer(stringify(remote))
  const result = mergeWithOverlaps(local, file.incoming, reviewOverlaps(local, file), new Map())
  assert.equal(result.added, 1)
  assert.deepEqual(result.log.workouts, remote.workouts)
})
