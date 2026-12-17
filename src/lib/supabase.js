import { createClient } from '@supabase/supabase-js'
import { createOfflineAuth } from './offlineAuth'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = (supabaseUrl && supabaseAnonKey)
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null

// In the offline test build there is no Supabase client, on purpose. Sign-in gets an
// in-memory stand-in there so it can still be tried by hand. In every other build this
// is null and the stand-in is dropped by the bundler.
const offline = (!supabase && import.meta.env.MODE === 'offline') ? createOfflineAuth() : null

// What signs people in and out: the real client, or the stand-in. Data sync never uses
// this — it uses `supabase`, which stays null offline.
export const authClient = supabase || offline?.main || null

// The account allowed to make PINs for other people. Set at build time; unset means
// nobody is, and the Friends card is not shown to anyone.
export const OWNER_ID = import.meta.env.VITE_OWNER_ID || null

// A second client used only to create someone else's account, made on demand and
// thrown away. Supabase signs a new account in the moment it is created, so doing that
// on the client above would replace the owner's session with the friend's. This one
// keeps its session in memory, never writes it to storage, and has its own storage key
// so the two do not hear each other's sign-in events.
export const INVITE_AUTH_OPTIONS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'erberfit-invite' }

export function createInviteClient() {
  if (offline) return offline.invite()
  if (!supabaseUrl || !supabaseAnonKey) return null
  return createClient(supabaseUrl, supabaseAnonKey, { auth: INVITE_AUTH_OPTIONS })
}
