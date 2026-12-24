import { describe, it, expect } from 'vitest'
import { fullWeekDays, weekLine, weekTotals, musclesThisWeek } from './week'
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
    expect(w).toMatchObject({ total: 12, inRange: 4, over: 1 })
  })
})
