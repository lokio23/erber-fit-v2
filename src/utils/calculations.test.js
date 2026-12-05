import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  calcEstimated1RM, findPR, getWeekStart, getSessionsInWeek, calcSetsPerMuscleGroup,
  calcWeeklyTotalSets, calcWorkoutsThisWeek, calcStreak, isTrained, isProgressStalled,
  isDeloadActive, getDeloadSets, countCompletedSets, countTotalSets, calcSessionVolume,
  getLastSessionSets, getLastSessionForDay, formatRepRange, formatRestTime, displayWeight,
  daysSince, getTodayStr, getDateStrFromNow,
} from './calculations'
import { EXERCISE_LIBRARY } from '../data/workouts'

const set = (weight, reps, completed = true) => ({ weight, reps, completed })
const ex = (exerciseId, sets, extra = {}) => ({ exerciseId, name: exerciseId, targetSets: sets.length, sets, ...extra })
const session = (date, exercises, extra = {}) => ({ id: date, date, exercises, ...extra })
// A session that counts as trained, with nothing else of interest in it.
const trained = (date) => session(date, [ex('bench_press', [set(185, 8)])])

// Saturday 14 November 2026, midday local. The week runs Monday 9th to Sunday 15th.
const at = (y, m, d) => vi.setSystemTime(new Date(y, m - 1, d, 12, 0, 0))
beforeEach(() => { vi.useFakeTimers(); at(2026, 11, 14) })
afterEach(() => { vi.useRealTimers() })

describe('calcEstimated1RM', () => {
  it('uses Epley', () => {
    expect(calcEstimated1RM(185, 6)).toBe(222)
    expect(calcEstimated1RM(100, 30)).toBe(200)
  })

  it('takes a single as the weight itself', () => {
    expect(calcEstimated1RM(190, 1)).toBe(190)
  })

  it('is zero for bodyweight and for nothing', () => {
    expect(calcEstimated1RM(0, 12)).toBe(0)
    expect(calcEstimated1RM(185, 0)).toBe(0)
  })
})

describe('findPR', () => {
  it('ranks by estimated 1RM, not by the heaviest weight touched', () => {
    // 185 x 6 is e1RM 222; 190 x 1 is 190. The roadmap names this exact case.
    const sessions = [
      session('2026-11-01', [ex('bench_press', [set(190, 1)])]),
      session('2026-11-05', [ex('bench_press', [set(185, 6)])]),
    ]
    expect(findPR(sessions, 'bench_press')).toEqual({ weight: 185, reps: 6, rpe: null, date: '2026-11-05' })
  })

  it('compares bodyweight sets by reps', () => {
    const sessions = [
      session('2026-11-01', [ex('ab_wheel', [set(0, 12)])]),
      session('2026-11-05', [ex('ab_wheel', [set(0, 15)])]),
    ]
    expect(findPR(sessions, 'ab_wheel').reps).toBe(15)
  })

  it('ignores sets that were not completed', () => {
    const sessions = [session('2026-11-01', [ex('bench_press', [set(225, 5, false), set(185, 5)])])]
    expect(findPR(sessions, 'bench_press').weight).toBe(185)
  })

  it('is null when the lift has never been done', () => {
    expect(findPR([trained('2026-11-01')], 'barbell_squat')).toBeNull()
  })
})

describe('weeks', () => {
  it('start on Monday', () => {
    expect(getWeekStart('2026-11-14')).toBe('2026-11-09') // Saturday
    expect(getWeekStart('2026-11-15')).toBe('2026-11-09') // Sunday still belongs to that week
    expect(getWeekStart('2026-11-16')).toBe('2026-11-16') // Monday starts the next
    expect(getWeekStart('2026-11-09')).toBe('2026-11-09')
  })

  it('count back in whole weeks, across a month boundary', () => {
    expect(getWeekStart('2026-11-14', 1)).toBe('2026-11-02')
    expect(getWeekStart('2026-11-14', 2)).toBe('2026-10-26')
  })

  it('include Monday and exclude the following Monday', () => {
    const sessions = [trained('2026-11-08'), trained('2026-11-09'), trained('2026-11-15'), trained('2026-11-16')]
    expect(getSessionsInWeek(sessions, 0).map(s => s.date)).toEqual(['2026-11-09', '2026-11-15'])
    expect(getSessionsInWeek(sessions, 1).map(s => s.date)).toEqual(['2026-11-08'])
  })

  it('getTodayStr is the local date', () => {
    expect(getTodayStr()).toBe('2026-11-14')
  })

  it('a date seven days out is seven days out, at any hour', () => {
    // toISOString() gives the UTC date, which west of Greenwich is already tomorrow
    // in the evening. A deload started at 8:30pm ran eight days. Local dates do not move.
    for (const hour of [0, 6, 12, 18, 20, 23]) {
      vi.setSystemTime(new Date(2026, 10, 14, hour, 30, 0))
      expect(getDateStrFromNow(7), `at ${hour}:30`).toBe('2026-11-21')
      expect(getDateStrFromNow(0), `at ${hour}:30`).toBe(getTodayStr())
    }
  })

  it('counts forward across a month and a year boundary', () => {
    vi.setSystemTime(new Date(2026, 11, 28, 21, 0, 0))
    expect(getDateStrFromNow(7)).toBe('2027-01-04')
  })
})

describe('calcSetsPerMuscleGroup', () => {
  it('counts a primary muscle at 1.0 and a secondary at 0.5', () => {
    // Bench: Chest primary, Triceps and front delts secondary.
    const sessions = [session('2026-11-10', [ex('bench_press', [set(185, 8), set(185, 8), set(185, 7), set(185, 7)])])]
    expect(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)).toEqual({ Chest: 4, Triceps: 2, 'Front Delts': 2 })
  })

  it('no longer credits core work to every muscle group', () => {
    const sessions = [session('2026-11-10', [ex('cable_crunch', [set(90, 15), set(90, 15), set(90, 15)])])]
    expect(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)).toEqual({ Core: 3 })
  })

  it('only counts completed sets, in the week asked for', () => {
    const sessions = [
      session('2026-11-03', [ex('leg_extension', [set(100, 20), set(100, 20)])]),
      session('2026-11-10', [ex('leg_extension', [set(100, 20), set(100, 18, false)])]),
    ]
    expect(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)).toEqual({ Quads: 1 })
    expect(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 1)).toEqual({ Quads: 2 })
  })

  it('falls back to muscleGroups at full weight for an untagged entry', () => {
    const library = [{ id: 'old_style', muscleGroups: ['Chest', 'Triceps'] }]
    const sessions = [session('2026-11-10', [ex('old_style', [set(50, 10), set(50, 10)])])]
    expect(calcSetsPerMuscleGroup(sessions, library, 0)).toEqual({ Chest: 2, Triceps: 2 })
  })

  it('counts nothing for a custom exercise it knows nothing about', () => {
    const sessions = [session('2026-11-10', [ex('custom_1778871921834', [set(40, 10)])])]
    expect(calcSetsPerMuscleGroup(sessions, EXERCISE_LIBRARY, 0)).toEqual({})
  })
})

describe('honest weekly numbers', () => {
  it('a session counts as trained once any set is logged, completedAt or not', () => {
    expect(isTrained(session('2026-11-10', [ex('bench_press', [set(185, 8)])], { completedAt: null }))).toBe(true)
    expect(isTrained(session('2026-11-10', [ex('bench_press', [])], { completedAt: '2026-11-10T18:00:00Z' }))).toBe(false)
  })

  it('workouts this week ignores sessions that were started and never logged', () => {
    const sessions = [trained('2026-11-09'), session('2026-11-10', [ex('bench_press', [])]), trained('2026-11-12')]
    expect(calcWorkoutsThisWeek(sessions)).toBe(2)
  })

  it('weekly total sets counts completed working sets', () => {
    const sessions = [
      session('2026-11-10', [ex('bench_press', [set(185, 8), set(185, 8)]), ex('cable_pushdown', [set(50, 15)])]),
      session('2026-11-03', [ex('bench_press', [set(185, 8)])]),
    ]
    expect(calcWeeklyTotalSets(sessions, 0)).toBe(3)
    expect(calcWeeklyTotalSets(sessions, 1)).toBe(1)
  })
})

describe('calcStreak — consecutive weeks with three or more workouts', () => {
  const week = (monday) => {
    const [y, m, d] = monday.split('-').map(Number)
    return [0, 1, 3].map(offset => {
      const date = new Date(y, m - 1, d + offset, 12)
      return trained(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`)
    })
  }

  it('counts back from this week while each week has three', () => {
    expect(calcStreak([...week('2026-10-26'), ...week('2026-11-02'), ...week('2026-11-09')])).toBe(3)
  })

  it('stops at the first week with fewer than three', () => {
    const sessions = [...week('2026-10-19'), trained('2026-10-27'), ...week('2026-11-02'), ...week('2026-11-09')]
    expect(calcStreak(sessions)).toBe(2)
  })

  it('is zero with no sessions', () => {
    expect(calcStreak([])).toBe(0)
  })

  // The week in progress cannot break a streak, only fail to extend it yet. It used
  // to: a streak of any length read 0 every Monday until the third workout.
  it('does not reset to zero on Monday just because this week has barely started', () => {
    at(2026, 11, 16) // Monday. Nothing logged yet this week.
    expect(calcStreak([...week('2026-10-26'), ...week('2026-11-02'), ...week('2026-11-09')])).toBe(3)
  })

  it('holds through a week in progress with one workout so far', () => {
    at(2026, 11, 17)
    expect(calcStreak([...week('2026-11-02'), ...week('2026-11-09'), trained('2026-11-16')])).toBe(2)
  })

  it('still ends when a finished week fell short, however good this week is', () => {
    expect(calcStreak([...week('2026-10-26'), trained('2026-11-03'), ...week('2026-11-09')])).toBe(1)
  })
})

describe('isProgressStalled — what prompts a deload instead of a calendar', () => {
  const day = (n) => `2026-10-${String(n).padStart(2, '0')}`
  const flat = (date, a, b, c) => session(date, [
    ex('bench_press', [set(185, a)]), ex('barbell_squat', [set(205, b)]), ex('barbell_row', [set(135, c)]),
  ])

  it('is true when under a quarter of repeated lifts improved across the last three sessions', () => {
    const sessions = [1, 2, 3, 4, 5, 6].map(n => flat(day(n), 8, 8, 8))
    expect(isProgressStalled(sessions)).toBe(true)
  })

  it('is false when most of them improved', () => {
    const sessions = [...[1, 2, 3].map(n => flat(day(n), 8, 8, 8)), ...[4, 5, 6].map(n => flat(day(n), 9, 9, 8))]
    expect(isProgressStalled(sessions)).toBe(false)
  })

  it('needs six trained sessions before it will say anything', () => {
    expect(isProgressStalled([1, 2, 3, 4, 5].map(n => flat(day(n), 8, 8, 8)))).toBe(false)
  })

  it('does not call it a stall when the recent sessions were simply different workouts', () => {
    const other = (date) => session(date, [ex('leg_extension', [set(100, 20)]), ex('seated_leg_curl', [set(110, 15)])])
    const sessions = [...[1, 2, 3].map(n => flat(day(n), 8, 8, 8)), ...[4, 5, 6].map(n => other(day(n)))]
    expect(isProgressStalled(sessions)).toBe(false)
  })

  it('skips sessions with nothing logged when choosing its windows', () => {
    const empty = (date) => session(date, [ex('bench_press', [])])
    const sessions = [...[1, 2, 3, 4, 5, 6].map(n => flat(day(n), 8, 8, 8)), empty(day(7)), empty(day(8)), empty(day(9))]
    expect(isProgressStalled(sessions)).toBe(true)
  })
})

describe('deload', () => {
  it('halves sets, rounding up', () => {
    expect([5, 4, 3, 2, 1].map(getDeloadSets)).toEqual([3, 2, 2, 1, 1])
  })

  it('is active through its last day and not after', () => {
    expect(isDeloadActive({ deloadActiveUntil: '2026-11-14' })).toBe(true)
    expect(isDeloadActive({ deloadActiveUntil: '2026-11-13' })).toBe(false)
    expect(isDeloadActive({ deloadActiveUntil: null })).toBe(false)
    expect(isDeloadActive({})).toBe(false)
  })
})

describe('reading sessions', () => {
  it('counts completed sets and planned sets', () => {
    const s = session('2026-11-10', [ex('bench_press', [set(185, 8), set(185, 8, false)]), ex('cable_pushdown', [set(50, 15)])])
    expect(countCompletedSets(s)).toBe(2)
    expect(countTotalSets([{ sets: 4 }, { sets: 3 }])).toBe(7)
  })

  it('volume is weight x reps over completed sets', () => {
    const s = session('2026-11-10', [ex('bench_press', [set(185, 8), set(185, 6, false)]), ex('ab_wheel', [set(0, 12)])])
    expect(calcSessionVolume(s)).toBe(1480)
  })

  it('last session sets come from the most recent session that has any', () => {
    const sessions = [
      session('2026-11-01', [ex('bench_press', [set(180, 8), set(180, 8)])]),
      session('2026-11-05', [ex('bench_press', [set(185, 8), set(185, 7), set(185, 3, false)])]),
      session('2026-11-10', [ex('bench_press', [])]),
    ]
    expect(getLastSessionSets(sessions, 'bench_press')).toEqual([{ weight: 185, reps: 8 }, { weight: 185, reps: 7 }])
  })

  it('last session sets fall back to the name, which is what keeps weight memory across a swap', () => {
    const sessions = [session('2026-11-05', [{ exerciseId: 'custom_1', name: 'Leg Extension', sets: [set(90, 18)] }])]
    expect(getLastSessionSets(sessions, 'leg_extension', 'Leg Extension')).toEqual([{ weight: 90, reps: 18 }])
    expect(getLastSessionSets(sessions, 'leg_extension')).toEqual([])
  })

  it('last session for a day only returns one that was completed', () => {
    const sessions = [
      session('2026-11-02', [], { dayKey: 'monday', completedAt: '2026-11-02T18:00:00Z' }),
      session('2026-11-09', [], { dayKey: 'monday', completedAt: null }),
    ]
    expect(getLastSessionForDay(sessions, 'monday').date).toBe('2026-11-02')
    expect(getLastSessionForDay(sessions, 'tuesday')).toBeNull()
  })

  it('days since counts whole days', () => {
    expect(daysSince('2026-11-12')).toBe(2)
    expect(daysSince('2026-11-14')).toBe(0)
    expect(daysSince(null)).toBe(Infinity)
  })
})

describe('formatting', () => {
  it('rep ranges collapse when both ends match', () => {
    expect(formatRepRange(8, 10)).toBe('8-10')
    expect(formatRepRange(10, 10)).toBe('10')
  })

  it('rest times read naturally', () => {
    expect(formatRestTime(45)).toBe('45s')
    expect(formatRestTime(90)).toBe('1m 30s')
    expect(formatRestTime(180)).toBe('3 min')
  })

  it('displayWeight converts stored pounds for display only', () => {
    expect(displayWeight(185, 'lbs')).toBe(185)
    expect(displayWeight(100, 'kg')).toBe(45.4)
  })
})
