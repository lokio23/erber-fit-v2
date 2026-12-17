import { useState } from 'react'
import { useWorkout } from '../WorkoutContext'
import { authClient } from '../lib/supabase'
import { pinOf } from '../utils/accounts'

export default function AuthButton() {
  const { user, loading, signIn } = useWorkout()
  const [showInput, setShowInput] = useState(false)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!authClient) return null
  if (loading) return null

  if (user) {
    return (
      <div className="min-w-8 h-8 px-2 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center">
        <span className="text-xs font-mono text-accent">
          {pinOf(user) || '?'}
        </span>
      </div>
    )
  }

  if (showInput) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!pin.trim()) return
          setSubmitting(true)
          setError('')
          const result = await signIn(pin.trim())
          setSubmitting(false)
          if (result?.error) {
            setError(result.error)
          } else {
            // Put the form away. It used to stay as it was behind the signed-in badge,
            // so signing out brought back a dead "..." button with the PIN still typed
            // in — on a shared phone, the last person's PIN.
            setShowInput(false)
            setPin('')
          }
        }}
        className="relative flex items-center gap-1.5"
      >
        <input
          type="text"
          inputMode="numeric"
          value={pin}
          onChange={(e) => { setPin(e.target.value); setError('') }}
          placeholder="PIN"
          aria-label="PIN"
          aria-invalid={!!error}
          autoFocus
          className="w-24 bg-bg border border-accent/30 rounded-lg px-2 py-1 text-xs font-mono text-accent text-center focus:outline-none focus:border-accent/50"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-2 py-1 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 active:opacity-70 transition-colors"
        >
          {submitting ? '...' : 'Go'}
        </button>
        <button
          type="button"
          onClick={() => { setShowInput(false); setPin(''); setError('') }}
          className="px-1.5 py-1 text-xs font-mono text-muted"
        >
          ✕
        </button>
        {/* The form sets an error and had nowhere to show it: a failed sign-in looked
            like nothing happening. */}
        {error && (
          <p role="alert" className="absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap px-2.5 py-1.5 rounded-lg bg-card border border-red-500/30 text-[11px] font-mono text-red-400 shadow-lg">
            {error}
          </p>
        )}
      </form>
    )
  }

  return (
    <button
      onClick={() => setShowInput(true)}
      className="px-3 py-1.5 rounded-lg bg-accent/10 border border-accent/20 text-xs font-mono text-accent hover:bg-accent/20 active:opacity-70 transition-colors"
    >
      Sign In
    </button>
  )
}
