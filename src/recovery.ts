import { day, type Entry, type Log } from './model'
import { dayNumber, loggedSeconds, recordedMovements } from './stats'

export const muscles = [
  'Chest',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Forearms',
  'Upper back',
  'Lats',
  'Lower back',
  'Abs',
  'Glutes',
  'Quads',
  'Hamstrings',
  'Calves',
  'Adductors',
] as const
export type Muscle = (typeof muscles)[number]
export type RecoveryRow = {
  muscle: Muscle
  score: number
  daysAgo?: number
  sets: number
  sources: string[]
}

type Roles = { primary: Muscle[]; secondary: Muscle[] }
type MovementInfo = Roles & { name: string }
const lifts = new Map<string, MovementInfo>()
const activities = new Map<string, MovementInfo>()
const key = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
function register(
  index: Map<string, MovementInfo>,
  names: string[],
  primary: Muscle[],
  secondary: Muscle[] = [],
) {
  for (const name of names) index.set(key(name), { name, primary, secondary })
}
function lift(names: string[], primary: Muscle[], secondary?: Muscle[]) {
  register(lifts, names, primary, secondary)
}
function activity(names: string[], primary: Muscle[], secondary?: Muscle[]) {
  register(activities, names, primary, secondary)
}

// Only the main contributors count. The same working set can involve several
// groups, so muscle-level counts should never be added up as workout totals.
lift(
  [
    'Bench press',
    'Incline bench press',
    'Decline bench press',
    'Dumbbell bench press',
    'Incline dumbbell press',
    'Decline dumbbell press',
    'Dumbbell floor press',
    'Chest press',
    'Incline chest press',
    'Smith machine bench press',
    'Push-up',
    'Incline push-up',
    'Decline push-up',
  ],
  ['Chest'],
  ['Shoulders', 'Triceps'],
)
lift(['Dumbbell fly', 'Incline dumbbell fly', 'Cable fly', 'Pec deck'], ['Chest'], ['Shoulders'])
lift(
  [
    'Shoulder press',
    'Overhead press',
    'Dumbbell shoulder press',
    'Seated dumbbell shoulder press',
    'Seated barbell shoulder press',
    'Machine shoulder press',
    'Smith machine shoulder press',
    'Arnold press',
    'Pike push-up',
  ],
  ['Shoulders'],
  ['Triceps'],
)
lift(
  [
    'Lateral raise',
    'Seated lateral raise',
    'Incline lateral raise',
    'Machine lateral raise',
    'Cable lateral raise',
    'Front raise',
    'Seated front raise',
    'Incline front raise',
    'Machine front raise',
    'Cable front raise',
    'Plate front raise',
    'Barbell front raise',
  ],
  ['Shoulders'],
)
lift(['Upright row', 'Dumbbell upright row', 'Cable upright row'], ['Shoulders'], ['Upper back', 'Biceps'])
lift(['Face pull', 'Dumbbell reverse fly', 'Reverse pec deck', 'Prone Y raise'], ['Shoulders', 'Upper back'])

lift(
  [
    'Dumbbell curl',
    'Barbell curl',
    'EZ-bar curl',
    'Cable curl',
    'Machine biceps curl',
    'Preacher curl',
    'Machine preacher curl',
    'Dumbbell preacher curl',
    'Incline dumbbell curl',
    'Seated dumbbell curl',
    'Concentration curl',
    'Spider curl',
    'Single-arm cable curl',
  ],
  ['Biceps'],
  ['Forearms'],
)
lift(['Hammer curl', 'Rope hammer curl'], ['Biceps', 'Forearms'])
lift(['Reverse curl'], ['Forearms'], ['Biceps'])
lift(['Dumbbell wrist curl', 'Reverse dumbbell wrist curl'], ['Forearms'])
lift(
  [
    'Triceps pushdown',
    'Rope pushdown',
    'V-bar pushdown',
    'Reverse-grip pushdown',
    'Single-arm pushdown',
    'Overhead cable triceps extension',
    'Overhead dumbbell triceps extension',
    'Single-arm dumbbell triceps extension',
    'Machine triceps extension',
    'Skull crusher',
    'Dumbbell skull crusher',
    'Dumbbell kickback',
    'Cable kickback',
  ],
  ['Triceps'],
)
lift(
  ['Close-grip bench press', 'Bench dip', 'Machine dip', 'Diamond push-up'],
  ['Triceps'],
  ['Chest', 'Shoulders'],
)
lift(['Dip', 'Weighted dip', 'Assisted dip', 'Ring dip'], ['Triceps', 'Chest'], ['Shoulders'])

lift(
  [
    'Pull-up',
    'Wide-grip pull-up',
    'Narrow-grip pull-up',
    'Neutral-grip pull-up',
    'Weighted pull-up',
    'Assisted pull-up',
    'Chin-up',
    'Weighted chin-up',
    'Assisted chin-up',
    'Lat pulldown',
    'Wide-grip lat pulldown',
    'Close-grip lat pulldown',
    'Neutral-grip lat pulldown',
    'Underhand lat pulldown',
  ],
  ['Lats'],
  ['Biceps', 'Upper back', 'Forearms'],
)
lift(['Straight-arm pulldown'], ['Lats'], ['Triceps'])
lift(
  [
    'Seated cable row',
    'Single-arm dumbbell row',
    'Chest-supported dumbbell row',
    'Machine row',
    'Inverted row',
  ],
  ['Upper back', 'Lats'],
  ['Biceps', 'Shoulders'],
)
lift(['Barbell row', 'Dumbbell row', 'T-bar row'], ['Upper back', 'Lats'], ['Biceps', 'Lower back'])
lift(['Dumbbell shrug', 'Barbell shrug'], ['Upper back'], ['Forearms'])
lift(['Back extension', 'Weighted back extension'], ['Lower back'], ['Glutes', 'Hamstrings'])

lift(
  ['Leg press', '45° leg press', 'Seated leg press', 'Vertical leg press', 'Single-leg press', 'Hack squat'],
  ['Quads'],
  ['Glutes'],
)
lift(
  [
    'Squat',
    'Front squat',
    'Smith machine squat',
    'Box squat',
    'Goblet squat',
    'Dumbbell squat',
    'Bodyweight squat',
  ],
  ['Quads', 'Glutes'],
  ['Adductors', 'Abs'],
)
lift(
  [
    'Split squat',
    'Bulgarian split squat',
    'Dumbbell Bulgarian split squat',
    'Reverse lunge',
    'Dumbbell lunge',
    'Dumbbell reverse lunge',
  ],
  ['Quads', 'Glutes'],
  ['Adductors', 'Hamstrings'],
)
lift(['Leg extension'], ['Quads'])
lift(['Leg curl', 'Seated leg curl', 'Lying leg curl'], ['Hamstrings'])
lift(['Deadlift'], ['Glutes', 'Hamstrings'], ['Lower back', 'Quads', 'Forearms'])
lift(
  ['Romanian deadlift', 'Dumbbell Romanian deadlift'],
  ['Hamstrings', 'Glutes'],
  ['Lower back', 'Forearms'],
)
lift(['Trap bar deadlift'], ['Glutes', 'Quads'], ['Hamstrings', 'Lower back', 'Forearms'])
lift(['Sumo deadlift'], ['Glutes', 'Quads'], ['Adductors', 'Hamstrings', 'Lower back'])
lift(['Hip thrust', 'Glute bridge'], ['Glutes'], ['Hamstrings'])
lift(['Hip abduction'], ['Glutes'])
lift(['Hip adduction', 'Side-lying hip adduction', 'Cable hip adduction'], ['Adductors'])
lift(['Calf raise', 'Seated calf raise', 'Dumbbell calf raise', 'Bodyweight calf raise'], ['Calves'])

lift(
  [
    'Crunch',
    'Sit-up',
    'Bicycle crunch',
    'Decline crunch',
    'Decline sit-up',
    'Decline bicycle crunch',
    'Reverse crunch',
    'Oblique crunch',
    'Cable crunch',
    'Machine crunch',
    'Weighted crunch',
    'Weighted sit-up',
    'Lying leg raise',
    'Russian twist',
    'Dead bug',
  ],
  ['Abs'],
)
lift(['Hanging leg raise', 'Hanging knee raise'], ['Abs'], ['Forearms'])
lift(['Ab wheel rollout'], ['Abs'], ['Lats', 'Shoulders'])
lift(['Bird dog'], ['Abs', 'Lower back'], ['Glutes'])

// An activity can contribute recent work without adding any lifting sets.
// General sports practice and other broad labels lack a clear muscle focus.
activity(['Running', 'Jogging', 'Trail running', 'Treadmill'], ['Quads', 'Calves'], ['Hamstrings', 'Glutes'])
activity(['Walking'], ['Calves'], ['Glutes', 'Quads'])
activity(['Hiking', 'Rucking', 'Stair machine'], ['Quads', 'Glutes'], ['Hamstrings', 'Calves'])
activity(['Cycling', 'Stationary bike', 'Mountain biking', 'Elliptical'], ['Quads'], ['Glutes', 'Hamstrings'])
activity(['Air bike'], ['Quads'], ['Glutes', 'Shoulders', 'Upper back'])
activity(['Sprinting'], ['Hamstrings', 'Glutes'], ['Quads', 'Calves'])
activity(['Rowing'], ['Quads', 'Upper back'], ['Lats', 'Glutes', 'Biceps'])
activity(['Swimming'], ['Lats', 'Shoulders'], ['Triceps', 'Abs'])
activity(['Obstacle course'], ['Quads', 'Glutes'], ['Calves', 'Forearms', 'Lats'])
activity(['Skating', 'Hockey', 'Skiing', 'Snowboarding'], ['Quads', 'Glutes'], ['Adductors', 'Hamstrings'])
activity(['Cross-country skiing'], ['Quads', 'Glutes'], ['Lats', 'Triceps'])
activity(['Jump rope'], ['Calves'], ['Quads', 'Forearms'])
activity(
  ['Basketball', 'Soccer', 'Football', 'Rugby', 'Lacrosse', 'Field hockey', 'Ultimate frisbee'],
  ['Quads', 'Calves'],
  ['Glutes', 'Hamstrings'],
)
activity(['Baseball', 'Softball', 'Cricket', 'Golf'], ['Shoulders', 'Abs'], ['Forearms'])
activity(
  ['Tennis', 'Pickleball', 'Badminton', 'Squash', 'Racquetball', 'Volleyball'],
  ['Shoulders', 'Calves'],
  ['Quads', 'Forearms'],
)
activity(['Boxing', 'Kickboxing'], ['Shoulders', 'Abs'], ['Triceps', 'Calves'])
activity(['Rock climbing'], ['Forearms', 'Lats'], ['Upper back', 'Biceps'])
activity(['Kayaking', 'Surfing'], ['Lats', 'Shoulders'], ['Abs', 'Upper back'])

function aliases(index: Map<string, MovementInfo>, name: string, other: string[]) {
  const item = index.get(key(name))!
  for (const alias of other) index.set(key(alias), item)
}
// Only explicit alternate names are matched. Picker search keywords can
// describe equipment or a body part alone and would overstate activity.
aliases(lifts, 'Bench press', ['Bench', 'Barbell bench press', 'Flat bench press'])
aliases(lifts, 'Squat', ['Back squat', 'Barbell back squat', 'Squats'])
aliases(lifts, 'Dumbbell curl', [
  'Curls',
  'Curl',
  'Biceps curl',
  'Bicep curl',
  'Dumbbell curls',
  'Dumbbell bicep curl',
  'Dumbbell biceps curl',
])
aliases(lifts, 'Hammer curl', ['Hammer curls'])
aliases(lifts, 'Dumbbell wrist curl', ['Wrist curl', 'Seated dumbbell wrist curl'])
aliases(lifts, 'Reverse dumbbell wrist curl', ['Reverse wrist curl', 'Dumbbell wrist extension'])
aliases(lifts, 'Back extension', ['Hyperextension'])
aliases(lifts, 'Weighted back extension', ['Weighted hyperextension'])
aliases(lifts, 'Hip adduction', ['Hip adduction machine', 'Seated hip adduction'])
aliases(lifts, 'Cable hip adduction', ['Standing cable hip adduction'])
aliases(lifts, 'Dip', ['Dips'])
aliases(lifts, 'Pull-up', ['Pullups', 'Pull ups', 'Pullup'])
aliases(lifts, 'Chin-up', ['Chinups', 'Chin ups', 'Chinup'])
aliases(lifts, 'Push-up', ['Pushups', 'Push ups', 'Pushup'])
aliases(lifts, 'Crunch', ['Crunches'])
aliases(lifts, 'Sit-up', ['Situps', 'Sit ups', 'Situp'])
aliases(lifts, 'Lateral raise', ['Dumbbell lateral raise', 'Lateral raises'])
aliases(lifts, 'Front raise', ['Dumbbell front raise'])
aliases(activities, 'Stair machine', [
  'Stairs',
  'Stair stepper',
  'Stairmaster',
  'Stair master',
  'Stair climbing',
  'Stair climber',
  'Stairclimber',
  'Stare machine',
  'Stepper',
])
aliases(activities, 'Walking', ['Walk', 'Brisk walk', 'Outdoor walk', 'Indoor walk'])
aliases(activities, 'Running', ['Run', 'Indoor run', 'Outdoor run', 'Road run'])
aliases(activities, 'Jogging', ['Jog'])
aliases(activities, 'Sprinting', ['Sprints', 'Sprint'])
aliases(activities, 'Cycling', ['Biking', 'Bike', 'Bicycle', 'Road bike'])
aliases(activities, 'Stationary bike', ['Exercise bike', 'Spin', 'Indoor cycling'])
aliases(activities, 'Rowing', ['Rowing machine', 'Rower'])
aliases(activities, 'Elliptical', ['Eliptical', 'Cross trainer'])
aliases(activities, 'Hockey', ['Ice hockey'])

function findActivity(name: string) {
  return activities.get(key(name).replace(/ (practice|training|game|match|race)$/, ''))
}
export function involved(name: string): Roles {
  const hit = lifts.get(key(name)) ?? findActivity(name)
  return hit ? { primary: [...hit.primary], secondary: [...hit.secondary] } : { primary: [], secondary: [] }
}

function seconds(entry: Entry) {
  if (!entry.amount || entry.amount < 0) return
  const unit = entry.unit?.trim().toLowerCase() ?? ''
  if (/^(h|hr|hrs|hours?)$/.test(unit)) return entry.amount * 3600
  if (/^(min|mins|minutes?)$/.test(unit)) return entry.amount * 60
  if (/^(s|sec|seconds?)$/.test(unit)) return entry.amount
}

// This is a training log heuristic. The inputs are completed work and its age.
// Missing evidence is distinct from the score of a lightly trained area.
export function recovery(log: Log, today = day()): RecoveryRow[] {
  const end = dayNumber(today)
  const byMuscle = new Map(
    muscles.map((muscle) => [muscle, { load: 0, sets: 0, sources: new Map<string, number>() }]),
  )
  function add(item: MovementInfo | undefined, age: number, load: number, sets = 0) {
    if (!item || !(load > 0)) return
    const adjusted = 12 * load * 0.65 ** age
    function apply(muscle: Muscle, amount: number, name: string) {
      const row = byMuscle.get(muscle)!
      row.load += amount
      row.sets += sets
      row.sources.set(name, Math.min(age, row.sources.get(name) ?? Infinity))
    }
    for (const muscle of item.primary) apply(muscle, adjusted, item.name)
    for (const muscle of item.secondary) apply(muscle, adjusted / 2, item.name)
  }
  function timed(name: string, age: number, seconds?: number) {
    add(findActivity(name), age, seconds != null ? Math.min(4, seconds / 900) : 0.5)
  }
  for (const w of log.workouts) {
    if (w.active) continue
    const age = end - dayNumber(w.date)
    if (!(age >= 0 && age < 7)) continue
    if (w.activity) {
      timed(w.name, age, loggedSeconds(w))
      continue
    }
    // An exercise repeated by name in the same session is one weak signal.
    // If it also has actual work, use only the recorded work for that exercise.
    const named = new Set<MovementInfo>()
    const performed = new Set<MovementInfo>()
    for (const m of recordedMovements(w)) {
      const item = lifts.get(key(m.name)) ?? findActivity(m.name)
      if (!item) continue
      if (m.completedSeconds) {
        performed.add(item)
        timed(m.name, age, m.completedSeconds)
        continue
      }
      const work = m.sets.filter((s) => s.type !== 'warmup')
      const sets = work.length + (m.unmeasured ?? 0)
      if (!sets) {
        if (
          !m.sets.length &&
          m.target == null &&
          m.targetSeconds == null &&
          m.weight == null &&
          m.step == null
        )
          named.add(item)
        continue
      }
      const load = work.reduce(
        (n, s) => n + (s.rir == null ? 1 : 1.2 - 0.1 * Math.min(4, Math.max(0, s.rir))),
        m.unmeasured ?? 0,
      )
      performed.add(item)
      add(lifts.get(key(m.name)), age, load, sets)
    }
    for (const item of named) if (!performed.has(item)) add(item, age, 0.5)
  }
  for (const e of log.entries) {
    if (e.kind !== 'activity' || e.status === 'skipped' || e.status === 'planned') continue
    const age = end - dayNumber(e.date)
    if (age >= 0 && age < 7) timed(e.name, age, seconds(e))
  }
  return muscles.map((muscle) => {
    const row = byMuscle.get(muscle)!
    const sources = [...row.sources].sort(([a, i], [b, j]) => i - j || a.localeCompare(b))
    return {
      muscle,
      score: Math.max(0, Math.round(100 - row.load)),
      daysAgo: sources[0]?.[1],
      sets: row.sets,
      sources: sources.map(([name]) => name),
    }
  })
}

export function exerciseReadiness(name: string, rows: RecoveryRow[]): number {
  const { primary, secondary } = involved(name)
  let score = 100
  for (const row of rows) {
    if (primary.includes(row.muscle)) score = Math.min(score, row.score)
    else if (secondary.includes(row.muscle)) score = Math.min(score, (row.score + 100) / 2)
  }
  return Math.round(score)
}
