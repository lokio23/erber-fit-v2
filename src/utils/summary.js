// What one workout amounted to, for the card shown when it is finished and for the text
// that is copied out of the app to be read somewhere else.
//
// Every lift is compared with the last time it was done IN THE SAME WORKOUT, where there
// is one: the same place in the session and the same fatigue going in. A lift new to the
// workout falls back to the last time it was done anywhere.
//
// The comparison says what changed and no more: more weight, less weight, or at the same
// weight more or fewer reps over the sets both sessions have. It does not try to rule on
// whether 5 lb more for two reps fewer was a better day.

import { calcEstimated1RM, displayWeight, getWeekStart, setsPerMuscle } from './calculations'
import { sessionWork } from './checkin'
import { recommend, exerciseHistory, engineOptions, describe } from './progression'
import { rotationKeys, workoutKeyOf } from './rotation'
import { currentWeight, withDefaults } from './body'
import { isTimed } from '../data/loadConventions'
import { exerciseDisplayName } from '../data/workouts'
import { travelKind } from '../data/travelWorkouts'

const done = (ex) => (ex?.sets || []).filter(s => s.completed)
const round1 = (n) => Math.round(n * 10) / 10
const newestFirst = (a, b) => (
  b.date.localeCompare(a.date) || String(b.startedAt || '').localeCompare(String(a.startedAt || ''))
)

// Time actually spent training: the start of the session to the LAST logged set. Using
// completedAt made a session read 7h 14m, because Complete was tapped hours later.
export function trainingMinutes(session) {
  const stamps = [...(session.exercises || []), ...(session.warmupExercises || [])]
    .flatMap(ex => (ex.sets || []).map(s => s.timestamp))
    .filter(Boolean)
    .sort()
  const start = session.startedAt || stamps[0]
  const end = stamps.length ? stamps[stamps.length - 1] : session.completedAt
  if (!start || !end) return null
  const mins = Math.floor((new Date(end) - new Date(start)) / 60000)
  return mins >= 0 ? mins : null
}

// Weight times reps over the logged sets. A timed lift has seconds where the reps go, so
// a carry would add its weight forty times over: those are left out.
export function liftVolume(ex) {
  if (isTimed({ id: ex.exerciseId, name: ex.name })) return 0
  return done(ex).reduce((sum, s) => sum + s.weight * s.reps, 0)
}

// Sets at the same weight share a group: [{ weight, reps: [8, 8, 7] }]. `show` turns a
// stored weight into the unit on screen.
export function groupSets(ex, show = (n) => n) {
  const groups = []
  for (const s of done(ex)) {
    const weight = show(s.weight)
    const last = groups[groups.length - 1]
    if (last && last.weight === weight) last.reps.push(s.reps)
    else groups.push({ weight, reps: [s.reps] })
  }
  return groups
}

const plural = (n, word) => `${n} ${word}${Math.abs(n) === 1 ? '' : 's'}`
const signed = (n, text) => `${n > 0 ? '+' : '−'}${text}`

// status: up | same | down | new | skipped, with the words for it.
export function compareLift(today, before, { timed = false, unit = 'lb', show = (n) => n } = {}) {
  const now = sessionWork(today)
  if (!now) return { status: 'skipped', text: 'Skipped' }
  const then = before ? sessionWork(before) : null
  if (!then) return { status: 'new', text: 'First time' }

  if (now.weight !== then.weight) {
    const diff = round1(show(now.weight) - show(then.weight))
    return { status: diff > 0 ? 'up' : 'down', text: signed(diff, `${Math.abs(diff)} ${unit}`) }
  }

  const at = (ex) => done(ex).filter(s => s.weight === now.weight).map(s => s.reps)
  const [a, b] = [at(today), at(before)]
  const shared = Math.min(a.length, b.length)
  const sum = (list) => list.slice(0, shared).reduce((n, r) => n + r, 0)
  const reps = sum(a) - sum(b)
  if (reps !== 0) return { status: reps > 0 ? 'up' : 'down', text: signed(reps, timed ? `${Math.abs(reps)} sec` : plural(Math.abs(reps), 'rep')) }
  const sets = a.length - b.length
  if (sets !== 0) return { status: sets > 0 ? 'up' : 'down', text: signed(sets, plural(Math.abs(sets), 'set')) }
  return { status: 'same', text: 'Same' }
}

const ORDINALS = ['', '1st', '2nd', '3rd']
const ordinal = (n) => ORDINALS[n] || `${n}th`

// A set's worth, for records: the estimated max, or the reps where there is no load.
const setScore = (s) => (s.weight > 0 ? calcEstimated1RM(s.weight, s.reps) : s.reps)
const bestScore = (ex) => Math.max(0, ...done(ex).map(setScore))

export function buildSummary(session, { sessions = [], program = {}, settings = {}, library = [], today } = {}) {
  const unit = settings.unit === 'kg' ? 'kg' : 'lb'
  const show = (n) => displayWeight(n, settings.unit)
  const rotation = rotationKeys(program)
  const keyOf = (s) => (s.workoutKey === 'abs' ? 'abs' : workoutKeyOf(s, program, rotation))
  const key = keyOf(session)

  // Everything trained before this session, newest first.
  const earlier = (sessions || [])
    .filter(s => s.id !== session.id && newestFirst(s, session) > 0)
    .sort(newestFirst)
  // A travel workout is compared with the last one of its kind, whichever day it stood in
  // for, and a gym workout never with a travel one: they have no lifts in common.
  const comparable = (s) => (session.travel
    ? !!s.travel && travelKind(s.workoutName) === travelKind(session.workoutName)
    : !s.travel && key && keyOf(s) === key)
  const sameWorkout = earlier.filter(s => comparable(s) && s.exercises?.some(e => done(e).length))
  const previous = sameWorkout[0] || null

  const find = (s, ex) => (s.exercises || []).find(e => e.exerciseId === ex.exerciseId)
    || (s.exercises || []).find(e => ex.name && e.name === ex.name)
  const entriesIn = (list, ex) => list
    .map(s => ({ date: s.date, ex: find(s, ex) }))
    .filter(e => e.ex && done(e.ex).length)

  const lifts = (session.exercises || []).map(ex => {
    const timed = isTimed({ id: ex.exerciseId, name: ex.name })
    const everywhere = entriesIn(earlier, ex)
    const here = entriesIn(sameWorkout, ex)
    const chain = here.length ? here : everywhere
    const result = compareLift(ex, chain[0]?.ex, { timed, unit, show })

    // How many sessions running it has not moved, this one included.
    let run = 1
    if (result.status === 'same') {
      run = 2
      for (let i = 0; i + 1 < chain.length; i++) {
        if (compareLift(chain[i].ex, chain[i + 1].ex, { timed, unit, show }).status !== 'same') break
        run++
      }
    }

    const record = done(ex).length > 0 && everywhere.length > 0
      && bestScore(ex) > Math.max(...everywhere.map(e => bestScore(e.ex)))

    const planned = (program[key]?.exercises || []).find(e => e.id === ex.exerciseId)
      || Object.values(program).flatMap(d => d?.exercises || []).find(e => e.id === ex.exerciseId)
    const exercise = planned || {
      id: ex.exerciseId, name: ex.name, sets: ex.targetSets, repsMin: ex.targetRepsMin,
      repsMax: ex.targetRepsMax, restSeconds: ex.restSeconds, isCompound: ex.isCompound,
    }
    let next = null
    if (!timed) {
      const rec = recommend(exercise, exerciseHistory(sessions, exercise.id, exercise.name), engineOptions(exercise, settings, today))
      const words = rec.status === 'untracked' ? null : describe(rec, settings.unit === 'kg' ? 'kg' : 'lbs')
      if (words) next = [words.headline.replace(/^Goal today: /, 'Goal: '), words.detail].filter(Boolean).map(t => t.replace(/\.$/, '')).join('. ')
    }

    const text = result.status === 'same' && run >= 3 ? `Same · ${ordinal(run)} time` : result.text
    return {
      id: ex.exerciseId,
      name: exerciseDisplayName(ex.exerciseId, ex.name),
      timed,
      target: ex.targetSets ? { sets: ex.targetSets, repsMin: ex.targetRepsMin, repsMax: ex.targetRepsMax } : null,
      groups: groupSets(ex, show),
      setsDone: done(ex).length,
      volume: show(liftVolume(ex)),
      status: result.status,
      text: record ? `${text} · record` : text,
      record,
      comparedWith: chain[0]?.date || null,
      history: everywhere.slice(0, 4).map(e => ({ date: e.date, groups: groupSets(e.ex, show) })),
      next,
    }
  })

  // Volume against last time, over the lifts done both times only: a swapped or skipped
  // lift would otherwise move the figure on its own.
  let volumeChange = null
  if (previous) {
    let now = 0
    let then = 0
    for (const ex of session.exercises || []) {
      const old = find(previous, ex)
      if (!old || !done(old).length || !done(ex).length) continue
      now += liftVolume(ex)
      then += liftVolume(old)
    }
    if (then > 0) volumeChange = (now - then) / then
  }

  const count = (status) => lifts.filter(l => l.status === status).length
  const weekStart = getWeekStart(session.date)
  const week = (sessions || []).filter(s => s.date >= weekStart && s.date <= session.date)
  const withThis = week.some(s => s.id === session.id) ? week : [...week, session]
  const trained = withThis.filter(s => (s.exercises || []).some(e => done(e).length))
  const muscles = setsPerMuscle(trained, library)

  // Bodyweight as it stood on the day of the session, not as it is now: the card for a
  // workout from last month should not carry this morning's weigh-in.
  const body = withDefaults(settings.body)
  const weighIns = body.weighIns.filter(w => w.date <= session.date)
  const weight = currentWeight({ ...body, weighIns }, session.date)

  return {
    name: `${session.workoutName || program[key]?.name || 'Workout'}${session.travel ? ' TRAVEL' : ''}`,
    date: session.date,
    unit,
    minutes: trainingMinutes(session),
    setsDone: lifts.reduce((n, l) => n + l.setsDone, 0),
    setsPlanned: (session.exercises || []).reduce((n, e) => n + (e.targetSets || 0), 0),
    volume: lifts.reduce((n, l) => n + l.volume, 0),
    volumeChange,
    previousDate: previous?.date || null,
    counts: { up: count('up'), same: count('same'), down: count('down'), new: count('new'), skipped: count('skipped') },
    records: lifts.filter(l => l.record).length,
    lifts,
    bodyweight: weight ? { weight: weight.weight, date: weight.latestDate, goal: body.goalWeight || null } : null,
    weighIns: [...weighIns].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    week: {
      workouts: trained.length,
      sets: trained.reduce((n, s) => n + (s.exercises || []).reduce((m, e) => m + done(e).length, 0), 0),
      muscles: Object.entries(muscles).sort((a, b) => b[1] - a[1]).map(([muscle, sets]) => ({ muscle, sets: round1(sets) })),
    },
  }
}

// The best thing about a workout, to open its summary with. Never a figure the table
// below does not back up, and never a complaint: a day with nothing up is still a day
// that got done.
const opening = (text) => text.charAt(0).toUpperCase() + text.slice(1)

export function highlight(summary) {
  const trained = summary.lifts.filter(l => l.setsDone > 0)
  if (trained.length === 0) return { title: 'Nothing logged this time', detail: 'It happens. The next one is waiting.' }

  const records = trained.filter(l => l.record)
  if (records.length > 0) {
    const [first] = records
    const more = records.length - 1
    return {
      title: `Your best ${first.name} yet`,
      detail: `${setsText(first.groups, first)}${more ? `, and ${more} more record${more === 1 ? '' : 's'}` : ''}`,
    }
  }
  const up = trained.filter(l => l.status === 'up')
  if (up.length === 1) return { title: `${opening(up[0].name)} moved up`, detail: `${up[0].text} on last time` }
  if (up.length > 1) return { title: `${up.length} lifts moved up`, detail: `${opening(up[0].name)}: ${up[0].text}` }
  if (trained.every(l => l.status === 'new')) return { title: 'First one in the book', detail: 'Now there is something to beat.' }
  return { title: 'You got it done', detail: `${plural(summary.setsDone, 'set')} in the bank` }
}

const shortDate = (dateStr) => new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const longDate = (dateStr) => new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const num = (n) => Math.round(n).toLocaleString('en-US')

export function percent(change) {
  const n = Math.round(Math.abs(change) * 100)
  return n === 0 ? '0%' : `${change > 0 ? '+' : '−'}${n}%`
}

// "185 × 8, 8, 7, 7", or with more than one weight "165 × 8 · 185 × 6, 6".
export function setsText(groups, { timed = false } = {}) {
  if (!groups.length) return '—'
  return groups.map(g => `${g.weight === 0 ? 'BW' : round1(g.weight)} × ${g.reps.join(', ')}`).join(' · ') + (timed ? ' sec' : '')
}

// The whole session as plain text, with the sessions before it: written to be pasted
// into a chat and understood with nothing else on the page.
export function summaryText(summary) {
  const s = summary
  const u = s.unit
  const lines = []
  lines.push(`ERBER FIT workout summary: ${s.name}, ${longDate(s.date)}`)
  lines.push([
    s.minutes != null ? `Duration ${s.minutes} min` : null,
    `${s.setsDone} of ${s.setsPlanned} planned sets done`,
    `total volume ${num(s.volume)} ${u}`,
  ].filter(Boolean).join(' · '))
  if (s.volumeChange != null) lines.push(`Volume ${percent(s.volumeChange)} vs ${shortDate(s.previousDate)}, the last ${s.name}, counting only lifts done both times.`)
  else lines.push(s.previousDate ? `Last ${s.name} was ${shortDate(s.previousDate)}.` : `First ${s.name} on record.`)
  const c = s.counts
  lines.push(`Lifts: ${c.up} up, ${c.same} same, ${c.down} down, ${c.new} first time${c.skipped ? `, ${c.skipped} skipped` : ''}${s.records ? `, ${plural(s.records, 'record')}` : ''}.`)
  lines.push('')
  lines.push(`LIFTS (weight in ${u} × reps per set; BW is bodyweight; timed lifts are in seconds; earlier sessions newest first)`)
  for (const l of s.lifts) {
    const target = l.target ? `, target ${l.target.sets} × ${l.target.repsMin}-${l.target.repsMax}` : ''
    lines.push(`${l.name}${target}`)
    const versus = l.comparedWith && l.status !== 'skipped' ? ` vs ${shortDate(l.comparedWith)}` : ''
    lines.push(`  ${shortDate(s.date)} (this session): ${setsText(l.groups, l)} (${l.text}${versus})${l.volume ? `, volume ${num(l.volume)} ${u}` : ''}`)
    for (const h of l.history) lines.push(`  ${shortDate(h.date)}: ${setsText(h.groups, l)}`)
    if (l.next) lines.push(`  App's advice for next time: ${l.next}`)
  }
  if (s.bodyweight) {
    lines.push('')
    lines.push(`BODYWEIGHT: ${s.bodyweight.weight} ${u}, 7-day average${s.bodyweight.goal ? `, goal ${s.bodyweight.goal}` : ''}.`)
    if (s.weighIns.length) lines.push(`  Weigh-ins: ${s.weighIns.map(w => `${shortDate(w.date)} ${w.weight}`).join(', ')}`)
  }
  lines.push('')
  lines.push(`WEEK SO FAR (Monday to ${shortDate(s.date)}): ${plural(s.week.workouts, 'workout')}, ${s.week.sets} sets.`)
  if (s.week.muscles.length) {
    lines.push(`  Sets per muscle, a lift's main muscle counting 1 and helpers 0.5: ${s.week.muscles.map(m => `${m.muscle} ${m.sets}`).join(', ')}`)
  }
  return lines.join('\n')
}
