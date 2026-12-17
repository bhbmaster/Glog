import { day, type Session, type Settings } from './model'
import { dayNumber, shift } from './stats'

// Count source calendar dates in Monday–Sunday weeks, even across DST and New Year.
const weekOf = (date: string) => Math.floor((dayNumber(date) + 3) / 7)

export function weeklyProgress(sessions: Session[], settings: Settings, today = day(), isDemo = false) {
  const goal = Math.min(7, Math.max(1, settings.weeklyGoal ?? settings.days ?? 3))
  const trained = new Set<string>()
  const counts = new Map<number, number>()
  let latest = ''
  for (const { active, date } of sessions) {
    if (active || (!isDemo && date > today) || trained.has(date)) continue
    if (date > latest) latest = date
    trained.add(date)
    const week = weekOf(date)
    counts.set(week, (counts.get(week) ?? 0) + 1)
  }
  const anchor = isDemo && latest ? latest : today
  const current = weekOf(anchor)
  const start = shift(anchor, current * 7 - 3 - dayNumber(anchor))
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shift(start, i)
    return { date, trained: trained.has(date) }
  })
  const count = counts.get(current) ?? 0
  // A week in progress keeps the previous streak until Monday.
  let streak = count >= goal ? 1 : 0
  for (let w = current - 1; (counts.get(w) ?? 0) >= goal; w--) streak++
  return { anchor, count, days, goal, streak }
}
