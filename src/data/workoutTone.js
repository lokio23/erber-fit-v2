// A color for each kind of workout, so push, pull and legs can be told apart at a glance.
// Clear of the colors that already mean something: lime for progress, orange for a
// warning, red for a drop.
const TONES = { PUSH: '#ffc24b', PULL: '#6cc8ff', LEGS: '#bda0ff', ABS: '#6fe3b4' }

export function workoutTone(name) {
  return TONES[String(name || '').trim().split(/\s+/)[0].toUpperCase()] || '#e8ff47'
}
