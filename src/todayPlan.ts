import { areas, catalog, type Exercise } from './exercises'
import { day, type Log, type Movement, type Routine } from './model'
import { equipmentTypes, estimate, goals, progress } from './planner'
import { dayNumber, movementKey, recordedMovements } from './stats'

export type TodayPrefs = {
  minutes: number
  equipment: string
  goal: string
  focus: string
  skipSquats: boolean
  exclude: string[]
  prefer: string[]
  experience: string
}

export const experienceLevels = ['Beginner', 'Intermediate', 'Advanced']

// A slot picks a single movement, so a short day doesn't fill up with
// variations of the same lift. The order breaks ties for unfamiliar lifts.
const slots = {
  press: ['Bench press', 'Chest press', 'Dumbbell bench press', 'Dumbbell floor press', 'Push-up'],
  row: ['Seated cable row', 'Machine row', 'Barbell row', 'Dumbbell row', 'Single-arm dumbbell row'],
  knees: ['Leg press', 'Squat', 'Seated leg press', 'Goblet squat', 'Bodyweight squat', 'Reverse lunge'],
  hinge: [
    'Leg curl',
    'Romanian deadlift',
    'Hip thrust',
    'Deadlift',
    'Dumbbell Romanian deadlift',
    'Glute bridge',
  ],
  overhead: ['Shoulder press', 'Machine shoulder press', 'Dumbbell shoulder press', 'Pike push-up'],
  vertical: [
    'Lat pulldown',
    'Assisted pull-up',
    'Pull-up',
    'Wide-grip pull-up',
    'Narrow-grip pull-up',
    'Chin-up',
  ],
  curl: ['Dumbbell curl', 'Cable curl', 'Machine biceps curl', 'Barbell curl', 'EZ-bar curl'],
  extension: [
    'Triceps pushdown',
    'Rope pushdown',
    'Machine triceps extension',
    'Overhead dumbbell triceps extension',
    'Diamond push-up',
  ],
  core: ['Dead bug', 'Crunch', 'Cable crunch', 'Machine crunch', 'Sit-up'],
  rear: ['Face pull', 'Reverse pec deck', 'Dumbbell reverse fly', 'Prone Y raise'],
  side: ['Lateral raise', 'Machine lateral raise', 'Cable lateral raise', 'Front raise'],
  fly: ['Pec deck', 'Dumbbell fly', 'Cable fly'],
  shrug: ['Dumbbell shrug', 'Barbell shrug'],
  hammer: ['Hammer curl', 'Rope hammer curl', 'Reverse curl'],
  triceps: ['Single-arm dumbbell triceps extension', 'Skull crusher', 'Dip', 'Assisted dip'],
  single: ['Dumbbell lunge', 'Single-leg press', 'Dumbbell reverse lunge', 'Reverse lunge', 'Split squat'],
  calves: ['Calf raise', 'Seated calf raise', 'Dumbbell calf raise', 'Bodyweight calf raise'],
  glutes: ['Glute bridge', 'Hip abduction'],
  isolation: ['Leg extension', 'Hip adduction'],
  rotate: ['Bicycle crunch', 'Oblique crunch', 'Russian twist'],
  raise: ['Reverse crunch', 'Lying leg raise', 'Hanging knee raise'],
  stability: ['Bird dog'],
}
type Slot = keyof typeof slots

// These alternatives join the pool only by request. Keep the usual shortlist
// for people who have not opted into a specialized lift or equipment setup.
const variations: Partial<Record<Slot, string[]>> = {
  press: [
    'Incline bench press',
    'Decline bench press',
    'Incline dumbbell press',
    'Decline dumbbell press',
    'Incline chest press',
    'Smith machine bench press',
    'Incline push-up',
    'Decline push-up',
  ],
  fly: ['Incline dumbbell fly'],
  row: ['Chest-supported dumbbell row', 'T-bar row', 'Inverted row'],
  knees: [
    '45° leg press',
    'Vertical leg press',
    'Front squat',
    'Hack squat',
    'Smith machine squat',
    'Box squat',
    'Dumbbell squat',
  ],
  single: ['Bulgarian split squat', 'Dumbbell Bulgarian split squat'],
  hinge: ['Seated leg curl', 'Lying leg curl', 'Trap bar deadlift', 'Sumo deadlift', 'Back extension'],
  overhead: [
    'Overhead press',
    'Seated dumbbell shoulder press',
    'Seated barbell shoulder press',
    'Smith machine shoulder press',
    'Arnold press',
  ],
  side: [
    'Seated lateral raise',
    'Incline lateral raise',
    'Seated front raise',
    'Incline front raise',
    'Machine front raise',
    'Cable front raise',
    'Plate front raise',
    'Barbell front raise',
    'Upright row',
    'Dumbbell upright row',
    'Cable upright row',
  ],
  vertical: [
    'Neutral-grip pull-up',
    'Weighted pull-up',
    'Weighted chin-up',
    'Assisted chin-up',
    'Wide-grip lat pulldown',
    'Close-grip lat pulldown',
    'Neutral-grip lat pulldown',
    'Underhand lat pulldown',
    'Straight-arm pulldown',
  ],
  curl: [
    'Preacher curl',
    'Machine preacher curl',
    'Dumbbell preacher curl',
    'Incline dumbbell curl',
    'Seated dumbbell curl',
    'Concentration curl',
    'Spider curl',
    'Single-arm cable curl',
  ],
  extension: [
    'V-bar pushdown',
    'Reverse-grip pushdown',
    'Single-arm pushdown',
    'Overhead cable triceps extension',
  ],
  triceps: [
    'Dumbbell skull crusher',
    'Dumbbell kickback',
    'Cable kickback',
    'Close-grip bench press',
    'Bench dip',
    'Weighted dip',
    'Machine dip',
    'Ring dip',
  ],
  core: ['Decline crunch', 'Decline sit-up', 'Weighted crunch', 'Weighted sit-up'],
  rotate: ['Decline bicycle crunch'],
  raise: ['Hanging leg raise'],
  stability: ['Ab wheel rollout'],
}

const templates: Record<string, Slot[]> = {
  'Full body': ['knees', 'press', 'row', 'hinge', 'overhead', 'core', 'curl', 'extension'],
  Push: ['press', 'overhead', 'extension', 'side', 'fly', 'triceps'],
  Pull: ['row', 'vertical', 'curl', 'rear', 'hammer', 'shrug'],
  Upper: ['press', 'row', 'overhead', 'vertical', 'curl', 'extension', 'rear', 'side'],
  Lower: ['knees', 'hinge', 'single', 'calves', 'glutes', 'isolation'],
  Arms: ['curl', 'extension', 'hammer', 'triceps'],
  Core: ['core', 'rotate', 'raise', 'stability'],
}
export const focuses = ['Fresh muscles', ...Object.keys(templates)]
const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
export { key as exerciseKey }
const byName = new Map(catalog.map((e) => [key(e.name), e]))
const floor = new Set([
  'Push-up',
  'Diamond push-up',
  'Pike push-up',
  'Bodyweight squat',
  'Reverse lunge',
  'Split squat',
  'Glute bridge',
  'Bodyweight calf raise',
  'Prone Y raise',
  'Dead bug',
  'Crunch',
  'Sit-up',
  'Bicycle crunch',
  'Oblique crunch',
  'Reverse crunch',
  'Russian twist',
  'Lying leg raise',
  'Bird dog',
])
const dumbbells = new Set([
  'Dumbbell floor press',
  'Dumbbell row',
  'Goblet squat',
  'Dumbbell squat',
  'Dumbbell Romanian deadlift',
  'Dumbbell shoulder press',
  'Dumbbell curl',
  'Hammer curl',
  'Overhead dumbbell triceps extension',
  'Single-arm dumbbell triceps extension',
  'Dumbbell reverse fly',
  'Dumbbell upright row',
  'Lateral raise',
  'Front raise',
  'Dumbbell shrug',
  'Dumbbell lunge',
  'Dumbbell reverse lunge',
  'Dumbbell calf raise',
])

export function todayDefaults(log: Log): TodayPrefs {
  const s = log.settings
  const choice = (options: string[], value?: string) =>
    value && options.includes(value) ? value : options[0]
  return {
    goal: choice(goals, s.goal),
    equipment: choice(equipmentTypes, s.equipment),
    minutes: Math.max(15, Math.min(90, 5 * Math.round((s.minutes || 45) / 5))),
    experience: choice(experienceLevels, s.experience),
    focus: choice(focuses, s.focus),
    skipSquats: !!s.skipSquats,
    exclude: [...(s.exclude ?? [])],
    prefer: [...(s.prefer ?? [])],
  }
}

function available(p: TodayPrefs, used: string[] = []) {
  const omit = new Set([...p.exclude, ...used].map(key))
  return (e: Exercise) => {
    if (omit.has(key(e.name)) || (p.skipSquats && /squat/i.test(e.name))) return false
    return (
      p.equipment === 'Full gym' ||
      floor.has(e.name) ||
      (p.equipment === 'Dumbbells' && dumbbells.has(e.name))
    )
  }
}

type Recent = { area: string; daysAgo?: number; sets: number }
function usage(log: Log, today: string) {
  const index = dayNumber(today)
  const areasUsed = new Map(areas.map((area) => [area, { area, sets: 0 } as Recent]))
  const familiar = new Map<string, number>()
  for (const w of log.workouts) {
    const age = index - dayNumber(w.date)
    for (const m of recordedMovements(w)) {
      const e = byName.get(key(m.name))
      if (!e) continue
      const work = m.sets.filter((s) => s.type !== 'warmup').length
      const count = work + (m.unmeasured ?? 0)
      if (!count && m.sets.length) continue
      const area = areasUsed.get(e.area)!
      area.daysAgo = Math.min(age, area.daysAgo ?? Infinity)
      if (age < 7) area.sets += count
      if (work && age < 90) {
        const id = movementKey(m)
        familiar.set(id, Math.max(familiar.get(id) ?? 0, 90 - age))
      }
    }
  }
  return { recent: [...areasUsed.values()], familiar }
}

function prescribe(log: Log, p: TodayPrefs, e: Exercise, target: number) {
  const unit = log.settings.unit
  const primary = e.area !== 'Arms' && e.area !== 'Abs' && !/raise|fly|curl|shrug/i.test(e.name)
  const reps = p.goal === 'Muscle' ? 10 : p.goal === 'Strength' && primary && e.load !== 'bodyweight' ? 6 : 8
  const result = progress(log, {
    name: e.name,
    unit,
    load: e.load,
    target,
    reps,
    step: unit === 'lb' ? 5 : 2.5,
    sets: [],
  })
  if ((result.next.weight ?? 0) > 100000) {
    delete result.next.weight
    result.reason = 'Check the recorded units before choosing a weight.'
  }
  return result
}

function history(log: Log, today: string) {
  return { ...log, workouts: log.workouts.filter((w) => !w.active && !w.activity && w.date <= today) }
}

export function todayReason(log: Log, m: Movement, prefs: TodayPrefs) {
  const e = byName.get(key(m.name))
  return e
    ? prescribe(history(log, day()), prefs, e, m.target ?? 2).reason
    : 'Check your first set before logging.'
}

export function replacementOptions(log: Log, m: Movement, prefs: TodayPrefs, used: string[]): Movement[] {
  const current = byName.get(key(m.name))
  if (!current) return []
  const prior = history(log, day())
  const preferred = new Set(prefs.prefer.map(key))
  const similar =
    (Object.keys(slots) as Slot[])
      .map((s) => [...slots[s], ...(variations[s] ?? [])])
      .find((names) => names.includes(current.name)) ?? []
  const rank = (e: Exercise) => (similar.includes(e.name) ? (preferred.has(key(e.name)) ? 2 : 1) : 0)
  return catalog
    .filter(available(prefs, [...used, m.name]))
    .filter((e) => e.area === current.area)
    .sort((a, b) => rank(b) - rank(a))
    .map((e) => {
      const { next } = prescribe(prior, prefs, e, m.target ?? 2)
      if (m.group) next.group = m.group
      return next
    })
}

// Use the same setup, rest and measured pace as the weekly planner.
// Search for a total set budget before assigning work to each lift.
function setBudget(log: Log, minutes: number, limit: number) {
  let low = 0,
    high = limit
  while (low < high) {
    const target = Math.ceil((low + high) / 2)
    const probe = {
      id: 'estimate',
      name: 'Estimate',
      exercises: [{ name: '', unit: log.settings.unit, sets: [], target }],
    }
    if (estimate(log, probe) <= minutes) low = target
    else high = target - 1
  }
  return low
}

export function suggestToday(log: Log, prefs: TodayPrefs, today = day()) {
  const prior = history(log, today)
  const { recent, familiar } = usage(prior, today)
  const fresh = prefs.focus === 'Fresh muscles'
  const focus = Object.hasOwn(templates, prefs.focus) ? prefs.focus : 'Full body'
  const order = [...templates[focus]]
  const used = recent.filter((a) => a.daysAgo != null && a.daysAgo < 7)
  if (fresh && used.length) {
    order.push('single', 'calves', 'rotate', 'rear', 'side', 'vertical', 'raise', 'stability')
  }
  if (prefs.equipment === 'Bodyweight' && order.includes('row')) {
    if (focus === 'Full body') {
      if (order.includes('rear')) order.splice(order.indexOf('rear'), 1)
      order.splice(order.indexOf('row'), 1, 'rear')
    }
    if (focus === 'Pull') order.push('stability')
  }
  const eligible = available(prefs)
  const preferred = new Set(prefs.prefer.map(key))
  const selected = new Set<string>()
  const lifts: Exercise[] = []
  for (const slot of order) {
    const requested = (variations[slot] ?? []).filter((name) => preferred.has(key(name)))
    const candidates = [...slots[slot], ...requested]
      .map((name) => byName.get(key(name))!)
      .filter((e) => eligible(e) && !selected.has(e.name) && (focus !== 'Lower' || e.area === 'Legs'))
    const favorite = (e: Exercise) => Number(preferred.has(key(e.name)))
    const familiarScore = (e: Exercise) => familiar.get(movementKey(e)) ?? 0
    candidates.sort((a, b) => favorite(b) - favorite(a) || familiarScore(b) - familiarScore(a))
    const first = candidates[0]
    if (!first) continue
    lifts.push(first)
    selected.add(first.name)
  }

  if (fresh && used.length) {
    // Prefer less recent training, then fewer working sets for tied days.
    const rank = (area: string) => {
      const row = used.find((a) => a.area === area)
      return row ? (7 - row.daysAgo!) * 100 + Math.min(row.sets, 99) : 0
    }
    lifts.sort((a, b) => rank(a.area) - rank(b.area))
    const rested = lifts.filter((e) => !used.some((a) => a.area === e.area && a.daysAgo! < 2))
    if (rested.length) lifts.splice(0, lifts.length, ...rested)
  }

  const beginner = prefs.experience === 'Beginner'
  const advanced = prefs.experience === 'Advanced'
  const maxSets = beginner || prefs.goal === 'Consistency' ? 2 : advanced ? 4 : 3
  const cap = Math.min(lifts.length, beginner ? 6 : advanced ? 8 : 7)
  const budget = setBudget(prior, prefs.minutes, cap * maxSets)
  const minLifts = focus === 'Full body' ? 3 : 2
  const count = Math.min(cap, budget, Math.max(minLifts, Math.ceil(budget / Math.min(3, maxSets))))
  const routine: Routine = { id: 'today-' + today, name: fresh ? 'Fresh muscles' : focus, exercises: [] }
  const reasons: string[] = []
  for (let i = 0; i < count; i++) {
    const target = Math.floor(budget / count) + Number(i < budget % count)
    const { next, reason } = prescribe(prior, prefs, lifts[i], target)
    routine.exercises.push(next)
    reasons.push(reason)
  }
  const summary = !count
    ? 'Try a longer session or change your equipment or exclusions.'
    : fresh
      ? used.length
        ? 'Prioritizes areas trained less recently over the past seven days.'
        : 'No recent lifts on record. Start with a mix of muscle groups.'
      : focus === 'Pull' && prefs.equipment === 'Bodyweight'
        ? 'Floor work for your upper back and trunk. Add equipment for rows or curls.'
        : focus === 'Arms' && prefs.equipment === 'Bodyweight'
          ? 'Floor work for triceps. Add equipment for curls.'
          : 'Targets use your completed sets where available. Adjust them before logging.'
  return { routine, minutes: count ? estimate(prior, routine) : 0, summary, reasons, recent }
}
