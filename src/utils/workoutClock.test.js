import { describe, it, expect } from 'vitest'
import { openSession, elapsedSeconds, formatElapsed } from './workoutClock'

const TODAY = '2026-12-23'
const at = (time) => `${TODAY}T${time}:00.000Z`
const session = (id, startedAt, extra = {}) => ({ id, date: TODAY, startedAt, completedAt: null, exercises: [], ...extra })

describe('which workout the clock is for', () => {
  it('is the one started today and not finished', () => {
    const open = session('a', at('17:00'))
    expect(openSession([session('old', at('17:00'), { date: '2026-12-22' }), open], TODAY)).toBe(open)
  })

  it('is none before a workout starts or once it is finished', () => {
    expect(openSession([], TODAY)).toBe(null)
    expect(openSession(undefined, TODAY)).toBe(null)
    expect(openSession([session('a', at('17:00'), { completedAt: at('18:00') })], TODAY)).toBe(null)
  })

  it('comes back when a finished workout is resumed, and goes when that is done', () => {
    const resumed = session('a', at('17:00'), { completedAt: at('18:00'), resumed: true })
    expect(openSession([resumed], TODAY)).toBe(resumed)
    expect(openSession([{ ...resumed, resumed: false }], TODAY)).toBe(null)
  })

  it('is the later of two left open', () => {
    const later = session('b', at('18:00'))
    expect(openSession([later, session('a', at('17:00'))], TODAY)).toBe(later)
  })
})

describe('the time on it', () => {
  it('runs from START to now, however long the app was closed', () => {
    const now = new Date(at('17:42')).getTime()
    expect(elapsedSeconds(session('a', at('17:00')), now)).toBe(42 * 60)
  })

  it('never goes below zero, and reads zero without a start', () => {
    const now = new Date(at('16:59')).getTime()
    expect(elapsedSeconds(session('a', at('17:00')), now)).toBe(0)
    expect(elapsedSeconds({}, now)).toBe(0)
    expect(elapsedSeconds(null, now)).toBe(0)
  })

  it('shows minutes and seconds, then hours past sixty minutes', () => {
    expect(formatElapsed(0)).toBe('0:00')
    expect(formatElapsed(7)).toBe('0:07')
    expect(formatElapsed(42 * 60 + 10)).toBe('42:10')
    expect(formatElapsed(3599)).toBe('59:59')
    expect(formatElapsed(3600)).toBe('1:00:00')
    expect(formatElapsed(3909)).toBe('1:05:09')
  })
})
