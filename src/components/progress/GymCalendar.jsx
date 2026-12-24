import { useState } from 'react'
import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react'
import { monthCalendar, shiftMonth } from '../../utils/week'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

// A month of gym days, each in the color of its workout. The end of a row says how the
// week came out: a trophy for every muscle hit, "Full" for every workout done.
export default function GymCalendar({ weeks, today, goal, perfect, fill }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const firstMonth = weeks[0].days.find(d => d.trained)?.date.slice(0, 7) || weeks[0].week.slice(0, 7)
  const { rows, gymDays } = monthCalendar(weeks, month, today)
  const title = new Date(`${month}-15T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const step = 'w-10 h-10 flex items-center justify-center rounded-md border border-border text-muted active:opacity-70 disabled:opacity-25'

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => setMonth(m => shiftMonth(m, -1))} disabled={month <= firstMonth} aria-label="Month before" className={step}><ChevronLeft size={16} /></button>
        <div className="text-center" aria-live="polite">
          <p className="text-base font-body font-semibold text-text leading-tight">{title}</p>
          <p className="text-[13px] font-body text-accent">{gymDays} gym day{gymDays === 1 ? '' : 's'}</p>
        </div>
        <button onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={month >= today.slice(0, 7)} aria-label="Month after" className={step}><ChevronRight size={16} /></button>
      </div>

      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.25rem] gap-1 mt-3 text-center text-[12px] font-body text-muted" aria-hidden="true">
        {LETTERS.map((l, i) => <span key={i}>{l}</span>)}<span />
      </div>
      {rows.map(row => (
        <div key={row.week} className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.25rem] gap-1 mt-1 items-center">
          {row.days.map(day => (
            <div
              key={day.date}
              role="img"
              aria-label={`${day.date}${day.trained ? `, ${day.names.filter(Boolean).join(' and ') || 'trained'}` : ''}`}
              className={`h-9 rounded-md flex items-center justify-center text-[13px] font-mono ${day.trained ? 'font-bold text-black' : day.inMonth && !day.future ? 'bg-border/40 text-muted' : 'text-muted/40'} ${day.date === today ? 'ring-2 ring-accent' : ''} ${day.inMonth ? '' : 'opacity-35'}`}
              style={day.trained ? { background: fill(day) } : undefined}
            >
              {Number(day.date.slice(8))}
            </div>
          ))}
          <span className="flex justify-center text-[12px] font-body font-semibold text-accent">
            {perfect.has(row.week) ? <Trophy size={17} aria-label="Perfect week" /> : row.count >= goal ? 'Full' : ''}
          </span>
        </div>
      ))}
    </div>
  )
}
