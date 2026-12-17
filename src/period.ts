import { newestSession, type Session, type Unit } from './model'
import { loggedSeconds, sessionSummary, shift, unmeasuredSets } from './stats'

function period(list: Session[], end: string, unit: Unit) {
  let measured = 0,
    extra = 0,
    reps = 0,
    volume = 0,
    seconds = 0,
    timed = 0,
    weighted = 0
  for (const session of list) {
    const summary = sessionSummary(session, unit)
    measured += summary.sets
    extra += unmeasuredSets(session)
    reps += summary.reps
    volume += summary.volume
    for (const m of session.exercises) {
      if (m.load === 'assisted' || m.load === 'bodyweight') continue
      weighted += m.sets.filter((s) => s.type !== 'warmup').length
    }
    const duration = loggedSeconds(session)
    if (duration != null) {
      timed++
      seconds += duration
    }
  }
  return {
    list: list.sort(newestSession),
    start: shift(end, -27),
    end,
    days: new Set(list.map((s) => s.date)).size,
    sets: measured + extra || undefined,
    reps: measured ? reps : undefined,
    volume: weighted ? volume : undefined,
    seconds: timed ? seconds : undefined,
    measured,
    weighted,
    timed,
  }
}

// Anchor both intervals to the latest completed workout, even for an old import.
// No sessions in a period means no evidence of reps, duration or external weight.
export function comparePeriods(sessions: Session[], unit: Unit) {
  const complete = sessions.filter((s) => !s.active)
  const end = complete.reduce((last, s) => (s.date > last ? s.date : last), '')
  if (!end) return
  const split = shift(end, -27)
  if (!complete.some((s) => s.date < split)) return
  const start = shift(end, -55)
  return {
    previous: period(
      complete.filter((s) => s.date >= start && s.date < split),
      shift(end, -28),
      unit,
    ),
    current: period(
      complete.filter((s) => s.date >= split),
      end,
      unit,
    ),
  }
}

export type Period = ReturnType<typeof period>
