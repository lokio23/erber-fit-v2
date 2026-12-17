// The weekly read-out: is the weight coming off, and are the lifts holding while it does.
//
// When leaning out, a lift that HOLDS is doing its job — the same weight on the bar at a
// lower bodyweight means what is being lost is fat. The progression engine is built to
// push lifts up; this reads the same log with the opposite question.

import { LOSS_BAND, TREND_MIN_DAYS, TREND_MIN_WEIGH_INS } from './body'

const DAY_MS = 86400000
const toDay = (dateStr) => Math.round(new Date(dateStr + 'T12:00:00').getTime() / DAY_MS)

export const RECENT_DAYS = 14   // "lately": long enough to hold one session of every workout
export const PRIOR_DAYS = 28    // the four weeks before that, to compare against
export const HELD_WITHIN = 0.025 // a change smaller than 2.5% is a lift held, not moved

// One number for how a lift went in a session. The weight most sets were done at, and
// the AVERAGE reps done there, as an Epley estimate, so 185 x 8 and 190 x 6 can be
// compared. A bodyweight lift has no load to scale, so it is just its reps.
// sessionWork returns that number with the weight and reps behind it, for the Progress
// tab, which shows both; it must score a session exactly as this file does.
//
// The average, not the weakest set and not the best. Sets taken near the limit lose reps
// from first to last — 10, 8, 7, 7 is harder work than 8, 8, 8, 8, not worse. Scoring by
// the weakest set would mark a lift "down" the week its sets started being pushed
// properly; scoring by the best would reward one good set and ignore the rest.
export function sessionWork(exercise) {
  const done = (exercise.sets || []).filter(s => s.completed)
  if (done.length === 0) return null
  const counts = new Map()
  for (const s of done) counts.set(s.weight, (counts.get(s.weight) || 0) + 1)
  let weight = null
  for (const [w, n] of counts) {
    if (weight === null || n > counts.get(weight) || (n === counts.get(weight) && w > weight)) weight = w
  }
  const atWeight = done.filter(s => s.weight === weight)
  const reps = atWeight.reduce((sum, s) => sum + s.reps, 0) / atWeight.length
  return {
    weight,
    reps,
    topReps: Math.max(...atWeight.map(s => s.reps)),
    score: weight > 0 ? weight * (1 + reps / 30) : reps,
  }
}

function sessionScore(exercise) {
  return sessionWork(exercise)?.score ?? null
}

// Every lift trained both lately and in the four weeks before, sorted into up, held and
// down by its best session in each stretch.
export function liftTrends(sessions, today) {
  const t = toDay(today)
  const best = new Map() // id -> { name, recent, prior }
  for (const session of sessions || []) {
    const age = t - toDay(session.date)
    if (age < 0 || age >= RECENT_DAYS + PRIOR_DAYS) continue
    const bucket = age < RECENT_DAYS ? 'recent' : 'prior'
    for (const ex of session.exercises || []) {
      const score = sessionScore(ex)
      if (score == null) continue
      const entry = best.get(ex.exerciseId) || { id: ex.exerciseId, name: ex.name, recent: null, prior: null }
      if (entry[bucket] == null || score > entry[bucket]) entry[bucket] = score
      if (bucket === 'recent') entry.name = ex.name
      best.set(ex.exerciseId, entry)
    }
  }
  const out = { up: [], held: [], down: [] }
  for (const { id, name, recent, prior } of best.values()) {
    if (recent == null || prior == null || prior <= 0) continue
    const change = (recent - prior) / prior
    const lift = { id, name, change }
    if (change > HELD_WITHIN) out.up.push(lift)
    else if (change < -HELD_WITHIN) out.down.push(lift)
    else out.held.push(lift)
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.name.localeCompare(b.name))
  return { ...out, compared: out.up.length + out.held.length + out.down.length }
}

const lb = (n) => `${Math.abs(n).toFixed(1)} lb`

// One plain line. `goal` is 'lose' for now — the only direction the tracker is built for.
//
// `trend` is trendReadiness() from body.js. Until it is ready there is no verdict, only
// a statement of how much has been logged: a pace read from a few days of weigh-ins is
// water, and telling someone to eat more or less on the strength of it is worse than
// saying nothing.
export function weeklyVerdict({ current, rate, zone, lifts, trend }) {
  if (!current) return { tone: 'muted', text: 'Log a weigh-in to start the trend.' }
  if (rate == null) {
    const count = trend?.count ?? 1
    const sofar = count > 1
      ? `${count} weigh-ins over ${trend.days} day${trend.days === 1 ? '' : 's'} so far`
      : 'One weigh-in so far'
    return {
      tone: 'muted',
      text: `Too early to call. ${sofar} — the trend starts at ${TREND_MIN_WEIGH_INS} weigh-ins across ${TREND_MIN_DAYS / 7} weeks. Before that the scale is mostly showing water.`,
    }
  }

  const compared = lifts?.compared || 0
  const kept = compared ? lifts.up.length + lifts.held.length : 0
  const liftsLine = compared ? `${kept} of ${compared} lifts held or rose` : null
  // More than a quarter of lifts falling is the sign the deficit is costing muscle or recovery.
  const slipping = compared >= 4 && lifts.down.length / compared > 0.25

  switch (zone) {
    case 'too_fast':
      return { tone: 'warn', text: `Down ${lb(rate)} a week — faster than ${LOSS_BAND.max}% of your bodyweight. At this pace muscle is at risk; eat a little more.` }
    case 'on_track':
      return slipping
        ? { tone: 'warn', text: `Down ${lb(rate)} a week, which is on pace — but ${lifts.down.length} of ${compared} lifts fell. Ease the deficit a little, or look at sleep.` }
        : { tone: 'good', text: `On track. Down ${lb(rate)} a week${liftsLine ? `, and ${liftsLine}` : ''}.` }
    case 'slow':
      return { tone: 'muted', text: `Down ${lb(rate)} a week. That is under the usual ${LOSS_BAND.min}–${LOSS_BAND.max}% range, which is fine if it is a pace you can keep${liftsLine ? `. ${liftsLine[0].toUpperCase()}${liftsLine.slice(1)}` : ''}.` }
    case 'gaining':
      return { tone: 'warn', text: `Up ${lb(rate)} a week over the last four weeks. That is a surplus, not a deficit.` }
    default:
      return { tone: 'muted', text: 'Weight is flat over the last four weeks — maintenance, not a deficit.' }
  }
}
