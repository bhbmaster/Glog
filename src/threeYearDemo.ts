import { presetGear } from './equipment'
import { loadFor } from './exercises'
import { blank, day, type ActivityDetails, type Entry, type Log, type Movement, type Session } from './model'
import { dayNumber, shift, threeYearStart } from './stats'

// Cached one-year builds also recognize this as a demo.
export const threeYearDemoUrl = './?demo=mixed&years=3#progress'

// A fictional lifter changes rep ranges, travels, stalls and returns at a
// lighter weight. Strength and body mass follow separate, continuous trends.
const phases: [week: number, name: string, progress: number, pounds: number][] = [
  [0, 'Learning the lifts', 0, 169],
  [12, 'Building volume', 0.18, 172],
  [24, 'First strength block', 0.33, 176],
  [37, 'Maintenance', 0.44, 178],
  [48, 'Time off', 0.45, 176],
  [52, 'Back to basics', 0.41, 175],
  [64, 'Higher volume', 0.52, 178],
  [77, 'Running season', 0.66, 182],
  [91, 'Rebuilding strength', 0.63, 177],
  [104, 'Strength and size', 0.74, 181],
  [117, 'Maintenance', 0.82, 184],
  [131, 'Conditioning', 0.83, 183],
  [142, 'Strength focus', 0.87, 181],
  [157, 'Next block', 1, 185],
]

// Bodyweight rows progress in reps. The other rows progress in pounds.
type Lift = [name: string, initial: number, gain: number, reps: number]
const stairs = 'Stair machine'
const plans: { name: string; lifts: Lift[] }[] = [
  {
    name: 'Full body',
    lifts: [
      ['Incline bench press', 95, 70, 8],
      ['Dumbbell curl', 20, 20, 8],
      ['Crunch', 0, 7, 20],
      ['Decline push-up', 0, 13, 25],
      ['Decline sit-up', 0, 10, 20],
      ['Pull-up', 0, 5, 8],
      ['Dumbbell shoulder press', 25, 25, 8],
      ['45° leg press', 180, 200, 8],
      [stairs, 0, 0, 0],
      ['Dumbbell shrug', 35, 30, 8],
    ],
  },
  {
    name: 'Posterior chain',
    lifts: [
      ['Romanian deadlift', 115, 95, 8],
      ['Seated cable row', 80, 70, 10],
      ['Seated leg curl', 55, 60, 10],
      ['Calf raise', 90, 80, 12],
      ['Bicycle crunch', 0, 8, 24],
    ],
  },
  {
    name: 'Bench and back',
    lifts: [
      ['Bench press', 120, 75, 8],
      ['Barbell row', 85, 65, 8],
      ['Wide-grip pull-up', 0, 5, 7],
      ['Lateral raise', 10, 10, 12],
      ['Hammer curl', 20, 20, 10],
      ['Triceps pushdown', 35, 35, 12],
    ],
  },
]

const meals: [number, string[], number, number, number][] = [
  [8, ['Yogurt, oats & berries', 'Eggs, toast & fruit', 'Breakfast burrito'], 0.24, 35, 17],
  [12, ['Chicken rice bowl', 'Turkey sandwich & soup', 'Salmon grain bowl'], 0.3, 46, 23],
  [19, ['Turkey chili & potatoes', 'Beef tacos', 'Chicken pasta'], 0.33, 49, 26],
  [21, ['Banana protein smoothie', 'Cottage cheese & granola', 'Yogurt & almonds'], 0.13, 28, 8],
]

function movement(name: string): Movement {
  return { name, unit: 'lb', load: loadFor(name), sets: [] }
}
function timedStairs(): Movement {
  return { name: stairs, unit: 'lb', targetSeconds: 300, sets: [] }
}

// As in the shorter demos, leave today free so a visitor can try logging.
// UTC clocks and seeded draws also make the GitHub fixture reproducible.
export function threeYearDemo(end = day()): Log {
  const last = shift(end, -1)
  const first = threeYearStart(last)
  const length = dayNumber(end) - dayNumber(first)
  let seed = 4712
  const roll = (min: number, max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return min + Math.floor((seed / 4294967296) * (max - min + 1))
  }
  const log = blank()
  log.routines = plans.map(({ name, lifts }, index) => ({
    id: 'three-routine-' + index,
    name,
    exercises: lifts.map(([name, , , reps]) =>
      name === stairs ? timedStairs() : { ...movement(name), target: 3, reps },
    ),
  }))
  log.settings = {
    ...log.settings,
    skipSquats: true,
    goal: 'Strength',
    experience: 'Intermediate',
    days: 3,
    weeklyGoal: 4,
    minutes: 60,
    equipment: 'Full gym',
    gymId: 'club',
    pinnedRoutine: log.routines[0].id,
    gyms: [
      { id: 'club', name: 'Neighborhood gym', gear: presetGear('Full gym') },
      { id: 'home', name: 'Garage', gear: presetGear('Home gym') },
    ],
  }
  const trips = [21, 49, 69, 89, 122, 140]
  for (let i = 0; i < length; i++) {
    const date = shift(first, i)
    const week = Math.floor(i / 7)
    const slot = i % 7
    const final = date === last
    const phase = phases.findLastIndex((p) => p[0] <= week)
    const [start, block, gain, weight] = phases[phase]
    const [next, , endGain, endWeight] = phases[phase + 1]
    const fraction = (i / 7 - start) / (next - start)
    const progress = gain + (endGain - gain) * fraction
    const pounds = weight + (endWeight - weight) * fraction
    const away = trips.includes(week)
    const light = week % 9 === 7 || trips.includes(week - 1)
    const clock = (minutes: number) => Date.parse(date + 'T00:00:00Z') + minutes * 60000
    const iso = (ms: number) => new Date(ms).toISOString()
    const id = 'three-' + date
    const entry = (hour: number, value: Omit<Entry, 'id' | 'time' | 'date'>) => {
      log.entries.push({
        ...value,
        date,
        time: iso(clock(hour * 60 + roll(0, 29))),
        id: id + '-' + value.kind + '-' + log.entries.length,
      })
    }
    if (i === 0) entry(6, { kind: 'body', name: 'Height', amount: 180, unit: 'cm' })
    if (week === start && slot === 0)
      entry(7, { kind: 'cycle', name: block, endDate: shift(first, Math.min(length, next * 7) - 1) })
    if (away && slot === 0)
      entry(8, { kind: 'note', name: 'Travel week', note: 'Away from the gym until next week.' })
    const sleep = roll(58, 80) + roll(0, 7)
    if (i === 0 || final || roll(1, 100) > 4)
      entry(6, { kind: 'sleep', name: 'Sleep', amount: sleep / 10, unit: 'h' })
    if (!away && (slot === 0 || final || roll(1, 100) < 41))
      entry(6, {
        kind: 'body',
        name: 'Body weight',
        amount: Math.round(10 * pounds + roll(-11, 11)) / 10,
        unit: 'lb',
      })
    if (i % 91 === 0 && !away) {
      for (const [name, unit, amount] of [
        ['Ferritin', 'ng/mL', roll(69, 92)],
        ['HDL cholesterol', 'mg/dL', roll(47, 58)],
        ['Vitamin D', 'ng/mL', roll(30, 44)],
      ] as const)
        entry(7, { kind: 'lab', name, unit, amount, lab: 'Demo lab', source: 'Fictional sample' })
    }

    let trained = false
    // Three lifting days, one longer cardio or sport day, and occasional walks.
    const plan = final ? plans[0] : slot % 2 === 0 ? plans[slot / 2] : undefined
    if (!away && plan && (i === 0 || final || (i < length - 2 && roll(1, 100) > (light ? 24 : 9)))) {
      trained = true
      const workout: Session = { id, name: plan.name, date, block, exercises: [] }
      log.workouts.push(workout)
      const coverage = final || !i ? 100 : roll(1, 100)
      if (coverage <= 17) {
        workout.name = 'Gym visit'
        if (coverage > 6) workout.exercises = plan.lifts.slice(0, roll(2, 4)).map(([name]) => movement(name))
        if (coverage > 14) workout.exercises[0].unmeasured = roll(2, 3)
      } else {
        const began = clock((roll(0, 4) === 0 ? 7 : 17) * 60 + roll(0, 55))
        let now = began + roll(150, 300) * 1000
        const short = coverage < 31
        const hard = phase === 2 || phase === 9 || phase === 12
        const lifts = short ? plan.lifts.slice(0, 4) : plan.lifts
        for (const [index, [name, initial, change, reps]] of lifts.entries()) {
          if (name === stairs) {
            workout.exercises.push({ ...timedStairs(), completedSeconds: 300 })
            now += 300000
            continue
          }
          const move = movement(name)
          const base = initial === 0 ? 0 : initial + change * progress
          const main = index === 0
          const multiplier = light ? 0.85 : main && hard ? 1.05 : main && phase % 3 === 1 ? 0.94 : 1
          const load = Math.round((base * multiplier) / 5) * 5
          let goal = reps
          if (initial === 0) goal -= Math.round((1 - progress) * change)
          else if (main && !light && hard) goal = 6
          else if (main && !light && phase % 3 === 1) goal = 10
          const bench = /bench press/i.test(name)
          const sets = light ? 2 : 3
          const record = (weight: number, count: number, effort: number, warmup = false) => {
            const seconds = count * (initial === 0 ? 2 : 3) + roll(1, 6)
            now += seconds * 1000
            move.sets.push({
              id: id + '-' + index + '-' + move.sets.length,
              weight,
              reps: count,
              time: iso(now),
              seconds,
              effort,
              ...(warmup ? { type: 'warmup' as const } : {}),
              ...(bench && !warmup
                ? { watts: Math.round(weight * 1.75 + roll(10, 36) - move.sets.length * 6), rir: 10 - effort }
                : {}),
            })
            now += roll(main && !warmup ? 120 : 60, main && !warmup ? 174 : 95) * 1000
          }
          if (main) record(Math.round((load * 0.6) / 5) * 5, 8, 4, true)
          for (let n = 0; n < sets; n++) {
            const fatigue = Number(sleep < 64) + Number(n === 2 && roll(0, 2) !== 0)
            record(load, Math.max(1, goal - fatigue + roll(0, 1)), (light ? 5 : 7) + Math.min(3, n + fatigue))
          }
          workout.exercises.push(move)
          now += roll(40, 90) * 1000
        }
        workout.start = iso(began)
        workout.end = iso(now)
        workout.seconds = (now - began) / 1000
        if (light) workout.note = trips.includes(week - 1) ? 'Easy week after travel.' : 'Deload week.'
        else if (short) workout.note = 'Short on time today.'
      }
    } else if (!away && !final && (slot === 5 || (slot === 1 && roll(1, 100) <= 33))) {
      trained = true
      const activity = (name: string, details: ActivityDetails, seconds?: number) => {
        const begin = clock((name === 'Basketball' ? 17 : 8) * 60 + roll(0, 45))
        log.workouts.push({
          id,
          name,
          date,
          activity: details,
          exercises: [],
          ...(seconds ? { seconds, start: iso(begin), end: iso(begin + seconds * 1000) } : {}),
        })
      }
      const mode = roll(1, 100)
      if (slot === 1) {
        const distance = roll(13, 32) / 10
        activity(
          'Walking',
          {
            category: 'cardio',
            distance,
            distanceUnit: 'mi',
            steps: Math.round(distance * roll(1900, 2080)),
          },
          Math.round(distance * roll(980, 1150)),
        )
      } else if (mode <= 40 || phase === 7) {
        const race = week % 13 === 11
        const distance = race ? 3.11 : roll(20, 38) / 10
        const pace = 660 - 104 * progress + roll(-20, 18) - (race ? 32 : 0)
        activity(
          'Running',
          {
            category: 'cardio',
            distance,
            distanceUnit: 'mi',
            mode: race ? 'race' : 'training',
            calories: Math.round(distance * pounds * 0.71),
            avgHeartRate: race ? roll(157, 166) : roll(138, 149),
            effort: race ? 9 : 6,
          },
          Math.round(distance * pace),
        )
      } else if (mode <= 69) {
        const distance = roll(75, 175) / 10
        activity(
          'Cycling',
          {
            category: 'cardio',
            distance,
            distanceUnit: 'mi',
            watts: Math.round(122 + 44 * progress + roll(-12, 12)),
            elevation: roll(130, 550),
            elevationUnit: 'ft',
            avgHeartRate: roll(126, 141),
          },
          Math.round((3600 * distance) / (12 + 4 * progress + roll(-1, 1))),
        )
      } else {
        const game = mode > 86
        activity(
          'Basketball',
          { category: 'sport', mode: game ? 'game' : 'practice' },
          mode === 72 ? undefined : roll(game ? 48 : 30, game ? 73 : 55) * 60,
        )
      }
    }

    if (away) continue
    if (final || roll(1, 100) > 9)
      entry(8, { kind: 'supplement', name: 'Multivitamin', amount: 1, unit: 'tablet', status: 'taken' })
    if (week >= 30 && (final || roll(1, 100) > 15))
      entry(12, { kind: 'supplement', name: 'Creatine', amount: 5, unit: 'g', status: 'taken' })
    if (final || roll(1, 100) > (week < 20 ? 31 : 11)) {
      const calories =
        2480 +
        Math.round((pounds - 170) * 7) +
        (trained ? 260 : 0) +
        (endWeight < weight ? -215 : 85) +
        roll(-170, 170)
      for (const [hour, names, share, p, f] of meals) {
        const protein = p + roll(-5, 5),
          fat = f + roll(-3, 3)
        const carbs = Math.max(1, Math.round((calories * share - 4 * protein - 9 * fat) / 4))
        entry(hour, {
          kind: 'meal',
          name: names[roll(0, names.length - 1)],
          calories: 4 * (carbs + protein) + 9 * fat,
          protein,
          carbs,
          fat,
          fiber: roll(4, 10),
        })
      }
    }
  }
  return log
}
