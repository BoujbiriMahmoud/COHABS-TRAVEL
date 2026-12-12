import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { Marketplace, MyRoom, Problem, PublishAvailability, TravelStay } from './model';

const sessionKey = 'cohabs-travel-demo-session';
let session: Promise<string> | undefined;

function apiOrigin() {
  const expoHost = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost;
  const host = Platform.OS === 'web' ? globalThis.location?.hostname : expoHost?.split(':')[0];
  return 'http://' + (host || '127.0.0.1') + ':8083';
}

export function mediaUrl(path: string) {
  return apiOrigin() + path;
}

export class TravelApiError extends Error {
  readonly code: string;

  constructor(problem: Problem) {
    super(problem.message);
    this.code = problem.code;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(apiOrigin() + '/api/travel' + path, { ...options, signal: controller.signal });
    const body = await response.json();
    if (!response.ok) {
      throw new TravelApiError({ code: body.code ?? 'server_error', message: body.message ?? 'Travel is unavailable. Try again.' });
    }
    return body as T;
  } catch (error) {
    if (error instanceof TravelApiError) throw error;
    throw new TravelApiError({ code: 'connection', message: 'Travel could not connect. Check your connection and try again.' });
  } finally {
    clearTimeout(timeout);
  }
}

function webSession(token?: string) {
  if (Platform.OS !== 'web') return null;
  try {
    if (token) globalThis.sessionStorage.setItem(sessionKey, token);
    return globalThis.sessionStorage.getItem(sessionKey);
  } catch {
    return null;
  }
}

function discardSession() {
  session = undefined;
  if (Platform.OS === 'web') {
    try { globalThis.sessionStorage.removeItem(sessionKey); } catch { /* session storage may be unavailable */ }
  }
}

function getSession() {
  session ??= (async () => {
    const saved = webSession();
    if (saved) return saved;
    const result = await request<{ token: string }>('/demo/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    });
    webSession(result.token);
    return result.token;
  })().catch((error: unknown) => {
    session = undefined;
    throw error;
  });
  return session;
}

async function authenticated<T>(path: string, options?: RequestInit): Promise<T> {
  const credentials = getSession();
  try {
    return await request<T>(path, { ...options, headers: { ...options?.headers, Authorization: 'Bearer ' + await credentials } });
  } catch (error) {
    if (error instanceof TravelApiError && error.code === 'unauthenticated') {
      if (session === credentials) discardSession();
      if (!options?.method) {
        return request<T>(path, { headers: { Authorization: 'Bearer ' + await getSession() } });
      }
      throw new TravelApiError({ code: 'session_expired', message: 'Your session expired. Return to Travel and reopen publishing.' });
    }
    throw error;
  }
}

export const travelApi = {
  marketplace: () => authenticated<Marketplace>('/availability'),
  myRoom: () => authenticated<MyRoom>('/my-room'),
  publish: (input: PublishAvailability, key: string) => authenticated<TravelStay>('/availability', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(input),
  }),
};
