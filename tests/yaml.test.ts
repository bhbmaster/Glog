import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse as parseYAML, stringify as exportYAML } from 'yaml'
import { blank, type Log } from '../src/model'
import { conversionPrompt, publicWorkouts } from '../src/sample'
import { sessionSummary } from '../src/stats'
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
  assert.equal(session.id, 'workouts-1xprukw-3kwnqv-1')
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

test('blank optional fields import like omissions and keep existing generated IDs', () => {
  const sparse = workout
    .replace('name: Upper A', 'name: Upper A\n    id: ""\n    note:\n    end: null\n    seconds: ~')
    .replace('unit: lb', 'unit: lb\n        load: null\n        weight: null')
    .replace('reps: 8', 'reps: 8, time: null, id: null, watts: null, effort: null')
  assert.deepEqual(parse(sparse), parse(workout))
  const quoted = parse(sparse.replace('watts: null', 'watts: ""').replace('load: null', 'load: " "'))
  assert.equal(quoted.workouts[0].exercises[0].sets[0].watts, undefined)
  assert.equal(quoted.workouts[0].exercises[0].load, undefined)
  assert.deepEqual(quoted, parse(workout))
  const body = 'glog: 1\nentries: [{date: 2026-03-15, kind: body, name: Height, amount: 180, unit: cm}]'
  assert.deepEqual(parse(body.replace('name:', 'id: "   ", time: null, note: ~, name:')), parse(body))
  const skipped = parse(body + '\nsettings: {skipSquats: true, hidePrivate: null}')
  assert.equal(skipped.settings.skipSquats, true)
  assert.deepEqual(parse(stringify(skipped)), skipped)
})

test('bodyweight imports accept reps alone only with an explicit bodyweight load', () => {
  const simple = `glog: 1
workouts:
  - date: 2026-03-15
    exercises:
      - name: Wide-grip pull-up
        load: bodyweight
        sets: [{reps: 8}, {reps: 7, weight: null}]
`
  const lb = parse(simple)
  const m = lb.workouts[0].exercises[0]
  assert.equal(lb.workouts[0].name, 'Workout')
  assert.equal(m.unit, 'lb')
  assert.deepEqual(
    m.sets.map((s) => [s.weight, s.reps]),
    [
      [0, 8],
      [0, 7],
    ],
  )
  const kg = parse(simple + 'settings: {unit: kg}\n')
  assert.equal(kg.workouts[0].exercises[0].unit, 'kg')
  assert.deepEqual(parse(stringify(kg)), kg)
  assert.deepEqual(
    parse(simple.replace('load:', 'unit: lb\n        load:').replace('reps: 8', 'reps: 8, weight: 0')),
    lb,
  )
  assert.throws(() => parse(simple.replace('load: bodyweight', 'unit: kg')), /weight/)
  assert.throws(() => parse(simple.replace('bodyweight', 'assisted')), /unit/)
  assert.throws(() => parse(simple.replace('load: bodyweight', 'unit: lb\n        load: added')), /weight/)
  assert.throws(() => parse(simple.replace('reps: 8', 'reps: null')), /reps/)
  assert.throws(() => parse(simple.replace('reps: 8', 'weight: -1, reps: 8')), /weight/)
})

test('partial history and routine imports preserve incomplete records without inventing sets', () => {
  const log = parse(`glog: 1
workouts:
  - date: 2026-03-14
    seconds: 1200
  - date: 2026-03-15
    name: Pull
    exercises: [{name: Curl, unit: lb}, {name: Chin-up, load: bodyweight, sets: null}]
routines:
  - name: Upper
    exercises: [{name: Dip, load: bodyweight, target: 3, reps: 10}]
`)
  assert.equal(log.workouts[0].seconds, 1200)
  assert.deepEqual(log.workouts[0].exercises, [])
  assert.deepEqual(
    log.workouts[1].exercises.map((m) => m.sets),
    [[], []],
  )
  assert.deepEqual(log.routines[0].exercises[0], {
    name: 'Dip',
    load: 'bodyweight',
    unit: 'lb',
    target: 3,
    reps: 10,
    sets: [],
  })
  assert.notEqual(log.workouts[1].exercises[0].sets, log.workouts[1].exercises[1].sets)
  assert.deepEqual(parse(stringify(log)), log)
})

test('visits and exercise lists in the guide import without adding training metrics', () => {
  const docs = readFileSync(new URL('../docs/yaml.md', import.meta.url), 'utf8')
  const example = docs.split('## Visits and exercise lists')[1].split('```yaml\n')[1].split('```')[0]
  const log = parse(example)
  const [visit, names, mixed] = log.workouts
  assert.deepEqual(visit.exercises, [])
  assert.equal(visit.seconds, undefined)
  assert.deepEqual(names.exercises, [
    { name: 'Bench press', unit: 'lb', load: 'total', sets: [] },
    { name: 'Dumbbell curl', unit: 'lb', load: 'each', sets: [] },
  ])
  assert.deepEqual(sessionSummary(names, 'lb'), { sets: 0, reps: 0, volume: 0 })
  assert.deepEqual(sessionSummary(mixed, 'lb'), { sets: 1, reps: 8, volume: 0 })
  assert.equal(mixed.exercises[1].note, '3 sets of 10, weight unknown')
  const asObjects = parse(
    example.replace('["Bench press", "Dumbbell curl"]', '[{name: Bench press}, {name: Dumbbell curl}]'),
  )
  assert.deepEqual(asObjects, log)
  assert.equal(merge(log, asObjects).duplicates, 3)
  assert.deepEqual(parse(stringify(log)), log)
  assert.ok(conversionPrompt.includes('exercises: ["Bench press", "Dumbbell curl"]'))
})

test('exercise shorthand respects display units, load overrides and merge-only safety', () => {
  const withNames = stringify(blank())
    .replace('unit: "lb"', 'unit: "kg"')
    .replace(
      'workouts: []',
      `workouts:
  - id: "visit"
    date: 2026-03-03
    name: Gym
    exercises: [Pull-up, Custom lift, {name: Dumbbell curl, load: total}]`,
    )
  const flags: boolean[] = []
  const log = parse(withNames, (full) => flags.push(full))
  assert.deepEqual(log.workouts[0].exercises, [
    { name: 'Pull-up', unit: 'kg', load: 'bodyweight', sets: [] },
    { name: 'Custom lift', unit: 'kg', load: 'total', sets: [] },
    { name: 'Dumbbell curl', unit: 'kg', load: 'total', sets: [] },
  ])
  parse(stringify(log), (full) => flags.push(full))
  assert.deepEqual(flags, [false, true])
})

test('names cannot supply missing units, weights or load conventions for measured sets', () => {
  function read(movement: string) {
    return parse(
      'glog: 1\nworkouts: [{date: 2026-03-03, exercises: [' + movement + ']}]\nsettings: {unit: kg}',
    )
  }
  for (const fields of ['weight: 0', 'weight: 20', 'step: 5', 'sets: [{reps: 8, weight: 20}]']) {
    assert.throws(() => read('{name: Dumbbell curl, ' + fields + '}'), /unit/)
  }
  assert.throws(() => read('{name: Pull-up, sets: [{reps: 8}]}'), /unit/)
  assert.throws(() => read('{name: Pull-up, unit: kg, sets: [{reps: 8}]}'), /weight/)
  for (const entry of ['null', '4', '""', '{name: " "}', '{name: Dip, units: kg}']) {
    assert.throws(() => read(entry), /exercises/)
  }
  const weighed = read('{name: Dumbbell curl, unit: kg, sets: [{weight: 15, reps: 8}]}')
  assert.equal(weighed.workouts[0].exercises[0].load, undefined)
  assert.equal(sessionSummary(weighed.workouts[0], 'kg').volume, 120)
})

test('sparse imports still reject malformed required fields, unknown keys and null backup sections', () => {
  for (const key of ['workouts', 'routines', 'entries', 'settings', 'deleted']) {
    assert.throws(() => parse('glog: 1\n' + key + ': null\n'), new RegExp(key))
  }
  for (const [from, to, reason] of [
    ['date: 2024-02-29', 'date: null', /date/],
    ['name: Bench press', 'name: ~', /name/],
    ['unit: lb', 'unit: null', /unit/],
    ['weight: 185', 'weight: null', /weight/],
    ['reps: 8', 'reps: 8, typo: null', /typo/],
    ['name: Bench press', 'id: null\n        name: Bench press', /id/],
    ['name: Upper A', 'name: 0', /name/],
    ['reps: 8', 'reps: 8, watts: bad', /watts/],
  ] as const)
    assert.throws(() => parse(workout.replace(from, to)), reason)
  assert.throws(() => parse(workout + 'settings: {rest: null}\n'), /rest/)
  assert.throws(() => parse(workout + 'deleted: {"": "2024-02-29T12:00:00Z"}\n'), /deleted/)
})

test('reimporting an exact workouts-only export preserves private data, full backups can clear it', () => {
  const local = parse(workout)
  const w = local.workouts[0]
  w.block = 'Private block'
  w.note = 'Private note'
  w.exercises[0].target = 4
  w.exercises[0].sets[0].note = 'Set note'
  const projected = parse(exportYAML(publicWorkouts(local)))
  for (const prefer of ['local', 'incoming'] as const) {
    const result = merge(local, projected, prefer)
    assert.equal(result.duplicates, 1)
    assert.equal(result.conflicts, 0)
    assert.deepEqual(result.log, local)
  }
  const full = parse(stringify(projected))
  const edited = merge(local, full, 'incoming')
  assert.equal(edited.conflicts, 1)
  assert.deepEqual(edited.log, full)
  projected.workouts[0].exercises[0].sets[0].weight = 190
  assert.equal(merge(local, projected).conflicts, 1)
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
    reports: [],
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

test('a sparse file with full backup sections cannot enable Replace after inferred defaults', () => {
  const modes: boolean[] = []
  const log = parse(workout)
  for (const field of ['name', 'id', 'exercises', 'sets', 'set-id']) {
    const copy = structuredClone(log)
    const w = copy.workouts[0]
    if (field === 'set-id') Reflect.deleteProperty(w.exercises[0].sets[0], 'id')
    else Reflect.deleteProperty(field === 'sets' ? w.exercises[0] : w, field)
    parse(exportYAML(copy), (full) => modes.push(full))
  }
  assert.deepEqual(modes, [false, false, false, false, false])
})

test('workout sharing removes hidden imported body mass without affecting the full log', () => {
  const log = parse(
    'glog: 1\nworkouts: [{date: 2025-03-01, exercises: [{name: Dip, load: bodyweight, unit: lb, sets: [{weight: 194.5, reps: 8}]}]}]',
  )
  const shared = parse(exportYAML(publicWorkouts(log)))
  assert.equal(shared.workouts[0].exercises[0].sets[0].weight, 0)
  assert.equal(merge(log, shared, 'incoming').duplicates, 1)
  assert.equal(parse(stringify(log)).workouts[0].exercises[0].sets[0].weight, 194.5)
})
