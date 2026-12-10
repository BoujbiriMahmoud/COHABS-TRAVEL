import assert from 'node:assert/strict';
import test from 'node:test';
import { buildServer } from '../src/server.mjs';

async function setup(t, options) {
  const server = buildServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function send(path, { method = 'GET', body, cookie, headers = {} } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...headers,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    return { status: response.status, data, headers: response.headers };
  }
  async function persona(memberId) {
    const response = await send('/api/session', { method: 'POST', body: { memberId } });
    assert.equal(response.status, 200);
    assert.equal(response.data.actor.id, memberId);
    const cookie = response.headers.get('set-cookie').split(';')[0];
    const get = (path = '/api/state') => send(path, { cookie });
    const post = (path, body) => send(path, { method: 'POST', body, cookie });
    return { get, post, cookie };
  }
  return { send, persona };
}

test('health and session scope; header cannot impersonate a persona', async (t) => {
  const { send, persona } = await setup(t);
  const health = await send('/healthz');
  assert.equal(health.status, 200);
  assert.equal(health.data.mode, 'synthetic-demo');
  const publicState = await send('/api/state', { headers: { 'X-Actor': 'brussels' } });
  assert.equal(publicState.data.actor, null);
  assert.equal(publicState.data.listings[0].id, 'listing-brussels');
  assert.deepEqual(publicState.data.swaps, []);
  assert.equal((await send('/api/swaps', { method: 'POST', body: { listingId: 'listing-brussels' } })).status, 401);
  assert.equal((await send('/api/session', { method: 'POST', body: { memberId: 'unknown' } })).status, 400);
  const first = await persona('brussels');
  const second = await persona('new-york');
  assert.equal((await first.get()).data.actor.id, 'brussels');
  assert.equal((await second.get()).data.actor.id, 'new-york');
  assert.notEqual(first.cookie, second.cookie);
});

test('direct journey: request, both accept, check in; outsiders never see it', async (t) => {
  const { send, persona } = await setup(t);
  const [host, guest, outsider] = await Promise.all(['brussels', 'new-york', 'outsider'].map(persona));
  assert.equal((await host.post('/api/swaps', { listingId: 'listing-brussels' })).status, 403);
  const proposed = await guest.post('/api/swaps', { listingId: 'listing-brussels' });
  assert.equal(proposed.status, 201);
  const swap = proposed.data.swaps[0];
  const duplicate = await guest.post('/api/swaps', { listingId: 'listing-brussels' });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.swaps[0].id, swap.id);
  assert.equal(proposed.data.swaps[0].checkIn, undefined);
  const endpoint = '/api/swaps/' + swap.id;
  assert.equal((await outsider.post(endpoint + '/accept')).status, 404);
  assert.equal((await guest.post(endpoint + '/check-in')).status, 409);
  assert.equal((await guest.post(endpoint + '/accept', { acknowledgeRules: false })).status, 400);
  const first = await guest.post(endpoint + '/accept', { acknowledgeRules: true });
  assert.deepEqual(first.data.swaps[0].acceptedBy, ['new-york']);
  assert.deepEqual((await guest.post(endpoint + '/accept', { acknowledgeRules: true })).data.swaps[0].acceptedBy, ['new-york']);
  assert.equal((await host.get()).data.swaps[0].checkIn, undefined);
  const confirmed = await host.post(endpoint + '/accept', { acknowledgeRules: true });
  assert.equal(confirmed.data.swaps[0].status, 'confirmed');
  assert.equal(confirmed.data.listings[0].status, 'booked');
  assert.ok(confirmed.data.swaps[0].checkIn.instructions);
  assert.deepEqual((await outsider.get()).data.swaps, []);
  assert.deepEqual((await send('/api/state')).data.swaps, []);
  assert.equal((await outsider.post(endpoint + '/check-in')).status, 404);
  assert.deepEqual((await guest.post(endpoint + '/check-in')).data.swaps[0].checkedInBy, ['new-york']);
  assert.deepEqual((await guest.post(endpoint + '/check-in')).data.swaps[0].checkedInBy, ['new-york']);
  assert.deepEqual((await host.post(endpoint + '/check-in')).data.swaps[0].checkedInBy, ['new-york', 'brussels']);
  assert.equal((await outsider.post('/api/reset')).status, 403);
  const reset = await host.post('/api/reset');
  assert.equal(reset.status, 200);
  assert.equal(reset.data.listings[0].status, 'open');
  assert.deepEqual(reset.data.swaps, []);
});

test('a concurrent second offer for the same dates cannot also confirm', async (t) => {
  const { persona } = await setup(t);
  const [host, guest] = await Promise.all(['brussels', 'new-york'].map(persona));
  const offer = await guest.post('/api/listings', {
    start: '2027-02-13', end: '2027-02-16', destination: 'Brussels', mode: 'swap',
  });
  assert.equal(offer.status, 201);
  const id = offer.data.listings.find((l) => l.memberId === 'new-york').id;
  const [one, other] = await Promise.all([
    guest.post('/api/swaps', { listingId: 'listing-brussels' }), host.post('/api/swaps', { listingId: id }),
  ]);
  const first = '/api/swaps/' + one.data.swaps.find((s) => s.listingId === 'listing-brussels').id + '/accept';
  const second = '/api/swaps/' + other.data.swaps.find((s) => s.listingId === id).id + '/accept';
  await Promise.all([guest.post(first, { acknowledgeRules: true }), host.post(second, { acknowledgeRules: true })]);
  const completes = await Promise.all([host.post(first, { acknowledgeRules: true }), guest.post(second, { acknowledgeRules: true })]);
  assert.deepEqual(completes.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await host.get()).data.swaps.filter((s) => s.status === 'confirmed').length, 1);
});

test('publishing validates date, destination, duplication and conflicts', async (t) => {
  const { persona } = await setup(t);
  const host = await persona('brussels');
  const data = { start: '2027-03-10', end: '2027-03-12', destination: 'Paris', mode: 'credits' };
  const path = '/api/listings';
  assert.equal((await host.post(path, { ...data, start: '2027-02-29' })).status, 400);
  assert.equal((await host.post(path, { ...data, end: data.start })).status, 400);
  assert.equal((await host.post(path, { ...data, destination: 'Brussels' })).status, 400);
  const created = await host.post(path, { ...data, memberId: 'outsider', roomId: 'room-paris' });
  assert.equal(created.status, 201);
  const listing = created.data.listings.at(-1);
  assert.equal(listing.memberId, 'brussels');
  assert.equal(listing.roomId, 'room-brussels');
  assert.equal((await host.post(path, data)).status, 200);
  assert.equal((await host.post(path, { ...data, end: '2027-03-13' })).status, 409);
  const outsider = await persona('outsider');
  assert.equal((await outsider.post('/api/swaps', { listingId: listing.id })).status, 409);
  assert.deepEqual(created.data.credits, {
    mock: true, balance: 0,
    examples: [{ delta: 3, city: 'Brussels' }, { delta: -3, city: 'New York' }],
  });
});

test('cross-origin writes and disabled resets are rejected', async (t) => {
  const { send, persona } = await setup(t, { allowReset: false });
  const result = await send('/api/session', { method: 'POST', body: { memberId: 'brussels' }, headers: { Origin: 'https://other.invalid' } });
  assert.equal(result.status, 403);
  assert.equal(result.headers.get('set-cookie'), null);
  const host = await persona('brussels');
  assert.equal((await host.post('/api/reset')).status, 403);
});

test('reset capability is not advertised when disabled or for other personas', async (t) => {
  const disabled = await setup(t, { allowReset: false });
  const disabledBrussels = await disabled.persona('brussels');
  assert.equal((await disabledBrussels.get()).data.canReset, false);
  const enabled = await setup(t);
  const [brussels, outsider] = await Promise.all(['brussels', 'outsider'].map(enabled.persona));
  assert.equal((await brussels.get()).data.canReset, true);
  assert.equal((await outsider.get()).data.canReset, false);
});
