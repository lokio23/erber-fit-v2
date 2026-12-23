// How long the workout in progress has been going, for the clock in the header.
//
// It is worked out from the moment START was tapped, never counted up, so it is right
// after the phone has been locked, the app closed, or the page reloaded.

// The workout being done right now: today's, started, and not finished (or finished and
// opened again). With two open, the one started last.
export function openSession(sessions, today) {
  return (sessions || [])
    .filter(s => s.date === today && s.startedAt && (!s.completedAt || s.resumed))
    .reduce((latest, s) => (!latest || s.startedAt > latest.startedAt ? s : latest), null)
}

export function elapsedSeconds(session, now = Date.now()) {
  const start = new Date(session?.startedAt).getTime()
  if (Number.isNaN(start)) return 0
  // A phone whose clock was moved back would otherwise show a negative time.
  return Math.max(0, Math.floor((now - start) / 1000))
}

// 0:07, 42:10, 1:05:09.
export function formatElapsed(seconds) {
  const two = (n) => String(n).padStart(2, '0')
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
