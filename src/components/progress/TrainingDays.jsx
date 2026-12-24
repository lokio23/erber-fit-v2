import { useMemo, useState } from 'react'
import { calcStreak } from '../../utils/calculations'
import { trainingWeeks } from '../../utils/progress'
import { fullWeekDays, weekLine, weekTotals } from '../../utils/week'
import { workoutTone } from '../../data/workoutTone'
import { shortDate } from './format'

const RECENT_WEEKS = 6
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// A day's color is the workout done on it; two workouts share it.
function fill(day) {
  const tones = [...new Set(day.names.map(workoutTone))]
  if (tones.length < 2) return tones[0] || workoutTone()
  return `linear-gradient(135deg, ${tones[0]} 50%, ${tones[1]} 50%)`
}

// The week in progress, large, then the weeks before it. A full week is the thing to
// aim at, so it is the only one that gets a word of its own.
export default function TrainingDays({ sessions, program, today }) {
  const [all, setAll] = useState(false)
  const weeks = useMemo(() => trainingWeeks(sessions, today, 520), [sessions, today])
  const goal = fullWeekDays(program)
  const streak = calcStreak(sessions)
  if (weeks.length === 0) return null

  const thisWeek = weeks[weeks.length - 1]
  const past = weeks.slice(0, -1).reverse()
  const shown = all ? past : past.slice(0, RECENT_WEEKS)
  const totals = weekTotals(weeks, goal)

  return (
    <div className="bg-card border border-border rounded-xl px-4 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-2xl font-body font-bold text-text">{thisWeek.count} of {goal} <span className="text-sm font-medium text-muted">days</span></p>
        <p className="text-sm font-body font-medium text-accent text-right">{weekLine(thisWeek, goal)}</p>
      </div>

      <div className="grid grid-cols-7 gap-1.5 mt-3" role="img" aria-label={`${thisWeek.count} of ${goal} days trained this week`}>
        {thisWeek.days.map((day, i) => (
          <div key={day.date} className="text-center">
            <p className={`text-[12px] font-body ${day.date === today ? 'text-accent font-semibold' : 'text-muted'}`}>{LETTERS[i]}</p>
            <div
              className={`h-11 mt-1 rounded-md ${day.trained ? '' : day.date === today ? 'border-2 border-accent' : day.past ? 'bg-border/50' : 'border border-dashed border-muted/40'}`}
              style={day.trained ? { background: fill(day) } : undefined}
            />
          </div>
        ))}
      </div>

      {past.length > 0 && (
        <div className="mt-4 pt-3 border-t border-border">
          {shown.map(week => {
            const full = week.count >= goal
            return (
              <div key={week.week} className="flex items-center gap-2.5 py-1" role="img" aria-label={`Week of ${shortDate(week.week)}: ${week.count} days`}>
                <span className="w-12 shrink-0 text-[12px] font-mono text-muted">{shortDate(week.week)}</span>
                <span className="flex-1 grid grid-cols-7 gap-1">
                  {week.days.map(day => (
                    <span key={day.date} className="h-4 rounded-[5px] bg-border/60" style={day.trained ? { background: fill(day) } : undefined} />
                  ))}
                </span>
                <span className={`w-12 shrink-0 text-right text-[12px] font-mono ${full ? 'text-accent font-bold' : 'text-muted'}`}>
                  {full ? 'Full' : week.count > 0 ? `${week.count} day${week.count === 1 ? '' : 's'}` : ''}
                </span>
              </div>
            )
          })}
          {past.length > RECENT_WEEKS && (
            <button onClick={() => setAll(a => !a)} className="w-full mt-1.5 py-2 text-[13px] font-body text-muted active:opacity-70">
              {all ? 'Show fewer weeks' : `Show all ${past.length} weeks`}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border text-center">
        {[[totals.full, totals.full === 1 ? 'full week' : 'full weeks'], [totals.best, 'best week, days'], [streak, streak === 1 ? 'week at 3+' : 'weeks at 3+']].map(([n, label]) => (
          <div key={label}>
            <p className="text-xl font-body font-bold text-text leading-tight">{n}</p>
            <p className="text-[12px] font-body text-muted">{label}</p>
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-4 mt-3">
        {['Push', 'Pull', 'Legs'].map(kind => (
          <span key={kind} className="flex items-center gap-1.5 text-[12px] font-body text-muted">
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: workoutTone(kind) }} />{kind}
          </span>
        ))}
      </div>
    </div>
  )
}
