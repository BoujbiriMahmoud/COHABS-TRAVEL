import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { createCatalogue } from '../server/travel/catalogue.ts';
import { addDays, hasAvailableNight, isDateOnly, localDate, nightsBetween, validateRange } from '../src/features/travel/model.ts';
import { testService, testSnapshot } from './travel-fixture.ts';

function headers(token: string, key = 'example-key') {
  return { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': key };
}

const dates = (startDate: string, checkoutDate: string) => ({ startDate, checkoutDate, hostingConfirmed: true });

test('calendar arithmetic, DST and the approved 14-night limit', () => {
  assert.equal(isDateOnly('2026-02-30'), false);
  assert.equal(isDateOnly('2026-2-03'), false);
  assert.equal(isDateOnly('2028-02-29'), true);
  assert.equal(addDays('2026-12-24', 1), '2026-12-25');
  assert.equal(nightsBetween('2026-12-24', '2026-12-25'), 1);
  assert.equal(nightsBetween('2026-12-24', '2026-12-28'), 4);
  assert.equal(nightsBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(localDate(new Date('2026-03-29T22:30:00Z'), 'Europe/Brussels'), '2026-03-30');
  assert.equal(localDate(new Date('2026-03-29T22:30:00Z'), 'America/New_York'), '2026-03-29');
  const limits = { earliestCheckIn: '2026-12-24', latestCheckout: '2027-02-01', maxNights: 14, conflicts: [] };
  assert.equal(validateRange(dates('2026-12-24', '2027-01-07'), limits), null);
  assert.equal(validateRange(dates('2026-12-24', '2027-01-08'), limits)?.code, 'stay_limit');
  assert.equal(hasAvailableNight({ ...limits, conflicts: [
    { ...dates('2026-12-24', '2026-12-26'), kind: 'booking' },
    { ...dates('2026-12-26', '2027-02-01'), kind: 'availability' },
  ] }), false);
});

test('auth gates, demo enrolment, server-owned room data and discovery projections', async (t) => {
  const service = await testService();
  t.after(service.stop);
  const api = service.origin + '/api/travel';
  assert.equal((await fetch(api + '/availability')).status, 401);
  assert.equal((await fetch(api + '/my-room', { headers: { Origin: 'https://unapproved.example' } })).status, 403);
  const enrollment = (body: string) => fetch(api + '/demo/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
  });
  assert.equal((await enrollment('{"memberId":"demo-paris"}')).status, 400);
  const a = await (await enrollment('{}')).json();
  const b = await (await enrollment('{}')).json();
  const first = await (await fetch(api + '/my-room', { headers: headers(a.token) })).json();
  const second = await (await fetch(api + '/my-room', { headers: headers(b.token) })).json();
  assert.equal(first.eligible, true);
  assert.equal(first.house.houseId, 'test-house-0');
  assert.equal(first.room.label, 'Room 1');
  assert.notEqual(first.house.houseId, second.house.houseId);
  const listing = await (await fetch(api + '/availability', { headers: headers(b.token) })).json();
  assert(listing.offers.length > 0);
  assert(listing.offers.every((offer: { house: { houseId: string }; room: object }) =>
    offer.house.houseId !== second.house.houseId && !Object.hasOwn(offer.room, 'label')));
  const wrongOwner = await fetch(api + '/availability', {
    method: 'POST', headers: headers(a.token),
    body: JSON.stringify({ ...dates('2026-12-24', '2026-12-25'), roomId: 'test-room-1', memberId: 'demo-paris' }),
  });
  assert.equal(wrongOwner.status, 400);
});

test('publish validation, concurrent retry, adjacent intervals and disk persistence', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cohabs-travel-api-test-'));
  const db = join(folder, 'travel.sqlite');
  let running = await testService(db);
  t.after(async () => {
    await running.stop();
    for (const suffix of ['', '-wal', '-shm']) rmSync(db + suffix, { force: true });
    rmdirSync(folder);
  });
  const a = running.store.issueSession('demo-brussels').token;
  const b = running.store.issueSession('demo-paris').token;
  const ineligible = running.store.issueSession('demo-ineligible').token;
  const endpoint = () => running.origin + '/api/travel/availability';
  const submit = (body: object, key: string, token = a) => fetch(endpoint(), {
    method: 'POST', headers: headers(token, key), body: JSON.stringify(body),
  });
  const denied = await (await fetch(running.origin + '/api/travel/my-room', { headers: headers(ineligible) })).json();
  assert.equal(denied.eligible, false);
  assert.equal((await submit(dates('2026-12-24', '2026-12-25'), 'ineligible-1', ineligible)).status, 403);
  for (const [start, end, code] of [
    ['2026-12-23', '2026-12-24', 'too_early'],
    ['2026-12-24', '2026-12-24', 'date_order'],
    ['2026-12-24', '2026-12-23', 'date_order'],
    ['2027-01-31', '2027-02-02', 'lease_coverage'],
    ['2026-12-24', '2027-01-08', 'stay_limit'],
  ]) {
    const response = await submit(dates(start, end), 'invalid-' + code);
    assert.equal(response.status, 422);
    assert.equal((await response.json()).code, code);
  }
  assert.equal((await submit({ ...dates('2026-12-24', '2026-12-25'), hostingConfirmed: false }, 'no-consent')).status, 422);
  running.store.db.prepare('INSERT INTO confirmed_room_periods VALUES (?, ?, ?, ?)')
    .run('test-reservation', 'test-room-0', '2027-01-10', '2027-01-12');
  const booking = await submit(dates('2027-01-09', '2027-01-11'), 'booking-overlap');
  assert.equal(booking.status, 409);
  assert.equal((await booking.json()).code, 'booking_conflict');

  const attempts = await Promise.all([
    submit(dates('2026-12-24', '2026-12-25'), 'same-request'),
    submit(dates('2026-12-24', '2026-12-25'), 'same-request'),
  ]);
  assert.deepEqual(attempts.map((response) => response.status).sort(), [200, 201]);
  const [created, repeated] = await Promise.all(attempts.map((response) => response.json()));
  assert.equal(created.id, repeated.id);
  assert.equal(created.nights, 1);
  assert.equal((await submit(dates('2026-12-24', '2026-12-26'), 'different-key')).status, 409);
  const adjacent = await submit(dates('2026-12-25', '2026-12-29'), 'adjacent-key');
  assert.equal(adjacent.status, 201);
  assert.equal((await adjacent.json()).nights, 4);
  const fourteen = await submit(dates('2027-01-12', '2027-01-26'), 'fourteen-nights');
  assert.equal(fourteen.status, 201);
  assert.equal((await fourteen.json()).nights, 14);

  await running.stop();
  running = await testService(db);
  const own = await (await fetch(endpoint(), { headers: headers(a) })).json();
  assert.equal(own.mine.filter((stay: { id: string }) => stay.id === created.id).length, 1);
  assert(!own.offers.some((stay: { id: string }) => stay.id === created.id));
  const guest = await (await fetch(endpoint(), { headers: headers(b) })).json();
  const discovered = guest.offers.find((stay: { id: string }) => stay.id === created.id);
  assert(discovered);
  assert.equal(discovered.room.label, undefined);
  assert.equal(discovered.roomId, undefined);
  assert.equal(discovered.leaseId, undefined);
});

test('media is attached to the approved houseId and missing media remains neutral', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cohabs-travel-media-test-'));
  const file = join(folder, 'test-cover.png');
  writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==', 'base64'));
  t.after(() => { rmSync(file); rmdirSync(folder); });
  const snapshot = testSnapshot();
  const catalogue = createCatalogue(snapshot, [{ houseId: 'test-house-0', cover: 'test-cover.png' }], folder);
  assert.equal(catalogue.houses.size, 24);
  assert.equal(catalogue.houses.get('test-house-0')?.media.coverUrl, '/api/travel/media/test-cover.png');
  assert.equal(catalogue.houses.get('test-house-1')?.media.coverUrl, null);
  assert.throws(() => createCatalogue(snapshot, [
    { houseId: 'test-house-0', cover: 'test-cover.png' },
    { houseId: 'test-house-1', cover: 'test-cover.png' },
  ], folder));
  assert.throws(() => createCatalogue(snapshot, [{ houseId: 'unknown', cover: 'test-cover.png' }], folder));
  assert.throws(() => createCatalogue(snapshot, [{ houseId: 'test-house-1', cover: '../test-cover.png' }], folder));
});
