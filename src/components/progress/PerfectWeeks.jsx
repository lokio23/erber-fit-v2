import { battleLine } from '../../utils/week'
import { shortDate } from './format'

const RECENT = 5

// This week against the ones before it, one square for each muscle hit.
export default function PerfectWeeks({ stats }) {
  const { weeks, total, now, count, streak, bestStreak, bestWeek } = stats
  const recent = weeks.slice(-RECENT).reverse()
  return (
    <div className={`bg-card border rounded-xl px-4 py-4 ${now === total ? 'border-accent/50' : 'border-border'}`}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-2xl font-body font-bold text-text">{now} of {total} <span className="text-sm font-medium text-muted">muscles hit</span></p>
        {bestWeek > 0 && <p className="text-sm font-body text-muted">Best {bestWeek}</p>}
      </div>
      <p className="text-sm font-body font-medium text-accent mt-0.5">{battleLine(stats)}</p>

      <div className="mt-3">
        {recent.map((w, i) => (
          <div key={w.week} className="flex items-center gap-2 py-1" role="img" aria-label={`${i === 0 ? 'This week' : `Week of ${shortDate(w.week)}`}: ${w.hit} of ${total} muscles hit`}>
            <span className={`w-[4.5rem] shrink-0 text-[13px] font-body ${i === 0 ? 'text-text' : 'text-muted'}`}>{i === 0 ? 'This week' : shortDate(w.week)}</span>
            <span className="flex-1 flex gap-[3px]">
              {Array.from({ length: total }, (_, n) => <span key={n} className={`flex-1 h-3.5 rounded-[3px] ${n < w.hit ? 'bg-accent' : 'bg-border'}`} />)}
            </span>
            <span className={`w-5 shrink-0 text-right text-[13px] font-mono ${w.perfect ? 'text-accent font-bold' : 'text-muted'}`}>{w.hit}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border text-center">
        {[[count, count === 1 ? 'perfect week' : 'perfect weeks'], [streak, 'streak now'], [bestStreak, 'best streak']].map(([n, label]) => (
          <div key={label}>
            <p className={`text-xl font-body font-bold leading-tight ${n > 0 ? 'text-accent' : 'text-text'}`}>{n}</p>
            <p className="text-[12px] font-body text-muted">{label}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
