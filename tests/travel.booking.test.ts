import assert from 'node:assert/strict';
import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { cancellationTimes, checkInInstant } from '../server/travel/booking-policy.ts';
import { acceptedDemoTerms, testService } from './travel-fixture.ts';

const dates = (startDate: string, checkoutDate: string) => ({ startDate, checkoutDate });
const oneNight = dates('2027-01-10', '2027-01-11');
const twoWeeks = dates('2027-01-10', '2027-01-24');
const confirmation = { terms: acceptedDemoTerms, simulatedFunding: 'succeed' };
const publication = (range: ReturnType<typeof dates>) => ({ ...range, hostingConfirmed: true, terms: acceptedDemoTerms });

function request(origin: string, path: string, token?: string, body?: object, key?: string) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  return fetch(origin + '/api/travel' + path, {
    method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
  });
}

async function expectStatus(response: Promise<Response>, status: number, code?: string) {
  const received = await response;
  const result = await received.json();
  assert.equal(received.status, status, result.code);
  if (code) assert.equal(result.code, code);
  return result;
}

test('default enrollment is stable and all identity surfaces have the same assignment', async (t) => {
  const service = await testService();
  t.after(service.stop);
  const get = (path: string, token?: string, body?: object) => request(service.origin, path, token, body);
  const brussels = await expectStatus(get('/demo/session', undefined, {}), 201);
  const paris = await expectStatus(get('/demo/session', undefined, { persona: 'demo-paris' }), 201);
  const brusselsAgain = await expectStatus(get('/demo/session', undefined, {}), 201);
  const identity = await expectStatus(get('/me', brussels.token), 200);
  assert.equal(brussels.persona, 'demo-brussels');
  assert.equal(identity.assignment.house.houseId, 'test-house-0');
  assert.deepEqual(identity, await expectStatus(get('/me', brusselsAgain.token), 200));
  assert.deepEqual(identity.assignment, await expectStatus(get('/my-room', brussels.token), 200));
  assert.equal((await expectStatus(get('/me', paris.token), 200)).assignment.house.houseId, 'test-house-1');
  await expectStatus(get('/demo/session', undefined, { persona: 'demo-ineligible' }), 400, 'invalid_persona');
  await expectStatus(get('/me'), 401, 'unauthenticated');
});

test('booking validates both leases, authorization, subranges, caps and replay', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'travel-booking-'));
  const database = join(folder, 'travel.sqlite');
  let service = await testService(database);
  t.after(async () => { await service.stop(); rmSync(folder, { recursive: true, force: true }); });
  const [host, traveler, otherHost, otherTraveler, ineligible] =
    ['demo-paris', 'demo-brussels', 'demo-madrid', 'demo-london', 'demo-ineligible']
      .map((member) => service.store.issueSession(member).token);
  const send = (path: string, token?: string, body?: object, key?: string) => request(service.origin, path, token, body, key);
  const publish = (token: string, key: string, range = twoWeeks) => expectStatus(
    send('/availability', token, publication(range), key), 201,
  );
  const listing = await publish(host, 'host-publish');
  const elsewhere = await publish(otherHost, 'other-publishes');
  const book = '/availability/' + listing.id + '/bookings';
  await expectStatus(send(book, host, oneNight, 'self-book'), 409, 'own_room');
  await expectStatus(send(book, ineligible, oneNight, 'ineligible-book'), 403, 'ineligible');
  await expectStatus(send(book, traveler, dates('2026-12-23', '2026-12-24'), 'booking-past'), 422, 'too_early');
  await expectStatus(send(book, traveler, dates('2027-01-10', '2027-01-10'), 'booking-zero'), 422, 'date_order');
  await expectStatus(send(book, traveler, dates('2027-01-10', '2027-01-25'), 'over-duration'), 422, 'stay_limit');
  await expectStatus(send(book, traveler, dates('2027-01-09', '2027-01-10'), 'outside-window'), 409, 'outside_availability');
  await expectStatus(send(book, traveler, { ...oneNight, roomId: 'other' }, 'ownership-field'), 400, 'invalid_fields');
  const firstReview = await expectStatus(send(book, traveler, oneNight, 'booking-key'), 201);
  const { booking: first } = await expectStatus(send('/booking-reviews/' + firstReview.id + '/confirm', traveler, confirmation), 200);
  assert.equal(first.nights, 1);
  assert.equal(first.otherParticipant.displayName, 'Broke Booker');
  assert.equal(first.status, 'confirmed');
  assert.equal((await expectStatus(send(book, traveler, oneNight, 'booking-key'), 200)).id, first.id);
  await expectStatus(send(book, traveler, dates('2027-01-12', '2027-01-13'), 'booking-key'), 409, 'request_conflict');
  await expectStatus(send('/availability/' + elsewhere.id + '/bookings', traveler, oneNight, 'traveler-overlap'), 409, 'traveler_booking_conflict');
  await expectStatus(send(book, otherTraveler, oneNight, 'room-overlap'), 409, 'room_booking_conflict');
  const details = await expectStatus(send('/availability/' + listing.id, host), 200);
  assert.equal(details.bookingStatus, 'partially_booked');
  assert.deepEqual(details.bookedDates, [oneNight]);
  assert.deepEqual(details.remainingDates, [dates('2027-01-11', '2027-01-24')]);
  assert.equal(details.withdrawalBlockedReason, 'confirmed_booking');
  assert.equal(details.roomLabel, 'Room 2');
  assert.deepEqual(details.limits, { minNights: 1, maxNights: 14 });
  const guestView = await expectStatus(send('/availability/' + listing.id, otherTraveler), 200);
  assert.equal(guestView.roomLabel, null);
  assert.deepEqual(guestView.bookings, []);
  await expectStatus(send('/availability/' + listing.id, ineligible), 404, 'availability_not_found');
  assert.deepEqual((await expectStatus(send('/availability', ineligible), 200)).offers, []);
  await expectStatus(send('/bookings/' + first.id, otherTraveler), 404, 'booking_not_found');
  await expectStatus(send('/bookings/' + first.id + '/cancel', otherTraveler, {}), 404, 'booking_not_found');
  await expectStatus(send('/availability/' + listing.id + '/withdraw', otherTraveler, {}), 404, 'availability_not_found');
  await expectStatus(send('/availability/' + listing.id + '/withdraw', host, {}), 409, 'withdrawal_blocked');
  const fullReview = await expectStatus(send('/availability/' + elsewhere.id + '/bookings', otherTraveler, twoWeeks, 'two-week-booking'), 201);
  const { booking: full } = await expectStatus(send('/booking-reviews/' + fullReview.id + '/confirm', otherTraveler, confirmation), 200);
  assert.equal(full.nights, 14);
  await expectStatus(send('/availability/' + elsewhere.id, traveler), 404, 'availability_not_found');
  const offers = await expectStatus(send('/availability', traveler), 200);
  assert(!offers.offers.some((offer: { id: string }) => offer.id === elsewhere.id));
  const london = service.store.catalogue.residents.get('demo-london')!;
  const adjacent = dates('2027-01-24', '2027-01-25');
  const leaseListing = await publish(host, 'tail-publish', adjacent);
  service.store.catalogue.residents.set('demo-london', { ...london, checkoutDate: '2027-01-24' });
  await expectStatus(send('/availability/' + leaseListing.id + '/bookings', otherTraveler, adjacent, 'traveler-lease'), 422, 'traveler_lease_coverage');
  await service.stop();
  service = await testService(database);
  const restored = await expectStatus(send('/bookings/' + first.id, host), 200);
  assert.equal(restored.role, 'host');
  assert.equal(restored.checkInAt, first.checkInAt);
  assert.equal((await expectStatus(send('/bookings', traveler), 200))[0].id, first.id);
  assert.equal((await expectStatus(send('/me', traveler), 200)).assignment.house.houseId, 'test-house-0');
});

test('cancellation enforces the exact 48-hour deadline and releases dates', async (t) => {
  let now = new Date('2027-01-08T12:00:00Z');
  const service = await testService(':memory:', () => now);
  t.after(service.stop);
  const host = service.store.issueSession('demo-brussels').token;
  const traveler = service.store.issueSession('demo-paris').token;
  const otherTraveler = service.store.issueSession('demo-london').token;
  const send = (path: string, token?: string, body?: object, key?: string) => request(service.origin, path, token, body, key);
  const listing = await expectStatus(send('/availability', host, publication(twoWeeks), 'cancel-listing'), 201);
  const path = '/availability/' + listing.id;
  const initialReview = await expectStatus(send(path + '/bookings', traveler, oneNight, 'before-deadline'), 201);
  const { booking: initial } = await expectStatus(send('/booking-reviews/' + initialReview.id + '/confirm', traveler, confirmation), 200);
  assert.equal(initial.cancellationDeadline, '2027-01-08T17:00:00.000Z');
  now = new Date('2027-01-08T16:59:59.999Z');
  const cancelled = await expectStatus(send('/bookings/' + initial.id + '/cancel', traveler, {}), 200);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.cancellationBlockedReason, 'cancelled');
  const refund = await expectStatus(send('/bookings/' + initial.id + '/settlement', traveler), 200);
  assert.equal(refund.refund, initialReview.deposit.total);
  assert.equal((await expectStatus(send('/bookings/' + initial.id + '/cancel', host, {}), 200)).status, 'cancelled');
  const replacementReview = await expectStatus(send(path + '/bookings', otherTraveler, oneNight, 'release-booking'), 201);
  const { booking: replacement } = await expectStatus(send('/booking-reviews/' + replacementReview.id + '/confirm', otherTraveler, confirmation), 200);
  now = new Date('2027-01-08T17:00:00.000Z');
  assert.equal((await expectStatus(send('/bookings/' + replacement.id, host), 200)).canCancel, false);
  await expectStatus(send('/bookings/' + replacement.id + '/cancel', host, {}), 409, 'cancellation_blocked');
  now = new Date('2027-01-08T17:00:00.001Z');
  await expectStatus(send('/bookings/' + replacement.id + '/cancel', otherTraveler, {}), 409, 'cancellation_blocked');
  assert.equal((await expectStatus(send(path, host), 200)).bookings.length, 2);
  const unbooked = dates('2027-01-24', '2027-01-25');
  const separate = await expectStatus(send('/availability', host, publication(unbooked), 'withdraw-listing'), 201);
  const withdrawal = '/availability/' + separate.id + '/withdraw';
  assert.equal((await expectStatus(send(withdrawal, host, {}), 200)).status, 'cancelled');
  assert.equal((await expectStatus(send(withdrawal, host, {}), 200)).publicationStatus, 'withdrawn');
  await expectStatus(send('/availability/' + separate.id, traveler), 404, 'availability_not_found');
  await expectStatus(send('/availability', host, publication(unbooked), 'replacement-listing'), 201);
  assert.equal((await expectStatus(send('/my-availability', host), 200)).length, 3);
  now = new Date('2027-01-25T18:00:00Z');
  const newHostSession = service.store.issueSession('demo-brussels').token;
  assert.equal((await expectStatus(send('/bookings/' + replacement.id + '/operations', newHostSession), 200)).state, 'confirmed');
  assert.equal((await expectStatus(send('/bookings/' + replacement.id + '/operations', newHostSession, { action: 'record_no_show' }), 200)).state, 'no_show');
  assert.equal((await expectStatus(send('/credits', newHostSession), 200)).balance, 0);
});

test('destination-local check-in handles DST gaps, folds and year boundaries', () => {
  const spring = checkInInstant('2026-03-29', '15:00', 'Europe/Brussels');
  assert(spring !== null);
  assert.deepEqual(cancellationTimes(spring), {
    checkInAt: '2026-03-29T13:00:00.000Z', cancellationDeadline: '2026-03-27T13:00:00.000Z',
  });
  assert.equal(checkInInstant('2026-03-29', '02:30', 'Europe/Brussels'), null);
  assert.equal(checkInInstant('2026-10-25', '02:30', 'Europe/Brussels'), Date.parse('2026-10-25T00:30:00Z'));
  assert.equal(checkInInstant('2027-01-01', '15:00', 'America/New_York'), Date.parse('2027-01-01T20:00:00Z'));
});

test('independent API processes cannot double-book a room or traveler', { timeout: 20_000 }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'travel-booking-race-'));
  const database = join(folder, 'travel.sqlite');
  const children: ChildProcess[] = [];
  async function worker(persona: string) {
    const child = fork('tests/travel-race-worker.ts', [database, persona], { execArgv: [] });
    children.push(child);
    const [ready] = await once(child, 'message', { signal: AbortSignal.timeout(8_000) });
    return ready as { origin: string; token: string };
  }
  try {
    const host = await worker('demo-paris');
    const first = await worker('demo-brussels');
    const second = await worker('demo-london');
    const listing = await expectStatus(request(host.origin, '/availability', host.token,
      publication(twoWeeks), 'booking-race-host'), 201);
    const path = '/availability/' + listing.id + '/bookings';
    async function prepare(actor: typeof first, destination: string, range: ReturnType<typeof dates>, key: string) {
      return expectStatus(request(actor.origin, destination, actor.token, range, key), 201);
    }
    const reviews = await Promise.all([first, second].map((actor, index) =>
      prepare(actor, path, oneNight, 'booking-race-' + index)));
    const results = await Promise.all([first, second].map((actor, index) =>
      request(actor.origin, '/booking-reviews/' + reviews[index].id + '/confirm', actor.token, confirmation)));
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    assert.equal((await results.find((result) => result.status === 409)?.json()).code, 'room_booking_conflict');
    const loserIndex = results.findIndex((result) => result.status === 409);
    const loser = [first, second][loserIndex];
    const loserReview = await expectStatus(request(loser.origin, '/booking-reviews/' + reviews[loserIndex].id, loser.token), 200);
    assert.equal(loserReview.fundingStatus, 'unfunded');
    assert.deepEqual(await expectStatus(request(loser.origin, '/bookings', loser.token), 200), []);
    assert.equal((await expectStatus(request(host.origin, '/bookings', host.token), 200)).length, 1);
    const secondHost = await worker('demo-madrid');
    const elsewhere = await expectStatus(request(secondHost.origin, '/availability', secondHost.token,
      publication(twoWeeks), 'booking-race-elsewhere'), 201);
    const adjacent = dates('2027-01-11', '2027-01-12');
    const acrossReviews = await Promise.all([
      prepare(first, path, adjacent, 'traveler-race-first'),
      prepare({ origin: second.origin, token: first.token }, '/availability/' + elsewhere.id + '/bookings', adjacent, 'traveler-race-second'),
    ]);
    const acrossDestinations = await Promise.all([first.origin, second.origin].map((origin, index) =>
      request(origin, '/booking-reviews/' + acrossReviews[index].id + '/confirm', first.token, confirmation)));
    assert.deepEqual(acrossDestinations.map((result) => result.status).sort(), [200, 409]);
    const losingRequest = acrossDestinations.find((response) => response.status === 409);
    assert.equal((await losingRequest?.json()).code, 'traveler_booking_conflict');
  } finally {
    await Promise.all(children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }));
    rmSync(folder, { recursive: true, force: true });
  }
});
