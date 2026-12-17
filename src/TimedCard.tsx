import { useState } from 'react'
import { ArrowRight, Check, ChevronDown, Flag, ListChecks, Play, RotateCcw } from 'lucide-react'
import type { Movement } from './model'
import { fmt } from './training'
import './timedcard.css'

type Props = {
  movement: Movement
  paused: boolean
  resume: () => void
  edit: () => void
  save: (seconds: number) => void
  logDay: () => void
  next?: string
  advance: () => void
}

const digits = (n: number) => String(n).padStart(2, '0')
const split = (seconds: number) => [digits(Math.floor(seconds / 60)), digits(seconds % 60)]

export default function TimedCard({ movement, paused, resume, edit, save, logDay, next, advance }: Props) {
  const logged = movement.completedSeconds
  const initial = logged ?? movement.targetSeconds!
  const [parts, setParts] = useState(() => split(initial))
  const setPart = (i: number, value: string) =>
    setParts(([minutes, seconds]) => (i ? [minutes, value] : [value, seconds]))
  const seconds = Number(parts[0]) * 60 + Number(parts[1])
  const invalid =
    Number(parts[1]) > 59
      ? 'Enter seconds from 00 to 59.'
      : seconds > 86400 || seconds < 1
        ? 'Enter a time from 1 second to 24 hours.'
        : ''
  const changed = !!invalid || seconds !== initial
  const complete = !!logged && !changed

  return (
    <section className="panel t-log timed-card">
      <div className="t-log-head">
        <div className="eyebrow">
          {logged ? 'Logged · ' + fmt(logged) : 'Cardio · Target ' + fmt(initial)}
        </div>
        <button className="t-name" onClick={edit}>
          <h2>{movement.name}</h2>
          <ChevronDown size={18} />
        </button>
      </div>
      <div className="timed-clock" role="group" aria-label="Total time">
        <button
          aria-label="Subtract 30 seconds"
          disabled={!!invalid || seconds <= 30}
          onClick={() => setParts(split(seconds - 30))}
        >
          −30s
        </button>
        <div>
          {parts.map((value, i) => (
            <label key={i}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={i ? 2 : 4}
                autoComplete="off"
                value={value}
                aria-invalid={!!invalid}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const raw = e.target.value
                  if (/^\d*$/.test(raw)) setPart(i, raw)
                }}
                onBlur={() => setPart(i, digits(Number(value)))}
              />
              {i ? 'Seconds' : 'Minutes'}
            </label>
          ))}
        </div>
        <button
          aria-label="Add 30 seconds"
          disabled={!!invalid || seconds + 30 > 86400}
          onClick={() => setParts(split(seconds + 30))}
        >
          +30s
        </button>
      </div>
      {invalid && <p role="alert">{invalid}</p>}
      {paused ? (
        <button className="btn primary t-submit" onClick={resume}>
          <Play size={19} /> Resume workout
        </button>
      ) : complete ? (
        <button className="btn primary t-submit" onClick={advance}>
          {next ? (
            <>
              {'Next · ' + next}
              <ArrowRight size={19} />
            </>
          ) : (
            <>
              Finish workout <Flag size={17} />
            </>
          )}
        </button>
      ) : (
        <button className="btn primary t-submit" disabled={!!invalid} onClick={() => save(seconds)}>
          <Check size={21} strokeWidth={2.5} />
          {logged ? 'Update time' : 'Log time'}
          {!invalid && ' · ' + fmt(seconds)}
        </button>
      )}
      {changed ? (
        <button className="gl-link" onClick={() => setParts(split(initial))}>
          <RotateCcw size={15} /> Reset to {fmt(initial)}
        </button>
      ) : !paused && (!logged || next) ? (
        <button className="gl-link" onClick={logDay}>
          <ListChecks size={17} /> Log day
        </button>
      ) : null}
    </section>
  )
}
