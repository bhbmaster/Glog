import assert from 'node:assert/strict'
import test from 'node:test'
import { activities } from '../src/activities'
import { sample } from '../src/demo'
import { mixedDemo } from '../src/mixedDemo'
import { day } from '../src/model'
import { shift } from '../src/stats'
import { parse, stringify } from '../src/yaml'

const today = '2026-12-16'
test('mixed demo is deterministic, portable and leaves all measured workouts intact', () => {
  const log = mixedDemo(today)
  const text = stringify(log)
  assert.ok(stringify(parse(text)) === text)
  assert.ok(stringify(mixedDemo(today)) === text)
  const ids = [...log.entries, ...log.workouts].map((item) => item.id)
  assert.equal(new Set(ids).size, ids.length)
  const lifting = log.workouts.filter((s) => !s.activity)
  const original = sample(today)
  assert.deepEqual(log.entries, original.entries)
  assert.equal(lifting.length, original.workouts.length)
  const counted = lifting.flatMap((w) => w.exercises).filter((m) => m.unmeasured != null)
  assert.ok(counted.length > 0)
  for (const m of counted) {
    assert.equal(m.sets.length, 0)
    assert.ok(m.unmeasured! >= 2 && m.unmeasured! <= 4)
    delete m.unmeasured
  }
  assert.deepEqual(lifting, original.workouts)
  assert.deepEqual(
    lifting.at(-2)!.exercises.map((m) => m.name),
    ['Dumbbell curl', 'Bench press'],
  )
  assert.equal(lifting.at(-3)!.exercises.length, 0)
})

test('sports and cardio sit on free days, with a vacation gap and sparse basketball reports', () => {
  for (const end of [today, '2024-03-01']) {
    const { workouts } = mixedDemo(end)
    const extra = workouts.filter((s) => s.activity)
    assert.ok(extra.length >= 45 && extra.length <= 65)
    assert.equal(new Set(workouts.map((s) => s.date)).size, workouts.length)
    assert.equal(workouts[0].date, shift(end, -364))
    assert.equal(workouts.at(-1)?.date, shift(end, -1))
    for (const w of extra) {
      assert.ok(w.date < shift(end, -190) || w.date >= shift(end, -183))
      assert.ok(activities.some((a) => a.name === w.name && a.category === w.activity!.category))
      assert.deepEqual(w.exercises, [])
      if (w.seconds != null) {
        assert.ok(w.seconds > 0)
        assert.equal(Date.parse(w.end!) - Date.parse(w.start!), w.seconds * 1000)
        assert.equal(day(new Date(w.start!)), w.date)
      }
    }
    const sparse = extra.filter((s) => !s.seconds)
    assert.deepEqual(
      sparse.map((s) => s.activity?.mode),
      ['practice', 'game'],
    )
    for (const w of sparse) {
      assert.equal(w.name, 'Basketball')
      assert.equal(w.start, undefined)
      assert.equal(w.end, undefined)
      assert.deepEqual(Object.keys(w.activity!), ['category', 'mode'])
    }
    assert.ok(extra.some((w) => w.date >= shift(end, -4) && w.activity?.mode === 'practice'))
    for (const name of ['Running', 'Cycling', 'Walking']) {
      const rows = extra.filter((s) => s.name === name)
      assert.ok(rows.length > 3)
      assert.ok(
        rows.every((s) => s.activity?.distanceUnit === 'mi' && s.activity.distance! > 0 && s.seconds),
      )
    }
    assert.ok(extra.some((s) => s.name === 'Stair machine' && s.activity?.floors && s.activity.level))
    assert.ok(extra.some((s) => s.name === 'Running' && s.activity?.calories && s.activity.avgHeartRate))
  }
})
