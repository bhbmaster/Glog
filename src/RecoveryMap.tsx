import { useId, useMemo, useRef, useState } from 'react'
import { ChevronRight, Info } from 'lucide-react'
import { day, type Log, type Movement } from './model'
import Plot, { dateText, number } from './Plot'
import LiftGuide from './LiftGuide'
import {
  loadRanges,
  muscleLoad,
  muscleTrend,
  muscleExercises,
  type MuscleLoad,
  type LoadReport,
  type LoadMetric,
  type LoadRange,
} from './muscleLoad'
import { recovery, type Muscle, type RecoveryRow } from './recovery'
import { movementKey } from './stats'
import './recovery.css'

type Props = { log: Log; today?: string; compact?: boolean; suggest?: () => void }
type Region = [Muscle, string]
const bands = [
  { name: 'High load', color: '#ff8875', shade: '#bc504b' },
  { name: 'Moderate', color: '#ffce79', shade: '#c08442' },
  { name: 'Light load', color: '#6eddb3', shade: '#329577' },
  { name: 'No data', color: '#899bb2', shade: '#4a6079' },
]
const level = (row: RecoveryRow) => (row.daysAgo == null ? 3 : row.score < 50 ? 0 : row.score < 80 ? 1 : 2)
const last = (n?: number) =>
  n == null ? 'No recent data' : n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n + ' days ago'
const label = (r: RecoveryRow) =>
  r.muscle +
  ' · ' +
  (r.daysAgo == null
    ? 'No recent data'
    : r.score + ' of 100 · ' + bands[level(r)].name + ' · ' + last(r.daysAgo))

// Right half in image coordinates, mirrored about the spine below. The neutral
// base keeps joints and tendons visible independently of the training overlay.
const outline = `M0 34 H12 L13 49 Q14 55 21 57 L40 64 Q58 62 65 80 Q69 90 69 105
 C77 116 80 132 77 144 C85 154 88 168 89 178 L94 202 Q95 208 99 214
 L103 231 Q103 235 101 234 L97 223 L99 240 Q99 245 96 243 L93 227 L94 244
 Q93 249 91 245 L88 228 L88 243 Q87 247 85 243 L83 226 L82 239
 Q80 242 79 239 L78 222 Q77 218 80 209 L80 203
 Q73 190 65 175 Q59 163 60 152 C56 139 48 128 51 110
 Q44 131 38 143 Q35 155 38 170 C42 183 46 191 46 206
 Q50 233 46 253 L40 287 Q38 298 41 308 Q47 325 44 346 L37 385 L39 396
 L48 411 Q58 420 50 423 L26 423 Q21 422 22 416 L23 400 Q20 394 23 385
 L20 357 C10 340 13 330 15 315 Q16 308 12 294 C9 275 4 255 2 240 Q0 228 2 218 L0 217 Z`
const head = `M0 3 C13 3 18 11 17 25 Q21 22 19 32 Q18 36 16 36 L14 42
 Q6 52 0 51 Q-6 52 -14 42 L-16 36 Q-18 36 -19 32 Q-21 22 -17 25 C-18 11 -13 3 0 3 Z`
const front: Region[] = [
  ['Upper back', 'M14 54 Q17 58 36 64 L25 66 L16 65 Z'],
  ['Shoulders', 'M37 67 C54 62 68 75 67 103 Q61 98 53 98 Q45 88 37 67 Z'],
  ['Chest', 'M1 77 Q14 67 34 68 C41 75 42 88 51 96 C38 96 31 112 8 108 Q1 107 1 100 Z'],
  ['Lats', 'M49 99 L38 106 L41 124 Q47 113 49 99 Z'],
  ['Biceps', 'M53 101 Q65 101 67 114 Q71 129 64 146 C52 134 50 117 53 101 Z'],
  ['Triceps', 'M68 107 Q79 125 75 145 L68 139 Q72 124 68 107 Z'],
  [
    'Forearms',
    `M66 147 Q70 143 70 140 Q83 149 86 171 L92 201 L88 202 C82 177 79 166 66 147 Z
    M62 146 C75 160 82 182 85 202 L81 201 C71 183 60 169 62 146 Z`,
  ],
  [
    'Abs',
    `M1 109 Q10 112 18 110 L17 124 Q9 126 1 123 Z
    M1 126 L16 127 L16 141 Q7 142 1 139 Z
    M1 142 L16 144 L15 158 Q7 158 1 156 Z
    M1 159 L15 161 Q15 176 4 188 L1 187 Z
    M21 110 L36 106 L38 115 L20 122 Z
    M20 125 L39 118 L39 128 L19 139 Z
    M19 142 L37 132 L35 147 L18 156 Z
    M18 159 L35 151 L36 165 L14 181 Z`,
  ],
  [
    'Quads',
    `M36 178 Q48 205 45 243 Q44 258 37 281 L32 286 C38 257 37 212 36 178 Z
    M34 187 C35 227 39 249 29 279 C18 258 14 231 34 187 Z
    M18 241 Q21 264 27 278 Q26 291 16 286 Q9 268 18 241 Z`,
  ],
  [
    'Adductors',
    'M4 214 Q11 206 28 195 C18 217 14 244 10 266 Q3 243 4 214 Z M5 208 Q14 191 33 184 Q28 195 5 208 Z',
  ],
  [
    'Calves',
    `M18 308 Q18 329 28 375 L21 355 Q11 340 18 308 Z
    M37 305 Q48 325 42 349 L36 383 L33 382 Q39 346 33 323 Z`,
  ],
]
const back: Region[] = [
  [
    'Upper back',
    `M1 49 L11 44 L14 55 Q18 60 40 66 L27 79 Q24 103 2 121 Z
    M29 81 L41 71 L51 94 Q42 96 26 93 Z
    M25 96 Q38 98 50 98 L36 108 L19 108 Z`,
  ],
  ['Shoulders', 'M43 66 Q66 63 67 103 L55 97 Q47 83 36 80 Z'],
  [
    'Triceps',
    `M53 98 C69 105 68 121 66 136 L62 143 C52 130 50 116 53 98 Z
    M60 102 L67 106 Q79 125 75 142 Q69 130 68 138 Q71 115 60 102 Z`,
  ],
  [
    'Forearms',
    `M62 147 Q67 149 70 153 L83 202 Q66 178 62 147 Z
    M73 151 L76 145 Q86 159 88 181 L92 202 L86 202 Z`,
  ],
  ['Lats', 'M49 102 Q41 124 37 142 Q30 152 15 159 Q13 142 5 121 L18 110 Q34 115 49 102 Z'],
  [
    'Lower back',
    `M2 124 Q11 143 13 161 L2 182 Z
    M16 162 Q25 158 35 148 L36 165 Q17 166 7 183 Z`,
  ],
  [
    'Glutes',
    `M37 168 L44 189 Q31 179 17 181 L23 171 Z
    M2 189 C16 178 43 182 44 201 Q43 216 33 222 C23 228 9 223 2 215 Q0 202 2 189 Z`,
  ],
  ['Adductors', 'M4 221 L16 227 L9 259 Q3 240 4 221 Z'],
  [
    'Hamstrings',
    `M19 227 L30 226 Q31 244 23 266 L16 290 Q10 263 19 227 Z
    M33 225 L44 213 C48 247 41 264 36 290 Q23 270 33 225 Z
    M27 261 L32 282 L25 295 L20 288 Z`,
  ],
  [
    'Calves',
    `M19 299 Q26 302 28 318 C30 344 27 348 21 355 C13 346 13 327 19 299 Z
    M32 311 L37 298 C46 320 47 342 36 350 Q29 341 32 311 Z
    M22 356 L29 347 L28 383 Q24 375 22 356 Z
    M31 350 L42 341 L35 381 Z`,
  ],
]

type AtlasProps = {
  rows: Map<Muscle, { level: number; label: string }>
  bands: typeof bands
  selected?: Muscle
  select: (muscle: Muscle) => void
}
function Atlas(props: AtlasProps) {
  return (
    <div className="rm-atlas">
      <div className="rm-figures">
        <Figure rear={false} {...props} />
        <Figure rear {...props} />
      </div>
      <div className="rm-key">
        {props.bands.map((b) => (
          <span key={b.name}>
            <i style={{ background: b.color }} />
            {b.name}
          </span>
        ))}
      </div>
    </div>
  )
}

function Figure({ rear, rows, selected, select, bands }: AtlasProps & { rear: boolean }) {
  const prefix = useId().replace(/:/g, '') + '-muscle'
  return (
    <div className="rm-figure">
      <svg viewBox="-109 0 218 430" aria-hidden="true">
        <defs>
          {bands.map((band, index) => (
            <linearGradient key={index} id={prefix + index} x1="0%" y1="0%" x2="95%" y2="65%">
              <stop stopColor={band.shade} />
              <stop offset=".42" stopColor={band.color} />
              <stop offset=".73" stopColor={band.color} />
              <stop offset="1" stopColor={band.shade} />
            </linearGradient>
          ))}
          <linearGradient id={prefix + 'head'} x1="0%" y1="0%" x2="70%" y2="100%">
            <stop stopColor="#697f99" />
            <stop offset="1" stopColor="#384758" />
          </linearGradient>
        </defs>
        <g fill="#334254">
          <path d={outline} />
          <path d={outline} transform="scale(-1 1)" />
          <path d={head} fill={'url(#' + prefix + 'head)'} />
        </g>
        {[1, -1].map((direction) => (
          <g key={direction} transform={'scale(' + direction + ' 1)'}>
            <g fill="#596a80">
              {rear ? (
                <path d="M0 48 Q9 48 15 35 Q13 44 11 47 L0 53 Z M23 401 L36 401 L44 415 L26 416 Z" />
              ) : (
                <path d="M1 73 L12 48 L14 61 L21 66 Z M17 288 L29 285 L37 290 L32 300 L25 304 L18 299 Z M28 309 L32 322 L30 365 Z M27 392 L34 395 L44 414 L25 414 Z" />
              )}
            </g>
            {(rear ? back : front).map(([name, d]) => {
              const row = rows.get(name)!
              return (
                <path
                  key={name}
                  className={'rm-muscle' + (selected === name ? ' rm-chosen' : '')}
                  d={d}
                  fill={'url(#' + prefix + row.level + ')'}
                  onClick={() => select(name)}
                >
                  <title>{row.label}</title>
                </path>
              )
            })}
            <path
              fill="none"
              stroke="#0b1624"
              opacity=".35"
              strokeWidth="1.25"
              pointerEvents="none"
              d={
                rear
                  ? 'M4 62 L17 71 L8 94 M20 116 L40 112 M7 208 Q25 220 38 203 M29 358 L30 396 M63 112 L64 117'
                  : 'M44 69 Q60 71 64 90 M4 82 Q20 75 39 82 M6 99 Q21 104 41 94 M57 110 Q56 122 62 133 M18 207 L11 226 M30 211 Q24 232 28 258 M32 306 L30 387'
              }
            />
          </g>
        ))}
      </svg>
      <span>{rear ? 'Back' : 'Front'}</span>
    </div>
  )
}

function Details({
  row,
  rows,
  select,
  compact,
}: {
  row: RecoveryRow
  rows: RecoveryRow[]
  select: (muscle: Muscle) => void
  compact: boolean
}) {
  const hasData = row.daysAgo != null
  const band = bands[level(row)]
  return (
    <div className="rm-detail" style={{ '--tint': band.color } as React.CSSProperties}>
      <div className="rm-title">
        {compact ? (
          <select
            aria-label="Muscle group"
            value={row.muscle}
            onChange={(e) => select(e.target.value as Muscle)}
          >
            {rows.map(({ muscle }) => (
              <option key={muscle}>{muscle}</option>
            ))}
          </select>
        ) : (
          <h3>{row.muscle}</h3>
        )}
        {hasData && <span>{band.name}</span>}
      </div>
      <div aria-live="polite" aria-atomic>
        <span className="rm-sr">{row.muscle}</span>
        {hasData ? (
          <>
            <div className="rm-meter">
              <b aria-label={'Estimated recovery ' + row.score + ' out of 100'}>
                {row.score}
                <small>/100</small>
              </b>
              <span>
                <i style={{ width: row.score + '%' }} />
              </span>
            </div>
            <p>
              Last trained {last(row.daysAgo).toLowerCase()} ·{' '}
              {row.sets
                ? row.sets.toLocaleString() +
                  (row.sets === 1 ? ' working set' : ' working sets') +
                  ' in 7 days'
                : 'No set count logged'}
            </p>
            <p className="rm-sources">{row.sources.slice(0, 3).join(' · ')}</p>
            {row.sources.length > 3 && (
              <details key={row.muscle}>
                <summary>{row.sources.length - 3} more</summary>
                <p className="rm-sources">{row.sources.slice(3).join(' · ')}</p>
              </details>
            )}
          </>
        ) : (
          <p className="rm-sources">
            No matching work in the last 7 days. Log a lift or activity to see its effect.
          </p>
        )}
      </div>
    </div>
  )
}

export default function Recovery({ log, today = day(), compact = false, suggest }: Props) {
  const rows = useMemo(() => recovery(log, today), [log, today])
  const lookup = new Map(rows.map((r) => [r.muscle, r]))
  const [picked, select] = useState<Muscle>()
  const [mode, setMode] = useState<'recovery' | LoadMetric>('recovery')
  const [range, setRange] = useState<LoadRange>('4wk')
  const trained = rows.filter((r) => r.daysAgo != null)
  const selected = picked ? lookup.get(picked) : trained.sort((a, b) => a.score - b.score)[0]
  const side = useRef<HTMLDivElement>(null)
  function inspect(muscle: Muscle) {
    select(muscle)
    // On a phone the details can sit below the bottom navigation.
    requestAnimationFrame(() => side.current?.firstElementChild?.scrollIntoView({ block: 'nearest' }))
  }
  const atlas = new Map(rows.map((r) => [r.muscle, { level: level(r), label: label(r) }]))
  return (
    <section
      aria-label={mode === 'recovery' ? 'Muscle recovery estimate' : 'Muscle ' + mode}
      className={compact ? 'rm-map rm-compact' : 'rm-map panel'}
    >
      {!compact && (
        <div className="rm-toggle" role="group" aria-label="Muscle map">
          {(['recovery', 'volume', 'sets'] as const).map((m) => (
            <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {{ recovery: 'Recovery', volume: 'Volume', sets: 'Sets' }[m]}
            </button>
          ))}
        </div>
      )}
      {mode !== 'recovery' ? (
        <LoadView
          log={log}
          today={today}
          metric={mode}
          range={range}
          setRange={setRange}
          picked={picked}
          select={inspect}
          side={side}
        />
      ) : (
        <>
          {!compact && (
            <div className="between rm-head">
              <div>
                <h2>Muscle recovery</h2>
                <p>
                  {today === day() ? 'Last 7 days' : '7 days through ' + dateText(today, true)} · Tap a muscle
                  for details
                </p>
              </div>
              {suggest && (
                <button type="button" className="btn" onClick={suggest}>
                  Suggest workout <ChevronRight size={16} />
                </button>
              )}
            </div>
          )}
          <div className="rm-layout">
            <Atlas rows={atlas} bands={bands} selected={selected?.muscle} select={inspect} />
            <div className="rm-side" ref={side}>
              {selected ? (
                <Details row={selected} rows={rows} select={select} compact={compact} />
              ) : (
                <div className="rm-detail">
                  <h3>No recent muscle data</h3>
                  <p className="rm-sources">
                    Log an exercise or activity by name to start the map. A visit alone still counts toward
                    attendance.
                  </p>
                </div>
              )}
              {!compact && (
                <div role="group" aria-label="Recovery by muscle" className="rm-list">
                  {rows.map((r) => (
                    <button
                      type="button"
                      key={r.muscle}
                      aria-label={label(r)}
                      aria-pressed={r === selected}
                      style={{ '--tint': bands[level(r)].color } as React.CSSProperties}
                      onClick={() => inspect(r.muscle)}
                    >
                      <i />
                      {r.muscle}
                      <span>{r.daysAgo == null ? '—' : r.score}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <details className="rm-help">
            <summary>
              <Info size={15} /> How recovery is estimated
            </summary>
            <p>
              Higher scores mean less recent work. Scores below 50 indicate high load, 50–79 moderate and
              80–100 light.
            </p>
            <p>
              A working set lowers the score by about 12 points for a main muscle and half that for a
              supporting muscle. Reps in reserve adjust the estimate. Each day, the effect fades by 35%.
            </p>
            <p>
              Count-only sets count in full. Exercise names and timed activities affect the estimate without
              adding sets. A set can appear for several muscles. Gray means no matching work was logged in the
              last week.
            </p>
            <p>Use this as a planning aid. The score cannot measure soreness, sleep or injury.</p>
          </details>
        </>
      )}
    </section>
  )
}

const loadBands = [
  { name: 'Highest', color: '#ffbd70', shade: '#cd8038' },
  { name: 'Middle', color: '#62e0ce', shade: '#2d9c9f' },
  { name: 'Lower', color: '#7994e9', shade: '#415aa1' },
  { name: 'No data', color: '#68788a', shade: '#394b5f' },
]
const amount = (value: number) => (value ? number(value, value < 10 ? 2 : 0) : '—')
const compactAmount = (value: number) =>
  value >= 1e6 ? number(value / 1e6, 2) + 'm' : value >= 1e4 ? number(value / 1e3, 1) + 'k' : amount(value)
const setCount = (n: number) => number(n) + (n === 1 ? ' set' : ' sets')

function LoadView({
  log,
  today,
  metric,
  range,
  setRange,
  picked,
  select,
  side,
}: {
  log: Log
  today: string
  metric: LoadMetric
  range: LoadRange
  setRange: (r: LoadRange) => void
  picked?: Muscle
  select: (muscle: Muscle) => void
  side: React.RefObject<HTMLDivElement | null>
}) {
  const report = useMemo(() => {
    const lastWorkout = log.workouts.reduce(
      (latest, w) => (!w.active && w.date <= today && w.date > latest ? w.date : latest),
      '',
    )
    return muscleLoad(log, lastWorkout || today, range)
  }, [log, today, range])
  const rows = [...report.rows].sort((a, b) => b[metric] - a[metric] || b.sets - a.sets)
  const chosen = rows.find((r) => r.muscle === picked) ?? rows[0]
  const unit = metric === 'volume' ? log.settings.unit : 'sets'
  const top = rows[0][metric]
  const atlas = new Map(
    rows.map((r) => {
      const value = r[metric]
      const level = !value ? 3 : value >= (top * 2) / 3 ? 0 : value >= top / 3 ? 1 : 2
      const label = r.muscle + ' · ' + (value ? amount(value) + ' ' + unit : 'No ' + metric + ' recorded')
      return [r.muscle, { label, level }]
    }),
  )
  return (
    <>
      <div className="rm-head">
        <h2>{metric === 'volume' ? 'Estimated volume (' + unit + ')' : 'Working sets'} by muscle</h2>
        <p>
          {dateText(report.start, true)} – {dateText(report.end, true)}
        </p>
        <div className="rm-toggle rm-range" role="group" aria-label="Muscle history range">
          {loadRanges.map((r) => (
            <button type="button" key={r} aria-pressed={r === range} onClick={() => setRange(r)}>
              {r}
            </button>
          ))}
        </div>
        <p>
          {metric === 'volume'
            ? 'Weight × reps, split across primary muscles.'
            : 'Each primary muscle gets one count per set.'}{' '}
          Tap a muscle for its trend.
        </p>
      </div>
      <div className="rm-layout rm-load">
        <Atlas rows={atlas} bands={loadBands} selected={chosen.muscle} select={select} />
        <div className="rm-side" ref={side}>
          <LoadDetails
            log={log}
            row={chosen}
            metric={metric}
            report={report}
            key={chosen.muscle + metric + range}
          />
          <div
            role="group"
            aria-label={metric === 'volume' ? 'Estimated muscle volume in ' + unit : 'Working sets by muscle'}
            className="rm-list"
          >
            {rows.map((r) => {
              const { label, level } = atlas.get(r.muscle)!
              return (
                <button
                  type="button"
                  key={r.muscle}
                  aria-label={label}
                  aria-pressed={r === chosen}
                  style={{ '--tint': loadBands[level].color } as React.CSSProperties}
                  onClick={() => select(r.muscle)}
                >
                  <i />
                  {r.muscle}
                  <span>{compactAmount(r[metric])}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      {!!report.unmapped.sets && (
        <p className="rm-sources">
          Unmapped exercises excluded · {setCount(report.unmapped.sets)}
          {report.unmapped.volume ? ' · ' + amount(report.unmapped.volume) + ' ' + log.settings.unit : ''}
        </p>
      )}
      <details className="rm-help">
        <summary>
          <Info size={15} /> How volume and sets work
        </summary>
        <p>
          Volume estimates external weight lifted. It cannot measure muscle force. A squat with two primary
          muscles splits its volume equally between quads and glutes. Supporting muscles affect Recovery only.
        </p>
        <p>
          Per-hand weights count twice. For weighted bodyweight moves, only added weight counts. Bodyweight,
          assisted and count-only sets add sets without adding volume. Each primary muscle counts the full
          set, so set counts can overlap.
        </p>
        <p>
          Ranges end on the latest finished workout. Warm-ups, timed activities and exercise names without
          sets are excluded. Gaps show missing values. Colors compare each muscle with the highest in this
          view, in thirds.
        </p>
      </details>
    </>
  )
}

function LoadDetails({
  log,
  row,
  metric,
  report,
}: {
  log: Log
  row: MuscleLoad
  metric: LoadMetric
  report: LoadReport
}) {
  const [guide, open] = useState<Movement>()
  const detailMetric = row.volume ? metric : 'sets'
  const sources = [...row.sources.values()]
    .filter((s) => s[detailMetric] > 0)
    .sort((a, b) => b[detailMetric] - a[detailMetric])
  const unit = log.settings.unit
  const { gym, exercises } = useMemo(() => muscleExercises(log, row.muscle), [log, row.muscle])
  return (
    <div className="rm-detail">
      <div className="rm-title">
        <h3>{row.muscle}</h3>
        {!!row.sets && (
          <span>
            {number(row.days.size)} {row.days.size === 1 ? 'day' : 'days'}
          </span>
        )}
      </div>
      {row.sets ? (
        <>
          <div className="rm-total">
            <strong>{metric === 'volume' ? amount(row.volume) + ' ' + unit : setCount(row.sets)}</strong>
            <span>{metric === 'volume' ? setCount(row.sets) : amount(row.volume) + ' ' + unit}</span>
          </div>
          {metric === 'volume' && !row.volume && (
            <p className="rm-sources">No external weight recorded. Showing sets below.</p>
          )}
          <LoadTrend report={report} metric={detailMetric} row={row} unit={unit} />
          <div className="rm-contributors">
            <p>Top exercises</p>
            {sources.slice(0, 3).map(({ movement, sets, volume }) => (
              <button
                key={movementKey(movement)}
                type="button"
                onClick={() => open({ name: movement.name, load: movement.load, unit, sets: [] })}
              >
                <span>{movement.name}</span>
                <strong>{detailMetric === 'volume' ? amount(volume) + ' ' + unit : setCount(sets)}</strong>
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="rm-sources">No primary sets recorded for this muscle in this period.</p>
      )}
      <details className="rm-ideas">
        <summary>
          Exercise guides · {gym} ({exercises.length})
        </summary>
        {exercises.length ? (
          exercises.map(({ name, load }) => (
            <button key={name} type="button" onClick={() => open({ name, load, unit, sets: [] })}>
              {name}
              <ChevronRight size={15} />
            </button>
          ))
        ) : (
          <p className="rm-sources">No matches with your current equipment and preferences.</p>
        )}
      </details>
      {guide && <LiftGuide log={log} m={guide} close={() => open(undefined)} />}
    </div>
  )
}

function LoadTrend({
  row,
  metric,
  report,
  unit,
}: {
  row: MuscleLoad
  metric: LoadMetric
  report: LoadReport
  unit: string
}) {
  const { span, points } = useMemo(() => muscleTrend(row, metric, report), [row, metric, report])
  const [index, pick] = useState<number>()
  const at = Math.min(index ?? points.findLastIndex((p) => p.val != null), points.length - 1)
  const point = points[at]
  if (!point) return null
  const caption = (span === 1 ? 'Daily' : span === 7 ? 'Weekly' : '4-week') + ' ' + metric
  return (
    <div className="rm-trend">
      <p>{caption}</p>
      <Plot
        points={points}
        at={at}
        pick={pick}
        title={row.muscle + ' ' + caption}
        short
        gap={span === 1 ? 7 : span}
        precision={0}
      />
      <p>
        {point.from !== point.date &&
          dateText(point.from, point.from.slice(0, 4) !== point.date.slice(0, 4)) + ' – '}
        {dateText(point.date, true)} ·{' '}
        {point.val == null
          ? 'No data'
          : metric === 'volume'
            ? amount(point.val) + ' ' + unit
            : setCount(point.val)}
      </p>
    </div>
  )
}
