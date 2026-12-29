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
const ONE_SIDE_AT_A_TIME = new Set([
  'cable_lateral_raise', 'meadows_row',
  'archer_pushup', 'backpack_split_squat', 'one_leg_rdl', 'one_leg_calf_raise',
])
const INCLINE_PRESSES = new Set(['incline_db_press', 'incline_barbell_press'])

// How each travel lift gets harder, or what to watch. Most have no weight to add, so
// without this there is no next step once the reps run out.
export const TRAVEL_CUES = {
  feet_up_pushup: 'Press evenly. Stop when your weaker side can’t.',
  pike_pushup: 'Too easy? Put your feet up on the bed.',
  archer_pushup: 'Log the reps for one side. Too hard? Go from your knees.',
  backpack_side_raise: 'Log the reps for one side.',
  counter_tricep_extension: 'Too easy? Step your feet back.',
  strap_row: 'Too easy? Walk your feet forward, then try one arm.',
  band_pulldown: 'Found a pull-up bar? Swap this for pull-ups.',
  backpack_row: 'Log the reps for one side.',
  strap_rear_delt_raise: 'Too easy? Walk your feet forward.',
  strap_curl: 'Too easy? Walk your feet forward.',
  backpack_split_squat: 'Log the reps for one leg.',
  one_leg_rdl: 'Log the reps for one leg.',
  strap_leg_curl: 'Keep your hips up. Too easy? Try one leg.',
  reverse_nordic: 'Only go as far back as your knees like.',
  one_leg_calf_raise: 'Log the reps for one leg. Pause at the bottom.',
}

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
  if (TRAVEL_CUES[exercise.id]) cues.push(TRAVEL_CUES[exercise.id])
  if (sidesAreSeparate(exercise)) cues.push(MATCH_SIDES)
  return cues
}
