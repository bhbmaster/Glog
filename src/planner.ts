import { convert, match, uid, newestSession } from './model'
import type { Log, Movement, Routine } from './model'
import { loadFor } from './exercises'
import { availableAt } from './equipment'
import { movementKey } from './stats'
import { completedWorkouts } from './training'

export type PlanPrefs = {
  goal: string
  days: number
  minutes: number
  equipment: string
  gymId?: string
  block: string
  exclude: string[]
  skipSquats?: boolean
}

export const equipmentTypes = ['Full gym', 'Dumbbells', 'Bodyweight']
export const goals = ['Strength', 'Muscle', 'Consistency']

// A block can stay open while Settings changes. Apply only the changed
// defaults, preserving a draft's name, other choices and local exclusions.
export function refreshPlanDefaults(draft: PlanPrefs, previous: PlanPrefs, next: PlanPrefs) {
  const changed: Partial<PlanPrefs> = {}
  if (previous.goal !== next.goal) changed.goal = next.goal
  if (previous.days !== next.days) changed.days = next.days
  if (previous.minutes !== next.minutes) changed.minutes = next.minutes
  if (previous.skipSquats !== next.skipSquats) changed.skipSquats = next.skipSquats
  if (previous.gymId !== next.gymId || previous.equipment !== next.equipment) {
    changed.gymId = next.gymId
    changed.equipment = next.equipment
  }
  const before = new Set(previous.exclude)
  const after = new Set(next.exclude)
  const added = next.exclude.filter((name) => !before.has(name))
  if (added.length || previous.exclude.some((name) => !after.has(name))) {
    const kept = draft.exclude.filter((name) => !before.has(name) || after.has(name))
    changed.exclude = [...new Set([...kept, ...added])]
  }
  return Object.keys(changed).length ? { ...draft, ...changed } : draft
}

const squatAlternatives: Record<string, string[]> = {
  'Full gym': ['Leg press', 'Leg extension', 'Dumbbell lunge'],
  Dumbbells: ['Dumbbell lunge', 'Glute bridge'],
  Bodyweight: ['Reverse lunge', 'Glute bridge'],
}

// Rows are priority-ordered. Short versions remove accessories before main lifts.
const sessions: Record<string, string[][]> = {
  'Full gym': [
    ['Squat', 'Bench press', 'Barbell row', 'Leg curl', 'Lateral raise', 'Calf raise'],
    ['Deadlift', 'Shoulder press', 'Lat pulldown', 'Leg press', 'Face pull', 'Cable curl'],
    [
      'Bench press',
      'Front squat',
      'Seated cable row',
      'Romanian deadlift',
      'Triceps pushdown',
      'Cable crunch',
    ],
    ['Bench press', 'Barbell row', 'Shoulder press', 'Lat pulldown', 'Lateral raise', 'Triceps pushdown'],
    ['Squat', 'Romanian deadlift', 'Leg press', 'Leg curl', 'Calf raise', 'Cable crunch'],
    [
      'Shoulder press',
      'Lat pulldown',
      'Incline bench press',
      'Seated cable row',
      'Face pull',
      'Dumbbell curl',
    ],
    ['Deadlift', 'Front squat', 'Hip thrust', 'Leg extension', 'Calf raise', 'Dead bug'],
  ],
  Dumbbells: [
    [
      'Goblet squat',
      'Dumbbell floor press',
      'Dumbbell row',
      'Dumbbell Romanian deadlift',
      'Lateral raise',
      'Dead bug',
    ],
    [
      'Dumbbell Romanian deadlift',
      'Dumbbell shoulder press',
      'Dumbbell row',
      'Dumbbell squat',
      'Hammer curl',
      'Glute bridge',
    ],
    [
      'Dumbbell floor press',
      'Dumbbell squat',
      'Dumbbell reverse fly',
      'Dumbbell lunge',
      'Lateral raise',
      'Crunch',
    ],
    [
      'Dumbbell floor press',
      'Dumbbell row',
      'Dumbbell shoulder press',
      'Dumbbell reverse fly',
      'Lateral raise',
      'Hammer curl',
    ],
    [
      'Goblet squat',
      'Dumbbell Romanian deadlift',
      'Dumbbell lunge',
      'Glute bridge',
      'Dumbbell calf raise',
      'Crunch',
    ],
    [
      'Dumbbell shoulder press',
      'Dumbbell row',
      'Dumbbell floor press',
      'Dumbbell shrug',
      'Dumbbell curl',
      'Lateral raise',
    ],
    [
      'Dumbbell Romanian deadlift',
      'Dumbbell squat',
      'Reverse lunge',
      'Glute bridge',
      'Dumbbell calf raise',
      'Dead bug',
    ],
  ],
  Bodyweight: [
    ['Bodyweight squat', 'Push-up', 'Prone Y raise', 'Glute bridge', 'Dead bug', 'Bodyweight calf raise'],
    ['Reverse lunge', 'Pike push-up', 'Bird dog', 'Prone Y raise', 'Glute bridge', 'Crunch'],
    ['Push-up', 'Split squat', 'Prone Y raise', 'Glute bridge', 'Dead bug', 'Bodyweight calf raise'],
    ['Push-up', 'Prone Y raise', 'Pike push-up', 'Bird dog', 'Dead bug', 'Crunch'],
    ['Bodyweight squat', 'Glute bridge', 'Reverse lunge', 'Bodyweight calf raise', 'Bird dog', 'Crunch'],
    ['Pike push-up', 'Prone Y raise', 'Push-up', 'Dead bug', 'Bird dog', 'Crunch'],
    ['Split squat', 'Glute bridge', 'Bodyweight squat', 'Bodyweight calf raise', 'Dead bug', 'Bird dog'],
  ],
}

// Custom gyms start with the weekly split and replace missing stations by movement pattern.
// Keep equipment-specific choices ahead of floor alternatives.
const knee = [
  'Squat',
  'Leg press',
  '45° leg press',
  'Vertical leg press',
  'Goblet squat',
  'Hack squat',
  'Smith machine squat',
  'Dumbbell lunge',
  'Leg extension',
  'Bodyweight squat',
  'Reverse lunge',
]
const chest = [
  'Bench press',
  'Dumbbell bench press',
  'Chest press',
  'Smith machine bench press',
  'Incline bench press',
  'Incline chest press',
  'Incline dumbbell press',
  'Dumbbell floor press',
  'Push-up',
]
const row = [
  'Barbell row',
  'Seated cable row',
  'Machine row',
  'Dumbbell row',
  'T-bar row',
  'Inverted row',
  'Lat pulldown',
  'Pull-up',
  'Assisted pull-up',
  'Prone Y raise',
]
const hinge = [
  'Romanian deadlift',
  'Trap bar deadlift',
  'Dumbbell Romanian deadlift',
  'Back extension',
  'Leg curl',
  'Lying leg curl',
  'Glute bridge',
]
const curl = ['Cable curl', 'Dumbbell curl', 'Machine biceps curl', 'Barbell curl', 'EZ-bar curl']
const core = ['Cable crunch', 'Machine crunch', 'Dead bug', 'Crunch', 'Sit-up']
const substitutes: Record<string, string[]> = {
  Squat: knee,
  'Front squat': knee,
  'Leg press': ['45° leg press', 'Vertical leg press', 'Dumbbell lunge', 'Leg extension', 'Reverse lunge'],
  'Leg extension': ['Dumbbell lunge', 'Reverse lunge'],
  'Bench press': chest,
  'Incline bench press': ['Incline dumbbell press', 'Incline chest press', ...chest],
  'Barbell row': row,
  'Seated cable row': row,
  'Lat pulldown': ['Pull-up', 'Assisted pull-up', 'Straight-arm pulldown', ...row],
  Deadlift: hinge,
  'Romanian deadlift': hinge,
  'Hip thrust': ['Glute bridge', 'Hip abduction'],
  'Leg curl': ['Lying leg curl', 'Glute bridge', 'Bird dog'],
  'Shoulder press': [
    'Dumbbell shoulder press',
    'Machine shoulder press',
    'Smith machine shoulder press',
    'Pike push-up',
  ],
  'Cable curl': curl,
  'Dumbbell curl': curl,
  'Triceps pushdown': [
    'Machine triceps extension',
    'Overhead dumbbell triceps extension',
    'Assisted dip',
    'Dip',
    'Bench dip',
    'Diamond push-up',
  ],
  'Face pull': ['Reverse pec deck', 'Dumbbell reverse fly', 'Prone Y raise', 'Bird dog'],
  'Lateral raise': ['Machine lateral raise', 'Cable lateral raise', 'Prone Y raise'],
  'Calf raise': ['Seated calf raise', 'Dumbbell calf raise', 'Bodyweight calf raise'],
  'Cable crunch': core,
  'Dead bug': core,
}

const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')

function exercisesForDay(
  day: string[],
  preset: string,
  gear: string[] | undefined,
  exclude: Set<string>,
  skipSquats?: boolean,
) {
  const chosen = new Set<string>()
  for (const lift of day) {
    const skip = skipSquats && /squat/i.test(lift)
    const options = gear?.length
      ? [lift, ...(substitutes[lift] ?? [])]
      : skip
        ? squatAlternatives[preset]
        : [lift]
    const match = options.find(
      (name) =>
        !chosen.has(name) &&
        !exclude.has(key(name)) &&
        !(skipSquats && /squat/i.test(name)) &&
        (!gear || availableAt(name, gear)),
    )
    if (match) chosen.add(match)
  }
  return chosen
}

export function routineProgress(log: Log, r: Routine) {
  const positions = new Map<string, number>()
  return r.exercises.map((m) => {
    const key = movementKey(m)
    const index = positions.get(key) ?? 0
    if (!m.targetSeconds) positions.set(key, index + 1)
    return progress(log, m, index)
  })
}

export function progress(log: Log, m: Movement, position?: number): { next: Movement; reason: string } {
  if (m.targetSeconds) {
    const { name, unit, targetSeconds, note } = m
    return {
      next: { name, unit, targetSeconds, note, sets: [] },
      reason: 'Keep your time target.',
    }
  }
  const next = { ...m, sets: [] }
  const records = completedWorkouts(log.workouts)
    .map((w) => ({
      date: w.date,
      start: w.start,
      sets: w.exercises
        .filter((x) => !x.targetSeconds && match(x, m))
        .filter((_, i) => position === undefined || position === i)
        .flatMap((x) =>
          x.sets
            .filter((s) => s.type !== 'warmup')
            .map((s) => ({ ...s, weight: convert(s.weight, x.unit, m.unit) })),
        ),
    }))
    .filter((x) => x.sets.length)
    .reverse()
    .sort(newestSession)
    .slice(0, 2)
  const last = records[0]?.sets
  const body = m.load === 'bodyweight'
  if (!last) {
    return {
      next,
      reason: body
        ? 'Set a comfortable rep target on your first round.'
        : 'Choose a comfortable weight on your first set.',
    }
  }
  const step = m.step || (m.unit === 'lb' ? 5 : 2.5)
  const assisted = m.load === 'assisted'
  const weights = last.map((s) => s.weight)
  const originalWeight = assisted ? Math.max(...weights) : Math.min(...weights)
  const mixed = weights.some((w) => Math.abs(w - originalWeight) > 0.001)
  const weight = body ? 0 : Math.round(originalWeight * 1000) / 1000
  const reps = Math.min(...last.map((s) => s.reps))
  const goal = m.reps || reps
  const target = m.target ?? last.length
  const summary = (body ? '' : weight + ' ' + m.unit + ' × ') + last.map((s) => s.reps).join('/')
  next.weight = weight
  next.reps = Math.min(goal, reps)
  if (mixed && !body) {
    return { next, reason: 'Your last workout used several loads. Start with the easier one.' }
  }
  const wasHard = last.some((s) => (s.effort ?? 0) >= 9 || (s.rir != null && s.rir < 2))
  if (wasHard || last.length < target) {
    const cue = body ? 'Keep the same rep target.' : 'Hold the load and check how the sets feel.'
    return { next, reason: 'Last time ' + summary + '. ' + cue }
  }
  // Maximal or unrecorded effort is never taken as evidence to increase load.
  const clearedTwice =
    records.length === 2 &&
    records.every(
      (r) =>
        r.sets.length >= target &&
        r.sets
          .slice(0, target)
          .every(
            (s) =>
              Math.abs(s.weight - weight) < 0.001 &&
              s.reps >= goal &&
              (s.effort != null || s.rir != null) &&
              (s.effort ?? 0) <= 8 &&
              (s.rir ?? 2) >= 2,
          ),
    )
  if (!body && !assisted && clearedTwice && weight > 0 && step <= weight * 0.1 && weight + step <= 100000) {
    next.weight = Math.round((weight + step) * 1000) / 1000
    next.reps = Math.max(1, goal - 2)
    return {
      next,
      reason: 'Target reached twice with effort to spare. Try one weight step with fewer reps.',
    }
  }
  if (reps < goal) {
    next.reps = reps + 1
    return { next, reason: 'Last time ' + summary + '. Aim for one more rep on the shortest set.' }
  }
  const cue = body
    ? 'Repeat these reps.'
    : 'Repeat this load and record effort or reps left to guide the next session.'
  return { next, reason: 'Last time ' + summary + '. ' + cue }
}

function recentPace(log: Log) {
  const recent = completedWorkouts(log.workouts)
    .filter((w) => w.seconds)
    .reverse()
    .sort(newestSession)
    .slice(0, 8)
    .map((w) => {
      const working = w.exercises.reduce((n, m) => n + m.sets.filter((s) => s.type !== 'warmup').length, 0)
      const timed = w.exercises.reduce((n, m) => n + (m.completedSeconds ?? 0), 0)
      return working > 0 ? (w.seconds! - 240 - timed) / working : 0
    })
    .filter((n) => n >= 40 && n <= 450)
    .sort((a, b) => a - b)
  if (!recent.length) return 0
  const mid = Math.floor(recent.length / 2)
  return (recent[mid] + recent[Math.floor((recent.length - 1) / 2)]) / 2
}

export function plannedSets(r: Routine) {
  return r.exercises.reduce((n, m) => n + (m.targetSeconds ? 0 : m.target || 3), 0)
}

export function estimate(log: Log, r: Routine): number {
  // Reserve setup time and rest between sets. A slower observed pace wins.
  const sets = plannedSets(r)
  const seconds = r.exercises.reduce((n, m) => n + (m.targetSeconds ?? 0), 0)
  if (!sets) return Math.ceil(seconds / 60)
  const planned = sets * 45 + Math.max(0, sets - 1) * log.settings.rest
  return Math.ceil(4 + (seconds + Math.max(planned, sets * recentPace(log))) / 60)
}

export function shortVersion(log: Log, r: Routine, minutes: number): Routine {
  const short = structuredClone(r)
  while (short.exercises.length > 1 && estimate(log, short) > minutes) {
    const tail = short.exercises.pop()!
    if (tail.group && short.exercises.filter((m) => m.group === tail.group).length === 1) {
      const solo = short.exercises.find((m) => m.group === tail.group)
      if (solo) delete solo.group
    }
  }
  return short
}

export function buildPlan(log: Log, prefs: PlanPrefs): Routine[] {
  const gear =
    prefs.gymId == null ? undefined : (log.settings.gyms?.find((gym) => gym.id === prefs.gymId)?.gear ?? [])
  const standard = equipmentTypes.includes(prefs.equipment) ? prefs.equipment : 'Full gym'
  const preset = gear ? (gear.length ? 'Full gym' : 'Bodyweight') : standard
  const program = sessions[preset]
  const cadence = prefs.days <= 3 ? [0, 1, 2] : [3, 4, 5, 6, 3, 4]
  const titles = [
    'Full body',
    'Full body',
    'Full body',
    'Upper body',
    'Lower body',
    'Upper body',
    'Lower body',
  ]
  const exclude = new Set(prefs.exclude.map(key))
  const skipSquats = prefs.skipSquats ?? log.settings.skipSquats
  const unit = log.settings.unit
  const strength = prefs.goal === 'Strength'
  const light = prefs.goal === 'Consistency'
  return cadence.slice(0, prefs.days).map((index, i) => {
    const names = exercisesForDay(program[index], preset, gear, exclude, skipSquats)
    const exercises = Array.from(names, (name, j) => {
      const load = loadFor(name)
      const base: Movement = {
        name,
        unit,
        load,
        sets: [],
        target: light || j >= 3 ? 2 : 3,
        reps: strength && j < 3 && load !== 'bodyweight' ? 6 : light ? 8 : 10,
        step: unit === 'lb' ? 5 : 2.5,
      }
      return progress(log, base).next
    })
    const r: Routine = {
      id: uid(),
      name: titles[index] + ' ' + String.fromCharCode(65 + i),
      exercises,
      block: prefs.block.trim(),
    }
    return shortVersion(log, r, prefs.minutes)
  })
}
