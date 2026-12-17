import { sample } from './demo'
import { day, type ActivityDetails, type Log, type Session } from './model'
import { shift } from './stats'

export function mixedDemo(today = day()): Log {
  const log = sample(today)
  const occupied = new Set(log.workouts.map((s) => s.date))
  const first = shift(today, -365)
  let seed = 613
  function roll(low: number, high: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return low + Math.floor((seed / 4294967296) * (high - low + 1))
  }

  // A few abbreviated visits include a set count but no reps or weight.
  // Keep the last abbreviated bench + curl visit as names only.
  const brief = log.workouts.filter((s) => s.exercises.length && s.exercises.every((m) => !m.sets.length))
  brief.slice(0, -1).forEach((s, i) => {
    if (i % 5 === 4) s.exercises[0].unmeasured = roll(2, 4)
  })

  // Leave the vacation and the rest of the unlogged days alone. Offsets
  // 2 and 6 are normally free in the strength schedule.
  function add(index: number, name: string, activity: ActivityDetails, seconds?: number) {
    const date = shift(first, index)
    if (occupied.has(date) || (index >= 175 && index < 182)) return
    const session: Session = { id: 'demo-activity-' + date, name, date, activity, exercises: [] }
    if (seconds != null) {
      const start = new Date(date + 'T12:00:00')
      const evening = activity.category === 'sport' || name === 'Stair machine'
      start.setHours(evening ? 17 : 8, roll(0, 59), 0, 0)
      session.seconds = seconds
      session.start = start.toISOString()
      session.end = new Date(start.getTime() + seconds * 1000).toISOString()
    }
    occupied.add(date)
    log.workouts.push(session)
  }

  for (let week = 0; week < 52; week++) {
    if (week === 25) continue
    const index = week === 0 ? 3 : 7 * week + 2
    const progress = week / 51
    if (week % 3 === 0) {
      const race = week === 21 || week === 51
      const distance = race ? 3.11 : roll(20, 35) / 10 + Math.round(progress * 12) / 10
      const pace = Math.round(628 - 74 * progress + roll(-16, 18) - (race ? 28 : 0))
      add(
        index,
        'Running',
        {
          category: 'cardio',
          mode: race ? 'race' : 'training',
          distance: Math.round(distance * 100) / 100,
          distanceUnit: 'mi',
          calories: Math.round(distance * (121 + progress * 4 + (race ? 6 : 0))),
          effort: race ? 9 : roll(5, 7),
          avgHeartRate: race ? roll(158, 167) : roll(137, 152),
        },
        Math.round(distance * pace),
      )
    } else if (week % 3 === 1) {
      const distance = roll(72, 124) / 10 + Math.round(progress * 63) / 10
      const mph = 12.5 + progress * 3 + roll(-9, 9) / 10
      add(
        index,
        'Cycling',
        {
          category: 'cardio',
          distance: Math.round(distance * 10) / 10,
          distanceUnit: 'mi',
          elevation: roll(180, 560),
          elevationUnit: 'ft',
          watts: Math.round(128 + 28 * progress + roll(-13, 13)),
          avgHeartRate: roll(121, 143),
        },
        Math.round((3600 * distance) / mph),
      )
    } else {
      const game = week % 6 === 5
      const activity: ActivityDetails = { category: 'sport', mode: game ? 'game' : 'practice' }
      if (week === 14 || week === 35) add(index, 'Basketball', activity)
      else
        add(
          index,
          'Basketball',
          {
            ...activity,
            effort: game ? 8 : 6,
            avgHeartRate: game ? roll(138, 157) : roll(118, 137),
          },
          roll(game ? 50 : 32, game ? 75 : 55) * 60,
        )
    }
    if ([3, 5, 7, 9, 11, 13].includes(week)) {
      const minutes = 12 + week + roll(-2, 2)
      const level = 5 + Math.floor(week / 4)
      add(
        index + 4,
        'Stair machine',
        {
          category: 'cardio',
          level,
          floors: Math.round(minutes * (1.7 + level * 0.25)),
          avgHeartRate: roll(135, 152),
        },
        minutes * 60,
      )
    } else if ([17, 20, 27, 33, 39, 47].includes(week)) {
      const distance = roll(14, 32) / 10
      add(
        index + 4,
        'Walking',
        {
          category: 'cardio',
          distance,
          distanceUnit: 'mi',
          steps: Math.round(distance * roll(1920, 2160)),
        },
        Math.round(distance * roll(1000, 1150)),
      )
    }
  }
  add(363, 'Basketball', { category: 'sport', mode: 'practice', effort: 6, avgHeartRate: 126 }, 42 * 60)
  log.workouts.sort((a, b) => a.date.localeCompare(b.date))
  return log
}
