import type { Nutrient } from './food'
import type { Entry } from './model'
import { dayNumber } from './stats'
import { periods } from './trendPeriods'

export const nutritionLabels = {
  macros: 'Macro mix',
  calories: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  fiber: 'Fiber',
}
export type NutritionMetric = keyof typeof nutritionLabels
const macros: Nutrient[] = ['protein', 'carbs', 'fat']
const metrics = Object.keys(nutritionLabels) as NutritionMetric[]
const fields = (metric: NutritionMetric): Nutrient[] => (metric === 'macros' ? macros : [metric])

function containsEstimate(entry: Entry, key: Nutrient) {
  const origin = entry.nutritionSources?.[key]
  if (origin === 'manual' || origin === 'label')
    return !!entry.estimated && /≈[\d.]+ g /.test(entry.note ?? '')
  return (
    !!entry.estimated ||
    origin === 'estimate' ||
    origin === 'USDA' ||
    (!origin && /^USDA\b|^estimate$/i.test(entry.source ?? ''))
  )
}

function summary(meals: Entry[], first: string, end: string, keys: Nutrient[]) {
  // Stack only comparable portions. Combining independent averages for
  // different dates would display a macro mix no one actually logged.
  const usable = meals.filter((e) => keys.every((k) => e[k] != null))
  const days = new Set(usable.map((e) => e.date)).size
  const values = days ? keys.map((key) => usable.reduce((sum, e) => sum + e[key]!, 0) / days) : []
  const estimated = usable.filter((e) => keys.some((k) => containsEstimate(e, k))).length
  return {
    first,
    end,
    days,
    span: dayNumber(end) - dayNumber(first) + 1,
    values,
    estimated,
    meals: meals.length,
    used: usable.length,
    total: days ? values.reduce((sum, x) => sum + x, 0) : undefined,
  }
}

export function nutritionSeries(
  entries: Entry[],
  first: string,
  end: string,
  preferred: NutritionMetric = 'macros',
) {
  const meals = entries.filter(
    (e) =>
      e.kind === 'meal' &&
      e.date >= first &&
      e.date <= end &&
      e.status !== 'planned' &&
      e.status !== 'skipped',
  )
  if (!meals.length) return
  const available = metrics.filter((m) => meals.some((e) => fields(m).every((key) => e[key] != null)))
  const metric = available.includes(preferred) ? preferred : (available[0] ?? 'macros')
  const keys = fields(metric)
  const { period, ranges } = periods(first, end)
  const bars = ranges.map((r) =>
    summary(
      meals.filter((e) => e.date >= r.first && e.date <= r.end),
      r.first,
      r.end,
      keys,
    ),
  )
  const overall = summary(meals, first, end, keys)
  return { available, metric, keys, period, bars, overall }
}
