import { describe, it, expect } from 'vitest'
import { justLogged } from './SetLogger'

// The second tap of a double-tap on Log lands on the remove button of the row that
// just appeared. These are the ages at which a remove tap is and is not believed.
describe('justLogged — a set too new to remove', () => {
  const at = '2026-12-16T18:00:00.000Z'
  const now = (ms) => new Date(at).getTime() + ms

  it('is true for the moment after logging', () => {
    expect(justLogged({ timestamp: at }, now(0))).toBe(true)
    expect(justLogged({ timestamp: at }, now(300))).toBe(true)
  })
  it('is false once a deliberate tap is possible', () => {
    expect(justLogged({ timestamp: at }, now(700))).toBe(false)
    expect(justLogged({ timestamp: at }, now(60000))).toBe(false)
  })
  it('never locks a set that has no time on it, or one stamped in the future', () => {
    expect(justLogged({ weight: 100, reps: 8 }, now(0))).toBe(false)
    expect(justLogged(undefined, now(0))).toBe(false)
    expect(justLogged({ timestamp: at }, now(-5000))).toBe(false)
  })
})
