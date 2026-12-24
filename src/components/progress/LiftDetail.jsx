import { useMemo, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { displayWeight, findPR, getTodayStr } from '../../utils/calculations'
import { recommend, exerciseHistory, describe, engineOptions } from '../../utils/progression'
import { liftPoints, comparable } from '../../utils/progress'
import { ACCENT, linePoints } from './Sparkline'
import TapChart from './TapChart'
import { peakIndex } from './pick'
import { pct, toneOf, shortDate, fullDate } from './format'
import { niceScale } from './scale'

const fmt = (n) => String(Math.round(n * 10) / 10)

// Everything about one lift in one place: where it stands, what to load next, how it
// has moved, and the sessions behind that. This replaces looking a lift up in three
// separate lists.
export default function LiftDetail({ lift, start, sessions, program, settings, onBack }) {
  const unit = settings.unit
  const repsWord = lift.timed ? 'sec' : 'reps'
  const points = useMemo(() => liftPoints(sessions, lift.id), [sessions, lift.id])
  const bodyweightOnly = points.length > 0 && points.every(p => p.weight === 0)
  const [metric, setMetric] = useState(null)
  const shown = metric || (bodyweightOnly ? 'reps' : 'weight')

  const w = (n) => (n === 0 ? 'BW' : `${fmt(displayWeight(n, unit))} ${unit}`)
  const setText = (p) => `${w(p.weight)} × ${p.topReps}${lift.timed ? ' sec' : ''}`

  // The stretch the lift is measured over, so the page can say when it is shorter than
  // the whole record.
  const measuredFrom = useMemo(() => comparable(points)[0]?.date, [points])
  const recordChanged = !lift.timed && points.length > 1 && measuredFrom && measuredFrom > points[0].date

  const next = useMemo(() => {
    if (lift.timed) return null
    for (const day of Object.values(program || {})) {
      const exercise = (day?.exercises || []).find(e => e.id === lift.id)
      if (!exercise) continue
      const rec = recommend(exercise, exerciseHistory(sessions, exercise.id, exercise.name), engineOptions(exercise, settings, getTodayStr()))
      if (rec.status === 'untracked') return null
      return { ...describe(rec, unit), weight: rec.status === 'no_data' ? null : rec.weight }
    }
    return null
  }, [program, sessions, settings, lift.id, lift.timed, unit])

  const recent = useMemo(() => {
    const rows = []
    for (const s of [...sessions].sort((a, b) => b.date.localeCompare(a.date))) {
      const ex = (s.exercises || []).find(e => e.exerciseId === lift.id)
      const done = (ex?.sets || []).filter(t => t.completed)
      if (done.length === 0) continue
      // Sets at the same weight share a line: 185 × 8, 8, 6.
      const groups = []
      for (const t of done) {
        const g = groups[groups.length - 1]
        if (g && g.weight === t.weight) g.reps.push(t.reps)
        else groups.push({ weight: t.weight, reps: [t.reps] })
      }
      rows.push({ date: s.date, text: groups.map(g => `${w(g.weight)} × ${g.reps.join(', ')}`).join('  ·  ') })
      if (rows.length === 6) break
    }
    return rows
  }, [sessions, lift.id, unit])

  const best = useMemo(() => findPR(sessions, lift.id), [sessions, lift.id])

  const series = points.map(p => ({
    date: p.date,
    value: shown === 'weight' ? displayWeight(p.weight, unit) : shown === 'reps' ? p.topReps : Math.round(displayWeight(p.score, unit)),
    // What a tap on the point says under its date.
    lines: [setText(p), ...(shown === 'score' ? [`Est. max ${Math.round(displayWeight(p.score, unit))} ${unit}`] : [])],
  }))
  const tone = toneOf(lift)

  return (
    <div className="pb-6">
      <div className="px-4 pt-3">
        <button onClick={onBack} className="flex items-center gap-1 -ml-1 py-1.5 pr-3 text-xs font-mono text-muted active:opacity-70">
          <ChevronLeft size={14} />
          Progress
        </button>
        <h2 className="font-display text-2xl tracking-wider text-text leading-tight mt-1">{lift.name}</h2>
        <p className="text-[12px] font-mono text-muted uppercase tracking-wider mt-1">
          {lift.inProgram ? lift.workouts.join(' · ') : 'Not in your program now'}
        </p>
      </div>

      <div className="px-4 mt-3 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-xl px-4 py-3">
            <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Last</p>
            <p className="font-display text-3xl tracking-wide text-text leading-none mt-1.5">{lift.latest ? setText(lift.latest) : '—'}</p>
            <p className="text-[12px] font-mono text-muted mt-1.5">{lift.latest ? shortDate(lift.latest.date) : 'Not logged yet'}</p>
          </div>
          <div className={`bg-card border rounded-xl px-4 py-3 ${lift.status === 'up' ? 'border-accent/30' : 'border-border'}`}>
            <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Since {shortDate(start)}</p>
            <p className={`font-display text-3xl tracking-wide leading-none mt-1.5 ${tone.text}`}>{lift.change != null ? pct(lift.change) : '—'}</p>
            <p className="text-[12px] font-mono text-muted mt-1.5">
              {lift.change != null ? `${lift.points.length} sessions compared`
                : lift.timed ? 'Timed lifts are not scored'
                : lift.status === 'single' ? 'One session so far' : 'Not trained in this period'}
            </p>
          </div>
        </div>

        {next && (
          <div className="bg-card border border-border rounded-xl px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[12px] font-mono text-muted uppercase tracking-wider">Next session</p>
              {next.weight != null && <p className="text-xs font-mono font-medium text-text">{w(next.weight)}</p>}
            </div>
            <p className={`text-sm font-body font-medium mt-1.5 ${next.tone === 'accent' ? 'text-accent' : next.tone === 'warn' ? 'text-accent-secondary' : 'text-text'}`}>{next.headline}</p>
            {next.detail && <p className="text-[13px] font-mono text-muted leading-snug mt-1">{next.detail}</p>}
          </div>
        )}

        <div className="bg-card border border-border rounded-xl px-4 py-3.5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <p className="text-[12px] font-mono text-muted uppercase tracking-wider">History</p>
            <div className="flex gap-1" role="group" aria-label="What the chart shows">
              {[['weight', 'Weight'], ['reps', lift.timed ? 'Seconds' : 'Reps'], ...(lift.timed ? [] : [['score', 'Est. max']])].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setMetric(key)}
                  aria-pressed={shown === key}
                  className={`px-2 py-1 rounded-md text-[12px] font-mono border transition-colors ${shown === key ? 'bg-accent/10 border-accent/30 text-accent' : 'border-border text-muted'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <HistoryChart series={series} unit={shown === 'reps' ? repsWord : unit} name={lift.name} whole={shown !== 'weight'} />
          {recordChanged && (
            <p className="text-[12px] font-mono text-muted/70 leading-snug mt-2">
              Compared from {shortDate(measuredFrom)}. Before that this lift was logged a different way, so the earlier numbers are shown but not counted.
            </p>
          )}
        </div>

        <div className="bg-card border border-border rounded-xl px-4 py-3.5">
          <p className="text-[12px] font-mono text-muted uppercase tracking-wider mb-1">Recent sessions</p>
          {recent.length === 0 && <p className="text-xs font-mono text-muted py-3">Nothing logged yet.</p>}
          {recent.map((row, i) => (
            <div key={row.date} className={`flex items-baseline gap-3 py-2 ${i > 0 ? 'border-t border-border/60' : ''}`}>
              <p className="text-[12px] font-mono text-muted w-12 shrink-0">{shortDate(row.date)}</p>
              <p className="text-xs font-mono text-text leading-snug">{row.text}{lift.timed ? ' sec' : ''}</p>
            </div>
          ))}
          {best && !lift.timed && (
            <div className="flex items-baseline gap-3 pt-2.5 mt-1 border-t border-border">
              <p className="text-[12px] font-mono text-accent w-12 shrink-0">Best</p>
              <p className="text-xs font-mono text-text">{w(best.weight)} × {best.reps} <span className="text-muted">· {shortDate(best.date)}</span></p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Dotted lines at round values, each labelled in a gutter on the left, so any dot can be
// read against them. The scale is stretched to the outer two lines.
const GRID = '#565c62'
const LABEL = '#a3a8ae'

function HistoryChart({ series, unit, name, whole }) {
  const [picked, setPicked] = useState(null)
  if (series.length < 2) {
    return <p className="text-xs font-mono text-muted text-center py-8">{series.length === 1 ? 'One session so far. The line starts with the second.' : 'Nothing logged yet.'}</p>
  }
  const W = 320
  const H = 140
  const PAD = 10
  const values = series.map(s => s.value)
  const peak = peakIndex(values)
  const { ticks, domain } = niceScale(values, { whole })
  const labels = ticks.map(fmt)
  // Room for the longest label at 9 units of mono type, and a gap before the lines start.
  const gutter = Math.max(...labels.map(l => l.length)) * 5.5 + 8
  const plot = W - gutter
  const yOf = (v) => linePoints([v], plot, H, PAD, domain)[0][1]
  const pts = linePoints(values, plot, H, PAD, domain).map(([x, y]) => [+(x + gutter).toFixed(1), y])
  const floor = yOf(domain[0])
  const last = pts[pts.length - 1]
  return (
    <div>
      <div className="flex justify-between text-[12px] font-mono text-muted mb-1">
        <button onClick={() => setPicked(p => (p === peak ? null : peak))} aria-pressed={picked === peak} className="-my-2 py-2 text-accent active:opacity-70">
          Peak {fmt(values[peak])} {unit} · {shortDate(series[peak].date)}
        </button>
        <span className="text-text">Last {fmt(values[values.length - 1])} {unit}</span>
      </div>
      <TapChart
        points={pts} width={W} height={H} selected={picked} onSelect={setPicked} label={`${name} history`}
        describe={(i) => ({ title: fullDate(series[i].date), lines: series[i].lines })}
      >
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" role="img" aria-label={`${name}: ${fmt(values[0])} to ${fmt(values[values.length - 1])} ${unit} over ${series.length} sessions`}>
        {ticks.map((t, i) => (
          <g key={t}>
            <line x1={gutter} x2={W - 2} y1={yOf(t)} y2={yOf(t)} stroke={GRID} strokeWidth="1" strokeDasharray="1 4" strokeLinecap="round" />
            <text x={gutter - 6} y={yOf(t)} dy="3.2" textAnchor="end" fontSize="9" fontFamily="'DM Sans', monospace" fill={LABEL}>{labels[i]}</text>
          </g>
        ))}
        <polygon points={`${pts[0][0]},${floor} ${pts.map(p => p.join(',')).join(' ')} ${last[0]},${floor}`} fill="rgba(232,255,71,0.07)" />
        <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {series.length <= 24 && pts.slice(0, -1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill="#111315" stroke={ACCENT} strokeWidth="1.2" />)}
        <circle cx={last[0]} cy={last[1]} r="4" fill={ACCENT} />
      </svg>
      </TapChart>
      <div className="flex justify-between text-[12px] font-mono text-muted mt-1" style={{ paddingLeft: `${(gutter / W) * 100}%` }}>
        <span>{shortDate(series[0].date)}</span>
        <span>{series.length} sessions</span>
        <span>{shortDate(series[series.length - 1].date)}</span>
      </div>
    </div>
  )
}
