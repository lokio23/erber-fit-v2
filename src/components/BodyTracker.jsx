import { useState, useMemo } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import { Minus, Plus, Check, ChevronDown } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import { getTodayStr, formatDate } from '../utils/calculations'
import {
  withDefaults, logWeighIn, logTape, setGoal, currentWeight, weeklyRate, trendZone, trendReadiness,
  goalProgress, latestBodyFat, weightAtBodyFat, tapeChange, LOSS_BAND,
} from '../utils/body'
import { liftTrends, weeklyVerdict } from '../utils/checkin'

// The body-fat range being aimed for. Lean enough for clear definition.
const TARGET_BF = { low: 10, high: 12 }

const RECENT_WEIGH_INS = 5

const TONE = {
  good: { box: 'bg-accent/10 border-accent/20', text: 'text-accent' },
  warn: { box: 'bg-accent-secondary/5 border-accent-secondary/20', text: 'text-accent-secondary/90' },
  muted: { box: 'bg-bg border-border/60', text: 'text-muted' },
}

const ZONE_LABEL = { too_fast: 'Too fast', on_track: 'On pace', slow: 'Slow', flat: 'Flat', gaining: 'Gaining' }
const ZONE_TEXT = { too_fast: 'text-accent-secondary', on_track: 'text-accent', slow: 'text-text', flat: 'text-muted', gaining: 'text-accent-secondary' }

const TAPE_FIELDS = [
  { key: 'waist', label: 'Waist', hint: 'at the navel' },
  { key: 'neck', label: 'Neck', hint: 'below the larynx' },
  { key: 'chest', label: 'Chest' },
  { key: 'arm', label: 'Arm', hint: 'flexed' },
  { key: 'thigh', label: 'Thigh' },
]

const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1)
const shortDate = (dateStr) => new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function Section({ title, summary, open, onToggle, children }) {
  return (
    <div className="border-t border-border pt-3 mt-3">
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center justify-between gap-3 text-left active:opacity-70">
        <span className="text-[12px] font-mono text-muted uppercase tracking-wider shrink-0">{title}</span>
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="text-[12px] font-mono text-muted/70 truncate">{summary}</span>
          <ChevronDown size={13} className={`text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

export default function BodyTracker() {
  const { sessions, settings, setSettings } = useWorkout()
  const today = getTodayStr()
  const body = withDefaults(settings.body)

  const now = currentWeight(body, today)
  const trend = trendReadiness(body, today)
  const rate = weeklyRate(body, today)
  const zone = trendZone(rate, now?.weight)
  const progress = goalProgress(body, today)
  const lifts = useMemo(() => liftTrends(sessions, today), [sessions, today])
  const verdict = weeklyVerdict({ current: now, rate, zone, lifts, trend })
  const bodyFat = latestBodyFat(body)
  const loggedToday = body.weighIns.find(e => e.date === today) || null

  const lastWeight = body.weighIns.length ? body.weighIns[body.weighIns.length - 1].weight : (settings.bodyweight || '')
  const [weight, setWeight] = useState(String(loggedToday?.weight ?? lastWeight))
  const [openGoal, setOpenGoal] = useState(false)
  const [openTape, setOpenTape] = useState(false)
  const [allWeighIns, setAllWeighIns] = useState(false)
  const [goalInput, setGoalInput] = useState(body.goalWeight ? String(body.goalWeight) : '')
  const [feet, setFeet] = useState(body.heightIn ? String(Math.floor(body.heightIn / 12)) : '')
  const [inches, setInches] = useState(body.heightIn ? String(Math.round((body.heightIn % 12) * 10) / 10) : '')
  const [tape, setTape] = useState({})

  const adjust = (delta) => setWeight(fmt(Math.max(0, (Number(weight) || 0) + delta)))
  const canLog = Number(weight) > 0

  const saveWeighIn = () => {
    if (!canLog) return
    const w = Math.round(Number(weight) * 10) / 10
    // The bodyweight setting follows the scale — the pull-up maths reads it.
    setSettings(prev => ({ ...prev, body: logWeighIn(prev.body, today, w), bodyweight: w }))
  }

  const saveGoal = () => {
    const heightIn = (Number(feet) || 0) * 12 + (Number(inches) || 0)
    setSettings(prev => ({ ...prev, body: setGoal(prev.body, { goalWeight: goalInput, heightIn }, today) }))
    setOpenGoal(false)
  }

  const saveTape = () => {
    setSettings(prev => ({ ...prev, body: logTape(prev.body, today, tape) }))
    setTape({})
    setOpenTape(false)
  }

  const chartData = useMemo(() => {
    const cutoff = new Date(today + 'T12:00:00')
    cutoff.setDate(cutoff.getDate() - 84)
    return body.weighIns
      .filter(e => new Date(e.date + 'T12:00:00') >= cutoff)
      .map(e => ({ date: shortDate(e.date), weight: e.weight }))
  }, [body.weighIns, today])

  // What the tape says about the goal. "With all muscle kept" is the generous case, so
  // these are the heaviest that range could be.
  const leanRange = now && bodyFat ? {
    high: weightAtBodyFat(now.weight, bodyFat.pct, TARGET_BF.high),
    low: weightAtBodyFat(now.weight, bodyFat.pct, TARGET_BF.low),
  } : null
  const fatAtGoal = now && bodyFat && body.goalWeight
    ? Math.round((1 - (now.weight * (1 - bodyFat.pct / 100)) / body.goalWeight) * 1000) / 10
    : null
  const waist = tapeChange(body, 'waist')

  const goalSummary = body.goalWeight ? `${fmt(body.goalWeight)} lbs${body.heightIn ? ` · ${Math.floor(body.heightIn / 12)}'${Math.round(body.heightIn % 12)}"` : ''}` : 'Not set'
  const tapeSummary = waist ? `Waist ${fmt(waist.value)}"${waist.change != null ? ` (${waist.change > 0 ? '+' : ''}${fmt(waist.change)})` : ''} · ${shortDate(waist.date)}` : 'Not measured yet'
  const tapeHasInput = Object.values(tape).some(v => Number(v) > 0)

  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3.5">
      <p className="text-[13px] font-body text-muted mb-3">Leaning out</p>

      {/* The week in one line */}
      <div className={`px-3 py-2.5 rounded-lg border ${TONE[verdict.tone].box}`}>
        <p className={`text-[13px] font-mono leading-snug ${TONE[verdict.tone].text}`}>{verdict.text}</p>
      </div>

      {/* Where it stands */}
      <div className="grid grid-cols-3 gap-3 mt-3">
        <div className="text-center">
          <p className="text-2xl font-mono font-medium text-text">{now ? fmt(now.weight) : '—'}</p>
          <p className="text-[12px] font-mono text-muted mt-0.5">
            {now ? (now.stale ? `Last, ${shortDate(now.latestDate)}` : now.entries > 1 ? '7-day average' : 'This week') : 'No weigh-in'}
          </p>
        </div>
        <div className="text-center">
          <p className={`text-2xl font-mono font-medium ${zone ? ZONE_TEXT[zone] : 'text-muted/40'}`}>
            {rate != null ? `${rate > 0 ? '+' : rate < 0 ? '−' : ''}${fmt(Math.abs(rate))}` : '—'}
          </p>
          <p className="text-[12px] font-mono text-muted mt-0.5 whitespace-nowrap">{zone ? `lb/wk · ${ZONE_LABEL[zone]}` : now && !trend.ready ? 'lb/wk · too early' : 'lb a week'}</p>
        </div>
        <div className="text-center">
          <p className="text-2xl font-mono font-medium text-text">{progress ? (progress.reached ? '0' : fmt(progress.toGo)) : '—'}</p>
          <p className="text-[12px] font-mono text-muted mt-0.5">{progress ? `lb to ${fmt(progress.goal)}` : 'No goal set'}</p>
        </div>
      </div>

      {/* Weigh-in: prefilled, so the usual case is one tap */}
      <div className="flex items-center gap-2 px-2.5 py-2.5 mt-3 rounded-lg bg-bg border border-border">
        <button onClick={() => adjust(-0.5)} aria-label="Half a pound less"
          className="w-9 h-9 rounded-md bg-card border border-border text-muted hover:text-text active:opacity-70 flex items-center justify-center shrink-0">
          <Minus size={13} />
        </button>
        <input
          type="number"
          inputMode="decimal"
          value={weight}
          onChange={e => setWeight(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') saveWeighIn() }}
          aria-label="Bodyweight in pounds"
          className="flex-1 min-w-0 bg-card border border-border rounded px-1 py-1.5 text-sm font-mono text-text text-center focus:outline-none focus:border-accent/50"
        />
        <button onClick={() => adjust(0.5)} aria-label="Half a pound more"
          className="w-9 h-9 rounded-md bg-card border border-border text-muted hover:text-text active:opacity-70 flex items-center justify-center shrink-0">
          <Plus size={13} />
        </button>
        <span className="text-[12px] font-mono text-muted/60 shrink-0">lbs</span>
        <button
          onClick={saveWeighIn}
          disabled={!canLog}
          aria-label={loggedToday ? 'Update today’s weigh-in' : 'Log weigh-in'}
          className="flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 rounded-md bg-accent/10 text-accent text-xs font-mono uppercase tracking-wider disabled:opacity-20 hover:bg-accent/20 active:opacity-70 transition-colors shrink-0"
        >
          <Check size={14} />
          {loggedToday ? 'Update' : 'Log'}
        </button>
      </div>
      <p className="text-[12px] font-mono text-muted/50 mt-1.5 pl-1 leading-snug">
        {loggedToday
          ? `Logged today: ${fmt(loggedToday.weight)} lbs.`
          : 'Same time of day each time — mornings, before eating, is the steadiest.'}
      </p>

      {/* Trend */}
      {chartData.length > 1 && (
        <div className="mt-3">
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={chartData} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#30353a" />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#a3a8ae', fontFamily: 'DM Sans' }} stroke="#30353a" minTickGap={24} />
              <YAxis tick={{ fontSize: 10, fill: '#a3a8ae', fontFamily: 'DM Sans' }} stroke="#30353a" width={36}
                domain={[min => Math.floor(Math.min(min, body.goalWeight || min) - 2), max => Math.ceil(max + 2)]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1d2023', border: '1px solid #30353a', borderRadius: '8px', fontSize: '12px', fontFamily: 'DM Sans' }}
                labelStyle={{ color: '#f2f2ef' }}
                formatter={(val) => [`${val} lbs`, 'Weight']}
              />
              {body.goalWeight && (
                <ReferenceLine y={body.goalWeight} stroke="#e8ff47" strokeDasharray="4 4" strokeOpacity={0.5}
                  label={{ value: 'goal', position: 'insideBottomRight', fill: '#e8ff47', fontSize: 9, fontFamily: 'DM Sans', opacity: 0.7 }} />
              )}
              <Line type="monotone" dataKey="weight" stroke="#e8ff47" strokeWidth={2} dot={{ fill: '#e8ff47', r: 2.5 }} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Progress to the goal */}
      {progress && (
        <div className="mt-3">
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: '#2c3035' }}
            role="progressbar" aria-valuenow={Math.round(progress.fraction * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to goal weight">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.round(progress.fraction * 100)}%`, background: 'linear-gradient(to right, #b8cc30, #e8ff47)' }} />
          </div>
          <p className="text-[12px] font-mono text-muted mt-1.5 leading-snug">
            {progress.reached
              ? `Goal reached. Started at ${fmt(progress.start)}.`
              : `${fmt(progress.start)} → ${fmt(progress.goal)}, ${Math.round(progress.fraction * 100)}% of the way.${
                  progress.weeksLeft != null
                    ? ` About ${Math.round(progress.weeksLeft)} week${Math.round(progress.weeksLeft) === 1 ? '' : 's'} at this rate — ${formatDate(progress.eta)}.`
                    : ''}`}
          </p>
        </div>
      )}

      {/* Lifts — holding is the point */}
      {lifts.compared > 0 && (
        <div className="mt-3 pt-3 border-t border-border">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[12px] font-mono text-muted uppercase tracking-wider shrink-0">Lifts</p>
            <p className="text-[12px] font-mono text-muted/70 text-right">last 2 weeks against the 4 before</p>
          </div>
          <p className="text-xs font-mono mt-1.5">
            <span className="text-accent">{lifts.up.length} up</span>
            <span className="text-muted/50"> · </span>
            <span className="text-text">{lifts.held.length} held</span>
            <span className="text-muted/50"> · </span>
            <span className={lifts.down.length ? 'text-accent-secondary' : 'text-muted'}>{lifts.down.length} down</span>
          </p>
          {lifts.down.length > 0 && (
            <p className="text-[12px] font-mono text-muted/70 mt-1 leading-snug">Down: {lifts.down.map(l => l.name).join(', ')}</p>
          )}
          <p className="text-[12px] font-mono text-muted/40 mt-1 leading-snug">
            While leaning out, a lift that holds is doing its job.
          </p>
        </div>
      )}

      {/* Every measurement as it stands, and every weigh-in, without opening anything. */}
      <div className="mt-3 pt-3 border-t border-border">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-body font-semibold text-text">Measurements</p>
          <p className="text-[12px] font-body text-muted">inches, since the time before</p>
        </div>
        {TAPE_FIELDS.map(({ key, label, hint }) => {
          const m = tapeChange(body, key)
          return (
            <div key={key} className="flex items-baseline gap-3 py-1.5 border-b border-border/50 last:border-b-0">
              <span className="flex-1 text-sm font-body text-text">{label}{hint && <span className="text-[12px] text-muted"> {hint}</span>}</span>
              {m?.change != null && <span className="text-[13px] font-mono text-muted">{m.change > 0 ? '+' : m.change < 0 ? '−' : ''}{fmt(Math.abs(m.change))}</span>}
              <span className={`w-14 text-right text-sm font-mono ${m ? 'font-semibold text-text' : 'text-muted/60'}`}>{m ? `${fmt(m.value)}"` : '—'}</span>
            </div>
          )
        })}
      </div>

      {body.weighIns.length > 0 && (
        <div className="mt-3 pt-3 border-t border-border">
          <p className="text-sm font-body font-semibold text-text">Weigh-ins</p>
          {[...body.weighIns].reverse().slice(0, allWeighIns ? undefined : RECENT_WEIGH_INS).map((entry, i, list) => {
            const before = [...body.weighIns].reverse()[i + 1]
            const change = before ? Math.round((entry.weight - before.weight) * 10) / 10 : null
            return (
              <div key={entry.date} className={`flex items-baseline gap-3 py-1.5 ${i < list.length - 1 ? 'border-b border-border/50' : ''}`}>
                <span className="flex-1 text-sm font-body text-text">{formatDate(entry.date)}</span>
                {change != null && <span className="text-[13px] font-mono text-muted">{change > 0 ? '+' : change < 0 ? '−' : ''}{fmt(Math.abs(change))}</span>}
                <span className="w-16 text-right text-sm font-mono font-semibold text-text">{fmt(entry.weight)}</span>
              </div>
            )
          })}
          {body.weighIns.length > RECENT_WEIGH_INS && (
            <button onClick={() => setAllWeighIns(a => !a)} className="w-full mt-1 py-2 text-[13px] font-body text-muted active:opacity-70">
              {allWeighIns ? 'Show fewer' : `Show all ${body.weighIns.length}`}
            </button>
          )}
        </div>
      )}

      {/* Goal */}
      <Section title="Goal" summary={goalSummary} open={openGoal} onToggle={() => setOpenGoal(o => !o)}>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[12px] font-mono text-muted block mb-1">Goal weight</label>
            <input type="number" inputMode="decimal" value={goalInput} onChange={e => setGoalInput(e.target.value)} placeholder="lbs"
              className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs font-mono text-text text-center placeholder:text-muted/40 focus:outline-none focus:border-accent/50" />
          </div>
          <div>
            <label className="text-[12px] font-mono text-muted block mb-1">Height, ft</label>
            <input type="number" inputMode="numeric" value={feet} onChange={e => setFeet(e.target.value)} placeholder="6"
              className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs font-mono text-text text-center placeholder:text-muted/40 focus:outline-none focus:border-accent/50" />
          </div>
          <div>
            <label className="text-[12px] font-mono text-muted block mb-1">in</label>
            <input type="number" inputMode="decimal" value={inches} onChange={e => setInches(e.target.value)} placeholder="1"
              className="w-full bg-bg border border-border rounded px-2 py-1.5 text-xs font-mono text-text text-center placeholder:text-muted/40 focus:outline-none focus:border-accent/50" />
          </div>
        </div>
        <p className="text-[12px] font-mono text-muted/50 mt-2 leading-snug">
          The pace aimed for is {LOSS_BAND.min}–{LOSS_BAND.max}% of bodyweight a week. Height is only used for the body-fat estimate.
        </p>
        <button onClick={saveGoal}
          className="mt-2.5 w-full py-2 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 active:opacity-70 transition-colors">
          Save
        </button>
      </Section>

      {/* Tape */}
      <Section title="Add measurements" summary={tapeSummary} open={openTape} onToggle={() => setOpenTape(o => !o)}>
        <div className="grid grid-cols-5 gap-1.5">
          {TAPE_FIELDS.map(({ key, label }) => {
            const last = tapeChange(body, key)
            return (
              <div key={key}>
                <label className="text-[12px] font-mono text-muted block mb-1 text-center">{label}</label>
                <input type="number" inputMode="decimal" value={tape[key] ?? ''} placeholder={last ? fmt(last.value) : 'in'}
                  onChange={e => setTape(t => ({ ...t, [key]: e.target.value }))} aria-label={`${label} in inches`}
                  className="w-full bg-bg border border-border rounded px-1 py-1.5 text-xs font-mono text-text text-center placeholder:text-muted/40 focus:outline-none focus:border-accent/50" />
              </div>
            )
          })}
        </div>
        <p className="text-[12px] font-mono text-muted/50 mt-2 leading-snug">
          Inches. Once a month is plenty. Waist at the navel and neck just below the larynx are the two that matter; leave the rest blank if you like.
        </p>
        <button onClick={saveTape} disabled={!tapeHasInput}
          className="mt-2.5 w-full py-2 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent disabled:opacity-30 hover:bg-accent/20 active:opacity-70 transition-colors">
          Save measurements
        </button>

        {/* What the tape says about the goal */}
        {bodyFat ? (
          <div className="mt-3 px-3 py-2.5 rounded-lg bg-bg border border-border/60">
            <p className="text-[13px] font-mono text-text leading-snug">
              About {Math.round(bodyFat.pct)}% body fat, from the {shortDate(bodyFat.date)} tape.
            </p>
            {leanRange && (
              <p className="text-[12px] font-mono text-muted leading-snug mt-1">
                {TARGET_BF.low}–{TARGET_BF.high}% would be about {Math.round(leanRange.low)}–{Math.round(leanRange.high)} lbs with all your muscle kept
                {fatAtGoal != null ? `; your goal of ${fmt(body.goalWeight)} would be about ${Math.round(fatAtGoal)}%.` : '.'}
              </p>
            )}
            <p className="text-[12px] font-mono text-muted/50 leading-snug mt-1">
              A tape estimate is good to within three or four points either way. Watch which way it moves, not the number.
            </p>
          </div>
        ) : (
          <p className="text-[12px] font-mono text-muted/50 mt-2 leading-snug">
            With a waist, a neck and your height, this gives a rough body-fat estimate and the weight your {TARGET_BF.low}–{TARGET_BF.high}% goal works out to.
          </p>
        )}
      </Section>
    </div>
  )
}
