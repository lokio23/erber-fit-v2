import { describe, it, expect } from 'vitest'
import { beforeWorkout, duringWorkout } from './coach'

const build = (id, name, repsToGo, nextWeight, extra = {}) => ({
  id, name, rec: { status: 'build', nextWeight, stalled: false, incomplete: false, ...extra }, progress: { repsToGo },
})
const up = (id, name, weight) => ({ id, name, rec: { status: 'increase', weight }, progress: null })
const fresh = { id: 'x', name: 'X', rec: { status: 'no_data' }, progress: null }

describe('the line before a workout', () => {
  it('leads with a weight that has been earned', () => {
    const rows = [build('barbell_row', 'barbell row', 1, 160), up('bench_press', 'bench press', 170)]
    expect(beforeWorkout({ rows })).toBe('Bench press goes up to 170 lbs today. You earned it.')
    expect(beforeWorkout({ rows: [...rows, up('dips', 'Dips', 20)] })).toMatch(/and 1 more go up today/)
  })

  it('otherwise names the lift closest to its next weight', () => {
    const rows = [build('a', 'Lift A', 4, 50), build('b', 'Lift B', 1, 160)]
    expect(beforeWorkout({ rows })).toBe('Lift B is 1 rep from 160 lbs. Good day to get it.')
    expect(beforeWorkout({ rows: [rows[0]], unit: 'kg' })).toBe('Lift A is 4 reps from 50 kg. Chip away at it today.')
  })

  it('does not promise a weight that is far off, stalled, or has nothing above it', () => {
    const plain = 'Same weights, one more rep somewhere. That’s the whole job today.'
    expect(beforeWorkout({ rows: [build('a', 'A', 9, 50)] })).toBe(plain)
    expect(beforeWorkout({ rows: [build('a', 'A', 1, 50, { stalled: true })] })).toBe(plain)
    expect(beforeWorkout({ rows: [build('a', 'A', 1, null)] })).toBe(plain)
  })

  it('does not say "same weights" when lifts are easing back or new', () => {
    const eased = { id: 'r', name: 'Row', rec: { status: 'layoff', weight: 140 }, progress: null }
    expect(beforeWorkout({ rows: [eased, fresh, build('a', 'A', 9, 50)] })).toMatch(/one lift at a time/)
  })

  it('welcomes a return, and says nothing of it when nothing was ever logged', () => {
    expect(beforeWorkout({ rows: [up('a', 'A', 50)], daysAway: 7 })).toMatch(/Good to have you back/)
    expect(beforeWorkout({ rows: [fresh], daysAway: 6 })).toMatch(/First time through/)
    expect(beforeWorkout({ rows: [fresh], daysAway: Infinity })).toMatch(/First time through/)
  })

  it('keeps a light week light', () => {
    expect(beforeWorkout({ rows: [up('a', 'A', 50)], deload: true })).toMatch(/Light week/)
  })
})

describe('the line during one', () => {
  it('follows the sets', () => {
    expect(duringWorkout({ done: 0, total: 20 })).toMatch(/Warm up/)
    expect(duringWorkout({ done: 3, total: 20 })).toMatch(/Good start/)
    expect(duringWorkout({ done: 10, total: 20 })).toMatch(/halfway/)
    expect(duringWorkout({ done: 17, total: 20 })).toMatch(/^3 sets left/)
    expect(duringWorkout({ done: 19, total: 20 })).toMatch(/Last set/)
    expect(duringWorkout({ done: 22, total: 20 })).toMatch(/everything/)
    expect(duringWorkout({ done: 0, total: 0 })).toBe(null)
  })
})
