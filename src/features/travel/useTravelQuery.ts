import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { TravelApiError, useDemoPersona, useTravelDataVersion } from './api';

export type QueryState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: TravelApiError }
  | { status: 'ready'; data: T; refreshing: boolean };

type Settled<T> = { scope: string; key: string } & (
  | { status: 'error'; error: TravelApiError }
  | { status: 'ready'; data: T }
);

function asTravelError(error: unknown) {
  return error instanceof TravelApiError
    ? error
    : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
}

/**
 * Loads resident-scoped Travel data whenever the screen gains focus, the scope changes, or any confirmed
 * mutation or account switch bumps the shared data version. While a same-account refresh runs, the previous
 * result stays visible with `refreshing: true` so screens can block actions on data that is being replaced.
 */
export function useTravelQuery<T>(scope: string, load: () => Promise<T>, pollMs = 0) {
  const version = useTravelDataVersion();
  const persona = useDemoPersona();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Settled<T> | null>(null);
  const loader = useRef(load);
  useEffect(() => { loader.current = load; });
  const identity = scope + '|' + (persona ?? '');
  const key = identity + '|' + version + '|' + revision;

  useFocusEffect(useCallback(() => {
    let active = true;
    let pending = false;
    async function read(showError: boolean) {
      if (pending) return;
      pending = true;
      try {
        const data = await loader.current();
        if (active) setResult({ scope: identity, key, status: 'ready', data });
      } catch (error) {
        if (active && showError) setResult({ scope: identity, key, status: 'error', error: asTravelError(error) });
      } finally {
        pending = false;
      }
    }
    void read(true);
    const timer = pollMs > 0 ? setInterval(() => {
      if (AppState.currentState === 'active') void read(false);
    }, pollMs) : undefined;
    const foreground = pollMs > 0 ? AppState.addEventListener('change', (state) => {
      if (state === 'active') void read(false);
    }) : undefined;
    return () => { active = false; clearInterval(timer); foreground?.remove(); };
  }, [identity, key, pollMs]));

  let state: QueryState<T> = { status: 'loading' };
  if (result?.key === key) {
    state = result.status === 'ready' ? { status: 'ready', data: result.data, refreshing: false } : result;
  } else if (result?.scope === identity && result.status === 'ready') {
    state = { status: 'ready', data: result.data, refreshing: true };
  }
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  return { state, retry };
}
