import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { acceptedDemoTerms, testService } from './travel-fixture.ts';

const dates = { startDate: '2027-01-10', checkoutDate: '2027-01-11' };
const publication = { ...dates, hostingConfirmed: true, terms: acceptedDemoTerms };
const confirmation = { terms: acceptedDemoTerms, simulatedFunding: 'succeed' };

function connect(origin: string, token: string) {
  return async (path: string, status: number, body?: object, key?: string, code?: string) => {
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token };
    if (body) headers['Content-Type'] = 'application/json';
    if (key) headers['Idempotency-Key'] = key;
    const response = await fetch(origin + '/api/travel' + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) });
    const output = await response.json();
    assert.equal(response.status, status, output?.code);
    if (code) assert.equal(output.code, code);
    return output;
  };
}

test('terms are exact and booking is gated by roles, both acceptances and mock funding', async (t) => {
  const service = await testService();
  t.after(service.stop);
  const token = (member: string) => service.store.issueSession(member).token;
  const host = connect(service.origin, token('demo-paris'));
  const traveler = connect(service.origin, token('demo-brussels'));
  const stranger = connect(service.origin, token('demo-london'));
  const restricted = connect(service.origin, token('demo-new-york'));
  const terms = await host('/terms', 200);
  const original = readFileSync('server/travel/terms/' + terms.version + '.txt', 'utf8');
  assert.equal(terms.text, original);
  assert.equal(terms.checksum, createHash('sha256').update(original).digest('hex'));
  assert.equal(terms.status, 'hackathon-draft');
  assert.equal(terms.effectiveDate, null);
  assert.equal(terms.demoOnly, true);
  const { terms: _accepted, ...withoutTerms } = publication;
  await host('/availability', 422, withoutTerms, 'missing-terms', 'terms_required');
  await host('/availability', 422, { ...publication, terms: { ...acceptedDemoTerms, accepted: false } }, 'false-terms', 'terms_required');
  await host('/availability', 409, { ...publication, terms: { ...acceptedDemoTerms, version: 'superseded' } }, 'superseded-publish', 'terms_superseded');
  await restricted('/availability', 403, publication, 'restricted-publication', 'synthetic_damage_balance');

  const old = (await host('/my-availability', 200))[0];
  assert(old.actions.includes('accept_hosting_terms'));
  const startOld = '/availability/' + old.stay.id;
  const oldDates = { startDate: old.stay.startDate, checkoutDate: old.stay.checkoutDate };
  await traveler(startOld + '/bookings', 409, oldDates, 'needs-host-consent', 'host_terms_required');
  await stranger(startOld + '/hosting-terms', 404, acceptedDemoTerms, undefined, 'availability_not_found');
  const optedIn = await host(startOld + '/hosting-terms', 200, acceptedDemoTerms);
  assert(!optedIn.actions.includes('accept_hosting_terms'));

  const listing = await host('/availability', 201, publication, 'publish-scenario2');
  const path = '/availability/' + listing.id + '/bookings';
  await restricted(path, 403, dates, 'restricted-review', 'synthetic_damage_balance');
  const review = await traveler(path, 201, { ...dates, insurance: true }, 'create-review');
  assert.equal(review.status, 'pending_confirmation');
  assert.equal(review.deposit.simulated, true);
  assert.equal(review.deposit.total, 15500);
  assert.equal(review.deposit.insuranceFee, 500);
  assert.equal(review.checkInAt, '2027-01-10T17:00:00.000Z');
  assert.equal(review.checkoutAt, '2027-01-11T09:00:00.000Z');
  assert(!JSON.stringify(review).includes('Room 2'));
  assert(!JSON.stringify(review).includes('Demo resident'));
  await traveler(path, 409, { ...dates, insurance: false }, 'create-review', 'request_conflict');
  const reviewPath = '/booking-reviews/' + review.id;
  await stranger(reviewPath, 404, undefined, undefined, 'review_not_found');
  await stranger(reviewPath + '/confirm', 404, confirmation, undefined, 'review_not_found');
  await traveler(reviewPath + '/confirm', 422, { simulatedFunding: 'succeed' }, undefined, 'terms_required');
  await traveler(reviewPath + '/confirm', 422, { ...confirmation, terms: { ...acceptedDemoTerms, accepted: false } }, undefined, 'terms_required');
  await traveler(reviewPath + '/confirm', 400, { ...confirmation, acceptanceId: 'other-booking' }, undefined, 'invalid_fields');
  await traveler(reviewPath + '/confirm', 409, { ...confirmation, terms: { ...acceptedDemoTerms, checksum: '0'.repeat(64) } }, undefined, 'terms_superseded');
  await traveler(reviewPath + '/confirm', 422, { terms: acceptedDemoTerms }, undefined, 'funding_required');
  const decline = await traveler(reviewPath + '/confirm', 200, { ...confirmation, simulatedFunding: 'decline' });
  assert.equal(decline.booking, null);
  assert.equal(decline.review.fundingStatus, 'declined');
  assert.deepEqual(await traveler('/bookings', 200), []);
  const ok = await traveler(reviewPath + '/confirm', 200, confirmation);
  assert.equal(ok.booking.id, review.id);
  assert.equal(ok.review.fundingStatus, 'funded');
  assert.equal((await traveler(reviewPath + '/confirm', 200, confirmation)).booking.id, review.id);
  const acceptances = service.store.db.prepare(
    'SELECT role, version, checksum, accepted_at, original_acceptance_id FROM travel_terms_acceptances WHERE review_id=? ORDER BY role',
  ).all(review.id);
  assert.deepEqual(acceptances.map((value) => value.role), ['host', 'traveler']);
  assert(acceptances.every((value) => value.checksum === terms.checksum && value.accepted_at));
  assert(acceptances[0].original_acceptance_id);
});

test('independent reviews can coexist and expire at their deadlines', async (t) => {
  let now = new Date('2027-01-07T12:00:00Z');
  const service = await testService(':memory:', () => now);
  t.after(service.stop);
  const as = (member: string) => connect(service.origin, service.store.issueSession(member).token);
  const listing = await as('demo-brussels')('/availability', 201, publication, 'publish-expiry');
  const path = '/availability/' + listing.id + '/bookings';
  const first = await as('demo-paris')(path, 201, dates, 'original-review');
  now = new Date('2027-01-07T12:09:59.999Z');
  const next = await as('demo-london')(path, 201, dates, 'second-review');
  now = new Date(first.expiresAt);
  await as('demo-paris')('/booking-reviews/' + first.id + '/confirm', 409, confirmation, undefined, 'review_expired');
  assert.notEqual(next.id, first.id);
  assert.deepEqual(await as('demo-brussels')('/bookings', 200), []);
  await as('demo-london')('/booking-reviews/' + next.id + '/confirm', 200, confirmation);
});

test('Paul, Broke and Alex share a marketplace and keep independent incoming and outgoing stays', async (t) => {
  const service = await testService();
  t.after(service.stop);
  const profiles = [
    ['demo-brussels', 'Paul Publisher', 'test-house-0', 'Room 1'],
    ['demo-paris', 'Broke Booker', 'test-house-1', 'Room 2'],
    ['demo-milan-neighbour', 'Alex Allrounder', 'test-house-9', 'Room 10'],
  ] as const;
  const enrolled = await Promise.all(profiles.map(async ([persona, name, houseId, room]) => {
    const open = connect(service.origin, '');
    const session = await open('/demo/session', 201, { persona });
    const api = connect(service.origin, session.token);
    const me = await api('/me', 200);
    assert.equal(me.displayName, name);
    assert.equal(me.assignment.house.houseId, houseId);
    assert.equal(me.assignment.room.label, room);
    return { api, token: session.token };
  }));
  assert.equal(new Set(enrolled.map(({ token }) => token)).size, 3);
  const [paul, broke, alex] = enrolled.map(({ api }) => api);
  const paulStay = await paul('/availability', 201, publication, 'paul-publication');
  const alexStay = await alex('/availability', 201, publication, 'alex-publication');
  for (const [viewer, listing] of [[broke, paulStay], [alex, paulStay], [broke, alexStay], [paul, alexStay]] as const) {
    const marketplace = await viewer('/availability', 200);
    assert(marketplace.offers.some((offer: { id: string }) => offer.id === listing.id));
  }
  assert(!(await paul('/availability', 200)).offers.some((offer: { id: string }) => offer.id === paulStay.id));
  await broke('/availability/' + paulStay.id + '/withdraw', 404, {}, undefined, 'availability_not_found');
  await broke('/availability', 400, { ...publication, memberId: 'demo-brussels' }, 'forged-owner', 'invalid_fields');
  await paul('/availability/' + paulStay.id + '/bookings', 409, dates, 'self-book', 'own_room');

  const incoming = await broke('/availability/' + alexStay.id + '/bookings', 201, dates, 'broke-review');
  const outgoing = await alex('/availability/' + paulStay.id + '/bookings', 201, dates, 'alex-review');
  const paths = [incoming, outgoing].map(({ id }) => '/booking-reviews/' + id + '/confirm');
  const [alexIncoming, alexOutgoing] = await Promise.all([
    broke(paths[0], 200, confirmation), alex(paths[1], 200, confirmation),
  ]);
  assert.equal((await broke(paths[0], 200, confirmation)).booking.id, alexIncoming.booking.id);
  const both = await alex('/bookings', 200);
  assert.deepEqual(both.map((booking: { role: string }) => booking.role).sort(), ['host', 'traveler']);
  const privatePath = '/bookings/' + alexIncoming.booking.id;
  await paul(privatePath, 404, undefined, undefined, 'booking_not_found');
  await paul(privatePath + '/cancel', 404, {}, undefined, 'booking_not_found');
  const outgoingPath = '/bookings/' + alexOutgoing.booking.id;
  await broke(outgoingPath, 404, undefined, undefined, 'booking_not_found');
  assert.equal((await paul('/availability/' + paulStay.id, 200)).bookingStatus, 'fully_booked');
  assert(!(await broke('/availability', 200)).offers.some((offer: { id: string }) => offer.id === paulStay.id));
  assert.equal((await alex(outgoingPath + '/cancel', 200, {})).status, 'cancelled');
  assert.equal((await paul('/availability/' + paulStay.id, 200)).bookingStatus, 'unbooked');
  assert((await broke('/availability', 200)).offers.some((offer: { id: string }) => offer.id === paulStay.id));
  assert.equal((await alex(outgoingPath + '/settlement', 200)).status, 'refunded');
  assert.equal(service.store.db.prepare('SELECT COUNT(*) AS count FROM travel_bookings').get()?.count, 2);
});

test('stay evidence, simulated access, inspection settlement and credits follow the approved timing', async (t) => {
  let now = new Date('2027-01-07T12:00:00Z');
  const service = await testService(':memory:', () => now);
  t.after(service.stop);
  const token = (member: string) => service.store.issueSession(member).token;
  const host = () => connect(service.origin, token('demo-brussels'));
  const traveler = () => connect(service.origin, token('demo-paris'));
  const listing = await host()('/availability', 201, publication, 'publish-operations');
  const review = await traveler()('/availability/' + listing.id + '/bookings', 201, dates, 'operations-review');
  const { booking } = await traveler()('/booking-reviews/' + review.id + '/confirm', 200, confirmation);
  const path = '/bookings/' + booking.id;
  assert.equal((await traveler()(path + '/operations', 200)).simulatedAccessActive, false);
  await host()(path + '/operations', 409, { action: 'host_photo' }, undefined, 'stay_action_blocked');
  now = new Date('2027-01-09T17:00:00Z');
  await traveler()(path + '/operations', 403, { action: 'host_photo' }, undefined, 'stay_action_forbidden');
  const pre = await host()(path + '/operations', 200, { action: 'host_photo' });
  assert.equal(pre.evidence[0].synthetic, true);
  const outsiderPhoto = await fetch(service.origin + pre.evidence[0].sampleUrl, {
    headers: { Authorization: 'Bearer ' + token('demo-london') },
  });
  assert.equal(outsiderPhoto.status, 404);
  const authorizedPhoto = await fetch(service.origin + pre.evidence[0].sampleUrl, {
    headers: { Authorization: 'Bearer ' + token('demo-paris') },
  });
  assert.equal(authorizedPhoto.headers.get('content-type'), 'image/jpeg');
  assert((await authorizedPhoto.arrayBuffer()).byteLength > 1000);
  now = new Date(review.checkInAt);
  const entered = await traveler()(path + '/operations', 200, { action: 'check_in' });
  assert.equal(entered.simulatedAccessActive, true);
  assert.equal(entered.state, 'in_stay');
  now = new Date('2027-01-11T05:00:00.000Z');
  await traveler()(path + '/operations', 200, { action: 'report_arrival_damage' });
  now = new Date('2027-01-11T09:05:00.000Z');
  assert.equal((await traveler()(path + '/operations', 200)).simulatedAccessActive, false);
  const checkout = await traveler()(path + '/operations', 200, { action: 'check_out' });
  assert.equal(checkout.housekeeping, 'inspection_pending');
  assert.equal((await host()('/credits', 200)).balance, 0);
  await host()(path + '/operations', 409, { action: 'simulate_inspection' }, undefined, 'stay_action_blocked');
  await traveler()(path + '/operations', 422, { action: 'checkout_photo', capturedAt: '2027-01-11T09:01:00.000Z' }, undefined, 'capture_time_invalid');
  await traveler()(path + '/operations', 200, { action: 'checkout_photo', capturedAt: '2027-01-11T08:55:00.000Z' });
  assert.equal((await host()(path + '/operations', 200, { action: 'simulate_inspection' })).state, 'completed');
  assert.equal((await host()(path + '/operations', 200, { action: 'simulate_inspection' })).state, 'completed');
  const settled = await traveler()(path + '/settlement', 200);
  assert.deepEqual(settled, { simulated: true, status: 'settled', currency: 'EUR', refund: 5000, deduction: 5000 });
  assert.equal((await host()(path, 200)).status, 'completed');
  const credits = await host()('/credits', 200);
  assert.equal(credits.unit, 'promotional');
  assert.equal(credits.balance, 1);
  assert.equal(credits.awards.length, 1);
  assert.equal((await traveler()('/credits', 200)).balance, 0);
  now = new Date('2027-02-01T10:00:00Z');
  assert.equal((await host()('/credits', 200)).balance, 0);
});
