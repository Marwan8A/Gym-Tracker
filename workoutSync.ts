import { createClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
// Capture the callback before Supabase processes and clears the URL fragment.
const authQuery = new URLSearchParams(window.location.search);
const authFragment = new URLSearchParams(window.location.hash.slice(1));
const authError = authFragment.get('error_code') ?? authQuery.get('error_code');
const hasAuthError = Boolean(authError || authFragment.has('error_description') || authQuery.has('error_description'));
const confirmationRedirect = authFragment.get('type') === 'signup' ||
  authQuery.get('type') === 'signup' || hasAuthError;

export const supabase = url && key ? createClient(url, key) : null;
const localKey = 'gym-tracker:workouts:v1';
export const accountKey = (id: string) => `${localKey}:${id}`;

export function useWorkoutSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [initialSession, setInitialSession] = useState<Session | null>();
  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'INITIAL_SESSION') setInitialSession(next);
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  return { session, authReady: !supabase || initialSession !== undefined, confirmation: confirmationMessage(initialSession, session) };
}

function confirmationMessage(initialSession: Session | null | undefined, session: Session | null):
  'confirmationWaiting' | 'confirmationSuccess' | 'confirmationExpired' | 'confirmationFailed' | null {
  if (!supabase || !confirmationRedirect) return null;
  if (authError === 'otp_expired') return 'confirmationExpired';
  if (hasAuthError) return 'confirmationFailed';
  if (initialSession === undefined) return 'confirmationWaiting';
  return initialSession?.user.email_confirmed_at && session
    ? 'confirmationSuccess'
    : 'confirmationFailed';
}

export async function syncWorkouts(userId: string) {
  if (!supabase) return;
  const key = accountKey(userId);
  const baseKey = `${key}:synced`;
  const base = localStorage.getItem(baseKey);
  const current = localStorage.getItem(key);
  const table = supabase.from('workout_histories');
  const { data, error } = await table.select('history').eq('user_id', userId).maybeSingle();
  if (error) throw error;

  let synced;
  if (current !== null && current !== base) {
    const update = data
      ? table.update({ history: JSON.parse(current) }).eq('user_id', userId)
          .eq('history', base ?? 'null')
      : table.insert({ user_id: userId, history: JSON.parse(current) });
    if (!data && base !== null) throw new Error('Cloud history changed. This browser kept its edits.');
    const result = await update.select('history').maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('Cloud history changed. This browser kept its edits.');
    synced = result.data.history;
  } else {
    synced = data?.history;
  }

  // An edit made while the request was in flight still needs to be uploaded.
  if (synced !== undefined) {
    const saved = JSON.stringify(synced);
    if (localStorage.getItem(key) === current) localStorage.setItem(key, saved);
    localStorage.setItem(baseKey, saved);
  } else if (current === base && localStorage.getItem(key) === current) {
    localStorage.removeItem(key);
    localStorage.removeItem(baseKey);
  }
}
