import { useId, useMemo, useRef, useState, useEffect } from 'react'
import { day } from './model'
import { dayNumber } from './stats'
import { chartBands, chartTicks, dateText, type Segment } from './chartDates'
export { dateText } from './chartDates'
type Value = { date: string; val?: number }
export const number = (x: number, digits = 1) => x.toLocaleString('en-US', { maximumFractionDigits: digits })
/** One cursor shared by the timeline tracks. Missing samples leave gaps instead of false zeroes. */
export default function Plot({
  points,
  at,
  pick,
  title,
  accent = 'var(--blue)',
  short = false,
  bands = [],
  gap = 21,
  precision = 1,
}: {
  points: Value[]
  at: number
  pick: (i: number) => void
  title: string
  accent?: string
  short?: boolean
  bands?: Segment[]
  gap?: number
  precision?: number
}) {
  const box = useRef<HTMLDivElement>(null)
  const id = 'p' + useId().replaceAll(':', '')
  const [width, resize] = useState(520)
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver((entries) =>
      resize(Math.max(160, Math.round(entries[0].contentRect.width))),
    )
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  const height = short ? 120 : 218,
    padT = 12,
    padB = height - 29
  const places = points.map((p) => dayNumber(p.date))
  const start = places[0],
    end = places[places.length - 1]
  let min = Infinity,
    max = -Infinity
  for (const p of points)
    if (p.val != null) {
      min = Math.min(min, p.val)
      max = Math.max(max, p.val)
    }
  if (min === Infinity) {
    min = 0
    max = 1
  }
  // Pick round, stable axis values without flattening closely spaced measurements.
  const margin = Math.max((max - min) * 0.14, max === min ? Math.abs(max) * 0.08 : 0, 10 ** -precision)
  const low = min >= 0 ? Math.max(0, min - margin) : min - margin,
    high = max + margin
  const rawStep = (high - low) / 4
  const base = 10 ** Math.floor(Math.log10(rawStep))
  const step = Math.max(10 ** -precision, base * ([1, 2, 2.5, 5, 10].find((n) => base * n >= rawStep) ?? 10))
  const lo = Math.floor(low / step) * step,
    hi = Math.ceil(high / step) * step
  const head = width < 410 ? 49 : 61,
    tail = width - 12
  const x = (d: number) =>
    end === start ? (head + tail) / 2 : head + ((d - start) / (end - start)) * (tail - head)
  const y = (v: number) => padB - ((v - lo) / (hi - lo)) * (padB - padT)
  const dates = useMemo(() => chartTicks(start, end, head, tail), [start, end, head, tail])
  const today = day()
  const phases = useMemo(
    () => chartBands(bands, today, start, end, head, tail, padT, padB),
    [bands, today, start, end, head, tail, padT, padB],
  )
  const selected = points[at]
  const pos = x(places[at])
  const groups: { x: number; y: number; idx: number }[][] = []
  // Keep long SVG paths compact while preserving every measured point.
  const px = (value: number) => Math.round(value * 100) / 100
  let prev = -Infinity
  points.forEach((p, i) => {
    if (p.val == null) return
    if (places[i] - prev > gap) groups.push([])
    groups[groups.length - 1].push({ x: px(x(places[i])), y: px(y(p.val)), idx: i })
    prev = places[i]
  })
  const ticks = short ? 3 : Math.round((hi - lo) / step) + 1
  const axis = (n: number) =>
    Math.abs(n) >= 1e6
      ? n.toExponential(1)
      : Math.abs(n) >= 10000
        ? number(n / 1000, 1) + 'k'
        : number(n, precision)
  const seek = (clientX: number) => {
    if (!box.current) return
    const target = clientX - box.current.getBoundingClientRect().left
    let best = 0
    for (let i = 1; i < places.length; i++)
      if (Math.abs(x(places[i]) - target) <= Math.abs(x(places[best]) - target)) best = i
    if (best !== at) pick(best)
  }
  return (
    <div
      className="pg-plot"
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label={title}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={at + 1}
      aria-valuetext={
        dateText(selected.date, true) +
        ' ' +
        (selected.val == null ? 'unlogged' : number(selected.val, precision))
      }
      onKeyDown={(e) => {
        const choice = (
          { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: points.length - 1 } as Record<string, number>
        )[e.key]
        if (choice != null) {
          e.preventDefault()
          pick(Math.max(0, Math.min(points.length - 1, choice)))
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e.clientX)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX)
      }}
    >
      <svg width="100%" height={height} viewBox={'0 0 ' + width + ' ' + height} aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={accent} stopOpacity=".18" />
            <stop offset="1" stopColor={accent} stopOpacity=".015" />
          </linearGradient>
        </defs>
        {phases.map(({ color, opacity, path }, i) => (
          <path key={i} d={path} fill={color} opacity={opacity} />
        ))}
        {Array.from({ length: ticks }, (_, i) => {
          const v = lo + ((hi - lo) * i) / (ticks - 1)
          return (
            <g key={i}>
              <line
                x1={head}
                x2={tail}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--line)"
                strokeDasharray={i ? '3 4' : undefined}
              />
              <text x={head - 8} textAnchor="end" y={y(v) + 4}>
                {axis(v)}
              </text>
            </g>
          )
        })}
        {groups.map((g, i) => {
          if (g.length === 1)
            return <circle key={i} cx={g[0].x} cy={g[0].y} r={short ? 2.7 : 3.5} fill={accent} />
          const path = 'M' + g.map((p) => p.x + ',' + p.y).join(' L')
          return (
            <g key={i}>
              {!short && (
                <path
                  d={path + ' L' + g[g.length - 1].x + ',' + padB + ' H' + g[0].x + ' Z'}
                  fill={'url(#' + id + ')'}
                />
              )}
              <path
                d={path}
                stroke={accent}
                strokeWidth={short ? 1.8 : 2.4}
                fill="none"
                strokeLinejoin="round"
              />
              {points.length < 75 &&
                g.map((p) => <circle key={p.idx} cx={p.x} cy={p.y} r={short ? 2.7 : 3.5} fill={accent} />)}
            </g>
          )
        })}
        <line x1={pos} x2={pos} y1={padT} y2={padB} stroke={accent} opacity=".7" strokeDasharray="4 3" />
        {selected.val != null && (
          <g>
            <circle cx={pos} cy={y(selected.val)} r="10" fill={accent} opacity=".2" />
            <circle cx={pos} cy={y(selected.val)} r="5" fill={accent} stroke="var(--panel)" strokeWidth="2" />
          </g>
        )}
        {dates.map(({ day, label, x, center }) => (
          <g key={day}>
            <line x1={x} x2={x} y1={padB + 1} y2={padB + 6} stroke="var(--muted)" opacity=".6" />
            <text x={center} textAnchor="middle" y={height - 5}>
              {label}
            </text>
          </g>
        ))}
        <g
          className="pg-plot-date"
          transform={'translate(' + (pos > (head + tail) / 2 ? head + 2 : tail - 96) + ' ' + (padT + 1) + ')'}
        >
          <rect width="94" height="22" rx="6" fill="var(--raised)" stroke="var(--line)" />
          <text x="47" y="15" textAnchor="middle">
            {dateText(selected.date, true)}
          </text>
        </g>
      </svg>
    </div>
  )
}
