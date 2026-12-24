import { useMemo, useState } from 'react'
import { Copy, Check, Trophy } from 'lucide-react'
import { useWorkout } from '../WorkoutContext'
import { EXERCISE_LIBRARY } from '../data/workouts'
import { getTodayStr } from '../utils/calculations'
import { perfectWeekAward } from '../utils/week'
import CountUp from './CountUp'
import { buildSummary, highlight, summaryText, setsText, percent } from '../utils/summary'

// One finished workout on one screen, laid out to be screenshotted: every lift, what was
// done, and how it compared with last time. The fuller record goes out as text through
// the copy button.

const TONE = {
  up: { text: 'text-accent', color: '#e8ff47' },
  same: { text: 'text-accent-secondary', color: '#ff8652' },
  down: { text: 'text-red-400', color: '#f87171' },
  new: { text: 'text-muted', color: '#7b8187' },
  skipped: { text: 'text-muted/60', color: '#3d4247' },
}

const shortDate = (dateStr) => new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older iOS, or a page without clipboard permission: the selection route.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    document.body.removeChild(area)
    return ok
  }
}

export default function WorkoutSummary({ session, onClose }) {
  const { sessions, program, settings } = useWorkout()
  const [copied, setCopied] = useState(null)

  const summary = useMemo(
    () => buildSummary(session, { sessions, program, settings, library: EXERCISE_LIBRARY, today: getTodayStr() }),
    [session, sessions, program, settings]
  )

  const award = useMemo(() => perfectWeekAward(session, sessions, EXERCISE_LIBRARY), [session, sessions])

  const handleCopy = async () => {
    const ok = await copyText(summaryText(summary))
    setCopied(ok ? 'yes' : 'no')
    setTimeout(() => setCopied(null), 2500)
  }

  const { counts } = summary
  const best = highlight(summary)
  const segments = [['up', counts.up], ['same', counts.same], ['down', counts.down], ['new', counts.new]].filter(([, n]) => n > 0)
  const change = summary.volumeChange
  const changeTone = change == null ? 'text-muted' : change > 0.005 ? 'text-accent' : change < -0.005 ? 'text-red-400' : 'text-accent-secondary'

  return (
    <div
      className="fixed inset-0 z-[70] bg-bg overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={`${summary.name} summary`}
    >
      <div className="max-w-md mx-auto px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(var(--safe-bottom)+0.75rem)]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-3xl tracking-wider text-text leading-none">{summary.name}</h2>
          <p className="text-[13px] font-mono text-muted shrink-0">
            {shortDate(summary.date)}{summary.minutes != null ? ` · ${summary.minutes} min` : ''}
          </p>
        </div>

        {award && (
          <div className="animate-rise mt-3 rounded-xl border-2 border-accent bg-card px-4 py-4 text-center">
            <Trophy size={30} className="mx-auto text-accent" aria-hidden="true" />
            <p className="text-2xl font-body font-bold text-accent leading-tight mt-1.5">Perfect week</p>
            <p className="text-sm font-body text-text mt-1">You hit all {award.total} muscles.</p>
            <p className="text-sm font-body text-muted mt-1">
              {award.count === 1 ? 'Your first one.'
                : award.streak > 1 ? `${award.streak} in a row${award.streak === award.bestStreak ? ', your best streak' : `. Your best is ${award.bestStreak}`}.`
                  : `That makes ${award.count}. A new streak starts here.`}
            </p>
          </div>
        )}

        {/* The best of the day first. The figures follow for anyone who wants them. */}
        <div className="animate-rise mt-3 rounded-xl border border-accent/25 bg-accent/10 px-4 py-3">
          <p className="text-xl font-body font-bold text-accent leading-tight">{best.title}</p>
          <p className="text-sm font-body text-text mt-1">{best.detail}</p>
        </div>

        <p className="text-[12px] font-mono text-muted uppercase tracking-wider mt-3">Total volume</p>
        <div className="flex items-baseline gap-2">
          <p className="font-display text-6xl tracking-wide text-accent leading-[0.9]"><CountUp value={summary.volume} /></p>
          <p className="text-[13px] font-mono text-muted">{summary.unit}</p>
          <p className={`ml-auto text-xs font-mono text-right ${changeTone}`}>
            {change != null ? `${percent(change)} vs ${shortDate(summary.previousDate)}` : summary.previousDate ? `last ${shortDate(summary.previousDate)}` : 'first one logged'}
          </p>
        </div>

        {segments.length > 0 && (
          <>
            <div className="flex gap-[3px] h-1.5 mt-3" aria-hidden="true">
              {segments.map(([key, n]) => (
                <div key={key} className="rounded-full" style={{ flex: n, background: TONE[key].color }} />
              ))}
            </div>
            <p className="text-[13px] font-mono text-muted mt-1.5">
              <span className="text-accent">{counts.up} up</span>
              {' · '}<span className={counts.same ? 'text-accent-secondary' : ''}>{counts.same} same</span>
              {' · '}<span className={counts.down ? 'text-red-400' : ''}>{counts.down} down</span>
              {counts.new > 0 && ` · ${counts.new} new`}
              {counts.skipped > 0 && ` · ${counts.skipped} skipped`}
            </p>
          </>
        )}

        <ul className="mt-2">
          {summary.lifts.map((lift, i) => {
            const tone = TONE[lift.status]
            return (
              <li key={`${lift.id}-${i}`} className="flex items-center gap-2.5 py-1 border-t border-border/70">
                <span className="w-[3px] h-7 shrink-0" style={{ background: tone.color }} aria-hidden="true" />
                <div className="flex-1 min-w-0">
                  <p className={`text-[13px] font-body font-medium leading-tight truncate ${lift.status === 'skipped' ? 'text-muted' : 'text-text'}`}>{lift.name}</p>
                  <p className="text-[13px] font-mono text-muted leading-tight mt-0.5 truncate">{setsText(lift.groups, lift)}</p>
                </div>
                <p className={`font-display text-lg tracking-wide leading-none text-right shrink-0 uppercase ${tone.text}`}>{lift.text}</p>
              </li>
            )
          })}
        </ul>

        <p className="text-[13px] font-mono text-muted border-t border-border/70 pt-2">
          {summary.setsDone} of {summary.setsPlanned} sets
          {summary.bodyweight ? ` · bodyweight ${summary.bodyweight.weight} ${summary.unit}` : ''}
        </p>

        <div className="flex gap-2 mt-3">
          <button
            onClick={handleCopy}
            className="flex-1 min-h-11 flex items-center justify-center gap-2 rounded-lg border border-accent/30 bg-accent/10 text-accent text-sm font-mono active:opacity-70"
          >
            {copied === 'yes' ? <Check size={15} /> : <Copy size={15} />}
            {copied === 'yes' ? 'Copied' : copied === 'no' ? "Couldn't copy" : 'Copy for Claude'}
          </button>
          <button
            onClick={onClose}
            className="min-h-11 px-6 rounded-lg border border-border bg-card text-sm font-mono text-text active:opacity-70"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
