import AuthButton from './AuthButton'
import WorkoutClock from './WorkoutClock'
import { useWorkout } from '../WorkoutContext'
import { getTodayStr } from '../utils/calculations'
import { openSession } from '../utils/workoutClock'

// While a workout is under way the header carries its clock, gets slimmer, and stays at
// the top of the screen as the page scrolls. The rest of the time it scrolls away.
export default function AppHeader() {
  const { sessions } = useWorkout()
  const session = openSession(sessions, getTodayStr())

  return (
    // Under the rest timer (z-50) and every sheet and dialog above it.
    <header className={`flex items-center justify-between gap-3 px-5 pt-[env(safe-area-inset-top)] bg-bg border-b border-transparent ${session ? 'sticky top-0 z-40' : ''}`} style={{ boxShadow: '0 1px 0 0 rgba(232,255,71,0.12)' }}>
      <div className={session ? 'py-2.5' : 'py-4'}>
        <h1 className="font-display text-2xl tracking-wider text-accent leading-none" style={{ textShadow: '0 0 20px rgba(232,255,71,0.4), 0 0 8px rgba(232,255,71,0.2)' }}>
          ERBER FIT
        </h1>
      </div>
      {session && <WorkoutClock session={session} />}
      <AuthButton />
    </header>
  )
}
