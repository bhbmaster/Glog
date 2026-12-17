import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { stringify } from 'yaml'
import { blank } from '../src/model'
import { latestBody } from '../src/body'
import { names } from '../src/exercises'
import { conversionPrompt, example, publicWorkouts } from '../src/sample'
import { parse } from '../src/yaml'

test('in-app prompt, example file and documentation show the same importable workout', () => {
  const file = readFileSync(new URL('../public/example.yaml', import.meta.url), 'utf8')
  const docs = readFileSync(new URL('../docs/yaml.md', import.meta.url), 'utf8')
  assert.equal(example, file)
  assert.ok(conversionPrompt.includes(file))
  const snippets = Array.from(docs.matchAll(/```yaml\n([\s\S]*?)```/g), (m) => m[1])
  assert.equal(snippets[0], file)
  const profileSection = docs.split('## Height and weight\n')[1].split('\n## ')[0]
  const profileExample = profileSection.match(/\x60{3}yaml\n([\s\S]*?)\x60{3}/)
  assert.ok(profileExample)
  const profile = latestBody(parse(profileExample[1]).entries)
  for (const snippet of snippets) assert.doesNotThrow(() => parse(snippet))
  assert.equal(profile.weight?.amount, 82)
  assert.equal(profile.height?.amount, 178)
  for (const name of names) assert.ok(conversionPrompt.includes(name))
  const workout = parse(file).workouts[0]
  assert.deepEqual(
    workout.exercises[1].sets.map((s) => [s.weight, s.reps]),
    [
      [0, 9],
      [0, 7],
    ],
  )
  assert.equal(workout.name, 'Upper A')
  assert.deepEqual(
    workout.exercises[0].sets.map((s) => [s.weight, s.reps]),
    [
      [185, 8],
      [185, 7],
    ],
  )
  assert.deepEqual(
    parse(snippets[1]).entries.map((e) => e.kind),
    ['activity', 'meal'],
  )
})

test('workout-only export preserves completed sets and strips private fields at every level', () => {
  const log = blank()
  const date = '2026-03-15'
  log.settings.goal = 'private goal'
  log.deleted = { privateID: '2026-03-15T09:00:00Z' }
  log.entries.push({ id: 'private-entry', date, name: 'private lab', kind: 'lab', note: 'private note' })
  log.routines.push({ id: 'private-routine', name: 'private routine', exercises: [] })
  log.workouts.push(
    { id: 'private-active', name: 'private active workout', date, active: true, exercises: [] },
    {
      id: 'w1',
      date,
      name: 'Upper A',
      note: 'private session',
      source: 'private source',
      block: 'private block',
      seconds: 2400,
      exercises: [
        {
          name: 'Bench press',
          unit: 'lb',
          load: 'total',
          note: 'private exercise',
          group: 'private group',
          target: 4,
          sets: [{ id: 's1', weight: 185, reps: 7, watts: 210, type: 'work', note: 'private set' }],
        },
      ],
    },
  )
  const before = structuredClone(log)
  const output = stringify(publicWorkouts(log))
  assert.doesNotMatch(output, /private|note:|settings:|routines:|entries:|deleted:|target:/)
  const clean = parse(output)
  assert.equal(clean.workouts.length, 1)
  assert.equal(clean.workouts[0].seconds, 2400)
  assert.deepEqual(clean.workouts[0].exercises[0].sets[0], {
    id: 's1',
    weight: 185,
    reps: 7,
    watts: 210,
    type: 'work',
  })
  assert.deepEqual(log, before)
})

test('camera watt estimates retain context in full backups and stay out of shared sets', () => {
  const log = parse(example)
  const set = log.workouts[0].exercises[0].sets[0]
  set.watts = 324
  set.note = 'Estimated mean bar power, sample on one ascent.'
  const shared = parse(stringify(publicWorkouts(log)))
  assert.equal(shared.workouts[0].exercises[0].sets[0].watts, undefined)
  assert.equal(set.watts, 324)
  assert.ok(!JSON.stringify(shared).includes('one ascent'))
})
