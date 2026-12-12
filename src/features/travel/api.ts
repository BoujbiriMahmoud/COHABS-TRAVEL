import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import type {
  AvailabilityDetail, Booking, DateRange, DemoPersona, DemoProfile, DemoSession, Marketplace, MyResidence, MyRoom, Problem,
  PublishAvailability, TravelStay,
} from './model';
import type {
  BookingReview, ConfirmReview, DemoSettlement, PromotionalCredits, ReviewConfirmation, StayActionInput, StayOperations,
  TermsAcceptance, TermsDocument,
} from './scenario2-model';
import { readPersona, readSession, writePersona, writeSession } from './session-storage';

let session: Promise<string> | undefined;

// Resident-scoped data version: bumped after every confirmed mutation or deliberate account switch so
// that every mounted surface (Feed, House, You, Travel, details) reloads instead of showing stale data.
let dataVersion = 0;
let sessionEnded = false;
let persona = readPersona();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function refreshTravelData() {
  dataVersion++;
  emit();
}

export const useTravelDataVersion = () => useSyncExternalStore(subscribe, () => dataVersion, () => dataVersion);
export const useSessionEnded = () => useSyncExternalStore(subscribe, () => sessionEnded, () => sessionEnded);
export const useDemoPersona = () => useSyncExternalStore(subscribe, () => persona, () => persona);

function apiOrigin() {
  const expoHost = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost;
  const host = Platform.OS === 'web' ? globalThis.location?.hostname : expoHost?.split(':')[0];
  return 'http://' + (host || '127.0.0.1') + ':' + (process.env.EXPO_PUBLIC_TRAVEL_API_PORT || '8083');
}

export function mediaUrl(path: string) {
  return apiOrigin() + path;
}

export class TravelApiError extends Error {
  readonly code: string;
  readonly field?: Problem['field'];

  constructor(problem: Problem) {
    super(problem.message);
    this.code = problem.code;
    this.field = problem.field;
  }
}

/** The connected Travel service predates this route. Never treat this as an empty or successful result. */
export function isUnsupported(error: unknown) {
  return error instanceof TravelApiError && error.code === 'not_found';
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(apiOrigin() + '/api/travel' + path, { ...options, signal: controller.signal });
    const body = await response.json();
    if (!response.ok) {
      throw new TravelApiError({
        code: body.code ?? 'server_error', message: body.message ?? 'Travel is unavailable. Try again.', field: body.field,
      });
    }
    return body as T;
  } catch (error) {
    if (error instanceof TravelApiError) throw error;
    throw new TravelApiError({ code: 'connection', message: 'Travel could not connect. Check your connection and try again.' });
  } finally {
    clearTimeout(timeout);
  }
}

function post(body: object, key?: string): RequestInit {
  return {
    method: 'POST',
    headers: key ? { 'Content-Type': 'application/json', 'Idempotency-Key': key } : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function openSession(choice?: DemoPersona) {
  return request<DemoSession>('/demo/session', post(choice ? { persona: choice } : {}));
}

function saveSession(result: DemoSession, choice?: DemoPersona) {
  writeSession(result.token);
  persona = result.persona ?? choice ?? null;
  writePersona(persona);
  sessionEnded = false;
  return result.token;
}

function getSession() {
  if (!session) {
    const saved = readSession();
    // Only a resident without any saved session is enrolled automatically, with the server default.
    const start = saved ? Promise.resolve(saved) : openSession().then((result) => {
      const token = saveSession(result);
      emit();
      return token;
    });
    session = start;
    void start.catch(() => { if (session === start) session = undefined; });
  }
  return session;
}

async function authenticated<T>(path: string, options?: RequestInit): Promise<T> {
  const started = getSession();
  try {
    const token = await started;
    const data = await request<T>(path, { ...options, headers: { ...options?.headers, Authorization: 'Bearer ' + token } });
    if (session !== started) throw new TravelApiError({ code: 'session_changed', message: 'Your demo resident changed. Try again.' });
    return data;
  } catch (error) {
    if (session === started && error instanceof TravelApiError && error.code === 'unauthenticated') {
      // Keep the saved token and never enrol again: the resident must choose a demo account explicitly.
      if (!sessionEnded) {
        sessionEnded = true;
        emit();
      }
      throw new TravelApiError({ code: 'unauthenticated', message: 'Your demo session expired. Choose a demo resident to continue.' });
    }
    throw error;
  }
}

/**
 * Replace the session with a deliberately chosen demo account. The current session stays in use unless the
 * server confirms the new one; then every resident-scoped surface reloads.
 */
async function selectDemoPersona(choice: DemoPersona) {
  await getSession().catch(() => undefined);
  try {
    session = Promise.resolve(saveSession(await openSession(choice), choice));
  } catch (error) {
    if (error instanceof TravelApiError && (error.code === 'invalid_fields' || error.code === 'invalid_persona')) {
      throw new TravelApiError({
        code: 'persona_unavailable',
        message: 'This Travel service can’t switch to that demo account. You’re still using your current account.',
      });
    }
    throw error;
  }
  refreshTravelData();
}

export const travelApi = {
  selectDemoPersona,
  demoProfiles: () => request<DemoProfile[]>('/demo/profiles'),
  myResidence: () => authenticated<MyResidence>('/me'),
  marketplace: () => authenticated<Marketplace>('/availability'),
  myRoom: () => authenticated<MyRoom>('/my-room'),
  terms: () => authenticated<TermsDocument>('/terms'),
  publish: (input: PublishAvailability & { terms?: TermsAcceptance }, key: string) =>
    authenticated<TravelStay>('/availability', post(input, key)),
  myAvailability: () => authenticated<AvailabilityDetail[]>('/my-availability'),
  availability: (id: string) => authenticated<AvailabilityDetail>('/availability/' + encodeURIComponent(id)),
  acceptHostingTerms: (id: string, terms: TermsAcceptance) =>
    authenticated<AvailabilityDetail>('/availability/' + encodeURIComponent(id) + '/hosting-terms', post(terms)),
  book: (id: string, input: DateRange & { insurance?: boolean }, key: string) =>
    authenticated<BookingReview>('/availability/' + encodeURIComponent(id) + '/bookings', post(input, key)),
  review: (id: string) => authenticated<BookingReview>('/booking-reviews/' + encodeURIComponent(id)),
  confirmReview: (id: string, input: ConfirmReview) =>
    authenticated<ReviewConfirmation>('/booking-reviews/' + encodeURIComponent(id) + '/confirm', post(input)),
  withdraw: (id: string) => authenticated<AvailabilityDetail>('/availability/' + encodeURIComponent(id) + '/withdraw', post({})),
  bookings: () => authenticated<Booking[]>('/bookings'),
  booking: (id: string) => authenticated<Booking>('/bookings/' + encodeURIComponent(id)),
  cancelBooking: (id: string) => authenticated<Booking>('/bookings/' + encodeURIComponent(id) + '/cancel', post({})),
  settlement: (id: string) => authenticated<DemoSettlement | null>('/bookings/' + encodeURIComponent(id) + '/settlement'),
  operations: (id: string) => authenticated<StayOperations>('/bookings/' + encodeURIComponent(id) + '/operations'),
  advanceStay: (id: string, input: StayActionInput) =>
    authenticated<StayOperations>('/bookings/' + encodeURIComponent(id) + '/operations', post(input)),
  credits: () => authenticated<PromotionalCredits>('/credits'),
};

/** Loads an authenticated synthetic image (for example a condition sample) as a data URL for <Image>. */
export async function authorizedImage(path: string) {
  const token = await getSession();
  const response = await fetch(apiOrigin() + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!response.ok) throw new TravelApiError({ code: 'image_unavailable', message: 'The sample photo is unavailable.' });
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new TravelApiError({ code: 'image_unavailable', message: 'The sample photo is unavailable.' }));
    reader.readAsDataURL(blob);
  });
}

export function requestKey() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}
