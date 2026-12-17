import { blank, day, type Entry, type Log, type Session } from './model'
import { loadFor } from './exercises'
import { shift } from './stats'
import { demoWorkouts } from './demoWorkouts'

// A fixed seed keeps all views and devices on the same fictional story for a
// given date. Dates are local calendar days so DST cannot offset a workout.
function noise(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function report(s: Session, names: string[]): Session {
  return {
    id: s.id,
    date: s.date,
    name: 'Gym visit',
    exercises: names.map((name) => ({ name, unit: 'lb', load: loadFor(name), sets: [] })),
  }
}

export function sample(today = day()): Log {
  const log = blank()
  const dates = Array.from({ length: 365 }, (_, i) => shift(today, i - 365))
  const sessions = demoWorkouts(dates, noise(870))
  const random = noise(719)
  // Make the latest two abbreviated visits easy to find without sacrificing
  // consecutive, comparable bench sessions in the detailed training chart.
  const extra = sessions.filter((w) => w.exercises[0].name !== 'Bench press')
  const abbreviated = new Map<string, string[]>()
  for (const s of extra.slice(0, -2)) {
    const p = random()
    if (p < 0.105) abbreviated.set(s.id, [])
    else if (p < 0.26)
      abbreviated.set(
        s.id,
        s.exercises.slice(0, 2).map((e) => e.name),
      )
  }
  abbreviated.set(extra.at(-1)!.id, ['Dumbbell curl', 'Bench press'])
  abbreviated.set(extra.at(-2)!.id, [])
  log.workouts = sessions.map((s) => (abbreviated.has(s.id) ? report(s, abbreviated.get(s.id)!) : s))
  const training = new Set(log.workouts.map((s) => s.date))
  const roll = (low: number, high: number) => low + Math.floor(random() * (high - low + 1))
  const pick = (items: string[]) => items[roll(0, items.length - 1)]
  const meals = [
    ['Oats, yogurt & berries', 'Eggs & sourdough', 'Banana protein oats', 'Breakfast burrito'],
    ['Chicken rice bowl', 'Turkey sandwich & fruit', 'Steak burrito bowl', 'Tuna pasta salad'],
    ['Salmon, rice & greens', 'Beef tacos', 'Chicken pasta', 'Turkey chili & potatoes'],
    ['Greek yogurt & granola', 'Protein shake & banana', 'Cottage cheese & fruit'],
  ]
  const body = [
    [0, 177.6],
    [90, 181.3],
    [162, 185],
    [183, 184],
    [231, 180.6],
    [301, 182.5],
    [364, 184.2],
  ]
  dates.forEach((date, i) => {
    const last = i === 364
    const away = i >= 175 && i < 182
    const gym = training.has(date)
    function add(key: string, hour: number, data: Omit<Entry, 'id' | 'date' | 'time'>) {
      const time = new Date(date + 'T12:00')
      time.setHours(hour, roll(0, 29))
      log.entries.push({ id: 'demo-' + key + '-' + date, date, time: time.toISOString(), ...data })
    }
    if (i === 0) add('height', 6, { kind: 'body', name: 'Height', amount: 180, unit: 'cm' })
    if (!away && (i % 7 === 0 || random() < 0.39 || last)) {
      const right = body.findIndex(([at]) => at >= i)
      const [a, v] = body[Math.max(0, right - 1)]
      const [b, w] = body[right]
      const trend = v + ((w - v) * (i - a)) / Math.max(1, b - a)
      add('weight', 6, {
        kind: 'body',
        name: 'Body weight',
        unit: 'lb',
        amount: Math.round(trend * 10 + roll(-10, 10)) / 10,
      })
    }
    if (random() > 0.03 || last)
      add('sleep', 6, {
        kind: 'sleep',
        name: 'Sleep',
        unit: 'h',
        amount: (70 + roll(-8, 6) + roll(-5, 7) + (gym ? 2 : 4)) / 10,
      })
    if (!away && (random() > 0.06 || last)) {
      const target = (gym ? 2820 : 2540) + (i > 182 && i < 231 ? -300 : 0) + roll(-180, 180)
      const macros = [
        [35, 17],
        [47, 23],
        [52, 28],
        [29, 9],
      ]
      const parts = [0.24, 0.3, 0.33, 0.13]
      macros.forEach(([p, f], j) => {
        const protein = p + roll(-5, 6),
          fat = f + roll(-4, 4)
        const carbs = Math.round((target * parts[j] - 4 * protein - 9 * fat) / 4)
        add('food' + j, [8, 12, 19, 21][j], {
          kind: 'meal',
          name: pick(meals[j]),
          protein,
          carbs,
          fat,
          fiber: roll(4, 10),
          calories: (protein + carbs) * 4 + fat * 9,
        })
      })
    }
    if (!away && (random() > 0.09 || last))
      add('multi', 8, {
        kind: 'supplement',
        name: 'Multivitamin',
        status: 'taken',
        amount: 1,
        unit: 'tablet',
      })
    if (!away && i > 40 && (random() > 0.12 || last))
      add('creatine', 12, { kind: 'supplement', name: 'Creatine', status: 'taken', amount: 5, unit: 'g' })
    if ([0, 92, 184, 273, 359].includes(i)) {
      for (const [name, unit, amount] of [
        ['Ferritin', 'ng/mL', roll(74, 93)],
        ['Vitamin D', 'ng/mL', roll(31, 44)],
        ['HDL cholesterol', 'mg/dL', roll(48, 57)],
      ] as const)
        add(name.split(' ')[0], 7, {
          kind: 'lab',
          name,
          unit,
          amount,
          lab: 'Demo lab',
          source: 'Fictional sample',
        })
    }
    if (i === 175)
      add('holiday', 8, { kind: 'note', name: 'A week away', note: 'Back in the gym next week.' })
    if (i === 56 || i === 301)
      add('phase', 8, {
        kind: 'cycle',
        name: i === 56 ? 'Higher volume' : 'Strength focus',
        endDate: dates[i === 56 ? 111 : 364],
      })
  })
  log.settings.skipSquats = true
  return log
}
