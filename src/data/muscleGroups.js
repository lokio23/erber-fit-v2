// The muscles the Progress tab reports on, in display order, and what counts as enough
// for each. Kept out of the chart component so the list can be checked against the
// exercise library: a muscle a lift is tagged with but that has no row here would be
// counted and then never shown.

export const MUSCLE_GROUP_ORDER = [
  'Chest', 'Back', 'Side Delts', 'Front Delts', 'Rear Delts',
  'Quads', 'Hamstrings', 'Glutes', 'Biceps', 'Triceps', 'Calves', 'Core',
]

// Tagged on a few lifts as an assisting muscle, deliberately not reported.
export const UNTRACKED_MUSCLES = ['Forearms']

// Framed as efficiency, not safety. The MEV/MAV/MRV framework has no peer-reviewed
// validation, and the best current dose-response meta-regression (Pelland et al.)
// found diminishing returns with NO inverted-U — more sets never became harmful, just
// progressively less productive. So "above the band" means low return, not danger.
//
// 12 to 20 is the range Baz-Valle et al. 2022 support for people with at least a year of
// training. It used to start at 10, the usual minimum given for lifters in general.
const DEFAULT_SET_BAND = { min: 12, high: 20 }

const SET_BANDS = {
  // A smaller muscle group with less to gain from volume.
  Core: { min: 4, high: 12 },
  // Every chest press already trains the front delt, at half credit. Held to the usual
  // 12 it would read "low" for anyone doing one overhead press a week and nudge them
  // toward front raises, which add nothing for someone who presses. The 6 is a
  // judgement, not a finding — no study sets a front-delt minimum.
  'Front Delts': { min: 6, high: 16 },
}

export const bandFor = (muscle) => SET_BANDS[muscle] || DEFAULT_SET_BAND

export function zoneOf(muscle, sets) {
  if (sets === 0) return 'none'
  const { min, high } = bandFor(muscle)
  if (sets < min) return 'below'
  if (sets <= high) return 'effective'
  return 'diminishing'
}
