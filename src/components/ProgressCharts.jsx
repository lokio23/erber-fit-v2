import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TrendingUp, ChevronRight, Search, X } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import NextWeights from './NextWeights'
import BodyTracker from './BodyTracker'
import LiftDetail from './progress/LiftDetail'
import MusclesThisWeek from './progress/MusclesThisWeek'
import TapChart from './progress/TapChart'
import TrainingDays from './progress/TrainingDays'
import Sparkline, { linePoints } from './progress/Sparkline'
import { pct, toneOf, toneOfChange, shortDate } from './progress/format'
import { EXERCISE_LIBRARY } from '../data/workouts'
import { displayWeight, getTodayStr } from '../utils/calculations'
import { perfectWeeks } from '../utils/week'
import { buildProgress, periodStart, rankLifts, GROUPS } from '../utils/progress'

// The Progress tab in four parts, in the order they were asked for: the days trained,
// the muscles this week has reached, whether the lifts are getting stronger, and the
// body. The week comes first because it is the part that can still be changed today.
// The arithmetic is in utils/week.js, utils/progress.js and utils/body.js.

const SECTIONS = [['days', 'Days'], ['muscles', 'Muscles'], ['strength', 'Lifts'], ['body', 'Body']]
const jump = (id) => document.getElementById(id)?.scrollIntoView()

const COLLAPSED_ROWS = 10
const fmt = (n) => String(Math.round(n * 10) / 10)

// `jumpTo` opens the tab at one of its parts, for the weigh-in reminder on Today.
export default function ProgressCharts({ jumpTo = null }) {
  const { sessions, program, settings } = useWorkout()
  const today = getTodayStr()
  const [period, setPeriod] = useState('run')
  const [selected, setSelected] = useState(null)
  // The list's filters live here so they survive a trip to a lift's page and back.
  const [list, setList] = useState({ group: 'All', sort: 'gain', query: '', includeRetired: false, expanded: false })
  const listScroll = useRef(0)
  const [liftView, setLiftView] = useState('gained')

  // A lift's page opens at its top; coming back returns to the row that was tapped.
  const openLift = (id) => { listScroll.current = window.scrollY; setSelected(id) }
  useLayoutEffect(() => {
    window.scrollTo(0, selected ? 0 : listScroll.current)
  }, [selected])
  useLayoutEffect(() => { if (jumpTo) jump(jumpTo) }, [jumpTo])

  const stats = useMemo(() => perfectWeeks(sessions, EXERCISE_LIBRARY, today), [sessions, today])
  const perfect = useMemo(() => new Set(stats.weeks.filter(w => w.perfect).map(w => w.week)), [stats])
  const runStart = useMemo(() => periodStart(sessions, 'run', today), [sessions, today])
  const progress = useMemo(
    () => buildProgress({ sessions, program, library: EXERCISE_LIBRARY, period, today }),
    [sessions, program, period, today],
  )

  if (sessions.length === 0) {
    return (
      <div className="pb-6">
        <div className="px-5 pt-4 pb-3">
          <h2 className="font-display text-2xl tracking-wider text-text">PROGRESS</h2>
        </div>
        <div className="px-4">
          <BodyTracker />
        </div>
        <div className="flex flex-col items-center justify-center min-h-[30vh] px-8 text-center">
          <TrendingUp size={40} className="text-muted/30 mb-4" />
          <h2 className="font-display text-2xl text-text tracking-wider mb-2">NO WORKOUTS YET</h2>
          <p className="text-sm text-muted leading-relaxed max-w-xs">
            Log a few workouts and this is where the trend shows up.
          </p>
        </div>
      </div>
    )
  }

  const selectedLift = selected && progress.lifts.find(l => l.id === selected)
  if (selectedLift) {
    return (
      <LiftDetail
        lift={selectedLift}
        start={progress.start}
        sessions={sessions}
        program={program}
        settings={settings}
        onBack={() => setSelected(null)}
      />
    )
  }

  const periods = [
    ['30d', '30 days'],
    ['run', `Since ${shortDate(runStart)}`],
    ['all', 'All time'],
  ]

  const pill = (active) => `px-3 py-1.5 rounded-full text-[13px] font-body border transition-colors active:opacity-70 ${active ? 'bg-accent/10 border-accent/35 text-accent' : 'border-border text-muted'}`

  return (
    <div className="pb-6">
      <nav className="flex gap-1.5 px-4 pt-4" aria-label="Sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} onClick={() => jump(id)} className="flex-1 py-2 rounded-full border border-border bg-card text-[13px] font-body text-text active:opacity-70">{label}</button>
        ))}
      </nav>

      <div className="px-4 space-y-3">
        <Heading id="days" title="TRAINING DAYS" />
        <TrainingDays sessions={sessions} program={program} today={today} perfect={perfect} />

        <Heading id="muscles" title="MUSCLES THIS WEEK" />
        <MusclesThisWeek sessions={sessions} stats={stats} />

        <Heading id="strength" title="PROGRESS">
          <div className="flex gap-1.5 mt-2" role="group" aria-label="Period">
            {periods.map(([key, label]) => (
              <button key={key} onClick={() => setPeriod(key)} aria-pressed={period === key} className={pill(period === key)}>{label}</button>
            ))}
          </div>
        </Heading>
        <StrengthHero key={progress.start} progress={progress} />
        <GroupSplit groups={progress.groups} />
        {/* The same lifts asked two questions: which have gained, and which go up next. */}
        <div className="grid grid-cols-2 gap-1.5 pt-2" role="group" aria-label="Lifts">
          <button onClick={() => setLiftView('gained')} aria-pressed={liftView === 'gained'} className={pill(liftView === 'gained')}>Every lift</button>
          <button onClick={() => setLiftView('next')} aria-pressed={liftView === 'next'} className={pill(liftView === 'next')}>Next to go up</button>
        </div>
        {liftView === 'gained'
          ? <LiftRanking lifts={progress.lifts} unit={settings.unit} view={list} setView={setList} onSelect={openLift} />
          : <NextWeights />}

        <Heading id="body" title="BODY" />
        <BodyTracker />
      </div>
    </div>
  )
}

function Heading({ id, title, children }) {
  return (
    <div id={id} className="px-1 pt-6 scroll-mt-14">
      <h2 className="font-display text-2xl tracking-wider text-text">{title}</h2>
      {children}
    </div>
  )
}

function StrengthHero({ progress }) {
  const [picked, setPicked] = useState(null)
  const { summary, index, start } = progress
  if (summary.change == null) {
    return (
      <div className="bg-card border border-border rounded-xl px-4 py-5">
        <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Strength · all lifts</p>
        <p className="font-display text-3xl tracking-wide text-muted leading-none mt-2">NOT ENOUGH YET</p>
        <p className="text-[13px] font-mono text-muted leading-snug mt-2">
          A lift needs two sessions since {shortDate(start)} before it can be compared with itself. Try a longer period.
        </p>
      </div>
    )
  }
  const tone = toneOfChange(summary.change)
  const values = index.map(w => w.value)
  const W = 320
  const H = 112
  // Zero is always on the chart, so the line is read against where the period started.
  const domain = [Math.min(0, ...values), Math.max(0.01, ...values)]
  const pts = linePoints(values, W, H, 8, domain)
  const zeroY = linePoints([0], W, H, 8, domain)[0][1]
  const line = pts.map(p => p.join(',')).join(' ')
  const last = pts[pts.length - 1]

  return (
    <div className={`bg-card border rounded-xl px-4 pt-3.5 pb-3 ${summary.change > 0.025 ? 'border-accent/30' : 'border-border'}`}>
      <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Strength · all lifts</p>
      <div className="flex items-end justify-between gap-3 mt-1">
        <p className={`font-display text-7xl tracking-wide leading-[0.85] ${tone.text}`}>{pct(summary.change)}</p>
        <p className="text-[13px] font-mono text-muted text-right leading-relaxed pb-0.5">
          <span className="text-accent">{summary.up} up</span>
          {' · '}
          <span className={summary.flat ? 'text-accent-secondary' : ''}>{summary.flat} flat</span>
          <br />
          <span className={summary.down ? 'text-red-400' : ''}>{summary.down} down</span>
        </p>
      </div>
      {pts.length > 1 && (
        <div className="mt-2">
        <TapChart
          points={pts} width={W} height={H} selected={picked} onSelect={setPicked} label="Strength by week"
          describe={(i) => ({
            title: i === pts.length - 1 ? 'This week' : `Week of ${shortDate(index[i].week)}`,
            lines: [`${pct(values[i])} since ${shortDate(start)}`, `${index[i].lifts} lift${index[i].lifts === 1 ? '' : 's'} compared`],
          })}
        >
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" role="img" aria-label={`Average strength change by week, ending at ${pct(summary.change)}`}>
          <line x1="8" x2={W - 8} y1={zeroY} y2={zeroY} stroke="#3d4247" strokeWidth="1" strokeDasharray="3 4" />
          <polygon points={`${pts[0][0]},${zeroY} ${line} ${last[0]},${zeroY}`} fill={tone.color} opacity="0.09" />
          <polyline points={line} fill="none" stroke={tone.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {pts.length <= 24 && pts.slice(0, -1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.4" fill="#111315" stroke={tone.color} strokeWidth="1.3" />)}
          <circle cx={last[0]} cy={last[1]} r="4.5" fill={tone.color} />
        </svg>
        </TapChart>
        </div>
      )}
      <div className="flex justify-between text-[12px] font-mono text-muted mt-1">
        <span>{shortDate(start)}</span>
        <span>Today</span>
      </div>
      <p className="text-[12px] font-mono text-muted/60 leading-snug mt-2">
        The average of {summary.compared} lifts, each against its own first session in this period. Weight and reps both count.
      </p>
    </div>
  )
}

function GroupSplit({ groups }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {GROUPS.map(name => {
        const g = groups[name]
        const tone = toneOfChange(g.change)
        return (
          <div key={name} className="bg-card border border-border rounded-xl px-3 py-2.5 min-w-0">
            <p className="text-[12px] font-mono text-muted uppercase tracking-wider">{name}</p>
            <p className={`font-display text-3xl tracking-wide leading-none mt-1.5 ${tone.text}`}>{g.change == null ? '—' : pct(g.change)}</p>
            <div className="mt-1.5 h-6">
              <Sparkline values={g.index.map(w => w.value)} width={84} height={24} color={tone.color} strokeWidth={2} className="w-full h-full" label={`${name} strength by week`} />
            </div>
            <p className="text-[11px] font-mono text-muted/60 mt-1">{g.compared} lift{g.compared === 1 ? '' : 's'}</p>
          </div>
        )
      })}
    </div>
  )
}

function LiftRanking({ lifts, unit, view, setView, onSelect }) {
  const { group, sort, query, includeRetired, expanded } = view
  const set = (patch) => setView(v => ({ ...v, ...patch }))

  // A search looks everywhere: someone typing a name wants that lift, whether or not it
  // is still in the program.
  const rows = useMemo(
    () => rankLifts(lifts, { group, sort, query, includeRetired: includeRetired || query.trim() !== '' }),
    [lifts, group, sort, query, includeRetired],
  )
  const retired = lifts.filter(l => !l.inProgram && l.sessions > 0).length
  const collapsible = !query && rows.length > COLLAPSED_ROWS + 2
  const visible = collapsible && !expanded ? rows.slice(0, COLLAPSED_ROWS) : rows

  const pill = (active) => `px-2.5 py-1 rounded-full text-[12px] font-mono border transition-colors active:opacity-70 ${active ? 'bg-accent/10 border-accent/35 text-accent' : 'border-border text-muted'}`
  const w = (n) => (n === 0 ? 'BW' : `${fmt(displayWeight(n, unit))} ${unit}`)

  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Every lift{sort === 'gain' ? ', ranked' : ''}</p>
        <p className="text-[12px] font-mono text-muted">{rows.length} lift{rows.length === 1 ? '' : 's'}</p>
      </div>

      <div className="relative mt-3">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted/60 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={e => set({ query: e.target.value })}
          placeholder="Find a lift"
          aria-label="Find a lift"
          className="w-full bg-bg border border-border rounded-lg pl-8 pr-8 py-2 text-sm font-body text-text placeholder:text-muted/40 focus:outline-none focus:border-accent/40"
        />
        {query && (
          <button onClick={() => set({ query: '' })} aria-label="Clear search" className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-muted active:opacity-70">
            <X size={13} />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
        <div className="flex gap-1.5" role="group" aria-label="Muscle group">
          {['All', ...GROUPS].map(g => (
            <button key={g} onClick={() => set({ group: g, expanded: false })} aria-pressed={group === g} className={pill(group === g)}>{g}</button>
          ))}
        </div>
        <span className="flex-1" />
        <div className="flex gap-1.5" role="group" aria-label="Order">
          <button onClick={() => set({ sort: 'gain' })} aria-pressed={sort === 'gain'} className={pill(sort === 'gain')}>Gain</button>
          <button onClick={() => set({ sort: 'az' })} aria-pressed={sort === 'az'} className={pill(sort === 'az')}>A–Z</button>
        </div>
      </div>

      <div className="mt-1.5">
        {rows.length === 0 && (
          <p className="text-xs font-mono text-muted text-center py-6">{query ? 'No lift by that name.' : 'No lifts here yet.'}</p>
        )}
        {visible.map((lift, i) => {
          const tone = toneOf(lift)
          const figure = lift.change != null ? (lift.status === 'flat' ? 'flat' : pct(lift.change)) : '—'
          const sub = lift.latest
            ? `${w(lift.latest.weight)} × ${lift.latest.topReps}${lift.timed ? ' sec' : ''}${lift.status === 'single' ? ' · 1 session' : ''}${lift.status === 'none' ? ` · last ${shortDate(lift.latest.date)}` : ''}`
            : 'Not logged yet'
          return (
            <button
              key={lift.id}
              onClick={() => onSelect(lift.id)}
              className={`w-full flex items-center gap-2.5 py-2.5 text-left active:opacity-70 ${i > 0 ? 'border-t border-border/60' : ''}`}
            >
              {sort === 'gain' && <span className="text-[12px] font-mono text-muted/60 w-4 text-right shrink-0">{lift.change != null ? i + 1 : ''}</span>}
              <span className="flex-1 min-w-0">
                <span className={`block text-[13px] font-body truncate ${lift.inProgram ? 'text-text' : 'text-text/60'}`}>{lift.name}</span>
                <span className="block text-[12px] font-mono text-muted mt-0.5 truncate">{sub}</span>
              </span>
              <Sparkline values={lift.points.map(p => p.score)} color={tone.color} className="shrink-0" label={`${lift.name} trend`} />
              <span className={`text-xs font-mono font-medium w-11 text-right shrink-0 ${tone.text}`}>{figure}</span>
              <ChevronRight size={13} className="text-muted/40 shrink-0 -ml-1" />
            </button>
          )
        })}
      </div>

      {collapsible && (
        <button
          onClick={() => set({ expanded: !expanded })}
          className="w-full mt-1 py-2.5 rounded-lg border border-border text-[13px] font-mono text-muted active:opacity-70"
        >
          {expanded ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}

      {retired > 0 && (
        <button
          onClick={() => set({ includeRetired: !includeRetired })}
          aria-pressed={includeRetired}
          className="w-full mt-2 text-[12px] font-mono text-muted/70 text-center py-1.5 active:opacity-70"
        >
          {includeRetired ? `Hide the ${retired} lifts you no longer do` : `Include ${retired} lift${retired === 1 ? '' : 's'} you no longer do`}
        </button>
      )}
    </div>
  )
}
