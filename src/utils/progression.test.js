// Every expected number here was worked out by hand from the rule as written in
// docs/PROGRAM-AUDIT.md (Revision 7) and the comments in progression.js — not by
// running the code and copying its answer. Where the arithmetic matters it is shown,
// so a failure says which side is wrong.
//
// Epley, as progression.js uses it:  1RM = load x (1 + reps/30)
//                                    reps at a load = 30 x (1RM/load - 1)

import { describe, it, expect } from 'vitest'
import {
  recommend, exerciseHistory, unlockReps, effortTarget, goalsForWeight,
  unlockProgress, describe as describeRec, engineOptions,
  DEFAULT_STEP, MAX_UNLOCK_REPS, LAYOFF_DAYS, STALL_SESSIONS,
} from './progression.js'

const BW = 190
const TODAY = '2026-11-14'

const bench = { id: 'bench_press', name: 'Barbell Bench Press', sets: 4, repsMin: 6, repsMax: 8, isCompound: true }
const lateral = { id: 'cable_lateral_raise', name: 'Cable Lateral Raise', sets: 3, repsMin: 15, repsMax: 20, isCompound: false }
const pushdown = { id: 'cable_pushdown', name: 'Cable Pushdown', sets: 3, repsMin: 15, repsMax: 20, isCompound: false }
const curl = { id: 'ez_bar_curl', name: 'EZ Bar Curl', sets: 3, repsMin: 10, repsMax: 12, isCompound: false }
const pullup = { id: 'weighted_pullup', name: 'Weighted Pull-Up', sets: 4, repsMin: 6, repsMax: 8, isCompound: true }
const legRaise = { id: 'hanging_leg_raise', name: 'Hanging Leg Raise', sets: 3, repsMin: 10, repsMax: 15, isCompound: false }
const abWheel = { id: 'ab_wheel', name: 'Ab Wheel Rollout', sets: 3, repsMin: 8, repsMax: 12, isCompound: true }

const h = (date, weight, reps, effort = null, range) => ({ date, weight, reps, effort, range })
const rec = (exercise, history, opts = {}) => recommend(exercise, history, { bodyweight: BW, today: TODAY, ...opts })

describe('unlockReps — reps every set must reach before the next weight opens', () => {
  it('is the top of the range when a 5 lb jump is small against the load', () => {
    // 190 x 6 -> 1RM 228. At 185 that is 30 x (228/185 - 1) = 6.97 -> 7. Top of range (8) wins.
    expect(unlockReps(bench, 185, 5, BW)).toBe(8)
  })

  it('rises above the range when the jump is large against the load', () => {
    // 45 x 15 -> 1RM 67.5. At 40: 30 x (67.5/40 - 1) = 20.6 -> 21, one past the top of 15-20.
    expect(unlockReps(lateral, 40, 5, BW)).toBe(21)
  })

  it('is capped, so a very light lift is not asked for 30 reps', () => {
    // 20 x 15 -> 1RM 30. At 15 that needs 30 reps; the cap holds it at 25.
    expect(unlockReps(lateral, 15, 5, BW)).toBe(MAX_UNLOCK_REPS)
    expect(MAX_UNLOCK_REPS).toBe(25)
  })

  it('asks for more reps when the stack only moves in 10s', () => {
    // 65 x 10 -> 86.7 -> 13.3 -> 14 at 60.   70 x 10 -> 93.3 -> 16.7 -> 17 at 60.
    expect(unlockReps(curl, 60, 5, BW)).toBe(14)
    expect(unlockReps(curl, 60, 10, BW)).toBe(17)
  })

  it('counts bodyweight on a loaded bodyweight lift — +5 on a pull-up is a small jump', () => {
    // Load is 190 + 10 = 200. 205 x 6 -> 246 -> 6.9 -> 7 at 200. Top of range wins: 8.
    expect(unlockReps(pullup, 10, 5, BW)).toBe(8)
  })

  it('without a bodyweight, the same pull-up jump looks enormous', () => {
    // Load is just the 10 lb. 15 x 6 -> 18 -> 24 reps at 10. This is why settings.bodyweight matters.
    expect(unlockReps(pullup, 10, 5, 0)).toBe(24)
  })

  it('falls back to the top of the range when there is no load to scale', () => {
    expect(unlockReps(abWheel, 0, 5, BW)).toBe(12)
  })
})

describe('effortTarget — how many reps to leave on the last set', () => {
  it('leaves 2 under a barbell', () => {
    expect(effortTarget(bench).repsLeft).toBe(2)
  })

  it('leaves 2 on a loaded bodyweight compound', () => {
    expect(effortTarget(pullup).repsLeft).toBe(2)
  })

  it('pushes to 0-1 on cables and machines, where a missed rep costs nothing', () => {
    expect(effortTarget(pushdown).repsLeft).toBe(0)
    expect(effortTarget({ id: 'leg_extension', name: 'Leg Extension' }).repsLeft).toBe(0)
  })

  it('leaves 1-2 on dumbbells', () => {
    expect(effortTarget({ id: 'incline_db_press', name: 'Incline Dumbbell Press' }).repsLeft).toBe(1)
  })

  it('leaves 1-2 on a barbell lift that can simply be put down', () => {
    // A failed curl or shrug goes back to the floor. Nothing is over the body or on the spine.
    expect(effortTarget(curl).repsLeft).toBe(1)
    expect(effortTarget({ id: 'reverse_curl', name: 'Reverse Curl (EZ bar)' }).repsLeft).toBe(1)
    expect(effortTarget({ id: 'barbell_shrug', name: 'Barbell Shrug' }).repsLeft).toBe(1)
  })

  it('still leaves 2 where the bar is over the body or loads the spine', () => {
    for (const id of ['incline_barbell_press', 'barbell_squat', 'romanian_deadlift', 'barbell_row', 'standing_ohp', 'ez_bar_skullcrusher']) {
      expect(effortTarget({ id, name: id }).repsLeft, id).toBe(2)
    }
  })

  it('does not treat a bodyweight isolation lift as loaded', () => {
    expect(effortTarget(legRaise).repsLeft).toBe(1)
  })

  it('reads equipment from the name of a custom exercise', () => {
    expect(effortTarget({ id: 'custom_1', name: 'Barbell Something' }).repsLeft).toBe(2)
    expect(effortTarget({ id: 'custom_2', name: 'Cable Something' }).repsLeft).toBe(0)
    expect(effortTarget({ id: 'custom_3', name: 'Mystery Lift' }).repsLeft).toBe(1)
  })
})

describe('exerciseHistory — what was actually done, newest first', () => {
  const set = (weight, reps, completed = true) => ({ weight, reps, completed })
  const session = (date, exercises) => ({ id: date, date, exercises })

  it('treats the weight most sets were done at as the working weight', () => {
    // 165 was a ramp-up; 185 is the weight owned.
    const sessions = [session('2026-11-10', [
      { exerciseId: 'bench_press', name: 'Barbell Bench Press', sets: [set(165, 8), set(185, 8), set(185, 7), set(185, 7)] },
    ])]
    expect(exerciseHistory(sessions, 'bench_press')).toEqual([
      { date: '2026-11-10', weight: 185, reps: [8, 7, 7], effort: null, range: null },
    ])
  })

  it('records the rep target each session was done under', () => {
    const sessions = [session('2026-11-27', [
      { exerciseId: 'lat_pulldown', name: 'Lat Pulldown (wide grip)', targetRepsMin: 10, targetRepsMax: 12, sets: [set(145, 12), set(145, 12)] },
    ])]
    expect(exerciseHistory(sessions, 'lat_pulldown')[0].range).toEqual([10, 12])
  })

  it('breaks a tie toward the heavier weight', () => {
    const sessions = [session('2026-11-10', [
      { exerciseId: 'bench_press', sets: [set(165, 8), set(165, 8), set(185, 6), set(185, 5)] },
    ])]
    expect(exerciseHistory(sessions, 'bench_press')[0].weight).toBe(185)
  })

  it('ignores sets that were not completed, and sessions with none', () => {
    const sessions = [
      session('2026-11-08', [{ exerciseId: 'bench_press', sets: [] }]),
      session('2026-11-10', [{ exerciseId: 'bench_press', sets: [set(185, 8), set(185, 3, false)] }]),
    ]
    expect(exerciseHistory(sessions, 'bench_press')).toEqual([
      { date: '2026-11-10', weight: 185, reps: [8], effort: null, range: null },
    ])
  })

  it('returns newest first whatever order the sessions are stored in', () => {
    const sessions = [
      session('2026-11-10', [{ exerciseId: 'bench_press', sets: [set(185, 8)] }]),
      session('2026-11-01', [{ exerciseId: 'bench_press', sets: [set(180, 8)] }]),
      session('2026-11-05', [{ exerciseId: 'bench_press', sets: [set(185, 6)] }]),
    ]
    expect(exerciseHistory(sessions, 'bench_press').map(e => e.date)).toEqual(['2026-11-10', '2026-11-05', '2026-11-01'])
  })

  it('falls back to the name, so history survives an exercise changing id', () => {
    const sessions = [session('2026-11-10', [{ exerciseId: 'custom_99', name: 'Barbell Bench Press', sets: [set(185, 8)] }])]
    expect(exerciseHistory(sessions, 'bench_press', 'Barbell Bench Press')).toHaveLength(1)
    expect(exerciseHistory(sessions, 'bench_press')).toHaveLength(0)
  })

  it('carries the reps-left tap through', () => {
    const sessions = [session('2026-11-10', [{ exerciseId: 'bench_press', effort: 3, sets: [set(185, 8)] }])]
    expect(exerciseHistory(sessions, 'bench_press')[0].effort).toBe(3)
  })

  it('never reads warm-ups', () => {
    const sessions = [{ id: 'a', date: '2026-11-10', exercises: [], warmupExercises: [{ exerciseId: 'bench_press', sets: [set(45, 10)] }] }]
    expect(exerciseHistory(sessions, 'bench_press')).toEqual([])
  })
})

describe('recommend — nothing to go on', () => {
  it('says so when the lift has never been logged', () => {
    expect(rec(bench, [])).toEqual({ status: 'no_data', weight: null, goals: null })
  })

  it('gives no advice for a hold timed in seconds', () => {
    const plank = { id: 'plank', name: 'Plank (weighted)', sets: 3, repsMin: 30, repsMax: 60 }
    expect(rec(plank, [h('2026-11-10', 25, [45, 40, 40])])).toMatchObject({ status: 'untracked', weight: 25, goals: null })
  })

  it('gives no advice for a carry', () => {
    const carry = { id: 'farmer_carry', name: 'Farmer Carry', sets: 3, repsMin: 30, repsMax: 60 }
    expect(rec(carry, []).status).toBe('untracked')
  })
})

describe('recommend — adding weight', () => {
  it('moves up one step once every set has reached the unlock number', () => {
    // 185 x 8 -> 1RM 234.3. At 190: 30 x (234.3/190 - 1) = 7.0 -> aim for 7.
    const r = rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8])])
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(190)
    expect(r.goals).toEqual([7, 7, 7, 7])
    expect(r.last).toEqual({ weight: 185, reps: [8, 8, 8, 8], date: '2026-11-10' })
  })

  it('never steps by 2.5', () => {
    expect(DEFAULT_STEP).toBe(5)
    expect(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8])]).weight % 5).toBe(0)
  })

  it('honours a 10 lb step', () => {
    // Unlock at 60 with a 10 lb step is 17 (see unlockReps above).
    const r = rec(curl, [h('2026-11-10', 60, [17, 17, 17])], { step: 10 })
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(70)
  })

  it('does not unlock while any one set is short', () => {
    expect(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 7])]).status).toBe('build')
  })

  it('allows one lighter ramp-up set: three of four at the working weight is enough', () => {
    const r = rec(bench, [h('2026-11-10', 185, [8, 8, 8])])
    expect(r.status).toBe('increase')
  })

  it('asks for the missing sets when too few were done at the weight', () => {
    // Two of four sets at 185. Both at the unlock number, but that is not yet a weight owned.
    const r = rec(bench, [h('2026-11-10', 185, [8, 8])])
    expect(r.status).toBe('build')
    expect(r.incomplete).toBe(true)
    expect(r.neededSets).toBe(3)
    expect(r.weight).toBe(185)
    // Sets never done at this weight get an easier goal: last rep count minus two, not below the floor.
    expect(r.goals).toEqual([8, 8, 6, 6])
  })

  it('adds load to a bodyweight lift from zero', () => {
    // Load is bodyweight. 190 x 15 -> 1RM 285. At 195: 30 x (285/195 - 1) = 13.8 -> 13.
    const r = rec(legRaise, [h('2026-11-10', 0, [15, 15, 15])])
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(5)
    expect(r.goals).toEqual([13, 13, 13])
  })
})

describe('recommend — holding after an all-out barbell set', () => {
  it('holds the weight when the target was hit with nothing left under a bar', () => {
    const r = rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8], 0)])
    expect(r.status).toBe('hold')
    expect(r.weight).toBe(185)
    expect(r.goals).toEqual([8, 8, 8, 8])
  })

  it('does not hold a cable lift — failing there is harmless', () => {
    // Unlock at 50 is 20. 50 x 20 -> 83.3 -> 15.5 at 55 -> aim for 15.
    const r = rec(pushdown, [h('2026-11-10', 50, [20, 20, 20], 0)])
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(55)
    expect(r.goals).toEqual([15, 15, 15])
  })

  it('moves up as normal when reps were left in hand', () => {
    expect(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8], 1)]).status).toBe('increase')
  })

  // The hold used to have no way out. Anyone who honestly tapped "0 left" every time was
  // held at the same weight for good — the bench sat at 165 x 8,8,8,8 for three weeks.
  it('holds only once: hitting the target a second time opens the weight, reps in hand or not', () => {
    // 165 x 8 -> 1RM 209. At 170: 30 x (209/170 - 1) = 6.9 -> aim for 6.
    const r = rec(bench, [h('2026-11-10', 165, [8, 8, 8, 8], 0), h('2026-11-03', 165, [8, 8, 8, 8], 0)])
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(170)
    expect(r.goals).toEqual([6, 6, 6, 6])
  })

  it('still counts the first time when a try at a heavier weight came in between', () => {
    // What was actually logged: 165 x 8s, then a jump to 185 for 5s, then back to 165 x 8s.
    const r = rec(bench, [
      h('2026-12-01', 165, [8, 8, 8, 8], 0),
      h('2026-11-21', 185, [5, 5, 5, 5], 0),
      h('2026-11-14', 165, [8, 8, 8, 8], 0),
    ], { today: '2026-12-05' })
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(170)
  })

  it('does not count a session where the target was missed', () => {
    const r = rec(bench, [h('2026-11-10', 165, [8, 8, 8, 8], 0), h('2026-11-03', 165, [8, 8, 7, 7], 0)])
    expect(r.status).toBe('hold')
  })

  it('does not count the target being hit at a different weight', () => {
    const r = rec(bench, [h('2026-11-10', 165, [8, 8, 8, 8], 0), h('2026-11-03', 160, [8, 8, 8, 8], 0)])
    expect(r.status).toBe('hold')
  })

  it('only looks back over the last few sessions', () => {
    const r = rec(bench, [
      h('2026-11-12', 165, [8, 8, 8, 8], 0),
      h('2026-11-08', 165, [8, 8, 7, 7]),
      h('2026-11-04', 165, [8, 7, 7, 7]),
      h('2026-10-31', 165, [7, 7, 7, 6]),
      h('2026-10-27', 165, [8, 8, 8, 8], 0),
    ])
    expect(r.status).toBe('hold')
  })

  it('does not hold a curl or a shrug — a bar that can simply be put down', () => {
    // Unlock at 60 is 14. 60 x 14 -> 1RM 88. At 65: 30 x (88/65 - 1) = 10.6 -> 10.
    const r = rec(curl, [h('2026-11-10', 60, [14, 14, 14], 0)])
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(65)
    expect(r.goals).toEqual([10, 10, 10])
  })
})

describe('recommend — building reps at the same weight', () => {
  it('adds one rep to the weakest set, earliest first: 8,8,7,7 becomes 8,8,8,7', () => {
    const r = rec(bench, [h('2026-11-10', 185, [8, 8, 7, 7])])
    expect(r.status).toBe('build')
    expect(r.weight).toBe(185)
    expect(r.goals).toEqual([8, 8, 8, 7])
  })

  it('starts with the first set when all are level', () => {
    expect(rec(bench, [h('2026-11-10', 185, [7, 7, 7, 7])]).goals).toEqual([8, 7, 7, 7])
  })

  it('never sets a goal above the unlock number', () => {
    expect(rec(bench, [h('2026-11-10', 185, [10, 8, 7, 7])]).goals).toEqual([8, 8, 8, 7])
  })

  it('adds two reps to every set when three or more were left in the tank', () => {
    expect(rec(bench, [h('2026-11-10', 185, [6, 6, 6, 6], 3)]).goals).toEqual([8, 8, 8, 8])
  })

  it('reports the next weight and what unlocks it', () => {
    const r = rec(bench, [h('2026-11-10', 185, [8, 8, 7, 7])])
    expect(r.unlock).toBe(8)
    expect(r.nextWeight).toBe(190)
  })

  it('keeps adding reps on a lift that cannot take load, with no ceiling', () => {
    const r = rec(abWheel, [h('2026-11-10', 0, [10, 9, 8])])
    expect(r.status).toBe('build')
    expect(r.unlock).toBeNull()
    expect(r.nextWeight).toBeNull()
    expect(r.goals).toEqual([10, 9, 9])
  })
})

describe('recommend — a weight that is too heavy', () => {
  it('drops a step after opening below the floor two sessions running', () => {
    // 190 x lowest 4 -> 1RM 215.3. At 185 that is 4.9 -> 4, lifted to the bottom of the range.
    const r = rec(bench, [h('2026-11-12', 190, [5, 5, 4, 4]), h('2026-11-08', 190, [5, 4, 4, 4])])
    expect(r.status).toBe('drop')
    expect(r.weight).toBe(185)
    expect(r.floor).toBe(6)
    expect(r.goals).toEqual([6, 6, 6, 6])
  })

  it('does not drop after a single bad session', () => {
    const r = rec(bench, [h('2026-11-12', 190, [5, 5, 4, 4]), h('2026-11-08', 190, [6, 6, 5, 5])])
    expect(r.status).toBe('build')
    expect(r.weight).toBe(190)
  })

  it('does not drop when the previous session was at a different weight', () => {
    const r = rec(bench, [h('2026-11-12', 190, [5, 5, 4, 4]), h('2026-11-08', 185, [5, 5, 5, 5])])
    expect(r.status).toBe('build')
  })

  it('judges by the opening set, not the fatigued ones', () => {
    // Opened at 6 both times — inside the range — then faded. That is fatigue, not a wrong weight.
    const r = rec(bench, [h('2026-11-12', 190, [6, 5, 4, 4]), h('2026-11-08', 190, [6, 4, 4, 4])])
    expect(r.status).toBe('build')
  })
})

describe('recommend — coming back after time away', () => {
  it('starts about 10% lighter after three weeks off, rounded to the step', () => {
    // 10% of 185 is 18.5 -> four 5 lb notches -> 165.
    const r = rec(bench, [h('2026-10-01', 185, [8, 8, 8, 8])])
    expect(r.status).toBe('layoff')
    expect(r.weight).toBe(165)
    expect(r.daysOff).toBe(44)
    expect(r.goals).toEqual([8, 8, 8, 8])
  })

  it('takes priority over adding weight', () => {
    // These reps would unlock 190, but not after six weeks away.
    expect(rec(bench, [h('2026-10-01', 185, [8, 8, 8, 8])]).status).not.toBe('increase')
  })

  it('applies from exactly three weeks, and not a day before', () => {
    expect(LAYOFF_DAYS).toBe(21)
    expect(rec(bench, [h('2026-10-24', 185, [8, 8, 7, 7])]).status).toBe('layoff')
    expect(rec(bench, [h('2026-10-25', 185, [8, 8, 7, 7])]).status).toBe('build')
  })

  it('keeps the weight on a light lift and eases the reps instead', () => {
    // 10% of 15 lb is less than half a step, so there is no lighter weight to go to.
    const r = rec(lateral, [h('2026-10-01', 15, [18, 17, 16])])
    expect(r.status).toBe('layoff')
    expect(r.weight).toBe(15)
    expect(r.goals).toEqual([15, 15, 15])
  })

  it('is skipped when no date is supplied', () => {
    expect(recommend(bench, [h('2026-01-01', 185, [8, 8, 7, 7])], { bodyweight: BW }).status).toBe('build')
  })
})

describe('recommend — stalls', () => {
  it('flags a lift whose total reps have not risen across three sessions at one weight', () => {
    expect(STALL_SESSIONS).toBe(3)
    const r = rec(bench, [
      h('2026-11-12', 185, [7, 7, 6, 6]),
      h('2026-11-08', 185, [7, 7, 6, 6]),
      h('2026-11-04', 185, [7, 7, 6, 6]),
    ])
    expect(r.status).toBe('build')
    expect(r.stalled).toBe(true)
  })

  it('does not flag a lift that gained a single rep', () => {
    const r = rec(bench, [
      h('2026-11-12', 185, [7, 7, 7, 6]),
      h('2026-11-08', 185, [7, 7, 6, 6]),
      h('2026-11-04', 185, [7, 7, 6, 6]),
    ])
    expect(r.stalled).toBe(false)
  })

  it('does not flag with only two sessions to compare', () => {
    const r = rec(bench, [h('2026-11-12', 185, [7, 7, 6, 6]), h('2026-11-08', 185, [7, 7, 6, 6])])
    expect(r.stalled).toBe(false)
  })

  it('does not flag when the weight changed inside the window', () => {
    const r = rec(bench, [
      h('2026-11-12', 185, [7, 7, 6, 6]),
      h('2026-11-08', 185, [7, 7, 6, 6]),
      h('2026-11-04', 180, [8, 8, 8, 8]),
    ])
    expect(r.stalled).toBe(false)
  })
})

describe('goalsForWeight — the goal follows the weight on the bar', () => {
  const built = rec(bench, [h('2026-11-10', 185, [8, 8, 8, 7])])

  it('returns the recommendation untouched at the recommended weight', () => {
    expect(goalsForWeight(bench, built, 185, { bodyweight: BW })).toBe(built.goals)
  })

  it('asks for fewer reps at a heavier weight', () => {
    // 185 x lowest 7 -> 1RM 228.2. At 195: 30 x (228.2/195 - 1) = 5.1 -> 5.
    expect(goalsForWeight(bench, built, 195, { bodyweight: BW })).toEqual([5, 5, 5, 5])
  })

  it('caps a lighter weight at its own unlock number rather than asking for 20', () => {
    expect(goalsForWeight(bench, built, 135, { bodyweight: BW })).toEqual([8, 8, 8, 8])
  })

  it('has nothing to say without a recommendation', () => {
    expect(goalsForWeight(bench, null, 185)).toBeNull()
    expect(goalsForWeight(bench, rec(bench, []), 185)).toBeNull()
  })
})

describe('unlockProgress — how far a lift is from its next weight', () => {
  it('counts reps banked toward the unlock number on every set', () => {
    // 8 + 8 + 7 + 7 = 30 of 4 x 8 = 32.
    const p = unlockProgress(rec(bench, [h('2026-11-10', 185, [8, 8, 7, 7])]))
    expect(p.repsToGo).toBe(2)
    expect(p.setsToGo).toBe(0)
    expect(p.fraction).toBeCloseTo(30 / 32)
  })

  it('does not credit reps beyond the unlock number', () => {
    expect(unlockProgress(rec(bench, [h('2026-11-10', 185, [10, 8, 7, 7])])).repsToGo).toBe(2)
  })

  it('counts a set not yet done at the weight as nothing', () => {
    // Two sets done, three needed: 16 of 3 x 8 = 24.
    const p = unlockProgress(rec(bench, [h('2026-11-10', 185, [8, 8])]))
    expect(p.setsToGo).toBe(1)
    expect(p.repsToGo).toBe(8)
  })

  it('only applies while building', () => {
    expect(unlockProgress(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8])]))).toBeNull()
    expect(unlockProgress(rec(bench, []))).toBeNull()
    expect(unlockProgress(null)).toBeNull()
  })
})

describe('describe — the two lines on the exercise card', () => {
  it('announces a weight increase and warns that reps will fall', () => {
    const d = describeRec(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8])]))
    expect(d.tone).toBe('accent')
    expect(d.headline).toBe('Add weight — 190 lbs')
    expect(d.detail).toContain('7+ reps')
  })

  it('spells out uneven goals set by set', () => {
    const d = describeRec(rec(bench, [h('2026-11-10', 185, [8, 8, 7, 7])]))
    expect(d.headline).toBe('Goal today: 8 · 8 · 8 · 7')
    expect(d.detail).toBe('190 lbs unlocks at 8 reps on every set')
  })

  it('says bodyweight rather than 0 lbs', () => {
    const d = describeRec(rec(legRaise, [h('2026-11-10', 0, [12, 12, 11])]))
    expect(d.detail).toBe('5 lbs unlocks at 15 reps on every set')
    expect(JSON.stringify(d)).not.toContain('0 lbs unlocks')
  })

  it('tells a held lift exactly what opens the next weight', () => {
    const d = describeRec(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8], 0)]))
    expect(d.headline).toBe('Hold 185 lbs — last time left nothing in the tank')
    expect(d.detail).toBe('Match 8 · 8 · 8 · 8 once more and 190 lbs opens.')
  })

  it('uses the unit it is given', () => {
    expect(describeRec(rec(bench, [h('2026-11-10', 185, [8, 8, 8, 8])]), 'kg').headline).toBe('Add weight — 190 kg')
  })

  it('warns on a drop, a layoff and a stall', () => {
    expect(describeRec(rec(bench, [h('2026-11-12', 190, [5, 5, 4, 4]), h('2026-11-08', 190, [5, 4, 4, 4])])).tone).toBe('warn')
    expect(describeRec(rec(bench, [h('2026-10-01', 185, [8, 8, 8, 8])])).headline).toBe('44 days since this lift — start at 165 lbs')
    const stalled = describeRec(rec(bench, [
      h('2026-11-12', 185, [7, 7, 6, 6]), h('2026-11-08', 185, [7, 7, 6, 6]), h('2026-11-04', 185, [7, 7, 6, 6]),
    ]))
    expect(stalled.tone).toBe('warn')
    expect(stalled.detail).toContain('No change in 3 sessions')
  })

  it('returns nothing for nothing', () => {
    expect(describeRec(null)).toBeNull()
    expect(describeRec(rec({ id: 'plank', name: 'Plank', sets: 3, repsMin: 30, repsMax: 60 }, []))).toBeNull()
  })
})

// A lift can now be done two ways: at its usual reps, and as a stand-in for a main lift
// on a heavy day. 145 x 12 says nothing useful about what to load for sets of 7, and a
// heavy day at 165 x 7 must not read as "too heavy" on the next ordinary day.
describe('recommend — one lift, two rep targets', () => {
  const pulldownHeavy = { id: 'lat_pulldown', name: 'Lat Pulldown (wide grip)', sets: 4, repsMin: 6, repsMax: 8, isCompound: true }
  const pulldownUsual = { ...pulldownHeavy, repsMin: 10, repsMax: 12 }
  const usual = (date, weight, reps, effort) => h(date, weight, reps, effort, [10, 12])
  const heavy = (date, weight, reps, effort) => h(date, weight, reps, effort, [6, 8])

  it('estimates a starting weight when the lift has never been done at these reps', () => {
    // 145 x 12 -> 1RM 203. For 7 reps: 203 / (1 + 7/30) = 164.6 -> 165.
    // At 165: 30 x (203/165 - 1) = 6.9 -> expect 6.
    const r = rec(pulldownHeavy, [usual('2026-11-27', 145, [12, 12, 12, 12])], { today: '2026-12-05' })
    expect(r.status).toBe('estimate')
    expect(r.weight).toBe(165)
    expect(r.goals).toEqual([6, 6, 6, 6])
    expect(r.last).toMatchObject({ weight: 145, reps: [12, 12, 12, 12] })
  })

  it('rounds the estimate to the nearest step', () => {
    // Seated cable row 145 x 11 -> 198.2 -> 160.7 for 7 reps -> 160. At 160: 7.2 -> 7.
    const row = { id: 'seated_cable_row', name: 'Seated Cable Row', sets: 3, repsMin: 6, repsMax: 8, isCompound: true }
    const r = rec(row, [usual('2026-11-22', 145, [11, 11, 12])], { today: '2026-12-05' })
    expect(r.weight).toBe(160)
    expect(r.goals).toEqual([7, 7, 7])
  })

  it('goes back to the usual-reps record on a usual day, ignoring the heavy one', () => {
    // 145 x 12 on every set unlocks 150. 203 / 150 -> 10.6 -> aim for 10.
    const r = rec(pulldownUsual, [
      heavy('2026-12-03', 165, [7, 7, 7, 7]),
      usual('2026-11-27', 145, [12, 12, 12, 12]),
    ], { today: '2026-12-05' })
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(150)
    expect(r.goals).toEqual([10, 10, 10, 10])
  })

  it('never reads heavy days as "too heavy" for the usual reps', () => {
    // Two heavy sessions opening at 7, well under the 10-rep floor of the usual range.
    const r = rec(pulldownUsual, [
      heavy('2026-12-03', 165, [7, 7, 7, 7]),
      heavy('2026-11-30', 165, [7, 6, 6, 6]),
      usual('2026-11-27', 145, [12, 12, 12, 11]),
    ], { today: '2026-12-05' })
    expect(r.status).toBe('build')
    expect(r.weight).toBe(145)
  })

  it('progresses the heavy day from its own record once it has one', () => {
    const r = rec(pulldownHeavy, [
      usual('2026-12-04', 150, [10, 10, 10, 10]),
      heavy('2026-12-01', 165, [7, 7, 6, 6]),
    ], { today: '2026-12-05' })
    expect(r.status).toBe('build')
    expect(r.weight).toBe(165)
    expect(r.goals).toEqual([7, 7, 7, 6])
  })

  it('counts time away from the lift, not from this rep target', () => {
    // The usual-reps record is 38 days old, but the lift itself was done 2 days ago.
    const r = rec(pulldownUsual, [
      heavy('2026-12-03', 165, [7, 7, 7, 7]),
      usual('2026-10-28', 145, [12, 12, 12, 11]),
    ], { today: '2026-12-05' })
    expect(r.status).toBe('build')
  })

  it('treats rep targets that overlap or meet as the same kind of work', () => {
    // 8-10 on one day and 10-12 on another: one record, as before.
    const press = { id: 'seated_db_shoulder_press', name: 'Seated DB Shoulder Press', sets: 3, repsMin: 8, repsMax: 10, isCompound: true }
    const r = rec(press, [usual('2026-12-01', 40, [11, 11, 11])], { today: '2026-12-05' })
    expect(r.status).toBe('build')
    expect(r.weight).toBe(40)
  })

  it('keeps the record when a rep range is nudged in the program editor', () => {
    // Calf raise moved from 15-20 to 10-15: the ranges meet at 15.
    const calf = { id: 'standing_calf_raise', name: 'Standing Calf Raise', sets: 5, repsMin: 10, repsMax: 15 }
    const r = rec(calf, [h('2026-12-04', 300, [12, 12, 12, 12, 12], null, [15, 20])], { today: '2026-12-05' })
    expect(r.status).toBe('build')
    expect(r.weight).toBe(300)
  })

  it('counts sessions logged before rep targets were recorded', () => {
    expect(rec(bench, [h('2026-11-10', 185, [8, 8, 7, 7])]).status).toBe('build')
  })

  it('estimates reps, not weight, for a lift with no load to scale', () => {
    const wheel = { ...abWheel, repsMin: 15, repsMax: 25 }
    const r = rec(wheel, [h('2026-12-01', 0, [10, 9, 8], null, [8, 12])], { today: '2026-12-05' })
    expect(r.status).toBe('estimate')
    expect(r.weight).toBe(0)
    expect(r.goals).toEqual([15, 15, 15])
  })

  it('says where the estimate came from', () => {
    const d = describeRec(rec(pulldownHeavy, [usual('2026-11-27', 145, [12, 12, 12, 12])], { today: '2026-12-05' }))
    expect(d.headline).toBe('Start around 165 lbs')
    expect(d.detail).toBe('Estimated from 145 lbs × 12 at your usual reps. Aim for 6 a set and adjust if it is off.')
  })
})

// Dumbbells stop somewhere. Past that, "add 5 lb" is advice nobody can follow, and the
// lift used to sit still — the Romanian deadlift stayed at 75 for weeks.
describe('recommend — a weight that cannot go any higher', () => {
  const dbPress = { id: 'flat_db_press', name: 'Flat Dumbbell Press', sets: 3, repsMin: 8, repsMax: 12, isCompound: true }

  it('adds weight as usual below the limit', () => {
    expect(rec(dbPress, [h('2026-12-01', 70, [12, 12, 12])], { maxWeight: 75 }).status).toBe('increase')
  })

  it('keeps adding reps at the limit instead of asking for a heavier dumbbell', () => {
    const r = rec(dbPress, [h('2026-12-01', 75, [12, 12, 12])], { maxWeight: 75 })
    expect(r.status).toBe('build')
    expect(r.weight).toBe(75)
    expect(r.nextWeight).toBeNull()
    expect(r.capped).toBe(true)
    expect(r.goals).toEqual([13, 12, 12])
    expect(describeRec(r).detail).toBe('Heaviest available — keep adding reps.')
  })

  it('ignores the limit for a lift already logged above it', () => {
    // The library tags the hip thrust as a dumbbell lift. At 150 it is not on a 75 lb dumbbell.
    const thrust = { id: 'hip_thrust', name: 'Hip Thrust (DB or Barbell)', sets: 3, repsMin: 12, repsMax: 15, isCompound: true }
    const r = rec(thrust, [h('2026-11-30', 150, [15, 15, 15])], { maxWeight: 75 })
    expect(r.capped).toBe(false)
    expect(r.status).toBe('increase')
    expect(r.weight).toBe(155)
  })

  it('does not estimate above the limit', () => {
    // Single-arm row 65 x 14 -> 95.3 -> 77.3 for 7 reps, capped at 70. At 70: 10.9 -> top of 6-8.
    const row = { id: 'single_arm_db_row', name: 'Single-Arm DB Row', sets: 3, repsMin: 6, repsMax: 8, isCompound: true }
    const r = rec(row, [h('2026-11-27', 65, [14, 14, 14], null, [10, 12])], { today: '2026-12-05', maxWeight: 70 })
    expect(r.status).toBe('estimate')
    expect(r.weight).toBe(70)
    expect(r.goals).toEqual([8, 8, 8])
  })
})

describe('engineOptions — one place that turns settings into engine inputs', () => {
  const settings = { bodyweight: 190, maxDumbbell: 75, weightSteps: { bench_press: 10 } }

  it('applies the dumbbell limit to dumbbell lifts only', () => {
    expect(engineOptions({ id: 'flat_db_press', name: 'Flat Dumbbell Press' }, settings, TODAY).maxWeight).toBe(75)
    expect(engineOptions(bench, settings, TODAY).maxWeight).toBe(Infinity)
    expect(engineOptions(pushdown, settings, TODAY).maxWeight).toBe(Infinity)
  })

  it('has no limit until one is set', () => {
    expect(engineOptions({ id: 'flat_db_press', name: 'Flat Dumbbell Press' }, {}, TODAY).maxWeight).toBe(Infinity)
  })

  it('carries the step, bodyweight and date through', () => {
    expect(engineOptions(bench, settings, TODAY)).toMatchObject({ step: 10, bodyweight: 190, today: TODAY })
    expect(engineOptions(curl, settings, TODAY).step).toBe(5)
  })
})
