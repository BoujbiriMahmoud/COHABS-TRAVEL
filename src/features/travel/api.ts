import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type {
  AvailabilityDetail, Booking, DateRange, DemoPersona, DemoSession, Marketplace, MyResidence, MyRoom, Problem,
  PublishAvailability, TravelStay,
} from './model';
import type {
  BookingReview, ConfirmReview, DemoSettlement, PromotionalCredits, ReviewConfirmation, StayActionInput, StayOperations,
  TermsAcceptance, TermsDocument,
} from './scenario2-model';
import { readSession, writeSession } from './session-storage';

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
  readonly field?: Problem['field'];

  constructor(problem: Problem) {
    super(problem.message);
    this.code = problem.code;
    this.field = problem.field;
  }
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

async function openSession(persona?: DemoPersona) {
  const result = await request<DemoSession>('/demo/session', post(persona ? { persona } : {}));
  writeSession(result.token);
  return result.token;
}

function getSession() {
  if (!session) {
    const saved = readSession();
    const start = saved ? Promise.resolve(saved) : openSession();
    session = start;
    void start.catch(() => { if (session === start) session = undefined; });
  }
  return session;
}

async function authenticated<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    const token = await getSession();
    return await request<T>(path, { ...options, headers: { ...options?.headers, Authorization: 'Bearer ' + token } });
  } catch (error) {
    if (error instanceof TravelApiError && error.code === 'unauthenticated') {
      throw new TravelApiError({ code: 'unauthenticated', message: 'Your demo session expired. Choose a demo resident in You.' });
    }
    throw error;
  }
}

async function selectDemoPersona(persona: DemoPersona) {
  const previous = session;
  const next = (async () => {
    await previous?.catch(() => undefined);
    return openSession(persona);
  })();
  session = next;
  try {
    await next;
  } catch (error) {
    if (session === next) session = previous;
    throw error;
  }
}

export const travelApi = {
  selectDemoPersona,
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
