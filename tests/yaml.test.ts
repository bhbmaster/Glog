import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse as parseYAML } from 'yaml'
import { blank, type Log } from '../src/model'
import { MAX_BYTES, merge, parse, stringify } from '../src/yaml'

// Mirrors the minimal format an AI converting another gym's export can supply.
const workout = `glog: 1
workouts:
  - date: 2024-02-29
    name: Upper A
    exercises:
      - name: Bench press
        unit: lb
        sets:
          - {weight: 185, reps: 8}
          - {weight: 185, reps: 8}
`

test('minimal imports have stable IDs, including two identical sets', () => {
  const first = parse(workout)
  const session = first.workouts[0]
  assert.ok(session.id)
  const sets = session.exercises[0].sets
  assert.equal(sets.length, 2)
  assert.ok(sets[0].id && sets[1].id)
  assert.notEqual(sets[0].id, sets[1].id)
  const again = parse(workout.replaceAll('weight: 185, reps: 8', 'reps: 8, weight: 185'))
  assert.deepEqual(again, first)
  const result = merge(first, again)
  assert.equal(result.duplicates, 1)
  assert.equal(result.added, 0)
  assert.equal(result.conflicts, 0)
  assert.deepEqual(result.log, first)
})

test('local clock times for a workout, set and meal are anchored to the record date', () => {
  const log = parse(
    workout
      .replace('name: Upper A', 'name: Upper A\n    start: "06:15"')
      .replace('reps: 8', 'reps: 8, time: "06:23"') +
      'entries:\n  - {date: 2024-02-29, kind: meal, name: Breakfast, time: "07:05"}\n',
  )
  const w = log.workouts[0]
  const expected = (hour: number, minute: number) => new Date(2024, 1, 29, hour, minute).toISOString()
  assert.equal(w.start, expected(6, 15))
  assert.equal(w.exercises[0].sets[0].time, expected(6, 23))
  assert.equal(log.entries[0].time, expected(7, 5))
})

test('full backups are readable YAML interoperable with a generic parser and preserve all sections', () => {
  const log: Log = {
    glog: 1,
    workouts: [
      {
        id: 'w1',
        name: 'Upper: A',
        date: '2024-02-29',
        start: '2024-02-29T08:45:00.000Z',
        exercises: [
          {
            name: 'Dumbbell row',
            unit: 'kg',
            load: 'each',
            sets: [
              {
                id: 's1',
                weight: 22.5,
                reps: 10,
                time: '2024-02-29T08:51:00.000Z',
                watts: 142,
                seconds: 35,
              },
            ],
          },
        ],
      },
    ],
    entries: [
      {
        id: 'e1',
        date: '2024-02-29',
        name: 'Oats #1',
        kind: 'meal',
        calories: 320,
        protein: 17,
        estimated: true,
      },
      { id: 'e2', date: '2024-02-29', name: 'true', kind: 'note', note: 'Two lines\n# Keep this text' },
    ],
    routines: [
      { id: 'r1', name: 'null', exercises: [{ name: 'Squat', unit: 'lb', target: 3, reps: 8, sets: [] }] },
    ],
    settings: { ...blank().settings, unit: 'kg', hidePrivate: false, goal: 'Strength' },
    deleted: { earlier: '2024-02-28T03:30:00.000Z' },
  }
  const text = stringify(log)
  assert.match(text, /^workouts:\s*\n/m)
  assert.deepEqual(parseYAML(text), log)
  assert.deepEqual(parse(text), log)
})

test('reused objects and absent optional fields still export as importable plain YAML', () => {
  const log = parse(workout)
  const exercises = [{ name: 'Squat', unit: 'kg' as const, sets: [] }]
  log.workouts[0].exercises.push(exercises[0])
  log.workouts[0].note = undefined
  log.routines = [{ id: 'r1', name: 'Saved routine', exercises }]
  const restored = parse(stringify(log))
  assert.deepEqual(restored.routines, log.routines)
  assert.equal(restored.workouts[0].note, undefined)
})

test('bad imports fail before any records are applied, with the failing field identified', () => {
  for (const [bad, field] of [
    [workout.replace('glog: 1', 'glog: 2'), /glog|version/i],
    [workout.replace('2024-02-29', '2023-02-29'), /date/i],
    [workout.replace('unit: lb', 'unit: stones'), /unit/i],
    [workout.replace('weight: 185', 'weight: .inf'), /workouts\[0\]\.exercises\[0\]\.sets\[0\]\.weight/],
    [workout.replace('weight: 185', 'weight: .nan'), /weight/i],
    [workout.replace('reps: 8', 'reps: 4.5'), /reps/i],
    [workout.replace('reps: 8', 'reps: 8, time: "25:10"'), /time/i],
    [workout.replace('reps: 8', 'reps: 8, tempoo: slow'), /tempoo/i],
  ] as const) {
    assert.throws(() => parse(bad), field)
  }
})

test('reject oversized input based on encoded byte length, even inside a comment', () => {
  const tooLarge = workout + '# ' + 'Ω'.repeat(Math.ceil(MAX_BYTES / 2))
  assert.ok(tooLarge.length < MAX_BYTES)
  assert.throws(() => parse(tooLarge))
})

test('reject two workouts with the same explicit ID in a single document', () => {
  const first = workout.replace('name: Upper A', 'id: duplicate\n    name: Upper A')
  const second = first.slice(first.indexOf('  - date:')).replace('2024-02-29', '2024-03-01')
  assert.throws(() => parse(first + second))
})

test('reject duplicate keys, multiple documents, aliases, tags and unsafe mapping keys', () => {
  for (const bad of [
    workout + 'glog: 1\n',
    workout + '---\n' + workout,
    workout.replace('name: Upper A', 'name: &name Upper A').replace('name: Bench press', 'name: *name'),
    workout.replace('name: Upper A', 'name: !unsupported Upper A'),
    workout + 'deleted:\n  __proto__: "2024-02-29T00:00:00.000Z"\n',
    workout + 'deleted:\n  constructor: "2024-02-29T00:00:00.000Z"\n',
    workout + 'settings:\n  __proto__: {unsafeValue: yes}\n',
  ]) {
    assert.throws(() => parse(bad))
  }
  assert.equal(Object.hasOwn(Object.prototype, 'unsafeValue'), false)
})

test('merge keeps local settings, preserves independent records and resolves edits by ID', () => {
  const local = parse(workout)
  const incoming = structuredClone(local)
  incoming.settings.unit = 'kg'
  incoming.workouts[0].name = 'Edited'
  incoming.entries.push({ id: 'new', kind: 'note', name: 'Travel', date: '2024-02-29' })
  const before = structuredClone({ local, incoming })
  for (const prefer of ['local', 'incoming'] as const) {
    const result = merge(local, incoming, prefer)
    assert.equal(result.conflicts, 1)
    assert.equal(result.added, 1)
    assert.equal(result.log.entries[0].id, 'new')
    assert.equal(result.log.settings.unit, 'lb')
    assert.equal(result.log.workouts.length, 1)
    assert.equal(result.log.workouts[0].name, prefer === 'local' ? 'Upper A' : 'Edited')
    assert.deepEqual(parse(stringify(result.log)), result.log)
  }
  assert.deepEqual({ local, incoming }, before)
})

test('a confirmed deletion survives repeat imports of the old workout', () => {
  const local = parse(workout)
  const id = local.workouts[0].id
  const deleted = blank()
  deleted.deleted[id] = '2024-03-01T08:00:00.000Z'
  const accepted = merge(local, deleted, 'incoming')
  assert.equal(accepted.removed, 1)
  assert.equal(accepted.log.workouts.length, 0)
  assert.equal(accepted.log.deleted[id], deleted.deleted[id])
  assert.equal(merge(accepted.log, local, 'local').log.workouts.length, 0)
})

test('merging different active sessions keeps one active session and both histories', () => {
  const local = parse(workout)
  const incoming = parse(workout.replace('2024-02-29', '2024-03-01'))
  local.workouts[0].active = true
  local.workouts[0].start = '2024-02-29T09:00:00.000Z'
  incoming.workouts[0].active = true
  incoming.workouts[0].start = '2024-03-01T09:00:00.000Z'
  for (const preference of ['local', 'incoming'] as const) {
    const preferred = preference === 'local' ? local : incoming
    const { log } = merge(local, incoming, preference)
    assert.equal(log.workouts.length, 2)
    assert.deepEqual(
      log.workouts.filter((w) => w.active).map((w) => w.id),
      [preferred.workouts[0].id],
    )
    assert.equal(parse(stringify(log)).workouts.length, 2)
  }
})

test('replace mode accepts only complete backups, never minimal or partial records', () => {
  const modes: boolean[] = []
  const flag = (full: boolean) => modes.push(full)
  const log = parse(workout, flag)
  const yaml = stringify(log)
  parse(yaml, flag)
  parse(yaml.replace('  barKg: 20\n', ''), flag)
  parse(yaml.replace('deleted: {}\n', ''), flag)
  assert.throws(() => parse(yaml.replace('glog: 1', 'glog: 9'), flag))
  assert.deepEqual(modes, [false, true, false, false])
})

test('batches preserve identical daily events and reject ambiguous IDs across categories', () => {
  const entry = '  - {date: 2024-02-29, kind: meal, name: Shake, calories: 100}\n'
  const log = parse('glog: 1\nentries:\n' + entry + entry)
  assert.notEqual(log.entries[0].id, log.entries[1].id)
  const again = merge(log, parse(stringify(log)))
  assert.equal(again.duplicates, 2)
  assert.equal(again.log.entries.length, 2)
  const duplicate = workout.replaceAll('{weight: 185', '{id: s1, weight: 185')
  assert.throws(() => parse(duplicate), /Duplicate set ID/)
  assert.throws(
    () =>
      parse(
        workout.replace('name: Upper A', 'id: w1\n    name: Upper A') +
          'entries:\n' +
          entry.replace('kind: meal', 'id: w1, kind: meal'),
      ),
    /Duplicate ID/,
  )
})

test('malformed values and very deep YAML do not enter storage', () => {
  assert.throws(() => parse('glog: 1\nentries: ' + '['.repeat(5000) + ']'.repeat(5000)), /nested/)
  assert.throws(() => parse('glog: 1\nentries: [' + ','.repeat(60000) + ']'), /maximum/i)
  const log = parse(workout)
  log.workouts[0].exercises[0].sets[0].weight = Infinity
  assert.throws(() => stringify(log), /weight/)
  assert.throws(
    () => parse(workout.replace('name: Upper A', 'name: Upper A\n    start: "23:30"\n    end: "00:20"')),
    /overnight/,
  )
  const overnight = parse(
    workout.replace(
      'name: Upper A',
      'name: Upper A\n    start: "2024-02-29T23:30:00+01:00"\n    end: "2024-03-01T00:20:00+01:00"',
    ),
  )
  assert.equal(overnight.workouts[0].end, '2024-03-01T00:20:00+01:00')
})
