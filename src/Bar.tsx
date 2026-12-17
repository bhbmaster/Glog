import { useId } from 'react'
import type { Movement, Settings } from './model'
import { nfmt } from './training'
export function plateList(weight: number, unit: 'lb' | 'kg', bar: number) {
  let rest = Math.max(0, Math.round((weight - bar) * 50)),
    plates: number[] = []
  const sizes = unit === 'lb' ? [45, 35, 25, 10, 5, 2.5, 1.25] : [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25]
  for (const size of sizes) {
    while (rest >= size * 100 && plates.length < 14) {
      rest -= size * 100
      plates.push(size)
    }
  }
  return { plates, valid: Math.abs(plates.reduce((s, p) => s + p * 2, bar) - weight) < 0.0001 }
}
export default function Bar({
  move,
  weight,
  settings,
}: {
  move: Movement
  weight: number
  settings: Settings
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  const u = move.unit,
    bar = u === 'lb' ? settings.barLb : settings.barKg
  const { plates, valid } = plateList(weight, u, bar)
  const groups = Array.from(new Set(plates)).map(
    (p) =>
      (plates.filter((x) => x === p).length > 1 ? plates.filter((x) => x === p).length + '× ' : '') + p,
  )
  const metal = 'url(#' + id + 'steel)',
    knurl = 'url(#' + id + 'knurl)'
  return (
    <div className="bar-art">
      <svg
        viewBox="0 0 590 110"
        role="img"
        aria-label={valid ? 'Barbell with ' + groups.join(' plus ') + ' per side' : 'Barbell'}
      >
        <defs>
          <linearGradient id={id + 'steel'} x2="0" y2="1">
            <stop stopColor="#778ba3" />
            <stop offset=".16" stopColor="#e5eef9" />
            <stop offset=".35" stopColor="#9eb3c9" />
            <stop offset=".59" stopColor="#52667f" />
            <stop offset=".84" stopColor="#303f52" />
            <stop offset="1" stopColor="#889bae" />
          </linearGradient>
          <linearGradient id={id + 'side'} x2="0" y2="1">
            <stop stopColor="#99c9ff" />
            <stop offset=".12" stopColor="#78aeef" />
            <stop offset=".48" stopColor="#4d80be" />
            <stop offset=".84" stopColor="#265184" />
            <stop offset="1" stopColor="#3c6ba3" />
          </linearGradient>
          <linearGradient id={id + 'face'} x2="1" y2=".35">
            <stop stopColor="#4b83c7" />
            <stop offset=".45" stopColor="#244979" />
            <stop offset=".88" stopColor="#182f50" />
            <stop offset="1" stopColor="#3b638c" />
          </linearGradient>
          <pattern id={id + 'knurl'} width="3" height="3" patternUnits="userSpaceOnUse">
            <path d="M0 0l3 3M3 0L0 3" stroke="#192638" strokeWidth=".55" />
          </pattern>
        </defs>
        <g transform="translate(295,55)">
          <rect x="-172" y="-5" width="344" height="10" fill={metal} />
          <rect x="-165" y="-5" width="330" height="10" fill={knurl} />
          <g>
            {[-98, -30, 30, 98].map((x) => (
              <rect key={x} x={x - 3} y="-5" width="6" height="10" fill={metal} />
            ))}
          </g>
          {[-1, 1].map((k) => (
            <g key={k} transform={'scale(' + k + ' 1)'}>
              <rect x="163" y="-14" width="11" height="28" rx="3" fill={metal} />
              <rect x="174" y="-9" width="100" height="18" rx="3" fill={metal} />
              <ellipse cx="273" rx="2" ry="8.9" fill="#465b73" />
              <rect x="265" y="-9" width="2" height="18" fill="#1c2a3b" />
              {Array.from({ length: 20 }, (_, i) => (
                <rect key={i} x={179 + 4 * i} y="-9" width=".7" height="18" fill="#07172a44" />
              ))}
              {valid &&
                plates.map((p, i) => {
                  const width = Math.min(23, 80 / plates.length),
                    x = 177 + i * width,
                    h = 18 + 31 * Math.sqrt(p / (u === 'lb' ? 45 : 25))
                  return (
                    <g key={i} transform={'translate(' + x + ' 0)'}>
                      <ellipse rx="9" ry={h} fill={'url(#' + id + 'side)'} />
                      <rect y={-h} width={width} height={2 * h} fill={'url(#' + id + 'side)'} />
                      <ellipse
                        cx={width}
                        rx="10"
                        ry={h}
                        fill={'url(#' + id + 'face)'}
                        stroke="#75aaec"
                        strokeWidth="1.5"
                      />
                      <ellipse
                        cx={width + 0.8}
                        rx="7.9"
                        ry={h - 7}
                        fill="none"
                        stroke="#558ac6"
                        strokeWidth=".85"
                      />
                      <path d={'M4 ' + (-h + 5) + 'v' + (2 * h - 10)} stroke="#ffffff33" strokeWidth="1" />
                      <ellipse cx={width + 1} rx="3.7" ry="13" fill="#1a304d" stroke="#6495cb" />
                    </g>
                  )
                })}
              {valid && plates.length > 0 && (
                <rect
                  x={178 + Math.min(23 * plates.length, 80)}
                  y="-9"
                  width={94 - Math.min(23 * plates.length, 80)}
                  height="18"
                  fill={metal}
                />
              )}
              <circle cx="268" r="1" fill="#223449" />
            </g>
          ))}
        </g>
      </svg>
      <div>
        {valid ? (
          <>
            {nfmt(bar)} {u} bar
            {groups.length > 0 && (
              <>
                {' '}
                <span>+</span>{' '}
                <strong>
                  {groups.join(' + ')} {u}
                </strong>{' '}
                each side
              </>
            )}
          </>
        ) : (
          <>
            Custom load · {nfmt(weight)} {u}
          </>
        )}
      </div>
    </div>
  )
}
