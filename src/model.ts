export type Unit = 'lb' | 'kg'
export type Load = 'total' | 'each' | 'added' | 'assisted' | 'bodyweight'
export type LiftSet = {
  id: string
  weight: number
  reps: number
  // Completed in a batch at confirmed values. Individual timestamps may be absent.
  planned?: boolean
  time?: string
  type?: 'work' | 'warmup'
  seconds?: number
  watts?: number
  effort?: number
  rir?: number
  note?: string
}
export type Movement = {
  name: string
  unit: Unit
  load?: Load
  sets: LiftSet[]
  // Additional completed sets that have no individual row in sets.
  unmeasured?: number
  targetSeconds?: number
  completedSeconds?: number
  target?: number
  reps?: number
  weight?: number
  step?: number
  group?: string
  note?: string
}
export type ActivityDetails = {
  category: 'cardio' | 'sport'
  mode?: 'practice' | 'game' | 'race' | 'training'
  distance?: number
  distanceUnit?: 'mi' | 'km' | 'm' | 'yd'
  calories?: number
  avgHeartRate?: number
  effort?: number
  elevation?: number
  elevationUnit?: 'ft' | 'm'
  steps?: number
  floors?: number
  level?: number
  intervals?: number
  watts?: number
}
export type Session = {
  id: string
  date: string
  name: string
  exercises: Movement[]
  activity?: ActivityDetails
  start?: string
  end?: string
  seconds?: number
  note?: string
  source?: string
  updated?: string
  block?: string
  active?: boolean
  current?: number
  pausedAt?: string
  pausedSeconds?: number
  restAt?: string
}
export type Entry = {
  id: string
  date: string
  kind: 'meal' | 'supplement' | 'lab' | 'body' | 'sleep' | 'note' | 'cycle' | 'activity'
  name: string
  time?: string
  endDate?: string
  amount?: number
  unit?: string
  calories?: number
  protein?: number
  carbs?: number
  fat?: number
  fiber?: number
  nutritionSources?: Partial<
    Record<
      'calories' | 'protein' | 'carbs' | 'fat' | 'fiber',
      'manual' | 'label' | 'estimate' | 'USDA' | 'mixed'
    >
  >
  lab?: string
  range?: string
  method?: string
  flag?: string
  status?: 'taken' | 'skipped' | 'planned'
  note?: string
  estimated?: boolean
  updated?: string
  source?: string
  qualifier?: string
}
export type Routine = {
  id: string
  name: string
  exercises: Movement[]
  block?: string
  note?: string
  updated?: string
}
export type GymProfile = { id: string; name: string; gear: string[] }
export type Settings = {
  unit: Unit
  rest: number
  barLb: number
  barKg: number
  displayName?: string
  aiModel?: string
  goal?: string
  days?: number
  minutes?: number
  equipment?: string
  gyms?: GymProfile[]
  gymId?: string
  hidePrivate?: boolean
  skipSquats?: boolean
  experience?: string
  exclude?: string[]
  prefer?: string[]
  pinnedRoutine?: string
  weeklyGoal?: number
  focus?: string
}
// A snapshot from an annual report is separate from the dated workout ledger.
export type AnnualReport = {
  id: string
  source: string
  year: number
  workouts?: number
  hours?: number
  calories?: number
  streakWeeks?: number
  volume?: number
  unit?: Unit
  months?: { month: number; workouts?: number; volume?: number }[]
  gains?: { name: string; from?: number; to?: number; percent?: number }[]
  muscles?: { name: string; score?: number; start?: number; volume?: number; percent?: number }[]
  bestRep?: { name: string; weight: number }
  topExercise?: { name: string; sets?: number }
  topEquipment?: { name: string; uses?: number }
  note?: string
}
export type Log = {
  glog: 1
  reports: AnnualReport[]
  workouts: Session[]
  entries: Entry[]
  routines: Routine[]
  settings: Settings
  deleted: Record<string, string>
}
export type Update = (fn: (log: Log) => void) => boolean
export type Props = { log: Log; update: Update; toast: (msg: string) => void }
export type Start = (r: Routine | Session) => void
export function uid() {
  return crypto.randomUUID()
}
// The source calendar day is authoritative. Within it, compare absolute times
// so offsets on imported sessions do not change which session is most recent.
export function newestSession(a: Pick<Session, 'date' | 'start'>, b: Pick<Session, 'date' | 'start'>) {
  return (
    b.date.localeCompare(a.date) ||
    (a.start && b.start ? Date.parse(b.start) - Date.parse(a.start) : Number(!!b.start) - Number(!!a.start))
  )
}
export function day(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function iso() {
  return new Date().toISOString()
}
export function blank(): Log {
  return {
    glog: 1,
    reports: [],
    workouts: [],
    entries: [],
    routines: [],
    settings: { unit: 'lb', rest: 120, barLb: 45, barKg: 20 },
    deleted: {},
  }
}
export function kg(w: number, u: Unit) {
  return u === 'kg' ? w : w * 0.45359237
}
export function convert(w: number, u: Unit, to: Unit) {
  return u === to ? w : to === 'kg' ? kg(w, u) : w / 0.45359237
}
export function volume(m: Movement, s: LiftSet, to = m.unit) {
  return ['assisted', 'bodyweight'].includes(m.load || '')
    ? 0
    : convert(s.weight, m.unit, to) * s.reps * (m.load === 'each' ? 2 : 1)
}
export function match(a: Movement, b: Movement) {
  return (
    a.name.toLowerCase().trim() === b.name.toLowerCase().trim() && (a.load || 'total') === (b.load || 'total')
  )
}
