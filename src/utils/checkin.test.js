import { describe, it, expect } from 'vitest'
import { liftTrends, weeklyVerdict, HELD_WITHIN } from './checkin'

const TODAY = '2026-12-28'
const sets = (weight, ...reps) => reps.map(r => ({ weight, reps: r, completed: true }))
const did = (date, ...exercises) => ({ id: date, date, exercises: exercises.map(([exerciseId, name, s]) => ({ exerciseId, name, sets: s })) })
const names = (list) => list.map(l => l.name)

describe('which lifts held', () => {
  it('compares the best session lately with the best in the four weeks before', () => {
    const sessions = [
      did('2026-12-01', ['bench_press', 'Bench', sets(165, 8, 8, 8, 8)], ['barbell_squat', 'Squat', sets(225, 8, 8, 8)], ['lat_pulldown', 'Pulldown', sets(150, 10, 10, 10)]),
      did('2026-12-22', ['bench_press', 'Bench', sets(165, 8, 8, 8, 8)], ['barbell_squat', 'Squat', sets(205, 8, 8, 8)], ['lat_pulldown', 'Pulldown', sets(160, 10, 10, 10)]),
    ]
    const t = liftTrends(sessions, TODAY)
    expect(names(t.held)).toEqual(['Bench'])
    expect(names(t.down)).toEqual(['Squat'])
    expect(names(t.up)).toEqual(['Pulldown'])
    expect(t.compared).toBe(3)
  })

  it('counts a small change as held', () => {
    // 165 x 8 is an estimated 209; 170 x 7 is 209.7 — 0.3% higher. Held, though the
    // weight on the bar went up, because the reps came down to match.
    expect(HELD_WITHIN).toBe(0.025)
    const sessions = [
      did('2026-12-01', ['bench_press', 'Bench', sets(165, 8, 8, 8, 8)]),
      did('2026-12-22', ['bench_press', 'Bench', sets(170, 7, 7, 7, 7)]),
    ]
    expect(names(liftTrends(sessions, TODAY).held)).toEqual(['Bench'])
  })

  it('judges a lift by all its sets, not its best one', () => {
    // 12, 8, 6 averages 8.7 against 10: one good set does not hide two poor ones.
    const sessions = [
      did('2026-12-01', ['incline_db_press', 'Incline', sets(55, 10, 10, 10)]),
      did('2026-12-22', ['incline_db_press', 'Incline', sets(55, 12, 8, 6)]),
    ]
    expect(names(liftTrends(sessions, TODAY).down)).toEqual(['Incline'])
  })

  it('does not mark a lift down for letting reps fall across sets', () => {
    // Same weight, same total reps. The first is every set stopped at 8; the second is
    // the first set pushed and the rest falling away, which is how hard sets look.
    const sessions = [
      did('2026-12-01', ['bench_press', 'Bench', sets(165, 8, 8, 8, 8)]),
      did('2026-12-22', ['bench_press', 'Bench', sets(165, 10, 8, 7, 7)]),
    ]
    expect(names(liftTrends(sessions, TODAY).held)).toEqual(['Bench'])
  })

  it('compares bodyweight lifts by reps', () => {
    const sessions = [
      did('2026-12-01', ['weighted_pullup', 'Pull-Up', sets(0, 8, 8, 8, 8)]),
      did('2026-12-22', ['weighted_pullup', 'Pull-Up', sets(0, 9, 9, 8, 8)]),
    ]
    // 8 a set to 8.5 a set: two more reps at bodyweight is a lift that rose.
    expect(names(liftTrends(sessions, TODAY).up)).toEqual(['Pull-Up'])
  })

  it('leaves out a lift not trained in both stretches', () => {
    const sessions = [
      did('2026-12-01', ['bench_press', 'Bench', sets(165, 8)]),
      did('2026-12-22', ['leg_press', 'Leg Press', sets(528, 8)]),
    ]
    expect(liftTrends(sessions, TODAY).compared).toBe(0)
  })

  it('ignores anything older than six weeks and anything unfinished', () => {
    const sessions = [
      did('2026-10-01', ['bench_press', 'Bench', sets(225, 8)]),
      did('2026-12-22', ['bench_press', 'Bench', [{ weight: 165, reps: 8, completed: false }]]),
    ]
    expect(liftTrends(sessions, TODAY).compared).toBe(0)
  })
})

describe('the weekly verdict', () => {
  const lifts = (up, held, down) => ({ up: Array(up).fill({}), held: Array(held).fill({}), down: Array(down).fill({}), compared: up + held + down })
  const current = { weight: 205 }

  it('asks for a weigh-in before anything else', () => {
    expect(weeklyVerdict({ current: null }).text).toBe('Log a weigh-in to start the trend.')
  })

  it('gives no verdict until there is a trend, and says how much has been logged', () => {
    const one = weeklyVerdict({ current, rate: null, trend: { ready: false, count: 1, days: 0 } })
    expect(one.tone).toBe('muted')
    expect(one.text).toBe('Too early to call. One weigh-in so far — the trend starts at 4 weigh-ins across 2 weeks. Before that the scale is mostly showing water.')

    const six = weeklyVerdict({ current, rate: null, zone: null, lifts: lifts(2, 9, 1), trend: { ready: false, count: 6, days: 11 } })
    expect(six.tone).toBe('muted')
    expect(six.text).toContain('6 weigh-ins over 11 days so far')
    expect(six.text).not.toMatch(/eat|on track|too fast/i)
  })

  it('still answers without the readiness detail', () => {
    expect(weeklyVerdict({ current, rate: null }).text).toContain('Too early to call. One weigh-in so far')
  })

  it('says on track when the weight is falling in range and the lifts are holding', () => {
    const v = weeklyVerdict({ current, rate: -1.4, zone: 'on_track', lifts: lifts(2, 9, 1) })
    expect(v.tone).toBe('good')
    expect(v.text).toBe('On track. Down 1.4 lb a week, and 11 of 12 lifts held or rose.')
  })

  it('flags an on-pace week where more than a quarter of the lifts fell', () => {
    const v = weeklyVerdict({ current, rate: -1.4, zone: 'on_track', lifts: lifts(1, 6, 5) })
    expect(v.tone).toBe('warn')
    expect(v.text).toContain('5 of 12 lifts fell')
  })

  it('does not read much into a handful of lifts', () => {
    // Two lifts compared, one down: too few to call it slipping.
    expect(weeklyVerdict({ current, rate: -1.4, zone: 'on_track', lifts: lifts(0, 1, 1) }).tone).toBe('good')
  })

  it('warns when the weight is coming off too fast', () => {
    const v = weeklyVerdict({ current, rate: -2.8, zone: 'too_fast', lifts: lifts(0, 12, 0) })
    expect(v.tone).toBe('warn')
    expect(v.text).toContain('Down 2.8 lb a week')
    expect(v.text).toContain('muscle is at risk')
  })

  it('is relaxed about a slow loss', () => {
    const v = weeklyVerdict({ current, rate: -0.6, zone: 'slow', lifts: lifts(1, 10, 1) })
    expect(v.tone).toBe('muted')
    expect(v.text).toContain('fine if it is a pace you can keep')
    expect(v.text).toContain('11 of 12 lifts held or rose')
  })

  it('says plainly when there is no deficit', () => {
    expect(weeklyVerdict({ current, rate: 0.02, zone: 'flat', lifts: lifts(0, 5, 0) }).text).toContain('maintenance, not a deficit')
    expect(weeklyVerdict({ current, rate: 0.9, zone: 'gaining', lifts: lifts(0, 5, 0) }).text).toContain('Up 0.9 lb a week')
  })

  it('works with no lifts to compare yet', () => {
    expect(weeklyVerdict({ current, rate: -1.4, zone: 'on_track', lifts: lifts(0, 0, 0) }).text).toBe('On track. Down 1.4 lb a week.')
  })
})
