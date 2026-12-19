import assert from 'node:assert/strict'
import test from 'node:test'
import type { Session } from '../src/model'
import { bandOf, calendarDays, punchcard, runs, weekday } from '../src/rhythm'

const visit = (date: string, extra: Partial<Session> = {}): Session => ({
  id: date + (extra.id ?? ''),
  date,
  name: 'Visit',
  exercises: [],
  ...extra,
})
const lift = (date: string, sets: number, extra: Partial<Session> = {}) =>
  visit(date, {
    name: 'Lift',
    exercises: [
      {
        name: 'Bench press',
        sets: Array.from({ length: sets }, () => ({ weight: 100, reps: 5, type: 'working' as const })),
      },
    ],
    ...extra,
  } as Partial<Session>)

test('weekdays start on Monday', () => {
  assert.equal(weekday('2026-12-14'), 0)
  assert.equal(weekday('2026-12-20'), 6)
})

test('longest streak and break use calendar days and include the open stretch before the end', () => {
  const r = runs(
    ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-05'],
    '2026-01-01',
    '2026-01-12',
  )
  assert.deepEqual(r.streak, { length: 3, from: '2026-01-01', to: '2026-01-03' })
  assert.deepEqual(r.rest, { length: 7, from: '2026-01-06', to: '2026-01-12' })
  assert.equal(r.active, 4)
  assert.equal(r.tracked, 12)
  const late = runs(['2026-01-10'], '2026-01-01', '2026-01-12')
  assert.deepEqual(late.rest, { length: 2, from: '2026-01-11', to: '2026-01-12' })
  assert.equal(late.tracked, 3)
  assert.deepEqual(runs([], '2026-01-01', '2026-01-02'), {
    streak: undefined,
    rest: undefined,
    active: 0,
    tracked: 0,
  })
})

test('a calendar day shows the most detailed log and skips active or out-of-range sessions', () => {
  const days = calendarDays(
    [
      visit('2026-03-02', { activity: { category: 'cardio' } }),
      lift('2026-03-02', 3, { id: 'b' }),
      visit('2026-03-03'),
      lift('2026-03-04', 4, { active: true }),
      lift('2026-02-01', 4),
    ],
    'lb',
    '2026-03-01',
    '2026-03-31',
  )
  assert.deepEqual([...days.keys()].sort(), ['2026-03-02', '2026-03-03'])
  assert.equal(days.get('2026-03-02')!.level, 'sets')
  assert.equal(days.get('2026-03-02')!.sessions.length, 2)
  assert.equal(days.get('2026-03-02')!.sets, 3)
  assert.equal(days.get('2026-03-03')!.level, 'visit')
})

test('intensity ranks logged minutes across active days', () => {
  const timed = (date: string, minutes: number) =>
    visit(date, {
      start: date + 'T10:00:00.000Z',
      end: new Date(Date.parse(date + 'T10:00:00.000Z') + minutes * 60000).toISOString(),
      seconds: minutes * 60,
    })
  const days = calendarDays(
    [timed('2026-04-01', 10), timed('2026-04-02', 30), timed('2026-04-03', 60), timed('2026-04-04', 120)],
    'lb',
    '2026-04-01',
    '2026-04-30',
  )
  assert.deepEqual(
    ['01', '02', '03', '04'].map((d) => days.get('2026-04-' + d)!.intensity),
    [1, 2, 3, 4],
  )
})

test('time bands wrap the night across midnight', () => {
  assert.equal(bandOf(4), 5)
  assert.equal(bandOf(5), 0)
  assert.equal(bandOf(13), 2)
  assert.equal(bandOf(19), 4)
  assert.equal(bandOf(23), 5)
})

test('the punchcard counts weekdays for every session and slots only those with a start', () => {
  const at = (date: string, hour: number) => {
    const d = new Date(date + 'T00:00:00')
    d.setHours(hour)
    return d.toISOString()
  }
  const card = punchcard(
    [
      visit('2026-12-15', { start: at('2026-12-15', 18) }),
      visit('2026-12-15', { id: 'x', start: at('2026-12-15', 18) }),
      visit('2026-12-17', { start: at('2026-12-17', 7) }),
      visit('2026-12-17', { id: 'y' }),
      visit('2026-12-18', { active: true, start: at('2026-12-18', 9) }),
    ],
    '2026-12-01',
    '2026-12-31',
  )
  assert.equal(card.total, 4)
  assert.equal(card.timed, 3)
  assert.deepEqual(card.days, [0, 2, 0, 2, 0, 0, 0])
  assert.deepEqual(card.top, { day: 1, band: 4, count: 2 })
  assert.equal(card.busiest, 1)
})
