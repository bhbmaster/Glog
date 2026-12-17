import { catalog } from './exercises'
import { convert, volume, type AnnualReport, type Movement, type Session, type Unit } from './model'
import { dayNumber, loggedSeconds, movementKey } from './stats'

const byName = new Map(catalog.map((e) => [e.name.toLowerCase(), e.area]))
const equipment = new Map([
  ['dumbbell', 'Dumbbells'],
  ['barbell', 'Barbell'],
  ['cable', 'Cable'],
  ['machine', 'Machine'],
  ['kettlebell', 'Kettlebell'],
  ['trap bar', 'Trap bar'],
  ['ez-bar', 'EZ-bar'],
])

function loadName(m: Movement) {
  return m.name.trim() + (m.load === 'each' ? ' · per hand' : m.load === 'added' ? ' · added' : '')
}

type Compare = {
  reps: number
  first: string
  latest: string
  days: number
  from: number
  to: number
}
type Lift = { name: string; loads: Map<number, Compare> }

// Keep the heaviest working set of each rep count on each boundary date.
// Multiple sessions on the same day do not establish a trend.
function measure(lift: Lift, date: string, reps: number, weight: number) {
  const pair = lift.loads.get(reps)
  if (!pair) {
    lift.loads.set(reps, { reps, first: date, latest: date, days: 1, from: weight, to: weight })
    return
  }
  if (pair.first === date) pair.from = Math.max(pair.from, weight)
  if (pair.latest === date) pair.to = Math.max(pair.to, weight)
  else {
    pair.latest = date
    pair.days++
    pair.to = weight
  }
}

function gains(lifts: Map<string, Lift>) {
  const results = []
  for (const { name, loads } of lifts.values()) {
    // Choose the most frequently repeated rep count before looking at
    // improvement. Avoid picking a rare rep range just because it rose.
    const pair = [...loads.values()].sort(
      (a, b) => b.days - a.days || b.latest.localeCompare(a.latest) || a.reps - b.reps,
    )[0]
    if (pair.days < 2 || !pair.from) continue
    const { reps, from, to } = pair
    const percent = Math.round((to / from - 1) * 1000) / 10
    if (percent > 0 && Number.isFinite(percent))
      results.push({ name: name + ' · ' + reps + (reps === 1 ? ' rep' : ' reps'), from, to, percent })
  }
  return results.sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name)).slice(0, 5)
}

function most(counts: Map<string, number>) {
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0]
}

function calendarReport(list: Session[], year: number, through: number, unit: Unit): AnnualReport {
  const months: { month: number; workouts: number; volume?: number }[] = Array.from(
    { length: through },
    (_, i) => ({
      month: i + 1,
      workouts: 0,
    }),
  )
  const report: AnnualReport = {
    id: 'local:' + year,
    source: 'Glog',
    year,
    unit,
    months,
    workouts: list.length,
  }
  const exerciseNames = new Map<string, string>()
  const exerciseSets = new Map<string, number>()
  const gearSets = new Map<string, number>()
  const areaVolume = new Map<string, number>()
  const lifts = new Map<string, Lift>()
  let previousWeek: number | undefined
  let streak = 0,
    timed = 0,
    seconds = 0,
    caloric = 0,
    weighted = 0
  for (const session of list) {
    const { date } = session
    const month = months[Number(date.slice(5, 7)) - 1]
    month.workouts++
    // The epoch was a Thursday. Group source dates into Monday–Sunday weeks.
    const week = Math.floor((dayNumber(date) + 3) / 7)
    if (week !== previousWeek) {
      streak = previousWeek === week - 1 ? streak + 1 : 1
      report.streakWeeks = Math.max(report.streakWeeks ?? 0, streak)
      previousWeek = week
    }
    const duration = loggedSeconds(session)
    if (duration != null) {
      seconds += duration
      timed++
    }
    if (session.activity?.calories != null) {
      report.calories = (report.calories ?? 0) + session.activity.calories
      caloric++
    }
    let hasVolume = false
    for (const m of session.exercises) {
      const name = m.name.trim().toLowerCase()
      const work = m.sets.filter((s) => s.type !== 'warmup')
      const count = work.length + (m.unmeasured ?? 0)
      if (!count) continue
      if (!exerciseNames.has(name)) exerciseNames.set(name, m.name.trim())
      exerciseSets.set(name, (exerciseSets.get(name) ?? 0) + count)
      // Equipment aliases in the picker can be ambiguous. Only count
      // equipment explicitly named in the exercise title.
      const item = name.match(/\b(dumbbell|barbell|cable|machine|kettlebell|trap bar|ez-bar)s?\b/)?.[1]
      const gear = item && equipment.get(item)
      if (gear) gearSets.set(gear, (gearSets.get(gear) ?? 0) + count)
      if (!work.length || m.load === 'assisted' || m.load === 'bodyweight') continue
      const key = movementKey(m)
      const lift = lifts.get(key) ?? { name: loadName(m), loads: new Map() }
      lifts.set(key, lift)
      const area = byName.get(name) ?? 'Uncategorized'
      hasVolume = true
      for (const set of work) {
        const amount = volume(m, set, unit)
        report.volume = (report.volume ?? 0) + amount
        month.volume = (month.volume ?? 0) + amount
        areaVolume.set(area, (areaVolume.get(area) ?? 0) + amount)
        const weight = convert(set.weight, m.unit, unit)
        if (weight > (report.bestRep?.weight ?? 0)) report.bestRep = { name: lift.name, weight }
        measure(lift, date, set.reps, weight)
      }
    }
    if (hasVolume) weighted++
  }
  if (timed) report.hours = seconds / 3600
  const top = most(exerciseSets)
  if (top) report.topExercise = { name: exerciseNames.get(top[0])!, sets: top[1] }
  const gear = most(gearSets)
  if (gear) report.topEquipment = { name: gear[0], uses: gear[1] }
  const changes = gains(lifts)
  if (changes.length) report.gains = changes
  const total = report.volume
  if (total && (areaVolume.size > 1 || !areaVolume.has('Uncategorized'))) {
    report.muscles = [...areaVolume]
      .filter(([, value]) => value > 0)
      .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .map(([name, volume]) => ({ name, volume, percent: (volume / total) * 100 }))
  }
  const measured = (label: string, n: number) =>
    n && label + ' in ' + n + '/' + list.length + (list.length === 1 ? ' workout.' : ' workouts.')
  const coverage = [
    measured('Time', timed),
    measured('Volume', weighted),
    measured('Calories', caloric),
  ].filter(Boolean)
  if (coverage.length) report.note = coverage.join(' ')
  return report
}

// Calculated solely from completed sessions. Imported recaps are separate
// snapshots, never a source of additional workouts or missing measurements.
export function localReports(sessions: Session[], unit: Unit): AnnualReport[] {
  const years = new Map<number, Session[]>()
  const complete = sessions
    .filter((s) => !s.active)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  for (const session of complete) {
    const year = Number(session.date.slice(0, 4))
    const rows = years.get(year) ?? []
    rows.push(session)
    years.set(year, rows)
  }
  return [...years]
    .reverse()
    .map(([year, rows], i) =>
      calendarReport(rows, year, i ? 12 : Number(rows.at(-1)!.date.slice(5, 7)), unit),
    )
}
