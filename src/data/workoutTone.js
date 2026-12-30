// A color for each kind of workout, so push, pull and legs can be told apart at a glance.
// Clear of the colors that already mean something: lime for progress, orange for a
// warning, red for a drop.
const TONES = { PUSH: '#ffc24b', PULL: '#6cc8ff', LEGS: '#bda0ff', ABS: '#6fe3b4' }

export function workoutTone(name) {
  return TONES[String(name || '').trim().split(/\s+/)[0].toUpperCase()] || '#e8ff47'
}

// A workout done away from the gym: a deep, rich version of the same color. Picked by hand,
// because dimming the originals only turned them gray.
const TRAVEL_TONES = { PUSH: '#e06c00', PULL: '#1668e3', LEGS: '#7a35e8' }

export function travelTone(name) {
  return TRAVEL_TONES[String(name || '').trim().split(/\s+/)[0].toUpperCase()] || workoutTone(name)
}
