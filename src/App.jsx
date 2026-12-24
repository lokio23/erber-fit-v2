import { useState, useCallback, lazy, Suspense } from 'react'
import { Dumbbell, CalendarDays, TrendingUp, Settings as SettingsIcon } from 'lucide-react'
import { WorkoutProvider } from './WorkoutContext'
import TodayWorkout from './components/TodayWorkout'
import WorkoutHistory from './components/WorkoutHistory'
import Settings from './components/Settings'
import RestTimer from './components/RestTimer'
import AppHeader from './components/AppHeader'
import ErrorBoundary from './components/ErrorBoundary'

const ProgressCharts = lazy(() => import('./components/ProgressCharts'))

const TABS = [
  { id: 'today', label: 'Today', icon: Dumbbell },
  { id: 'history', label: 'History', icon: CalendarDays },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('today')
  // The part of the Progress tab to open at, when something on Today points to one.
  const [progressAt, setProgressAt] = useState(null)
  const openTab = (id, at = null) => { setProgressAt(at); setActiveTab(id) }
  // runId increments on every start so logging two sets with the same rest
  // period still restarts the countdown — the duration alone doesn't change.
  const [timer, setTimer] = useState({ seconds: 0, runId: 0, active: false })

  const handleStartTimer = useCallback((seconds) => {
    setTimer(prev => ({ seconds, runId: prev.runId + 1, active: true }))
  }, [])

  const handleTimerDone = useCallback(() => {
    setTimer(prev => ({ ...prev, active: false, seconds: 0 }))
  }, [])

  return (
    <WorkoutProvider>
      <div className="flex flex-col min-h-dvh bg-bg">
        <AppHeader />

        {/* Main content */}
        <ErrorBoundary>
        {/* Room at the bottom for what floats over the page: the tab bar, the home bar,
            and the rest timer while it is up. Without the timer's share, the last
            buttons of a workout sat under it with nowhere left to scroll. */}
        <main className="flex-1 overflow-y-auto pb-[calc(5rem+var(--safe-bottom)+var(--rest-timer-h,0px))]">
          {activeTab === 'today' && <TodayWorkout onStartTimer={handleStartTimer} onOpenProgress={() => openTab('progress', 'body')} />}
          {activeTab === 'history' && <WorkoutHistory />}
          {activeTab === 'progress' && (
            <Suspense fallback={<div className="p-5 text-muted font-mono text-sm">Loading...</div>}>
              <ProgressCharts jumpTo={progressAt} />
            </Suspense>
          )}
          {activeTab === 'settings' && <Settings />}
        </main>
        </ErrorBoundary>

        {/* Rest timer floating pill */}
        {timer.active && (
          <RestTimer
            seconds={timer.seconds}
            runId={timer.runId}
            onDone={handleTimerDone}
            onSkip={handleTimerDone}
          />
        )}

        {/* Bottom tab bar */}
        <nav className="fixed bottom-0 left-0 right-0 bg-card border-t border-border pb-[var(--safe-bottom)]">
          <div className="flex items-center justify-around h-16">
            {TABS.map(({ id, label, icon: Icon }) => {
              const isActive = activeTab === id
              return (
                <button
                  key={id}
                  onClick={() => openTab(id)}
                  className={`flex-1 h-full flex flex-col items-center justify-center gap-1 transition-colors ${
                    isActive ? 'text-accent' : 'text-muted'
                  }`}
                  style={isActive ? { filter: 'drop-shadow(0 0 6px rgba(232,255,71,0.5))' } : undefined}
                >
                  <Icon size={22} strokeWidth={isActive ? 2.5 : 1.5} />
                  <span className="text-[10px] font-medium tracking-wide uppercase">
                    {label}
                  </span>
                </button>
              )
            })}
          </div>
        </nav>
      </div>
    </WorkoutProvider>
  )
}
