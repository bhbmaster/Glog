import assert from 'node:assert/strict'
import test from 'node:test'
import { comparePeriods } from '../src/period'
import type { Session } from '../src/model'

const visit = (date: string, details: Partial<Session> = {}): Session => ({
  id: date,
  date,
  name: 'Workout',
  exercises: [],
  ...details,
})

test('no comparison without previous history and incomplete sessions do not anchor the dates', () => {
  assert.equal(comparePeriods([], 'kg'), undefined)
  assert.equal(
    comparePeriods([visit('2024-03-01'), visit('2024-03-28'), visit('2025-04-01', { active: true })], 'lb'),
    undefined,
  )
  const { previous, current } = comparePeriods(
    [
      visit('2024-03-28'),
      visit('2024-02-02'),
      visit('2024-02-01'),
      visit('2024-02-29'),
      visit('2024-03-01'),
      visit('2024-03-01', { id: 'second', activity: { category: 'cardio' } }),
      visit('2025-01-10', { active: true }),
    ],
    'kg',
  )!
  assert.deepEqual(
    [previous.start, previous.end, current.start, current.end],
    ['2024-02-02', '2024-02-29', '2024-03-01', '2024-03-28'],
  )
  assert.equal(current.list.length, 3)
  assert.equal(current.days, 2)
  assert.equal(previous.days, 2)
  assert.equal(previous.sets, undefined)
  assert.equal(previous.seconds, undefined)
})

test('counts partial sets without guessing reps, volume or elapsed time', () => {
  const { previous, current } = comparePeriods(
    [
      visit('2025-01-02', { exercises: [{ name: 'Leg press', unit: 'kg', sets: [], unmeasured: 2 }] }),
      visit('2025-02-01', { seconds: 180 }),
      visit('2025-02-02', {
        start: '2025-02-02T11:00:00Z',
        end: '2025-02-02T11:30:00Z',
        pausedSeconds: 30,
        exercises: [
          {
            name: 'Curls',
            load: 'each',
            unit: 'kg',
            sets: [
              { id: '1', reps: 8, weight: 10, planned: true },
              { id: '2', reps: 10, weight: 5, type: 'warmup' },
            ],
            unmeasured: 3,
          },
          { name: 'Dip', load: 'assisted', unit: 'kg', sets: [{ id: '3', reps: 4, weight: 30 }] },
          { name: 'Crunch', load: 'bodyweight', unit: 'lb', sets: [{ id: '4', reps: 15, weight: 0 }] },
          { name: 'Leg press', unit: 'lb', sets: [{ id: '5', reps: 1, weight: 100 }] },
        ],
      }),
      visit('2025-02-03'),
    ],
    'kg',
  )!
  assert.equal(previous.sets, 2)
  assert.equal(previous.reps, undefined)
  assert.equal(previous.volume, undefined)
  assert.equal(current.sets, 7)
  assert.equal(current.measured, 4)
  assert.equal(current.reps, 28)
  assert.equal(current.weighted, 2)
  assert.equal(current.volume, 160 + 100 * 0.45359237)
  assert.equal(current.timed, 2)
  assert.equal(current.seconds, 1950)
})

test('a gap reports no prior records, and a known zero is distinct from unknown', () => {
  const { previous, current } = comparePeriods(
    [visit('2020-01-01'), visit('2026-02-01', { seconds: 0 })],
    'kg',
  )!
  assert.equal(previous.list.length, 0)
  assert.equal(previous.volume, undefined)
  assert.equal(previous.seconds, undefined)
  assert.equal(current.seconds, 0)
})
