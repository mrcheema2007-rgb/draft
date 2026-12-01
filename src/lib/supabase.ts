import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !anonKey) {
  console.warn('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
}

export const supabase = createClient(url || 'https://invalid.supabase.co', anonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

// Usernames are mapped to a non-routable internal email for Supabase Auth.
// This keeps the existing username-based login UX without exposing passwords.
export function usernameToAuthEmail(username: string): string {
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(normalized)) throw new Error('Username must be 3–40 characters (letters, numbers, dot, underscore or dash).');
  return `${normalized}@users.alhaseeb-store.invalid`;
}
