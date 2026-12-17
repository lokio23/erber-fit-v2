// A stand-in for Supabase auth, used ONLY by `npm run dev:offline`.
//
// The offline build exists so the app can be driven by hand without any chance of
// touching the real project (see .env.offline for why). That left sign-in and account
// creation as the one part of the app that could not be tried anywhere but production.
// This fills the gap: accounts live in memory, vanish on reload, and nothing leaves the
// page. It answers with the same error codes Supabase does, so the code under test is
// the real code path, not a simplified one.
//
// It is not reachable from a production build: lib/supabase.js only calls this when
// the build mode is 'offline', and the bundler drops it otherwise.

export const OFFLINE_OWNER_PIN = '1111'

const idFor = (email) => `offline-${email.split('@')[0]}`

export function createOfflineAuth() {
  // email -> password. One account to start with: the owner.
  const accounts = new Map([[`${OFFLINE_OWNER_PIN}@erberfit.app`, `erberfit_${OFFLINE_OWNER_PIN}_secure`]])

  const makeClient = ({ notify }) => {
    let session = null
    const listeners = new Set()
    const set = (next) => {
      session = next
      if (notify) for (const fn of listeners) fn(next ? 'SIGNED_IN' : 'SIGNED_OUT', next)
    }
    const sessionFor = (email) => ({ user: { id: idFor(email), email } })

    return {
      auth: {
        async getSession() { return { data: { session }, error: null } },
        onAuthStateChange(fn) {
          listeners.add(fn)
          return { data: { subscription: { unsubscribe: () => listeners.delete(fn) } } }
        },
        async signInWithPassword({ email, password }) {
          if (accounts.get(email) !== password) {
            return { data: { user: null, session: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }
          }
          set(sessionFor(email))
          return { data: session, error: null }
        },
        async signUp({ email, password }) {
          if (accounts.has(email)) {
            return { data: { user: null, session: null }, error: { code: 'user_already_exists', message: 'User already registered' } }
          }
          accounts.set(email, password)
          set(sessionFor(email))
          return { data: { user: session.user, session }, error: null }
        },
        async signOut() { set(null); return { error: null } },
      },
    }
  }

  return {
    // The app's own client: signing in and out is announced to the app.
    main: makeClient({ notify: true }),
    // What createInviteClient() returns: its sessions are its own business.
    invite: () => makeClient({ notify: false }),
  }
}
