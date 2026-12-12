import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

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
export function useTravelQuery<T>(scope: string, load: () => Promise<T>) {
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
    loader.current().then(
      (data) => { if (active) setResult({ scope: identity, key, status: 'ready', data }); },
      (error: unknown) => { if (active) setResult({ scope: identity, key, status: 'error', error: asTravelError(error) }); },
    );
    return () => { active = false; };
  }, [identity, key]));

  let state: QueryState<T> = { status: 'loading' };
  if (result?.key === key) {
    state = result.status === 'ready' ? { status: 'ready', data: result.data, refreshing: false } : result;
  } else if (result?.scope === identity && result.status === 'ready') {
    state = { status: 'ready', data: result.data, refreshing: true };
  }
  const retry = useCallback(() => setRevision((value) => value + 1), []);
  return { state, retry };
}
