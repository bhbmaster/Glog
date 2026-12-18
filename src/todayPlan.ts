import { availableAt, presetGear } from './equipment'
import { exerciseReadiness, involved, recovery, type RecoveryRow } from './recovery'
import { areas, catalog, type Exercise } from './exercises'
import { day, type Log, type Movement, type Routine } from './model'
import { equipmentTypes, estimate, goals, progress } from './planner'
import { dayNumber, movementKey, recordedMovements } from './stats'

export type TodayPrefs = {
  minutes: number
  equipment: string
  gymId?: string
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
  knees: [
    'Leg press',
    'Squat',
    'Seated leg press',
    'Goblet squat',
    'Bodyweight squat',
    'Dumbbell lunge',
    'Dumbbell reverse lunge',
    'Reverse lunge',
  ],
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

// A named gym may have only a variant of an exercise. Include these lifts
// when matching a checklist or when explicitly requested in preferences.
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
  hinge: [
    'Seated leg curl',
    'Lying leg curl',
    'Trap bar deadlift',
    'Sumo deadlift',
    'Back extension',
    'Weighted back extension',
  ],
  isolation: ['Side-lying hip adduction', 'Cable hip adduction'],
  hammer: ['Dumbbell wrist curl', 'Reverse dumbbell wrist curl'],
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
  ],
  rear: ['Upright row', 'Dumbbell upright row', 'Cable upright row'],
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
const allSlots = Object.keys(slots) as Slot[]
function inSlot(name: string, slot: Slot) {
  return slots[slot].includes(name) || variations[slot]?.includes(name)
}

// Some movements appear in multiple slots. Reserve the whole pattern
// once selected so another variation doesn't use up a second slot.
function pattern(e: Exercise) {
  if (/lunge|split squat/i.test(e.name)) return 'lunge'
  if (/hip thrust|glute bridge/i.test(e.name)) return 'bridge'
  if (/crunch|sit-up/i.test(e.name)) return 'crunch'
  if (/dumbbell triceps extension/i.test(e.name)) return 'overhead triceps'
  return e.name
}
const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
export { key as exerciseKey }
const byName = new Map(catalog.map((e) => [key(e.name), e]))
function equipmentFor(log: Log, prefs: TodayPrefs) {
  // An absent or removed gym cannot satisfy an equipment requirement.
  if (prefs.gymId != null) return log.settings.gyms?.find((g) => g.id === prefs.gymId)?.gear ?? []
  return presetGear(prefs.equipment)
}

export function todayDefaults(log: Log): TodayPrefs {
  const s = log.settings
  const gym = s.gyms?.find((g) => g.id === s.gymId)
  const choice = (options: string[], value?: string) =>
    value && options.includes(value) ? value : options[0]
  return {
    goal: choice(goals, s.goal),
    equipment: s.gymId != null && !gym ? 'Bodyweight' : choice(equipmentTypes, s.equipment),
    ...(gym && { gymId: gym.id }),
    minutes: Math.max(15, Math.min(90, 5 * Math.round((s.minutes || 45) / 5))),
    experience: choice(experienceLevels, s.experience),
    focus: choice(focuses, s.focus),
    skipSquats: !!s.skipSquats,
    exclude: [...(s.exclude ?? [])],
    prefer: [...(s.prefer ?? [])],
  }
}

function available(p: TodayPrefs, gear: string[], used: string[] = []) {
  const omit = new Set([...p.exclude, ...used].map(key))
  return (e: Exercise) => {
    if (omit.has(key(e.name)) || (p.skipSquats && /squat/i.test(e.name))) return false
    return availableAt(e.name, gear)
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

function explain(e: Exercise, rows: RecoveryRow[], reason: string) {
  const { primary, secondary } = involved(e.name)
  const tracked = rows.some(
    (row) => row.daysAgo != null && (primary.includes(row.muscle) || secondary.includes(row.muscle)),
  )
  if (!tracked) return reason
  return (
    primary.join(' + ') + ' · ' + exerciseReadiness(e.name, rows) + '/100 from recent training. ' + reason
  )
}

export function todayReason(log: Log, m: Movement, prefs: TodayPrefs, today = day()) {
  const e = byName.get(key(m.name))
  if (!e) return 'Check your first set before logging.'
  const { reason } = prescribe(history(log, today), prefs, e, m.target ?? 2)
  return explain(e, recovery(log, today), reason)
}

// Avoid treating a small difference in an estimated score as more important
// than an explicit preference or a lift with a usable training history.
function readiness(rows: RecoveryRow[], bonus?: (e: Exercise) => number) {
  const scores = new Map<string, number>()
  return (e: Exercise) => {
    let score = scores.get(e.name)
    if (score == null) {
      score = Math.floor(Math.min(99, exerciseReadiness(e.name, rows) + (bonus?.(e) ?? 0)) / 10)
      scores.set(e.name, score)
    }
    return score
  }
}

function targetedRecently(rows: RecoveryRow[]) {
  const muscles = new Set(rows.filter((r) => r.daysAgo != null && r.daysAgo < 2).map((r) => r.muscle))
  return (e: Exercise) => involved(e.name).primary.some((name) => muscles.has(name))
}

export function replacementOptions(
  log: Log,
  m: Movement,
  prefs: TodayPrefs,
  used: string[],
  today = day(),
): Movement[] {
  const current = byName.get(key(m.name))
  if (!current) return []
  const prior = history(log, today)
  const rows = recovery(log, today)
  const score = readiness(rows)
  const targeted = targetedRecently(rows)
  const fresh = prefs.focus === 'Fresh muscles'
  const preferred = new Set(prefs.prefer.map(key))
  const split =
    prefs.focus === 'Upper'
      ? [...templates.Push, ...templates.Pull]
      : prefs.focus === 'Push' || prefs.focus === 'Pull'
        ? templates[prefs.focus]
        : undefined
  const similar = allSlots.filter((slot) => inSlot(current.name, slot))
  const matches = (e: Exercise) => Number(similar.some((slot) => inSlot(e.name, slot)))
  const favorite = (e: Exercise) => Number(preferred.has(key(e.name)))
  return catalog
    .filter(available(prefs, equipmentFor(log, prefs), [...used, m.name]))
    .filter((e) => e.area === current.area && (!split || split.some((slot) => inSlot(e.name, slot))))
    .sort(
      (a, b) =>
        (fresh ? Number(targeted(a)) - Number(targeted(b)) : 0) ||
        matches(b) - matches(a) ||
        (fresh ? score(b) - score(a) : 0) ||
        favorite(b) - favorite(a) ||
        score(b) - score(a),
    )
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
  const rows = recovery(log, today)
  const score = readiness(rows)
  const hasHistory = rows.some((row) => row.daysAgo != null)
  const gear = equipmentFor(log, prefs)
  const eligible = available(prefs, gear)
  const preferred = new Set(prefs.prefer.map(key))
  const favorite = (e: Exercise) => Number(preferred.has(key(e.name)))
  const familiarScore = (e: Exercise) => familiar.get(movementKey(e)) ?? 0
  const selected = new Set<string>()
  const usesGear = (e: Exercise) => Number(!availableAt(e.name, []))
  // Within a close range, make use of the user's equipment.
  const fit = readiness(rows, (e) => usesGear(e) * 5)
  const used = recent.filter((a) => a.daysAgo != null && a.daysAgo < 7)
  const targeted = targetedRecently(rows)
  const recentHit = (e: Exercise) =>
    Number(used.some((a) => a.area === e.area && a.daysAgo! < 2) || targeted(e))
  const order = [...templates[focus]]
  if (fresh && hasHistory)
    order.push(
      'single',
      'calves',
      'isolation',
      'glutes',
      'rotate',
      'rear',
      'side',
      'vertical',
      'raise',
      'stability',
    )
  function candidates(slot: Slot) {
    const variants = (variations[slot] ?? []).filter(
      (name) => prefs.gymId != null || preferred.has(key(name)),
    )
    return [...slots[slot], ...variants]
      .map((name) => byName.get(key(name))!)
      .filter((e) => eligible(e) && !selected.has(pattern(e)) && (focus !== 'Lower' || e.area === 'Legs'))
  }
  const noRow = !candidates('row').length
  const noPulldown = !candidates('vertical').length
  if (focus === 'Full body' && noRow) {
    const alternative = noPulldown ? 'rear' : 'vertical'
    if (order.includes(alternative)) order.splice(order.indexOf(alternative), 1)
    order.splice(order.indexOf('row'), 1, alternative)
  }
  const floorPull = focus === 'Pull' && noRow && noPulldown && !candidates('curl').length
  if (floorPull) order.push('stability')
  if (preferred.size) {
    // Give a favorite first claim on a shared pattern, even on a first visit.
    const wanted = new Set(allSlots.filter((slot) => candidates(slot).some(favorite)))
    if (focus === 'Full body') for (const slot of wanted) if (!order.includes(slot)) order.push(slot)
    order.sort((a, b) => Number(wanted.has(b)) - Number(wanted.has(a)))
  }

  const lifts: Exercise[] = []
  for (const slot of order) {
    const options = candidates(slot)
    options.sort(
      (a, b) =>
        (fresh ? recentHit(a) - recentHit(b) || fit(b) - fit(a) : 0) ||
        favorite(b) - favorite(a) ||
        fit(b) - fit(a) ||
        (prefs.gymId != null || prefs.equipment === 'Dumbbells' ? usesGear(b) - usesGear(a) : 0) ||
        familiarScore(b) - familiarScore(a) ||
        score(b) - score(a),
    )
    const first = options[0]
    if (!first) continue
    lifts.push(first)
    selected.add(pattern(first))
  }

  if (fresh && hasHistory) {
    // Protect a recent focus even when another variation uses the same muscles.
    // Within close score bands, prefer less frequently trained areas.
    const rank = (area: string) => {
      const row = used.find((a) => a.area === area)
      return row ? (7 - row.daysAgo!) * 100 + Math.min(row.sets, 99) : 0
    }
    lifts.sort((a, b) => score(b) - score(a) || favorite(b) - favorite(a) || rank(a.area) - rank(b.area))
    const alternatives = lifts.filter((e) => !recentHit(e))
    if (alternatives.length) lifts.splice(0, lifts.length, ...alternatives)
  } else if (hasHistory || preferred.size) {
    // Keep the defining compound lift in an explicit split. In a shorter
    // workout the other, less recently targeted movements get first pick.
    const locked =
      focus === 'Arms' || focus === 'Core' || lifts.some(favorite) ? 0 : focus === 'Full body' ? 3 : 1
    const rest = lifts.splice(locked)
    rest.sort((a, b) => favorite(b) - favorite(a) || score(b) - score(a))
    lifts.push(...rest)
  }

  // Cover distinct primary muscles before repeating one. An explicit core
  // session can spend the whole budget on abs, while a mixed day cannot.
  if (fresh || focus === 'Arms' || focus === 'Upper' || focus === 'Lower') {
    const covered = new Set<string>()
    const repeated: Exercise[] = []
    let abs = 0
    for (const e of lifts.splice(0)) {
      if (e.area === 'Abs' && ++abs > 2) continue
      const { primary } = involved(e.name)
      if (primary.every((m) => covered.has(m))) repeated.push(e)
      else {
        lifts.push(e)
        for (const muscle of primary) covered.add(muscle)
      }
    }
    lifts.push(...repeated)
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
    reasons.push(explain(lifts[i], rows, reason))
  }
  const summary = !count
    ? 'Try a longer session or change your equipment or exclusions.'
    : floorPull
      ? 'Upper back and trunk work. Check equipment and exclusions for rows or curls.'
      : focus === 'Arms' && lifts.every((e) => !e.aliases.includes('biceps'))
        ? 'Triceps focus. Check equipment and exclusions for curls.'
        : hasHistory
          ? 'Higher scores mean less recent work in your log. Adjust to how you feel.'
          : fresh
            ? 'No recent muscle data. Start with a mix of muscle groups.'
            : 'Targets use your completed sets where available. Adjust them before logging.'
  return {
    routine,
    minutes: count ? estimate(prior, routine) : 0,
    summary,
    reasons,
    recent,
    recovery: rows,
  }
}
