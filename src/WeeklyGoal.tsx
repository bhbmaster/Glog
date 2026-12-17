import { useMemo, useState } from 'react'
import { Check, ChevronDown, Flame } from 'lucide-react'
import { day, type Props, type Session } from './model'
import Modal from './Modal'
import { dateText } from './Plot'
import { weeklyProgress } from './weekly'
import './weekly.css'

type Options = Props & { sessions: Session[]; isDemo: boolean; openDay: (date: string) => void }
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dayCount = (n: number) => n + (n === 1 ? ' day' : ' days')

export default function WeeklyGoal({ log, sessions, update, toast, isDemo, openDay }: Options) {
  const [editing, edit] = useState(false)
  const today = day()
  const { anchor, count, days, goal, streak } = useMemo(
    () => weeklyProgress(sessions, log.settings, today, isDemo),
    [sessions, log.settings, today, isDemo],
  )
  if (!sessions.length && log.reports.length) return null

  function choose(n: number) {
    if (!update((draft) => (draft.settings.weeklyGoal = n))) return
    edit(false)
    toast('Weekly goal · ' + dayCount(n))
  }
  return (
    <section className="panel wg-card" aria-label="Weekly training goal">
      <div>
        <h3>
          {dayCount(count)} {isDemo ? '· Week of ' + dateText(days[0].date) : 'this week'}
        </h3>
        <div className="wg-streak">
          {streak ? (
            <>
              <Flame size={15} /> {streak}-week goal streak
            </>
          ) : (
            'Week starts Monday'
          )}
        </div>
      </div>
      <div className="wg-days">
        {days.map(({ date, trained }, i) => (
          <button
            key={date}
            type="button"
            className={trained ? 'wg-done' : ''}
            aria-label={dateText(date, true) + (trained ? ', trained' : '')}
            aria-current={date === anchor ? 'date' : undefined}
            disabled={date > anchor}
            onClick={() => openDay(date)}
          >
            {weekdays[i]}
            <b>
              {trained && <Check size={12} />}
              {Number(date.slice(-2))}
            </b>
          </button>
        ))}
      </div>
      <button
        type="button"
        className={'btn wg-goal' + (count >= goal ? ' wg-done' : '')}
        aria-label={'Change weekly goal of ' + dayCount(goal) + (count >= goal ? ', goal met' : '')}
        onClick={() => edit(true)}
      >
        {count >= goal && <Check size={14} />}
        Goal · {dayCount(goal)}
        <ChevronDown size={14} />
      </button>
      {editing && (
        <Modal title="Weekly goal" onClose={() => edit(false)}>
          <div className="stack">
            <p>How many days a week do you want to train?</p>
            <div className="wg-days wg-options">
              {weekdays.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={dayCount(i + 1)}
                  aria-pressed={goal === i + 1}
                  onClick={() => choose(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <p className="muted">
              Each day counts once, even for a simple visit. Every Monday–Sunday week that meets your goal
              adds to your streak. Changing the goal recalculates past weeks.
            </p>
          </div>
        </Modal>
      )}
    </section>
  )
}
