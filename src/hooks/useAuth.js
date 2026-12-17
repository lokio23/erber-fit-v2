import { useState, useEffect, useCallback } from 'react'
import { authClient } from '../lib/supabase'
import { signInWithPin } from '../utils/accounts'

const noop = () => Promise.resolve()

export default function useAuth() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!authClient)

  useEffect(() => {
    if (!authClient) return

    authClient.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Signing in only signs in. It used to create an account for any PIN it had not seen,
  // which is how a mistyped PIN became a second, empty account. See utils/accounts.js.
  const signIn = useCallback((pin) => signInWithPin(authClient, pin), [])

  const signOut = useCallback(async () => {
    if (!authClient) return
    await authClient.auth.signOut()
  }, [])

  if (!authClient) return { user: null, loading: false, signIn: noop, signOut: noop }

  return { user, loading, signIn, signOut }
}
