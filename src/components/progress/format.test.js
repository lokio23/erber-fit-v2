import { describe, it, expect } from 'vitest'
import { pct, toneOf, toneOfChange, shortDate } from './format'
import { linePoints } from './Sparkline'

describe('pct', () => {
  it('rounds to a whole percent with a sign', () => {
    expect(pct(0.118)).toBe('+12%')
    expect(pct(1.96)).toBe('+196%')
    expect(pct(-0.049)).toBe('−5%')
  })
  it('never shows a signed zero', () => {
    expect(pct(0)).toBe('0%')
    expect(pct(0.004)).toBe('0%')
    expect(pct(-0.004)).toBe('0%')
  })
})

describe('tones', () => {
  it('follows the lift status, and is muted for anything not compared', () => {
    expect(toneOf({ status: 'up' }).text).toBe('text-accent')
    expect(toneOf({ status: 'flat' }).text).toBe('text-accent-secondary')
    expect(toneOf({ status: 'down' }).text).toBe('text-red-400')
    for (const status of ['single', 'none', 'timed']) expect(toneOf({ status }).text).toBe('text-muted')
    expect(toneOf(undefined).text).toBe('text-muted')
  })
  it('treats a summary within 2.5% either way as flat', () => {
    expect(toneOfChange(0.03).text).toBe('text-accent')
    expect(toneOfChange(0.02).text).toBe('text-accent-secondary')
    expect(toneOfChange(-0.02).text).toBe('text-accent-secondary')
    expect(toneOfChange(-0.03).text).toBe('text-red-400')
    expect(toneOfChange(null).text).toBe('text-muted')
  })
})

describe('shortDate', () => {
  it('names the day it was given, whatever the time zone', () => {
    expect(shortDate('2026-09-27')).toBe('Sep 27')
    expect(shortDate('2026-12-01')).toBe('Dec 1')
  })
})

describe('linePoints', () => {
  it('spreads points edge to edge, highest value at the top', () => {
    expect(linePoints([0, 5, 10], 100, 50, 0)).toEqual([[0, 50], [50, 25], [100, 0]])
  })
  it('keeps the padding clear on every side', () => {
    expect(linePoints([1, 3], 104, 24, 2)).toEqual([[2, 22], [102, 2]])
  })
  it('puts a run with no movement on the middle line', () => {
    expect(linePoints([4, 4, 4], 100, 20, 0).map(p => p[1])).toEqual([10, 10, 10])
  })
  it('scales against a given range without shifting the points sideways', () => {
    // The hero chart always includes zero, so a line that starts above it must still
    // start at the left edge.
    expect(linePoints([5, 10], 100, 100, 0, [0, 10])).toEqual([[0, 50], [100, 0]])
  })
})
