// Short reminders shown on a lift's card while it is being logged.
//
// These came out of Revision 14 in docs/PROGRAM-AUDIT.md: one front delt had outgrown
// the other, and the answer chosen was the same work for both sides, on lifts where
// each side has its own load.

import { getLoadConvention } from './loadConventions'

// With a weight in each hand, or one arm at a time, nothing stops the stronger side
// doing more reps than the other. The set ends when either side does.
export const MATCH_SIDES = 'Both sides do the same. Stop when either side can’t.'

// Upper-chest activity peaks near 30 degrees; past 45 the front delt takes over
// (Rodríguez-Ridao 2020, in reports/Shoulder asymmetry causes and correction.md).
export const INCLINE_ANGLE = 'Bench at about 30°. Steeper makes it a shoulder press.'

// Done one arm at a time, though nothing in the name says so.
const ONE_SIDE_AT_A_TIME = new Set(['cable_lateral_raise', 'meadows_row'])
const INCLINE_PRESSES = new Set(['incline_db_press', 'incline_barbell_press'])

// Whether each side moves its own load. A carry is held, not repped, and one dumbbell
// held in both hands (a goblet squat) has no sides to match.
export function sidesAreSeparate(exercise) {
  if (!exercise || exercise.isWarmup || String(exercise.id).startsWith('wu_')) return false
  if (ONE_SIDE_AT_A_TIME.has(exercise.id)) return true
  // The id as well as the name: a lift stored before names were looked up shows as
  // "single arm pushdown".
  if (/(single|one)[-_ ]arm|concentration/i.test(`${exercise.name || ''} ${exercise.id || ''}`)) return true
  return getLoadConvention(exercise) === 'dumbbell_pair'
}

export function getCues(exercise) {
  if (!exercise) return []
  const cues = []
  if (INCLINE_PRESSES.has(exercise.id)) cues.push(INCLINE_ANGLE)
  if (sidesAreSeparate(exercise)) cues.push(MATCH_SIDES)
  return cues
}
