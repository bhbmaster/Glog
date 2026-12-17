import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activities, searchActivities } from '../src/activities'

test('all built-ins are discoverable by title and category without lift data or search metadata', () => {
  assert.deepEqual(searchActivities(''), activities)
  for (const item of activities) {
    assert.deepEqual(searchActivities(item.name)[0], item)
    assert.ok(!searchActivities(item.name, item.category === 'sport' ? 'cardio' : 'sport').includes(item))
    assert.ok(Object.keys(item).every((key) => ['category', 'name', 'mode'].includes(key)))
  }
})

test('cardio synonyms, common spellings and machine names route to the correct activity', () => {
  for (const [query, name] of [
    ['run', 'Running'],
    ['jog', 'Jogging'],
    ['walking', 'Walking'],
    ['stare machine', 'Stair machine'],
    ['eliptical', 'Elliptical'],
    ['biking', 'Cycling'],
    ['bike', 'Cycling'],
    ['rowing machine', 'Rowing'],
    ['sprint', 'Sprinting'],
    ['OCR', 'Obstacle course'],
    ['swim', 'Swimming'],
    ['hike', 'Hiking'],
  ])
    assert.deepEqual(searchActivities(query)[0], { name, category: 'cardio' }, query)
})

test('practice, race and game tags keep the activity name stable and leave defaults untouched', () => {
  assert.deepEqual(searchActivities('basketball practice')[0], {
    name: 'Basketball',
    category: 'sport',
    mode: 'practice',
  })
  assert.deepEqual(searchActivities('practice')[0], { name: 'Sports', category: 'sport', mode: 'practice' })
  assert.deepEqual(searchActivities('game hockey')[0], { name: 'Hockey', category: 'sport', mode: 'game' })
  assert.deepEqual(searchActivities('running race')[0], {
    name: 'Running',
    category: 'cardio',
    mode: 'race',
  })
  for (const name of ['Basketball', 'Hockey', 'Baseball', 'Football']) {
    assert.deepEqual(searchActivities(name)[0], { name, category: 'sport' })
    assert.deepEqual(searchActivities(name, 'cardio'), [])
  }
})
