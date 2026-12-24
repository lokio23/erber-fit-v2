import { describe, it, expect } from 'vitest'
import { nearestIndex, peakIndex } from './pick'

describe('picking a point on a chart', () => {
  it('takes the nearest, and the end ones for a tap past the ends', () => {
    expect(nearestIndex([10, 50, 90], 62)).toBe(1)
    expect(nearestIndex([10, 50, 90], 71)).toBe(2)
    expect(nearestIndex([10, 50, 90], -5)).toBe(0)
    expect(nearestIndex([10, 50, 90], 400)).toBe(2)
    expect(nearestIndex([], 3)).toBe(-1)
  })

  it('finds the day the peak was first reached', () => {
    expect(peakIndex([185, 205, 195, 205])).toBe(1)
    expect(peakIndex([])).toBe(-1)
  })
})
