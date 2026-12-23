import { describe, it, expect } from 'vitest'
import { buildSummary, highlight, compareLift, groupSets, liftVolume, summaryText, setsText, trainingMinutes, percent } from './summary'
import { EXERCISE_LIBRARY } from '../data/workouts'

const set = (weight, reps, i = 0, day = '2026-12-01') => ({ weight, reps, rpe: null, completed: true, timestamp: `${day}T18:${String(10 + i * 4).padStart(2, '0')}:00.000Z` })
const lift = (exerciseId, name, sets, day, target = [3, 8, 10]) => ({
  exerciseId, name, targetSets: target[0], targetRepsMin: target[1], targetRepsMax: target[2], restSeconds: 120, isCompound: true, notes: '',
  sets: sets.map(([w, r], i) => set(w, r, i, day)),
})
const session = (date, workoutKey, workoutName, exercises) => ({
  id: `${date}-${workoutKey}`, date, dayKey: workoutKey, workoutKey, workoutName, warmupExercises: [],
  startedAt: `${date}T18:00:00.000Z`, completedAt: `${date}T19:30:00.000Z`,
  exercises: exercises.map(([id, name, sets, target]) => lift(id, name, sets, date, target)),
})

const program = {
  friday: { name: 'PUSH A', exercises: [
    { id: 'bench_press', name: 'Barbell Bench Press', sets: 4, repsMin: 6, repsMax: 8, restSeconds: 180, isCompound: true },
    { id: 'incline_db_press', name: 'Incline Dumbbell Press', sets: 3, repsMin: 8, repsMax: 10, restSeconds: 120, isCompound: true },
    { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isCompound: false },
  ] },
  saturday: { name: 'PULL A', exercises: [
    { id: 'weighted_pullup', name: 'Weighted Pull-Up', sets: 4, repsMin: 8, repsMax: 12, restSeconds: 180, isCompound: true },
    { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', sets: 3, repsMin: 15, repsMax: 20, restSeconds: 90, isCompound: false },
    { id: 'farmer_carry', name: 'Farmer Carry', sets: 3, repsMin: 40, repsMax: 60, restSeconds: 90, isCompound: true },
  ] },
  thursday: { name: 'REST', exercises: [] },
}
const BENCH = ['bench_press', 'Barbell Bench Press']
const INCLINE = ['incline_db_press', 'Incline Dumbbell Press']
const RAISE = ['cable_lateral_raise', 'Cable Lateral Raise']
const push = (date, bench, incline, raise) => session(date, 'friday', 'PUSH A', [
  [...BENCH, bench, [4, 6, 8]], [...INCLINE, incline], [...RAISE, raise, [3, 15, 20]],
])
const build = (s, sessions, extra = {}) => buildSummary(s, { sessions, program, settings: { unit: 'lbs', ...extra }, library: EXERCISE_LIBRARY, today: s.date })
const byId = (summary, id) => summary.lifts.find(l => l.id === id)

describe('compareLift — what changed since last time', () => {
  const ex = (sets) => lift('x', 'X', sets, '2026-12-01')

  it('more weight is up, less is down, whatever the reps did', () => {
    expect(compareLift(ex([[190, 6], [190, 6]]), ex([[185, 8], [185, 8]]))).toEqual({ status: 'up', text: '+5 lb' })
    expect(compareLift(ex([[180, 10]]), ex([[185, 8]]))).toEqual({ status: 'down', text: '−5 lb' })
  })

  it('at the same weight, counts reps over the sets both sessions have', () => {
    expect(compareLift(ex([[185, 8], [185, 8], [185, 7], [185, 7]]), ex([[185, 7], [185, 7], [185, 7], [185, 7]]))).toEqual({ status: 'up', text: '+2 reps' })
    expect(compareLift(ex([[50, 15], [50, 15], [50, 14]]), ex([[50, 15], [50, 15], [50, 15]]))).toEqual({ status: 'down', text: '−1 rep' })
    // A set cut short is not three sets' worth of lost reps.
    expect(compareLift(ex([[95, 15], [95, 15]]), ex([[95, 14], [95, 14], [95, 14]]))).toEqual({ status: 'up', text: '+2 reps' })
  })

  it('with the reps level, a set more or fewer is the change', () => {
    expect(compareLift(ex([[95, 15], [95, 15]]), ex([[95, 15], [95, 15], [95, 15]]))).toEqual({ status: 'down', text: '−1 set' })
    expect(compareLift(ex([[95, 15], [95, 15], [95, 15]]), ex([[95, 15], [95, 15]]))).toEqual({ status: 'up', text: '+1 set' })
  })

  it('nothing different is the same', () => {
    expect(compareLift(ex([[55, 12], [55, 12]]), ex([[55, 12], [55, 12]]))).toEqual({ status: 'same', text: 'Same' })
  })

  it('compares at the weight most sets were done at, so a lighter first set does not count', () => {
    expect(compareLift(ex([[165, 8], [185, 6], [185, 6], [185, 8]]), ex([[185, 6], [185, 6], [185, 6]]))).toEqual({ status: 'up', text: '+2 reps' })
  })

  it('a lift with no sets is skipped, and one never done before is a first time', () => {
    expect(compareLift(ex([]), ex([[10, 10]]))).toEqual({ status: 'skipped', text: 'Skipped' })
    expect(compareLift(ex([[10, 10]]), null)).toEqual({ status: 'new', text: 'First time' })
    expect(compareLift(ex([[10, 10]]), ex([]))).toEqual({ status: 'new', text: 'First time' })
  })

  it('a timed lift is worded in seconds, a bodyweight lift in reps', () => {
    expect(compareLift(ex([[70, 50], [70, 45]]), ex([[70, 40], [70, 45]]), { timed: true })).toEqual({ status: 'up', text: '+10 sec' })
    expect(compareLift(ex([[0, 9], [0, 8]]), ex([[0, 8], [0, 8]]))).toEqual({ status: 'up', text: '+1 rep' })
  })
})

describe('buildSummary — one finished workout', () => {
  const dec1 = push('2026-12-01', [[185, 7], [185, 7], [185, 7], [185, 7]], [[55, 12], [55, 12], [55, 12]], [[15, 15], [15, 15], [15, 15]])
  const dec9 = push('2026-12-09', [[185, 8], [185, 8], [185, 7], [185, 7]], [[55, 12], [55, 12], [55, 12]], [[15, 18], [15, 17], [15, 16]])

  it('compares each lift with the last time the workout was done', () => {
    const s = build(dec9, [dec1, dec9])
    expect(s.previousDate).toBe('2026-12-01')
    expect(byId(s, 'bench_press')).toMatchObject({ status: 'up', text: '+2 reps · record', comparedWith: '2026-12-01' })
    expect(byId(s, 'incline_db_press')).toMatchObject({ status: 'same', text: 'Same' })
    expect(byId(s, 'cable_lateral_raise')).toMatchObject({ status: 'up' })
    expect(s.counts).toEqual({ up: 2, same: 1, down: 0, new: 0, skipped: 0 })
  })

  it('does not count the session itself, or anything after it, as history', () => {
    const later = push('2026-12-17', [[200, 8]], [[70, 12]], [[20, 20]])
    const s = build(dec9, [dec1, dec9, later])
    expect(s.previousDate).toBe('2026-12-01')
    expect(byId(s, 'bench_press').text).toBe('+2 reps · record')
  })

  it('a first workout has nothing to compare with', () => {
    const s = build(dec1, [dec1])
    expect(s.previousDate).toBe(null)
    expect(s.volumeChange).toBe(null)
    expect(s.counts.new).toBe(3)
    expect(s.lifts.every(l => !l.record)).toBe(true)
  })

  it('says how many sessions running a lift has not moved', () => {
    const flat = [[55, 12], [55, 12], [55, 12]]
    const days = ['2026-11-10', '2026-11-18', '2026-11-26', '2026-12-04'].map(d => push(d, [[185, 8]], flat, [[15, 15]]))
    expect(byId(build(days[1], days), 'incline_db_press').text).toBe('Same')
    expect(byId(build(days[2], days), 'incline_db_press').text).toBe('Same · 3rd time')
    expect(byId(build(days[3], days), 'incline_db_press').text).toBe('Same · 4th time')
  })

  it('a lift done on two workouts is compared within the same workout', () => {
    const pull = session('2026-12-05', 'saturday', 'PULL A', [['weighted_pullup', 'Weighted Pull-Up', [[0, 8], [0, 8]], [4, 8, 12]], [...RAISE, [[20, 15], [20, 15], [20, 15]], [3, 15, 20]]])
    const s = build(dec9, [dec1, pull, dec9])
    // 15 lb on the push day both times: the 20 lb on the pull day is another setting.
    expect(byId(s, 'cable_lateral_raise')).toMatchObject({ status: 'up', text: '+6 reps', comparedWith: '2026-12-01' })
  })

  it('a lift new to this workout falls back to the last time it was done anywhere', () => {
    const pull = session('2026-12-05', 'saturday', 'PULL A', [[...RAISE, [[15, 20], [15, 20], [15, 20]], [3, 15, 20]]])
    const first = session('2026-12-09', 'friday', 'PUSH A', [[...RAISE, [[20, 15], [20, 15], [20, 15]], [3, 15, 20]]])
    expect(byId(build(first, [pull, first]), 'cable_lateral_raise')).toMatchObject({ status: 'up', text: '+5 lb · record', comparedWith: '2026-12-05' })
  })

  it('a record is the best set ever by estimated max, and needs something to beat', () => {
    const heavy = push('2026-12-17', [[190, 6], [190, 6]], [[55, 12]], [[15, 15]])
    const s = build(heavy, [dec1, dec9, heavy])
    // 190 x 6 estimates 228; 185 x 8 estimated 234. Heavier, but not the best set.
    expect(byId(s, 'bench_press')).toMatchObject({ status: 'up', text: '+5 lb', record: false })
    expect(s.records).toBe(0)
  })

  it('totals the volume, and compares it over lifts done both times only', () => {
    const swapped = session('2026-12-09', 'friday', 'PUSH A', [
      [...BENCH, [[185, 8], [185, 8], [185, 8], [185, 8]], [4, 6, 8]],
      ['flat_db_press', 'Flat Dumbbell Press', [[60, 10], [60, 10], [60, 10]]],
    ])
    const s = build(swapped, [dec1, swapped])
    expect(s.volume).toBe(185 * 32 + 60 * 30)
    // Bench alone: 185 x 32 against 185 x 28.
    expect(s.volumeChange).toBeCloseTo(4 / 28, 5)
  })

  it('leaves a timed lift out of the volume', () => {
    const carry = lift('farmer_carry', 'Farmer Carry', [[70, 50], [70, 50]], '2026-12-05', [3, 40, 60])
    expect(liftVolume(carry)).toBe(0)
    const pull = session('2026-12-05', 'saturday', 'PULL A', [['weighted_pullup', 'Weighted Pull-Up', [[25, 8], [25, 8]], [4, 8, 12]], ['farmer_carry', 'Farmer Carry', [[70, 50], [70, 50]], [3, 40, 60]]])
    const s = build(pull, [pull])
    expect(s.volume).toBe(25 * 16)
    expect(byId(s, 'farmer_carry').timed).toBe(true)
    expect(byId(s, 'farmer_carry').next).toBe(null)
  })

  it('counts sets done against sets planned, and lists a lift that was skipped', () => {
    const short = push('2026-12-09', [[185, 8], [185, 8], [185, 8]], [], [[15, 15], [15, 15], [15, 15]])
    const s = build(short, [dec1, short])
    expect([s.setsDone, s.setsPlanned]).toEqual([6, 10])
    expect(byId(s, 'incline_db_press')).toMatchObject({ status: 'skipped', text: 'Skipped', setsDone: 0 })
    expect(s.counts.skipped).toBe(1)
  })

  it('measures the session to its last set, not to when Complete was tapped', () => {
    expect(trainingMinutes(dec9)).toBe(22)
    expect(build(dec9, [dec9]).minutes).toBe(22)
    expect(trainingMinutes({ exercises: [] })).toBe(null)
  })

  it('gives each lift its next target from the same advice the workout screen shows', () => {
    const s = build(dec9, [dec1, dec9])
    expect(byId(s, 'bench_press').next).toMatch(/8/)
    expect(byId(s, 'bench_press').next).not.toMatch(/Goal today/)
  })

  it('carries bodyweight and the week so far', () => {
    const pull = session('2026-12-08', 'saturday', 'PULL A', [['weighted_pullup', 'Weighted Pull-Up', [[0, 8], [0, 8]], [4, 8, 12]]])
    const body = { goalWeight: 190, weighIns: [{ date: '2026-12-05', weight: 212 }, { date: '2026-12-08', weight: 211 }] }
    const s = build(dec9, [dec1, pull, dec9], { body })
    expect(s.bodyweight).toMatchObject({ weight: 211.5, goal: 190 })
    // Dec 7 is a Monday: the pull day and this one, not Dec 1.
    expect(s.week.workouts).toBe(2)
    expect(s.week.sets).toBe(12)
    expect(s.week.muscles.find(m => m.muscle === 'Chest').sets).toBe(7)
    expect(build(dec9, [dec9]).bodyweight).toBe(null)
  })

  it('shows bodyweight as it stood on the day, not a later weigh-in', () => {
    const body = { weighIns: [{ date: '2026-11-30', weight: 214 }, { date: '2026-12-16', weight: 210 }] }
    expect(build(dec1, [dec1, dec9], { body }).bodyweight.weight).toBe(214)
    expect(build(dec1, [dec1], { body: { weighIns: [{ date: '2026-12-16', weight: 210 }] } }).bodyweight).toBe(null)
  })

  it('shows weights in kilograms when that is the unit', () => {
    const s = build(dec9, [dec1, dec9], { unit: 'kg' })
    expect(s.unit).toBe('kg')
    expect(byId(s, 'bench_press').groups[0].weight).toBeCloseTo(83.9, 1)
  })
})

describe('the text copied out of the app', () => {
  const dec1 = push('2026-12-01', [[185, 7], [185, 7], [185, 7], [185, 7]], [[55, 12], [55, 12], [55, 12]], [[15, 15], [15, 15], [15, 15]])
  const dec9 = push('2026-12-09', [[165, 8], [185, 8], [185, 7], [185, 7]], [[55, 12], [55, 12], [55, 12]], [])
  const text = summaryText(build(dec9, [dec1, dec9], { body: { goalWeight: 190, weighIns: [{ date: '2026-12-08', weight: 211 }] } }))

  it('reads on its own: workout, date, sets, volume and the comparison', () => {
    expect(text).toMatch(/^ERBER FIT workout summary: PUSH A, Wed, Dec 9, 2026/)
    expect(text).toContain('7 of 10 planned sets done')
    expect(text).toContain('vs Dec 1, the last PUSH A, counting only lifts done both times.')
    expect(text).toContain('1 up, 1 same, 0 down, 0 first time, 1 skipped')
  })

  it('lists every lift with today, the sessions before, and what is next', () => {
    expect(text).toContain('Barbell Bench Press, target 4 × 6-8')
    expect(text).toContain('  Dec 9 (this session): 165 × 8 · 185 × 8, 7, 7 (+1 rep · record vs Dec 1), volume 5,390 lb')
    expect(text).toContain('  Dec 1: 185 × 7, 7, 7, 7')
    expect(text).toContain("  App's advice for next time: Add weight — 60 lbs. Aim for 8+ reps a set. Fewer reps than last time is expected after a jump")
    expect(text).toContain('  Dec 9 (this session): — (Skipped)')
  })

  it('ends with bodyweight and the week so far', () => {
    expect(text).toContain('BODYWEIGHT: 211 lb, 7-day average, goal 190.')
    expect(text).toMatch(/WEEK SO FAR \(Monday to Dec 9\): 1 workout, 7 sets\./)
    expect(text).toMatch(/Chest \d/)
  })

  it('holds nothing that identifies the account', () => {
    expect(text).not.toMatch(/@|pin|user_id/i)
  })
})

describe('small formatters', () => {
  it('groups sets by weight in the order they were done', () => {
    expect(groupSets(lift('x', 'X', [[165, 8], [185, 6], [185, 6], [165, 10]], '2026-12-01'))).toEqual([
      { weight: 165, reps: [8] }, { weight: 185, reps: [6, 6] }, { weight: 165, reps: [10] },
    ])
  })

  it('writes sets, bodyweight and seconds', () => {
    expect(setsText([{ weight: 185, reps: [8, 8, 7] }])).toBe('185 × 8, 8, 7')
    expect(setsText([{ weight: 0, reps: [8, 8] }])).toBe('BW × 8, 8')
    expect(setsText([{ weight: 70, reps: [50, 45] }], { timed: true })).toBe('70 × 50, 45 sec')
    expect(setsText([])).toBe('—')
  })

  it('writes a change as a percentage with a true minus sign', () => {
    expect([percent(0.061), percent(-0.08), percent(0.001)]).toEqual(['+6%', '−8%', '0%'])
  })
})

describe('highlight — the line a summary opens with', () => {
  const row = (name, status, extra = {}) => ({ name, status, text: '+1 rep', setsDone: 3, groups: [{ weight: 100, reps: [8] }], record: false, ...extra })
  const of = (...lifts) => highlight({ lifts, setsDone: lifts.reduce((n, l) => n + l.setsDone, 0) })

  it('puts a record first, and counts the others', () => {
    expect(of(row('Row', 'up'), row('Bench', 'up', { record: true }))).toEqual({ title: 'Your best Bench yet', detail: '100 × 8' })
    expect(of(row('Bench', 'up', { record: true }), row('Fly', 'up', { record: true })).detail).toBe('100 × 8, and 1 more record')
  })

  it('then what moved up', () => {
    expect(of(row('Row', 'up'), row('Fly', 'same'))).toEqual({ title: 'Row moved up', detail: '+1 rep on last time' })
    expect(of(row('Row', 'up'), row('Fly', 'up')).title).toBe('2 lifts moved up')
  })

  it('and has something decent to say about any other day', () => {
    expect(of(row('Row', 'down'), row('Fly', 'same'))).toEqual({ title: 'You got it done', detail: '6 sets in the bank' })
    expect(of(row('Row', 'new')).title).toBe('First one in the book')
    expect(of(row('Row', 'skipped', { setsDone: 0 })).title).toBe('Nothing logged this time')
  })
})
