import assert from 'node:assert/strict';
import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { createCatalogue } from '../server/travel/catalogue.ts';
import { addDays, hasAvailableNight, isDateOnly, localDate, nightsBetween, validateRange } from '../src/features/travel/model.ts';
import { acceptedDemoTerms, testService, testSnapshot } from './travel-fixture.ts';
import { TravelStore } from '../server/travel/store.ts';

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
  const limits = {
    today: '2026-12-24', timezone: 'Europe/Brussels', earliestCheckIn: '2026-12-24',
    latestCheckout: '2027-02-01', minNights: 1, maxNights: 14, conflicts: [],
  };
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
  const b = await (await enrollment('{"persona":"demo-paris"}')).json();
  const first = await (await fetch(api + '/my-room', { headers: headers(a.token) })).json();
  const second = await (await fetch(api + '/my-room', { headers: headers(b.token) })).json();
  assert.equal(first.eligible, true);
  assert.equal(first.house.houseId, 'test-house-0');
  assert.equal(first.room.label, 'Room 1');
  assert.deepEqual(
    [first.limits.today, first.limits.timezone, first.limits.minNights, first.limits.maxNights],
    ['2026-12-24', 'Europe/Brussels', 1, 14],
  );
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
    method: 'POST', headers: headers(token, key), body: JSON.stringify({ ...body, terms: acceptedDemoTerms }),
  });
  const denied = await (await fetch(running.origin + '/api/travel/my-room', { headers: headers(ineligible) })).json();
  assert.equal(denied.eligible, false);
  assert.equal((await submit(dates('2026-12-24', '2026-12-25'), 'ineligible-1', ineligible)).status, 403);
  for (const [start, end, code, field] of [
    ['2026-12-23', '2026-12-24', 'too_early', 'startDate'],
    ['2026-12-24', '2026-12-24', 'date_order', 'checkoutDate'],
    ['2026-12-24', '2026-12-23', 'date_order', 'checkoutDate'],
    ['2027-01-31', '2027-02-02', 'lease_coverage', 'checkoutDate'],
    ['2026-12-24', '2027-01-08', 'stay_limit', 'checkoutDate'],
  ]) {
    const response = await submit(dates(start, end), 'invalid-' + code);
    assert.equal(response.status, 422);
    const problem = await response.json();
    assert.equal(problem.code, code);
    assert.equal(problem.field, field);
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
  for (const changed of [dates('2026-12-24', '2026-12-26'), { ...dates('2026-12-24', '2026-12-25'), hostingConfirmed: false }]) {
    const response = await submit(changed, 'same-request');
    assert.equal(response.status, 409);
    assert.equal((await response.json()).field, 'Idempotency-Key');
  }
  assert.equal((await submit(dates('2026-12-24', '2026-12-26'), 'different-key')).status, 409);
  assert.equal((await submit(dates('2026-12-24', '2026-12-25'), 'duplicate-dates')).status, 409);
  const adjacent = await submit(dates('2026-12-25', '2026-12-29'), 'adjacent-key');
  assert.equal(adjacent.status, 201);
  assert.equal((await adjacent.json()).nights, 4);
  assert.equal((await submit(dates('2026-12-26', '2026-12-28'), 'contained-dates')).status, 409);
  const fourteen = await submit(dates('2027-01-12', '2027-01-26'), 'fourteen-nights');
  assert.equal(fourteen.status, 201);
  assert.equal((await fourteen.json()).nights, 14);

  const legacy = running.store.db.prepare('INSERT INTO travel_availability VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  legacy.run('legacy-offer', 'demo-brussels', 'test-lease-0', 'test-house-0', 'test-room-0',
    '2027-01-26', '2027-01-27', 'legacy-key', 'demo-resident');
  assert.throws(() => legacy.run('overlap', 'demo-paris', 'test-lease-1', 'test-house-0', 'test-room-0',
    '2027-01-26', '2027-01-28', 'other-key', 'demo-resident'), /travel_availability_overlap/);
  assert.throws(() => running.store.db.prepare("UPDATE travel_availability SET start_date=? WHERE id='legacy-offer'")
    .run('2027-01-25'), /travel_availability_overlap/);

  await running.stop();
  running = await testService(db);
  const replay = await submit(dates('2027-01-26', '2027-01-27'), 'legacy-key');
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).id, 'legacy-offer');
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

test('lease and house-local eligibility are revalidated for existing sessions', (t) => {
  const snapshot = testSnapshot();
  snapshot.houses[4].timezone = 'America/New_York';
  snapshot.residents[0].checkoutDate = '2026-12-26';
  snapshot.residents[2].startDate = '2027-01-10';
  snapshot.residents[3].checkoutDate = '2026-12-24';
  let now = new Date('2026-12-24T23:30:00Z');
  const store = new TravelStore(':memory:', createCatalogue(snapshot), () => now);
  t.after(() => store.db.close());
  const brussels = store.issueSession('demo-brussels').token;
  for (const member of ['demo-madrid', 'demo-milan', 'demo-ineligible']) assert.equal(store.myRoom(member).eligible, false);
  const ny = store.myRoom('demo-new-york');
  assert(ny.eligible);
  assert.equal(ny.limits.today, '2026-12-24');
  const assignment = store.myRoom('demo-brussels');
  assert(assignment.eligible);
  assert.equal(assignment.limits.today, '2026-12-25');
  assert.equal(assignment.limits.latestCheckout, '2026-12-26');
  assert.equal(store.publish('demo-brussels', dates('2026-12-25', '2026-12-26'), 'last-night', acceptedDemoTerms).stay.nights, 1);
  now = new Date('2026-12-25T23:15:00Z');
  assert.equal(store.resolveSession(brussels), null);
  assert.equal(store.myRoom('demo-brussels').eligible, false);
  assert.throws(() => store.publish('demo-brussels', dates('2026-12-25', '2026-12-26'), 'last-night'), { code: 'ineligible' });
});

test('two API processes sharing a test database serialize overlapping publications', { timeout: 20_000 }, async () => {
  const directory = mkdtempSync(join(tmpdir(), 'cohabs-travel-race-'));
  const database = join(directory, 'travel.sqlite');
  const processes: ChildProcess[] = [];
  async function start() {
    const child = fork('tests/travel-race-worker.ts', [database], { execArgv: [] });
    processes.push(child);
    const [ready] = await once(child, 'message', { signal: AbortSignal.timeout(8_000) });
    return ready as { origin: string; token: string };
  }
  try {
    const workers = [await start(), await start()];
    const submit = (index: number, key: string, startDate: string, checkoutDate: string) => {
      const { origin, token } = workers[index % workers.length];
      return fetch(origin + '/api/travel/availability', {
        method: 'POST', headers: headers(token, key), body: JSON.stringify({ ...dates(startDate, checkoutDate), terms: acceptedDemoTerms }),
      });
    };
    const raced = await Promise.all(Array.from({ length: 20 }, (_, i) =>
      submit(i, 'race-key-' + i, '2027-01-20', '2027-01-22')));
    assert.equal(raced.filter((response) => response.status === 201).length, 1);
    assert.equal(raced.filter((response) => response.status === 409).length, 19);
    const replayed = await Promise.all(workers.map((_, i) => submit(i, 'shared-key', '2027-01-22', '2027-01-23')));
    assert.deepEqual(replayed.map((response) => response.status).sort(), [200, 201]);
    const [{ id: first }, { id: second }] = await Promise.all(replayed.map((response) => response.json()));
    assert.equal(first, second);
  } finally {
    await Promise.all(processes.map(async (child) => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }));
    rmSync(directory, { recursive: true, force: true });
  }
});

test('media is attached to the approved houseId and missing media remains neutral', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cohabs-travel-media-test-'));
  const file = join(folder, 'test-cover.png');
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==', 'base64');
  writeFileSync(file, image);
  t.after(() => { rmSync(file); rmdirSync(folder); });
  const snapshot = testSnapshot();
  const cover = { file: 'test-cover.png', sha256: createHash('sha256').update(image).digest('hex') };
  const catalogue = createCatalogue(snapshot, [{ houseId: 'test-house-0', cover }], folder);
  assert.equal(catalogue.houses.size, 24);
  assert.equal(catalogue.houses.get('test-house-0')?.media.coverUrl, '/api/travel/media/test-cover.png');
  assert.equal(catalogue.houses.get('test-house-1')?.media.coverUrl, null);
  assert.throws(() => createCatalogue(snapshot, [
    { houseId: 'test-house-0', cover },
    { houseId: 'test-house-1', cover },
  ], folder));
  assert.throws(() => createCatalogue(snapshot, [{ houseId: 'unknown', cover }], folder));
  assert.throws(() => createCatalogue(snapshot, [{ houseId: 'test-house-1', cover: { ...cover, file: '../test-cover.png' } }], folder));
  assert.throws(() => createCatalogue(snapshot, [{ houseId: 'test-house-0', gallery: [{ ...cover, sha256: '0'.repeat(64) }] }], folder), /checksum/);
});
