import { describe, it, expect } from 'vitest'
import {
  fullWeekDays, weekLine, weekTotals, musclesThisWeek, musclesHit, perfectWeeks, battleLine,
  perfectWeekAward, monthCalendar, shiftMonth,
} from './week'
import { trainingWeeks } from './progress'
import { MUSCLE_GROUP_ORDER } from '../data/muscleGroups'
import { DEFAULT_PROGRAM } from '../data/workouts'

// A week with the first `trained` days done and today on day `today` (0 = Monday).
const week = (trained, today) => ({
  count: trained,
  days: Array.from({ length: 7 }, (_, i) => ({ trained: i < trained, past: i < today })),
})

describe('a full week', () => {
  it('is one day for each workout in the cycle', () => {
    expect(fullWeekDays(DEFAULT_PROGRAM)).toBe(6)
  })

  it('is counted down to while it can still be reached', () => {
    expect(weekLine(week(0, 0), 6)).toBe('A fresh week')
    expect(weekLine(week(4, 4), 6)).toBe('2 more for a full week')
    expect(weekLine(week(6, 5), 6)).toBe('Full week. Nice work.')
  })

  it('gives way to what is still open once it cannot', () => {
    expect(weekLine(week(2, 4), 6)).toBe('3 days still open')
    expect(weekLine(week(2, 6), 6)).toBe('1 day still open')
    expect(weekLine({ count: 1, days: week(1, 6).days.map((d, i) => ({ ...d, trained: i === 6 })) }, 6)).toBe('New week tomorrow')
  })

  it('is totted up over the weeks', () => {
    expect(weekTotals([{ count: 6 }, { count: 4 }, { count: 7 }], 6)).toEqual({ full: 2, best: 7 })
    expect(weekTotals([], 6)).toEqual({ full: 0, best: 0 })
  })
})

describe('muscles this week', () => {
  it('lists every tracked muscle once, trained or not', () => {
    const listed = musclesThisWeek({}).groups.flatMap(g => g.rows.map(r => r.muscle))
    expect([...listed].sort()).toEqual([...MUSCLE_GROUP_ORDER].sort())
  })

  it('says how far each muscle is from its range, into it, or past it', () => {
    const w = musclesThisWeek({ Quads: 14, Back: 4.5, Chest: 12, Glutes: 20, Biceps: 23.5, Core: 9 })
    const row = (muscle) => w.groups.flatMap(g => g.rows).find(r => r.muscle === muscle)
    expect(row('Back')).toMatchObject({ low: 12, high: 20, zone: 'under', note: '7.5 to go' })
    expect(row('Chest')).toMatchObject({ zone: 'in', note: 'In range' })
    expect(row('Quads')).toMatchObject({ zone: 'in', note: '+2 over 12' })
    expect(row('Glutes')).toMatchObject({ zone: 'in', note: '+8 over 12' })
    expect(row('Biceps')).toMatchObject({ zone: 'over', note: '3.5 over 20' })
    expect(row('Core')).toMatchObject({ low: 4, high: 12, zone: 'in', note: '+5 over 4' })
  })
})

// A library of one lift per muscle, so a week can be written as sets by muscle.
const LIB = MUSCLE_GROUP_ORDER.map(m => ({ id: m, primary: [m], secondary: [] }))
const trained = (date, sets, startedAt = `${date}T10:00:00Z`) => ({
  id: `${date}-${startedAt}`, date, startedAt,
  exercises: Object.entries(sets).map(([m, n]) => ({ exerciseId: m, sets: Array.from({ length: n }, () => ({ completed: true, weight: 1, reps: 1 })) })),
})
const ALL = Object.fromEntries(MUSCLE_GROUP_ORDER.map(m => [m, 12]))

describe('perfect weeks', () => {
  it('counts a muscle past the top of its range as hit', () => {
    expect(musclesHit({ Back: 27.5, Chest: 12, Quads: 11.5, Core: 4, 'Front Delts': 6 })).toBe(4)
  })

  it('counts the ones in a row, and the week in progress does not end the run', () => {
    const s = [trained('2026-12-02', ALL), trained('2026-12-09', ALL), trained('2026-12-15', ALL), trained('2026-12-21', { Chest: 12 })]
    expect(perfectWeeks(s, LIB, '2026-12-23')).toMatchObject({ count: 3, streak: 3, bestStreak: 3, now: 1, bestWeek: 12 })
  })

  it('starts again after a week short, or a week off, and remembers the best', () => {
    const s = [trained('2026-11-18', ALL), trained('2026-11-25', ALL), trained('2026-12-09', ALL), trained('2026-12-16', { Chest: 12 })]
    expect(perfectWeeks(s, LIB, '2026-12-23')).toMatchObject({ count: 3, streak: 0, bestStreak: 2 })
    expect(perfectWeeks(s.slice(0, 3), LIB, '2026-12-13')).toMatchObject({ streak: 1, bestStreak: 2 })
  })

  it('adds this week up over its workouts', () => {
    const half = Object.fromEntries(MUSCLE_GROUP_ORDER.map(m => [m, 6]))
    expect(perfectWeeks([trained('2026-12-21', half), trained('2026-12-23', half)], LIB, '2026-12-23')).toMatchObject({ count: 1, streak: 1 })
  })

  it('stands up with nothing logged', () => {
    expect(perfectWeeks([], LIB, '2026-12-23')).toMatchObject({ count: 0, streak: 0, bestStreak: 0, now: 0, bestWeek: 0 })
  })

  it('says what there is to beat', () => {
    const at = (o) => battleLine({ now: 0, total: 12, streak: 0, bestWeek: 0, ...o })
    expect(at({ now: 2 })).toBe('10 more for a perfect week')
    expect(at({ now: 2, bestWeek: 11 })).toBe('10 more to beat your best week')
    expect(at({ now: 11, bestWeek: 10 })).toBe('Your best week yet. 1 more for perfect.')
    expect(at({ now: 9, bestWeek: 12, streak: 2 })).toBe('3 more to make it 3 perfect weeks in a row')
    expect(at({ now: 12, streak: 1 })).toBe('Perfect week. Every muscle hit.')
    expect(at({ now: 12, streak: 4 })).toBe('Perfect week. 4 in a row.')
  })

  it('gives the award to the workout that finished it, once', () => {
    const { Core, ...rest } = ALL
    const a = trained('2026-12-21', rest)
    const b = trained('2026-12-22', { Core })
    const c = trained('2026-12-23', { Core })
    const list = [a, b, c]
    expect(perfectWeekAward(a, list, LIB)).toBeNull()
    expect(perfectWeekAward(b, list, LIB)).toMatchObject({ streak: 1, count: 1 })
    expect(perfectWeekAward(c, list, LIB)).toBeNull()
  })
})

describe('the gym calendar', () => {
  const weeks = trainingWeeks([trained('2026-11-30', { Chest: 1 }), trained('2026-12-02', { Chest: 1 }), trained('2026-12-22', { Chest: 1 })], '2026-12-23')

  it('shows a month in whole weeks, counting only its own days', () => {
    const { rows, gymDays } = monthCalendar(weeks, '2026-12', '2026-12-23')
    expect(rows.map(r => r.week)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'])
    expect(rows[0]).toMatchObject({ count: 2 })
    expect(rows[0].days[0]).toMatchObject({ date: '2026-11-30', inMonth: false, trained: true })
    expect(rows[4].days[6]).toMatchObject({ date: '2027-01-03', inMonth: false, future: true })
    expect(gymDays).toBe(2)
  })

  it('steps over the turn of the year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })
})
