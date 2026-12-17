import { loadFor } from './exercises'
import type { Movement, Session } from './model'

// Week offsets and fictional working loads (lb). Returning from a trip and
// changing rep ranges interrupt the longer trend of getting stronger.
const blocks = [
  { week: 0, name: 'Foundation', bench: 155, reps: 8, sets: 3 },
  { week: 8, name: 'Volume', bench: 155, reps: 10, sets: 4 },
  { week: 16, name: 'Strength', bench: 175, reps: 6, sets: 4 },
  { week: 26, name: 'Rebuild', bench: 165, reps: 8, sets: 3 },
  { week: 34, name: 'Hypertrophy', bench: 160, reps: 10, sets: 4 },
  { week: 43, name: 'Strength II', bench: 185, reps: 6, sets: 4 },
]

type Lift = [name: string, initial: number, gain: number, reps: number, sets?: number]
const titles = ['Upper · Bench', 'Lower · Leg press', 'Upper · Shoulders', 'Lower · Deadlift']

export function demoWorkouts(dates: string[], random: () => number): Session[] {
  const workouts: Session[] = []
  const roll = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const plates = (weight: number) => Math.round(weight / 5) * 5

  for (let week = 0; week <= 52; week++) {
    if (week === 25) continue
    const block = blocks.findLast((b) => week >= b.week)!
    const light = [7, 15, 22, 26, 33, 41, 48].includes(week)
    const progress = Math.min(1, (week - (week >= 26 ? 3 : 0)) / 49)
    // Hold new weights for several weeks. The final two bench sessions give
    // a same-load comparison with one extra completed rep.
    const step = block.week === 43 ? 4 : 3
    const bench = block.bench + 5 * Math.min(2, Math.floor((week - block.week) / step))
    const benchCycle = (week - block.week) % step
    const abs = ['Crunch', 'Decline crunch', 'Sit-up', 'Decline sit-up'][Math.floor(week / 3) % 4]
    const training: Lift[][] = [
      [
        ['Bench press', bench, 0, block.reps, block.sets],
        ['Barbell row', 125, 30, 9],
        ['Wide-grip pull-up', 0, 5, 5],
        week % 4 ? ['Lateral raise', 15, 5, 12] : ['Machine lateral raise', 45, 15, 12],
        ['Dumbbell curl', 25, 10, 10],
        ['Triceps pushdown', 45, 20, 12],
      ],
      [
        ['Leg press', 270, 100, 10, 4],
        ['Romanian deadlift', 155, 45, 8],
        ['Seated leg curl', 75, 25, 12],
        ['Calf raise', 125, 40, 14],
        [abs, 0, 6, 12],
      ],
      [
        week % 3 ? ['Seated dumbbell shoulder press', 40, 15, 9] : ['Machine shoulder press', 85, 30, 10],
        week < 8 ? ['Assisted pull-up', 35 - 2 * week, 0, 10] : ['Narrow-grip pull-up', 0, 5, 6],
        ['Incline dumbbell press', 50, 15, 9],
        ['Seated cable row', 110, 30, 10],
        week > 34 ? ['Weighted dip', week - 25, 0, 8] : ['Dip', 0, 6, 8],
        ['Hammer curl', 25, 10, 10],
      ],
      [
        ['Deadlift', 225, 55, 5],
        ['Leg extension', 90, 35, 12],
        ['Hip thrust', 165, 60, 10],
        ['Lying leg curl', 65, 25, 12],
        [week % 3 ? 'Bicycle crunch' : 'Decline bicycle crunch', 0, 8, 16],
      ],
    ]
    const missed = light || random() < 0.46 ? roll(1, 3) : -1
    // Leave the first day free. Adding today's visit in the demo should
    // not push any recorded sets out of the 365-day window.
    const offsets = [0, 1, 3, roll(4, 5)].map((d) => (week === 0 ? d + 1 : d))
    for (const [slot, plan] of training.entries()) {
      const date = dates[7 * week + offsets[slot]]
      if (!date || slot === missed) continue
      const start = new Date(date + 'T12:00:00')
      const weekend = start.getDay() === 0 || start.getDay() === 6
      // Draw the same number of random values regardless of the weekday.
      const hour = random()
      start.setHours(
        weekend ? 9 + Math.floor(hour * 3) : hour < 0.25 ? 7 : hour < 0.625 ? 17 : 18,
        roll(0, 59),
        0,
        0,
      )
      let clock = start.getTime() + roll(180, 360) * 1000
      const id = 'demo-workout-' + date
      const exercises: Movement[] = []
      const short = random() < 0.18
      for (const [i, [name, initial, gain, target, planned = 3]] of plan.entries()) {
        if (short && i === plan.length - 1) break
        const load = loadFor(name)
        const body = load === 'bodyweight'
        const press = name === 'Bench press'
        const adjusted = initial + progress * gain
        const weight = body ? 0 : plates(light ? adjusted * (load === 'assisted' ? 1.2 : 0.87) : adjusted)
        const sets = light ? 2 : planned
        const reps = target + (body ? Math.round(progress * gain) : 0) - (light ? 1 : 0)
        const move: Movement = { name, unit: 'lb', load, weight, target: sets, reps, sets: [] }
        if (i) clock += roll(75, 175) * 1000
        function record(w: number, count: number, effort: number, warmup = false) {
          const seconds = count * (body ? 2 : 3) + roll(2, 8)
          clock += seconds * 1000
          move.sets.push({
            id: id + '-' + i + '-' + move.sets.length,
            weight: w,
            reps: count,
            time: new Date(clock).toISOString(),
            seconds,
            effort,
            ...(warmup ? { type: 'warmup' as const } : {}),
            ...(press && !warmup
              ? { watts: Math.round(315 + 80 * progress - effort * 12 + roll(-12, 12)) }
              : {}),
          })
          clock += (warmup ? roll(60, 105) : i === 0 ? roll(140, 200) : roll(65, 115)) * 1000
        }
        if (i === 0) {
          record(plates(weight * 0.5), 8, 4, true)
          record(plates(weight * 0.75), 4, 5, true)
        }
        const variation = press ? 0 : roll(-1, 1)
        for (let j = 0; j < sets; j++) {
          const fatigue = light ? 0 : Math.floor((j + roll(0, 1)) / 2)
          // Complete more reps at a given weight before moving up.
          let count = Math.max(2, reps + variation - fatigue)
          if (press && !light) {
            count = j <= benchCycle ? reps : Math.max(count, 5)
            if (benchCycle === 3 && j === 0) count++
            if (week >= 51) count = [6, 6, week === 52 ? 6 : 5, 5][j]
          }
          const effort = (light ? 5.5 : 7) + 0.5 * (j + roll(0, 2))
          record(weight, count, effort)
        }
        exercises.push(move)
      }
      const end = new Date(clock)
      workouts.push({
        id,
        date,
        name: titles[slot],
        block: block.name,
        start: start.toISOString(),
        end: end.toISOString(),
        seconds: (end.getTime() - start.getTime()) / 1000,
        exercises,
        ...(light ? { note: week === 26 ? 'First week back from vacation.' : 'Lighter week.' } : {}),
      })
    }
  }
  return workouts
}
