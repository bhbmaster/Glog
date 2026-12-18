import type { Load } from './model'
import { involved } from './recovery'

export type Exercise = { name: string; area: string; load: Load; aliases: string[] }
export const areas = ['Arms', 'Back', 'Chest', 'Shoulders', 'Legs', 'Abs']

// Each exercise has one shelf in the picker. Additional muscle, equipment and
// grip terms are search aids. History continues to use the saved name and load.
function family(area: string, ...terms: string[]) {
  return (name: string, load: Load, ...aliases: string[]): Exercise => ({
    name,
    area,
    load,
    aliases: [...terms, ...aliases],
  })
}
const chest = family('Chest', 'pecs')
const back = family('Back')
const pull = family('Back', 'lats', 'biceps')
const curl = family('Arms', 'biceps')
const wrist = family('Arms', 'forearms', 'bench')
const triceps = family('Arms', 'triceps')
const shoulder = family('Shoulders', 'delts')
const press = family('Shoulders', 'delts', 'triceps', 'vertical press', 'vertical arm raise', 'overhead')
const side = family('Shoulders', 'delts', 'side arm raise')
const front = family('Shoulders', 'delts', 'vertical arm raise', 'anterior')
const legs = family('Legs')
const quads = family('Legs', 'quads')
const hinge = family('Legs', 'glutes', 'hamstrings')
const abs = family('Abs', 'core')

// 'each' counts a pair of dumbbells. Single-arm, shared dumbbell and machine
// work uses the total resistance for the recorded reps.
export const catalog: Exercise[] = [
  chest('Bench press', 'total', 'barbell bench press', 'flat bench', 'triceps'),
  curl('Dumbbell curl', 'each', 'dumbbell biceps curl', 'alternating'),
  pull('Pull-up', 'bodyweight', 'overhand', 'pronated'),
  quads('Leg press', 'total', 'machine', 'glutes'),
  press('Shoulder press', 'total'),
  quads('Squat', 'total', 'barbell back squat', 'glutes'),
  triceps('Dip', 'bodyweight', 'parallel bar dip', 'chest dip'),
  abs('Crunch', 'bodyweight', 'ab crunch', 'curl-up'),
  hinge('Deadlift', 'total', 'conventional', 'barbell', 'back'),
  side('Lateral raise', 'each', 'dumbbell lateral raise', 'standing'),
  back('Barbell row', 'total', 'bent-over row', 'lats'),
  front(
    'Front raise',
    'each',
    'dumbbell front raise',
    'vertical raise',
    'shoulder arm vertical raise',
    'standing',
  ),

  curl('Barbell curl', 'total', 'straight bar curl'),
  curl('Hammer curl', 'each', 'dumbbell hammer curl', 'neutral grip'),
  curl('EZ-bar curl', 'total', 'EZ curl'),
  curl('Cable curl', 'total', 'straight bar'),
  curl('Rope hammer curl', 'total', 'cable'),
  curl('Machine biceps curl', 'total', 'machine curl'),
  curl('Preacher curl', 'total', 'EZ bar', 'bench'),
  curl('Machine preacher curl', 'total'),
  curl('Dumbbell preacher curl', 'total', 'single arm', 'bench'),
  curl('Incline dumbbell curl', 'each', 'bench', 'seated'),
  curl('Seated dumbbell curl', 'each', 'bench'),
  curl('Concentration curl', 'total', 'single arm dumbbell', 'bench', 'seated'),
  curl('Reverse curl', 'total', 'barbell', 'overhand', 'forearms'),
  curl('Spider curl', 'total', 'barbell', 'incline bench'),
  curl('Single-arm cable curl', 'total', 'unilateral'),
  wrist('Dumbbell wrist curl', 'each', 'wrist flexion', 'palms up'),
  wrist('Reverse dumbbell wrist curl', 'each', 'reverse wrist curl', 'wrist extension', 'palms down'),
  triceps('Triceps pushdown', 'total', 'cable pressdown', 'straight bar'),
  triceps('Rope pushdown', 'total', 'cable pressdown'),
  triceps('V-bar pushdown', 'total', 'cable pressdown'),
  triceps('Reverse-grip pushdown', 'total', 'cable pressdown', 'underhand'),
  triceps('Single-arm pushdown', 'total', 'cable pressdown'),
  triceps('Overhead cable triceps extension', 'total', 'rope'),
  triceps('Overhead dumbbell triceps extension', 'total', 'two hands one dumbbell'),
  triceps('Single-arm dumbbell triceps extension', 'total', 'overhead'),
  triceps('Machine triceps extension', 'total', 'seated'),
  triceps('Skull crusher', 'total', 'lying triceps extension', 'EZ bar', 'barbell', 'bench'),
  triceps('Dumbbell skull crusher', 'each', 'lying triceps extension', 'bench'),
  triceps('Dumbbell kickback', 'total', 'single arm', 'bench'),
  triceps('Cable kickback', 'total', 'single arm'),
  triceps('Close-grip bench press', 'total', 'barbell', 'chest'),
  triceps('Bench dip', 'bodyweight', 'seated'),
  triceps('Weighted dip', 'added', 'parallel bars', 'chest'),
  triceps('Assisted dip', 'assisted', 'machine'),
  triceps('Machine dip', 'total', 'seated triceps press'),
  triceps('Ring dip', 'bodyweight', 'gymnastic rings'),
  triceps('Diamond push-up', 'bodyweight', 'close grip'),

  pull('Wide-grip pull-up', 'bodyweight', 'wide pull-up', 'overhand', 'pronated'),
  pull('Narrow-grip pull-up', 'bodyweight', 'narrow pull-up', 'overhand', 'pronated'),
  pull('Neutral-grip pull-up', 'bodyweight', 'neutral pull-up', 'parallel grip', 'hammer grip'),
  pull('Chin-up', 'bodyweight', 'underhand pull-up', 'supinated', 'reverse grip'),
  pull('Weighted pull-up', 'added'),
  pull('Assisted pull-up', 'assisted', 'machine'),
  pull('Weighted chin-up', 'added', 'underhand'),
  pull('Assisted chin-up', 'assisted', 'machine', 'underhand'),
  pull('Lat pulldown', 'total', 'cable', 'machine'),
  pull('Wide-grip lat pulldown', 'total', 'cable'),
  pull('Close-grip lat pulldown', 'total', 'cable', 'V bar'),
  pull('Neutral-grip lat pulldown', 'total', 'cable', 'parallel grip'),
  pull('Underhand lat pulldown', 'total', 'cable', 'reverse grip'),
  back('Straight-arm pulldown', 'total', 'cable pullover', 'lats'),
  back('Seated cable row', 'total', 'low row', 'machine', 'lats'),
  back('Dumbbell row', 'each', 'bent over', 'lats'),
  back('Single-arm dumbbell row', 'total', 'bench', 'lats'),
  back('Chest-supported dumbbell row', 'each', 'incline bench', 'lats'),
  back('Machine row', 'total', 'seated', 'chest supported', 'lats'),
  back('T-bar row', 'total', 'landmine row', 'lats'),
  back('Inverted row', 'bodyweight', 'Australian pull-up', 'lats'),
  back('Back extension', 'bodyweight', 'hyperextension', 'lower back', 'bench'),
  back('Weighted back extension', 'added', 'weighted hyperextension', 'plate', 'dumbbell', 'bench'),
  back('Dumbbell shrug', 'each', 'traps', 'shoulders'),
  back('Barbell shrug', 'total', 'traps', 'shoulders'),

  chest('Incline bench press', 'total', 'barbell'),
  chest('Decline bench press', 'total', 'barbell'),
  chest('Dumbbell bench press', 'each', 'flat'),
  chest('Incline dumbbell press', 'each', 'bench'),
  chest('Decline dumbbell press', 'each', 'bench'),
  chest('Dumbbell floor press', 'each'),
  chest('Chest press', 'total', 'machine', 'seated'),
  chest('Incline chest press', 'total', 'machine'),
  chest('Smith machine bench press', 'total'),
  chest('Dumbbell fly', 'each', 'bench'),
  chest('Incline dumbbell fly', 'each', 'bench'),
  chest('Cable fly', 'total', 'cable crossover'),
  chest('Pec deck', 'total', 'machine chest fly', 'butterfly'),
  chest('Push-up', 'bodyweight', 'press-up'),
  chest('Incline push-up', 'bodyweight', 'bench'),
  chest('Decline push-up', 'bodyweight', 'feet elevated', 'feet raised', 'elevated feet push-up'),

  press('Overhead press', 'total', 'barbell shoulder press', 'military press', 'standing'),
  press('Dumbbell shoulder press', 'each', 'standing'),
  press('Seated dumbbell shoulder press', 'each', 'bench'),
  press('Seated barbell shoulder press', 'total', 'bench'),
  press('Machine shoulder press', 'total', 'seated'),
  press('Smith machine shoulder press', 'total', 'seated', 'bench'),
  press('Arnold press', 'each', 'dumbbell', 'seated', 'bench'),
  side('Seated lateral raise', 'each', 'dumbbell', 'bench'),
  side('Incline lateral raise', 'total', 'single arm dumbbell', 'bench'),
  side('Machine lateral raise', 'total', 'seated'),
  side('Cable lateral raise', 'total', 'single arm'),
  front('Seated front raise', 'each', 'dumbbell', 'bench'),
  front('Incline front raise', 'each', 'dumbbell', 'bench'),
  front('Machine front raise', 'total', 'seated'),
  front('Cable front raise', 'total', 'single arm'),
  front('Plate front raise', 'total', 'weight plate'),
  front('Barbell front raise', 'total'),
  shoulder('Upright row', 'total', 'vertical arm raise', 'barbell', 'traps'),
  shoulder('Dumbbell upright row', 'each', 'vertical arm raise', 'traps'),
  shoulder('Cable upright row', 'total', 'vertical arm raise', 'traps'),
  shoulder('Face pull', 'total', 'rear delt', 'cable rope', 'upper back'),
  shoulder('Dumbbell reverse fly', 'each', 'rear delt fly', 'bent over'),
  shoulder('Reverse pec deck', 'total', 'machine reverse fly', 'rear delt fly'),
  shoulder('Prone Y raise', 'bodyweight', 'upper back'),
  shoulder('Pike push-up', 'bodyweight'),

  quads('45° leg press', 'total', 'angled', 'sled', 'plate loaded', 'machine', 'incline', 'glutes'),
  quads('Seated leg press', 'total', 'horizontal', 'machine', 'glutes'),
  quads('Vertical leg press', 'total', 'machine', 'glutes'),
  quads('Single-leg press', 'total', 'machine', 'unilateral'),
  quads('Front squat', 'total', 'barbell'),
  quads('Hack squat', 'total', 'machine'),
  quads('Smith machine squat', 'total'),
  quads('Box squat', 'total', 'barbell'),
  quads('Goblet squat', 'total', 'dumbbell', 'kettlebell'),
  quads('Dumbbell squat', 'each'),
  quads('Bodyweight squat', 'bodyweight', 'air squat'),
  quads('Split squat', 'bodyweight'),
  quads('Bulgarian split squat', 'bodyweight', 'rear foot elevated', 'bench'),
  quads('Dumbbell Bulgarian split squat', 'each', 'rear foot elevated', 'bench'),
  quads('Reverse lunge', 'bodyweight'),
  quads('Dumbbell lunge', 'each', 'walking'),
  quads('Dumbbell reverse lunge', 'each'),
  quads('Leg extension', 'total', 'machine', 'seated'),
  legs('Leg curl', 'total', 'machine', 'hamstring curl'),
  legs('Seated leg curl', 'total', 'machine', 'hamstring curl'),
  legs('Lying leg curl', 'total', 'machine', 'hamstring curl', 'prone'),
  hinge('Romanian deadlift', 'total', 'barbell'),
  hinge('Dumbbell Romanian deadlift', 'each'),
  hinge('Trap bar deadlift', 'total', 'hex bar'),
  hinge('Sumo deadlift', 'total', 'barbell'),
  hinge('Hip thrust', 'total', 'barbell', 'bench'),
  hinge('Glute bridge', 'bodyweight'),
  legs('Hip abduction', 'total', 'machine', 'outer thigh', 'glutes'),
  legs('Hip adduction', 'total', 'machine', 'inner thigh'),
  legs('Side-lying hip adduction', 'bodyweight', 'inner thigh lift', 'floor'),
  legs('Cable hip adduction', 'total', 'inner thigh', 'standing', 'ankle strap'),
  legs('Calf raise', 'total', 'machine', 'standing'),
  legs('Seated calf raise', 'total', 'machine'),
  legs('Dumbbell calf raise', 'each'),
  legs('Bodyweight calf raise', 'bodyweight'),

  abs('Sit-up', 'bodyweight'),
  abs('Bicycle crunch', 'bodyweight', 'bike', 'obliques', 'alternating'),
  abs('Decline crunch', 'bodyweight', 'decline bench curl-up'),
  abs('Decline sit-up', 'bodyweight', 'bench', 'leaning back'),
  abs('Decline bicycle crunch', 'bodyweight', 'bench', 'bike', 'obliques', 'alternating'),
  abs('Reverse crunch', 'bodyweight'),
  abs('Oblique crunch', 'bodyweight', 'side crunch'),
  abs('Cable crunch', 'total', 'kneeling', 'rope'),
  abs('Machine crunch', 'total', 'seated'),
  abs('Weighted crunch', 'added', 'plate'),
  abs('Weighted sit-up', 'added', 'plate'),
  abs('Hanging leg raise', 'bodyweight'),
  abs('Hanging knee raise', 'bodyweight'),
  abs('Lying leg raise', 'bodyweight', 'floor'),
  abs('Russian twist', 'bodyweight', 'obliques'),
  abs('Ab wheel rollout', 'bodyweight', 'roller'),
  abs('Dead bug', 'bodyweight'),
  abs('Bird dog', 'bodyweight'),
]

export const names = catalog.map((e) => e.name)

const synonyms = new Map(
  Object.entries({
    db: 'dumbbell',
    dumbell: 'dumbbell',
    dumbel: 'dumbbell',
    bb: 'barbell',
    kb: 'kettlebell',
    ohp: 'overhead press',
    rdl: 'romanian deadlift',
    bw: 'bodyweight',
    pullup: 'pull up',
    chinup: 'chin up',
    situp: 'sit up',
    pushup: 'push up',
    legpress: 'leg press',
    skullcrusher: 'skull crusher',
    pressdown: 'pushdown',
    close: 'narrow',
    one: 'single',
    abdominal: 'ab',
    delt: 'deltoid',
    quadricep: 'quad',
    bicept: 'bicep',
    tricept: 'tricep',
    shoudler: 'shoulder',
    laterl: 'lateral',
    verticle: 'vertical',
    vertial: 'vertical',
    squatt: 'squat',
    flye: 'fly',
    flie: 'fly',
    calve: 'calf',
  }),
)

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\b(pull|push|press) down/g, '$1down')
    .replace(/\b(body weight|dumb bell|bar bell|dead lift)/g, (s) => s.replace(' ', ''))
    .replace(/\bdegrees?\b/g, '')
    .trim()
    .split(/\s+/)
    .map((token) => {
      const word = token.replace(/(ss|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1')
      return synonyms.get(word) ?? word
    })
    .join(' ')
}

function index(name: string, aliases: string[] = []) {
  const title = normalize(name)
  const terms = aliases.map(normalize)
  return { title, terms, words: [title, ...terms].join(' ').split(' ') }
}
const indexed = catalog.map((exercise) => ({
  exercise,
  ...index(exercise.name, [
    exercise.area,
    ...involved(exercise.name).primary,
    ...exercise.aliases,
    ...(exercise.load === 'bodyweight' ? ['bodyweight'] : []),
  ]),
}))
const byName = new Map(indexed.map((row) => [row.title, row]))
const areaTerms = new Set(areas.map(normalize))

// A picker ranking hint only. Never merge training records by search terms.
export function sameTitle(a: string, b: string): boolean {
  return normalize(a) === normalize(b)
}

export function loadFor(name: string): Load {
  return byName.get(normalize(name))?.exercise.load ?? 'total'
}

function rank(row: ReturnType<typeof index>, query: string) {
  if (!query) return 1
  if (row.title === query) return 6
  if (areaTerms.has(query)) return row.terms.includes(query) ? 5 : 0
  if (row.title.startsWith(query)) return 5
  if (row.title.includes(' ' + query)) return 4
  if (row.terms.includes(query)) return 3
  const parts = query.split(' ')
  if (!parts.every((part) => row.words.some((w) => w.startsWith(part)))) return 0
  return parts.every((part) => row.title.includes(part)) ? 2 : 1
}

export function searchExercises(query: string, area?: string): Exercise[] {
  const q = normalize(query)
  const filter = area?.toLowerCase()
  return indexed
    .filter(({ exercise }) => !filter || filter === 'all' || exercise.area.toLowerCase() === filter)
    .map((row) => ({ exercise: row.exercise, score: rank(row, q) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ exercise }) => exercise)
}

export function matchesExercise(name: string, query: string): boolean {
  return rank(byName.get(normalize(name)) ?? index(name), normalize(query)) > 0
}
