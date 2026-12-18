import { useMemo, useState } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'
import DailyTrendBars from './DailyTrendBars'
import type { Entry } from './model'
import { number } from './Plot'
import { nutritionLabels, nutritionSeries, type NutritionMetric } from './nutritionSeries'

const colors = {
  calories: 'var(--amber)',
  protein: 'var(--blue)',
  carbs: 'var(--green)',
  fat: 'var(--amber)',
  fiber: '#c3a4ff',
}
type Props = { entries: Entry[]; first: string; end: string; compare?: (metric: string) => void }

export default function NutritionTrends({ entries, first, end, compare }: Props) {
  const [preferred, setPreferred] = useState<NutritionMetric>('macros')
  const series = useMemo(
    () => nutritionSeries(entries, first, end, preferred),
    [entries, first, end, preferred],
  )
  if (!series?.available.length)
    return (
      <section className="panel pg-card">
        <h2>Nutrition</h2>
        <p className="pg-info">
          {series
            ? 'Meals logged without nutrition details. Add calories or a nutrient to see daily averages.'
            : 'No meals logged in this range. Add a meal in Daily to see nutrition trends.'}
        </p>
      </section>
    )
  const { metric, keys, available } = series
  const unit = metric === 'calories' ? 'kcal' : 'g'
  const display = (value: number) => number(value, metric === 'calories' ? 0 : 1) + ' ' + unit
  return (
    <section className="panel pg-card nt-card">
      <div className="between">
        <h2>Nutrition</h2>
        <select
          aria-label="Nutrition chart"
          className="pg-smallselect"
          value={metric}
          onChange={(e) => setPreferred(e.target.value as NutritionMetric)}
        >
          {available.map((m) => (
            <option key={m} value={m}>
              {nutritionLabels[m]}
            </option>
          ))}
        </select>
      </div>
      <DailyTrendBars
        key={first + end}
        series={series}
        legend={keys.map((k) => ({ name: nutritionLabels[k], color: colors[k] }))}
        label={'Average ' + nutritionLabels[metric].toLowerCase() + ' per logged day in ' + unit}
        format={display}
        description={(shown) => 'Average per logged day' + (shown.estimated ? ' · Includes estimates' : '')}
      >
        {(shown) => (
          <p className="pg-info">
            {number(shown.days)} of {number(shown.span)} {shown.span === 1 ? 'day' : 'days'} ·{' '}
            {number(shown.used)} of {number(shown.meals)} {shown.meals === 1 ? 'meal' : 'meals'} used.{' '}
            {shown.used < shown.meals && 'Partial log. '}
            {metric === 'macros' ? 'Only meals with all three macros count. ' : ''}
            Days without values are left out.
          </p>
        )}
      </DailyTrendBars>
      {compare && (
        <button type="button" className="btn" onClick={() => compare(nutritionLabels[keys[0]])}>
          <ChartNoAxesCombined size={17} /> Compare with training
        </button>
      )}
    </section>
  )
}
