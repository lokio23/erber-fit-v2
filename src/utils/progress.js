// What the Progress tab shows: how much stronger each lift is than it was at the start
// of a period, and the same for all of them together.
//
// Every number here is a lift compared with ITSELF. A session is scored the way the
// weekly check-in scores it (checkin.js: the weight most sets were done at, with the
// average reps there, as one figure), and a lift's change is its latest session against
// its first in the period. Nothing compares one lift with another, so how a lift is
// logged does not matter — as long as it is logged the same way throughout.
//
// That last condition is the one real history breaks. A lift logged as both dumbbells
// one month and one dumbbell the next, or moved from dumbbells to a barbell, did not get
// half or twice as strong. Two rules keep those out of the figures:
//
//   A blip — one session far below, or far above, the sessions on BOTH sides of it — is
//   a warm-up logged as work or a typo. It is dropped.
//
//   A break — a jump between two consecutive sessions bigger than training produces —
//   is the record changing, not the lifter. The comparison restarts after it: a lift is
//   only ever measured across a stretch logged one way.
//
// The thresholds are deliberately wide. A missed break shows a fake gain or loss; a
// false one only shortens the stretch a lift is measured over.

import { sessionWork, HELD_WITHIN } from './checkin'
import { isTrained, getWeekStart } from './calculations'
import { LAYOFF_DAYS } from './progression'
import { isTimed } from '../data/loadConventions'

// Between consecutive sessions: under 0.75 of the last one, or over 1.6 times it.
// Real sessions in this app's own history reach about +40% (a machine that had been
// badly under-loaded) and about -15% (a bad day). Layoffs come back at -10%.
export const DROP_BREAK = 0.75
export const RISE_BREAK = 1.6

export const PERIODS = ['30d', 'run', 'all']
export const GROUPS = ['Push', 'Pull', 'Legs']

const DAY_MS = 86400000
const toDay = (dateStr) => Math.round(new Date(dateStr + 'T12:00:00').getTime() / DAY_MS)
const pad = (n) => String(n).padStart(2, '0')
export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const trainedDates = (sessions) =>
  [...new Set((sessions || []).filter(isTrained).map(s => s.date))].sort()

// The first day a period covers.
//   30d — thirty days back.
//   run — the first workout after the last real break. A break is the same three weeks
//         the progression engine treats as a layoff, so "this run" and "back from a
//         layoff" mean the same thing everywhere in the app.
//   all — the first workout logged.
export function periodStart(sessions, period, today) {
  const dates = trainedDates(sessions).filter(d => d <= today)
  if (period === '30d') return addDays(today, -30)
  if (dates.length === 0) return today
  if (period === 'all') return dates[0]
  let start = dates[dates.length - 1]
  for (let i = dates.length - 2; i >= 0; i--) {
    if (toDay(start) - toDay(dates[i]) > LAYOFF_DAYS) break
    start = dates[i]
  }
  return start
}

// One point per day a lift was trained, oldest first.
export function liftPoints(sessions, exerciseId) {
  const byDate = new Map()
  for (const session of sessions || []) {
    const ex = (session.exercises || []).find(e => e.exerciseId === exerciseId)
    if (!ex) continue
    const work = sessionWork(ex)
    if (!work || !(work.score > 0)) continue
    const existing = byDate.get(session.date)
    if (!existing || work.score > existing.score) byDate.set(session.date, { date: session.date, ...work })
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

const isDrop = (from, to) => to < from * DROP_BREAK
const isRise = (from, to) => to > from * RISE_BREAK

// Blips out, then the stretch after the last break. Returns the points that can be
// compared with one another and with the latest session.
export function comparable(points) {
  const kept = points.filter((p, i) => {
    const prev = points[i - 1]
    const next = points[i + 1]
    if (!prev || !next) return true
    const low = isDrop(prev.score, p.score) && isDrop(next.score, p.score)
    const high = isRise(prev.score, p.score) && isDrop(p.score, next.score)
    return !low && !high
  })
  let from = 0
  for (let i = 1; i < kept.length; i++) {
    if (isDrop(kept[i - 1].score, kept[i].score) || isRise(kept[i - 1].score, kept[i].score)) from = i
  }
  return kept.slice(from)
}

// A lift over a period: its first and latest comparable sessions in it.
//   up / flat / down — compared, with `change` as a fraction (0.12 is +12%).
//   single           — trained once in the period, or once since its record changed.
//   none             — not trained in the period.
export function liftProgress(points, start, today) {
  const inPeriod = comparable(points).filter(p => p.date >= start && (!today || p.date <= today))
  if (inPeriod.length === 0) return { status: 'none', points: [], change: null }
  const first = inPeriod[0]
  const last = inPeriod[inPeriod.length - 1]
  if (inPeriod.length === 1) return { status: 'single', points: inPeriod, first, last, change: null }
  const change = last.score / first.score - 1
  const status = change > HELD_WITHIN ? 'up' : change < -HELD_WITHIN ? 'down' : 'flat'
  return { status, points: inPeriod, first, last, change }
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length

// How the compared lifts stand, taken together. `change` is the plain average of their
// changes: every lift counts once, a curl as much as a squat.
export function summarize(lifts) {
  const compared = lifts.filter(l => l.change != null)
  return {
    compared: compared.length,
    change: compared.length ? mean(compared.map(l => l.change)) : null,
    up: compared.filter(l => l.status === 'up').length,
    flat: compared.filter(l => l.status === 'flat').length,
    down: compared.filter(l => l.status === 'down').length,
  }
}

// The same average, week by week: at the end of each week, every compared lift's most
// recent session so far against its first. A lift joins the line the week it is first
// trained and holds its last value through weeks it is not trained, so the line moves
// only when a lift is actually done. Weeks run Monday to Sunday.
export function strengthIndex(lifts, start, today) {
  const compared = lifts.filter(l => l.change != null)
  if (compared.length === 0) return []
  const out = []
  for (let week = getWeekStart(start); week <= today; week = addDays(week, 7)) {
    const weekEnd = addDays(week, 6)
    const ratios = []
    for (const lift of compared) {
      let latest = null
      for (const p of lift.points) { if (p.date <= weekEnd) latest = p; else break }
      if (latest) ratios.push(latest.score / lift.first.score - 1)
    }
    out.push({ week, value: ratios.length ? mean(ratios) : 0, lifts: ratios.length })
  }
  return out
}

const PUSH = ['Chest', 'Front Delts', 'Side Delts', 'Triceps', 'Shoulders']
const PULL = ['Back', 'Rear Delts', 'Biceps', 'Forearms']
const LEGS = ['Quads', 'Hamstrings', 'Glutes', 'Calves']

// Push, pull or legs, by the muscle a lift mainly trains — not by the workout it sits
// in, since a face pull is a pull whichever day it is done on. Core lifts, and custom
// lifts with no muscle recorded, have no group and appear only under "All".
export function groupOf(entry) {
  const muscle = entry?.primary?.[0] || entry?.muscleGroups?.[0]
  if (PUSH.includes(muscle)) return 'Push'
  if (PULL.includes(muscle)) return 'Pull'
  if (LEGS.includes(muscle)) return 'Legs'
  return null
}

const ROTATION_KEYS = ['friday', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'abs']

// A readable name for a lift. Old sessions sometimes stored the id where the name
// should be ("farmer_carry"), which is what the old picker then showed.
export function liftName(id, { programName, libraryName, sessionName } = {}) {
  const looksLikeId = (n) => !n || n === id || /^[a-z0-9]+(_[a-z0-9]+)+$/.test(n)
  if (!looksLikeId(programName)) return programName
  if (!looksLikeId(libraryName)) return libraryName
  if (!looksLikeId(sessionName)) return sessionName
  if (/^custom_\d+$/.test(id)) return 'Custom lift'
  return id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ')
}

// Everything the tab draws for one period.
export function buildProgress({ sessions, program, library, period = 'run', today }) {
  const start = periodStart(sessions, period, today)
  const libraryById = new Map((library || []).map(e => [e.id, e]))

  const current = new Map() // id -> { name, workouts }
  for (const key of ROTATION_KEYS) {
    const day = program?.[key]
    for (const ex of day?.exercises || []) {
      const entry = current.get(ex.id) || { name: ex.name, workouts: [] }
      if (day.name && !entry.workouts.includes(day.name)) entry.workouts.push(day.name)
      current.set(ex.id, entry)
    }
  }
  const sessionNames = new Map()
  for (const s of sessions || []) for (const ex of s.exercises || []) sessionNames.set(ex.exerciseId, ex.name)

  const ids = new Set([...current.keys(), ...sessionNames.keys()])
  const lifts = []
  for (const id of ids) {
    const lib = libraryById.get(id)
    const inProgram = current.has(id)
    const name = liftName(id, { programName: current.get(id)?.name, libraryName: lib?.name, sessionName: sessionNames.get(id) })
    const timed = isTimed({ id, name })
    const points = liftPoints(sessions, id)
    // A carry or a plank is scored in seconds, which the strength arithmetic cannot
    // read. It is listed, with its latest session, and left out of every figure.
    const progress = timed ? { status: points.length ? 'timed' : 'none', points: [], change: null, last: points[points.length - 1] } : liftProgress(points, start, today)
    lifts.push({
      id, name, timed, inProgram,
      group: groupOf(lib),
      workouts: current.get(id)?.workouts || [],
      sessions: points.length,
      latest: points[points.length - 1] || null,
      ...progress,
    })
  }

  const counted = lifts.filter(l => l.inProgram)
  const groups = {}
  for (const g of GROUPS) {
    const members = counted.filter(l => l.group === g)
    groups[g] = { ...summarize(members), index: strengthIndex(members, start, today) }
  }
  return {
    start,
    lifts,
    summary: summarize(counted),
    index: strengthIndex(counted, start, today),
    groups,
  }
}

// Sorting and filtering for the ranked list. Compared lifts first, biggest gain first;
// then the ones with nothing to compare, by name.
export function rankLifts(lifts, { group = 'All', sort = 'gain', query = '', includeRetired = false } = {}) {
  const q = query.trim().toLowerCase()
  const shown = lifts.filter(l =>
    (includeRetired || l.inProgram)
    && (l.inProgram || l.sessions > 0)
    && (group === 'All' || l.group === group)
    && (!q || l.name.toLowerCase().includes(q)))
  const byName = (a, b) => a.name.localeCompare(b.name)
  if (sort === 'az') return shown.sort(byName)
  return shown.sort((a, b) => {
    if (a.change != null && b.change != null) return b.change - a.change || byName(a, b)
    if (a.change != null) return -1
    if (b.change != null) return 1
    return byName(a, b)
  })
}

// One entry per week, Monday first, for the training days. Each day names the workouts
// done on it, so it can be colored by them. Goes back to the first
// workout or `maxWeeks`, whichever is nearer.
export function trainingWeeks(sessions, today, maxWeeks = 52) {
  const dates = new Set(trainedDates(sessions))
  if (dates.size === 0) return []
  const names = {}
  for (const s of sessions) if (isTrained(s)) (names[s.date] ||= []).push(s.workoutName || '')
  const first = [...dates][0]
  const thisWeek = getWeekStart(today)
  let week = getWeekStart(first)
  const earliest = addDays(thisWeek, -7 * (maxWeeks - 1))
  if (week < earliest) week = earliest
  const out = []
  for (; week <= thisWeek; week = addDays(week, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(week, i)
      return { date, trained: dates.has(date), names: names[date] || [], past: date < today, future: date > today }
    })
    out.push({ week, days, count: days.filter(d => d.trained).length })
  }
  return out
}
