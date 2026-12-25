import { createClient } from '@supabase/supabase-js';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { syncHistory, WorkoutSyncConflict } from './historySync';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
// Capture the callback before Supabase processes and clears the URL fragment.
const authQuery = new URLSearchParams(window.location.search);
const authFragment = new URLSearchParams(window.location.hash.slice(1));
const hasAuthError = [authQuery, authFragment].some(params =>
  params.has('error') || params.has('error_code') || params.has('error_description'));

export const supabase = url && key ? createClient(url, key) : null;
const localKey = 'gym-tracker:workouts:v1';
export const accountKey = (id: string) => `${localKey}:${id}`;

export function useWorkoutSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'INITIAL_SESSION') setAuthReady(true);
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  return { session, authReady, signInRedirectFailed: hasAuthError };
}

async function syncWorkouts(userId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const table = supabase.from('workout_histories');
  return syncHistory(localStorage, accountKey(userId), {
    async read() {
      const { data, error } = await table.select('history').eq('user_id', userId)
        .abortSignal(AbortSignal.timeout(15000)).maybeSingle();
      if (error) throw error;
      return data?.history;
    },
    async write(history, expected) {
      const update = expected === null
        ? table.insert({ user_id: userId, history })
        : table.update({ history }).eq('user_id', userId).eq('history', expected);
      const { data, error } = await update.select('history')
        .abortSignal(AbortSignal.timeout(15000)).maybeSingle();
      if (error?.code === '23505') throw new WorkoutSyncConflict();
      if (error) throw error;
      return data?.history;
    },
  });
}

type SyncStatus = 'syncPending' | 'syncingWorkouts' | 'workoutsSynced' | 'syncOffline' | 'syncConflict' | 'syncFailed';

export function useAutomaticWorkoutSync(userId: string | undefined, onSynced: () => void) {
  const [status, setStatus] = useState<SyncStatus>('syncPending');
  const request = useRef<(delay?: number) => void>(() => {});
  const refresh = useEffectEvent(onSynced);

  useEffect(() => {
    if (!userId || !supabase) return;
    const id = userId;
    const key = accountKey(id);
    let running = false;
    let queued = false;
    let conflicted = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    function schedule(delay = 350) {
      if (stopped) return;
      queued = true;
      if (running) return;
      clearTimeout(timer);
      if (!navigator.onLine) {
        setStatus('syncOffline');
        return;
      }
      if (delay && !conflicted) setStatus('syncPending');
      timer = setTimeout(() => void flush(), delay);
    }

    async function flush() {
      queued = false;
      running = true;
      setStatus('syncingWorkouts');
      try {
        const sync = () => stopped ? false : syncWorkouts(id);
        const changedDuringSync = navigator.locks ? await navigator.locks.request(key, sync) : await sync();
        if (stopped) return;
        queued ||= changedDuringSync;
        conflicted = false;
        refresh();
        setStatus(queued ? 'syncPending' : 'workoutsSynced');
      } catch (error) {
        if (stopped) return;
        conflicted = error instanceof WorkoutSyncConflict;
        setStatus(conflicted ? 'syncConflict' : navigator.onLine ? 'syncFailed' : 'syncOffline');
      } finally {
        running = false;
        if (queued && !conflicted) schedule();
      }
    }

    function onVisible() {
      if (document.visibilityState === 'visible' && !conflicted) schedule(0);
    }

    function onStorage(event: StorageEvent) {
      if (event.key === key) schedule();
    }

    const onOnline = () => schedule(0);
    const onOffline = () => setStatus('syncOffline');
    const interval = setInterval(onVisible, 30000);
    request.current = schedule;
    schedule(0);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      request.current = () => {};
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  return { status, queueSync: () => request.current(), syncNow: () => request.current(0) };
}
