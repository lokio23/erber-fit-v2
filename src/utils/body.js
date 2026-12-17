// Bodyweight, tape measures and a goal — the half of "am I getting leaner" that the
// training log cannot see. Plain functions of a `body` object, which lives in settings
// so it syncs with everything else:
//
//   { goalWeight, startWeight, startDate, heightIn,
//     weighIns: [{ date, weight }],                     pounds, one per day
//     tape:     [{ date, waist, neck, chest, arm, thigh }] }   inches
//
// What is and is not evidence here. docs/PROGRAM-AUDIT.md and reports/ reviewed training
// for muscle GAIN. Nothing in this repo reviews leaning out. The loss band and the
// body-fat formula below are widely cited figures that have not been checked against
// sources the way those reports were, and the comments say so where they are used.

const DAY_MS = 86400000
const toDay = (dateStr) => Math.round(new Date(dateStr + 'T12:00:00').getTime() / DAY_MS)
const byDate = (a, b) => a.date.localeCompare(b.date)
const round1 = (n) => Math.round(n * 10) / 10

export const EMPTY_BODY = { goalWeight: null, startWeight: null, startDate: null, heightIn: null, weighIns: [], tape: [] }
export const withDefaults = (body) => ({ ...EMPTY_BODY, ...(body || {}) })

// Percent of bodyweight lost per week. The commonly cited range for losing fat while
// keeping muscle; faster than the top of it is where muscle loss becomes the worry.
// [Not reviewed in this repo — see the note at the top of the file.]
export const LOSS_BAND = { min: 0.5, max: 1.0 }

// One weigh-in per day: logging again on the same day replaces it.
export function logWeighIn(body, date, weight) {
  const b = withDefaults(body)
  const w = round1(Number(weight))
  if (!(w > 0)) return b
  return { ...b, weighIns: [...b.weighIns.filter(e => e.date !== date), { date, weight: w }].sort(byDate) }
}

export function logTape(body, date, values) {
  const b = withDefaults(body)
  const clean = Object.fromEntries(
    Object.entries(values || {}).map(([k, v]) => [k, round1(Number(v))]).filter(([, v]) => v > 0)
  )
  if (Object.keys(clean).length === 0) return b
  return { ...b, tape: [...b.tape.filter(e => e.date !== date), { date, ...clean }].sort(byDate) }
}

// Setting a goal fixes the starting line: the weight on the day it was set.
export function setGoal(body, { goalWeight, heightIn }, today) {
  const b = withDefaults(body)
  const goal = Number(goalWeight) > 0 ? round1(Number(goalWeight)) : null
  const now = currentWeight(b, today)
  const changed = goal !== b.goalWeight
  return {
    ...b,
    goalWeight: goal,
    heightIn: Number(heightIn) > 0 ? round1(Number(heightIn)) : b.heightIn,
    startWeight: changed ? (now?.weight ?? null) : b.startWeight,
    startDate: changed ? today : b.startDate,
  }
}

// Bodyweight moves a couple of pounds a day on water alone, so "current" is the average
// of the last seven days of weigh-ins, not the last one. With nothing in the last week
// it falls back to the most recent, and says how old it is.
export function currentWeight(body, today) {
  const { weighIns } = withDefaults(body)
  if (weighIns.length === 0) return null
  const t = toDay(today)
  const week = weighIns.filter(e => t - toDay(e.date) >= 0 && t - toDay(e.date) < 7)
  const latest = weighIns[weighIns.length - 1]
  if (week.length === 0) return { weight: latest.weight, entries: 0, latestDate: latest.date, stale: true }
  const avg = week.reduce((s, e) => s + e.weight, 0) / week.length
  return { weight: round1(avg), entries: week.length, latestDate: latest.date, stale: false }
}

export function daysSinceWeighIn(body, today) {
  const { weighIns } = withDefaults(body)
  if (weighIns.length === 0) return null
  return toDay(today) - toDay(weighIns[weighIns.length - 1].date)
}

// How much the trend needs before it is read out: this many weigh-ins, the first and
// last at least this many days apart.
//
// The first version asked for two weigh-ins a week apart. In real use that produced
// "down 3.2 lb a week — too fast, eat a little more" from four weigh-ins over nine
// days, and "on track, 1.5 lb a week" two weigh-ins later. Neither was a finding. Day
// to day the scale moves a couple of pounds on water alone, and the first week of a
// deficit drops more water still, so a short line is mostly those two things. Advice
// to eat more should not rest on it. Four weigh-ins also lets someone who weighs once
// a week get a trend at all — a higher count would never fit in the four-week window.
// [Judgement, not a sourced figure — see the note at the top of the file.]
export const TREND_MIN_DAYS = 14
export const TREND_MIN_WEIGH_INS = 4

const trendPoints = (body, today, windowDays) => {
  const t = toDay(today)
  return withDefaults(body).weighIns
    .map(e => ({ x: toDay(e.date), y: e.weight }))
    .filter(p => t - p.x >= 0 && t - p.x < windowDays)
}

// Whether there is enough to read a trend from, and how far off it is if not.
export function trendReadiness(body, today, windowDays = 28) {
  const pts = trendPoints(body, today, windowDays)
  const count = pts.length
  const days = count > 1 ? pts[count - 1].x - pts[0].x : 0
  const weighInsToGo = Math.max(0, TREND_MIN_WEIGH_INS - count)
  const daysToGo = Math.max(0, TREND_MIN_DAYS - days)
  return { ready: count > 0 && weighInsToGo === 0 && daysToGo === 0, count, days, weighInsToGo, daysToGo }
}

// Pounds per week, from a straight line fitted through the last four weeks of
// weigh-ins. A fitted line uses every entry, so it works the same for someone who
// weighs daily and someone who weighs on Sundays. Null until trendReadiness says there
// is enough to go on.
export function weeklyRate(body, today, windowDays = 28) {
  if (!trendReadiness(body, today, windowDays).ready) return null
  const pts = trendPoints(body, today, windowDays)
  const n = pts.length
  const mx = pts.reduce((s, p) => s + p.x, 0) / n
  const my = pts.reduce((s, p) => s + p.y, 0) / n
  const sxx = pts.reduce((s, p) => s + (p.x - mx) ** 2, 0)
  const sxy = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0)
  return (sxy / sxx) * 7
}

// too_fast | on_track | slow | flat | gaining
export function trendZone(ratePerWeek, weight) {
  if (ratePerWeek == null || !(weight > 0)) return null
  const pct = (ratePerWeek / weight) * 100
  if (pct < -LOSS_BAND.max - 1e-9) return 'too_fast'
  if (pct <= -LOSS_BAND.min + 1e-9) return 'on_track'
  if (pct <= -0.1) return 'slow'
  if (pct < 0.1) return 'flat'
  return 'gaining'
}

// How far from the starting line to the goal, and when the current rate gets there.
export function goalProgress(body, today) {
  const b = withDefaults(body)
  const now = currentWeight(b, today)
  if (!b.goalWeight || !now) return null
  const start = b.startWeight ?? b.weighIns[0].weight
  const toGo = round1(now.weight - b.goalWeight)
  const span = start - b.goalWeight
  const fraction = span > 0 ? Math.max(0, Math.min(1, (start - now.weight) / span)) : (toGo <= 0 ? 1 : 0)
  const rate = weeklyRate(b, today)
  const weeksLeft = toGo > 0 && rate != null && rate < -0.05 ? toGo / -rate : null
  let eta = null
  if (weeksLeft != null) {
    const d = new Date(today + 'T12:00:00')
    d.setDate(d.getDate() + Math.round(weeksLeft * 7))
    eta = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return { start, goal: b.goalWeight, current: now.weight, toGo, fraction, weeksLeft, eta, reached: toGo <= 0 }
}

// A rough body-fat estimate for men from a tape measure — the US Navy circumference
// method, inches. Rough means rough: it is typically quoted as good to within three or
// four percentage points, so it is useful for the trend and for sanity-checking a goal
// weight, not as a measurement. [Not reviewed in this repo.]
export function navyBodyFat({ waist, neck, heightIn } = {}) {
  if (!(waist > 0) || !(neck > 0) || !(heightIn > 0) || waist <= neck) return null
  const pct = 86.010 * Math.log10(waist - neck) - 70.041 * Math.log10(heightIn) + 36.76
  return pct > 2 && pct < 60 ? round1(pct) : null
}

// The weight at which a target body fat is reached if every pound of lean mass is kept.
// The honest reading is "no lighter than this": some lean mass is usually lost on the
// way down, which puts the real number a little lower.
export function weightAtBodyFat(weight, bodyFatPct, targetPct) {
  if (!(weight > 0) || bodyFatPct == null || !(targetPct > 0)) return null
  const lean = weight * (1 - bodyFatPct / 100)
  return round1(lean / (1 - targetPct / 100))
}

// The latest tape entry that has both measures the estimate needs.
export function latestBodyFat(body) {
  const b = withDefaults(body)
  for (const entry of [...b.tape].reverse()) {
    const pct = navyBodyFat({ waist: entry.waist, neck: entry.neck, heightIn: b.heightIn })
    if (pct != null) return { pct, date: entry.date }
  }
  return null
}

// Change in one tape measure between the latest entry that has it and the one before.
export function tapeChange(body, key) {
  const entries = withDefaults(body).tape.filter(e => e[key] > 0)
  if (entries.length === 0) return null
  const last = entries[entries.length - 1]
  const prev = entries[entries.length - 2] || null
  return { value: last[key], date: last.date, change: prev ? round1(last[key] - prev[key]) : null, since: prev?.date ?? null }
}

// Two copies of the log, from this device and from the cloud. Settings as a whole are
// replaced by the cloud copy on sign-in; doing that to this log would silently drop a
// weigh-in made with no signal. So entries are unioned by date, and where both sides
// have the same day the copy on this device wins — it is the one just typed.
export function mergeBody(local, remote) {
  if (!local && !remote) return undefined
  const l = withDefaults(local), r = withDefaults(remote)
  const union = (a, b) => {
    const map = new Map()
    for (const e of b) map.set(e.date, e)
    for (const e of a) map.set(e.date, e)
    return [...map.values()].sort(byDate)
  }
  return {
    goalWeight: l.goalWeight ?? r.goalWeight,
    startWeight: l.goalWeight != null ? l.startWeight : r.startWeight,
    startDate: l.goalWeight != null ? l.startDate : r.startDate,
    heightIn: l.heightIn ?? r.heightIn,
    weighIns: union(l.weighIns, r.weighIns),
    tape: union(l.tape, r.tape),
  }
}
