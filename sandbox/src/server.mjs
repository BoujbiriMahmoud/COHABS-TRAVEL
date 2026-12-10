import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';

const MEMBER_DATA = Object.freeze([
  { id: 'brussels', name: 'Mika', city: 'Brussels', roomId: 'room-brussels' },
  { id: 'new-york', name: 'Jules', city: 'New York', roomId: 'room-new-york' },
  { id: 'outsider', name: 'Camille', city: 'Paris', roomId: 'room-paris' },
]);
const ROOM_DATA = Object.freeze([
  { id: 'room-brussels', memberId: 'brussels', city: 'Brussels', name: 'Botanique room', description: 'A warm private room in a shared Brussels house.', rules: ['Quiet after 22:00', 'No unregistered guests', 'Leave shared spaces tidy'] },
  { id: 'room-new-york', memberId: 'new-york', city: 'New York', name: 'New York room', description: 'A light private room in a shared New York house.', rules: ['Quiet after 22:00', 'No parties', 'Keep the kitchen clean'] },
  { id: 'room-paris', memberId: 'outsider', city: 'Paris', name: 'Paris room', description: 'A compact private room in a shared Paris house.', rules: ['Respect common spaces', 'No smoking indoors'] },
]);
const MEMBERS = new Map(MEMBER_DATA.map((member) => [member.id, member]));
const MODES = new Set(['swap', 'credits', 'both']);
const DAY = 86_400_000;
const LIMIT = 12_288;
const COOKIE = 'cohabs_demo_session';
const SESSION_CAP = 256;
const ITEM_CAP = 100;
const port = Number(process.env.PORT ?? 3000);
const bundledPublicDir = fileURLToPath(new URL('../public/', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};
const credits = {
  mock: true, balance: 0,
  examples: [{ delta: 3, city: 'Brussels' }, { delta: -3, city: 'New York' }],
};
const checkIn = Object.freeze({
  label: 'Prototype check-in',
  instructions: 'Show this confirmation during the demo. No real address, key, or entry code is issued.',
});

class ClientError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new ClientError(status, message); };
const isParticipant = (swap, memberId) => swap.hostId === memberId || swap.proposerId === memberId;
const overlaps = (a, b) => a.start < b.end && b.start < a.end;
const seededListing = () => ({
  id: 'listing-brussels', memberId: 'brussels', roomId: 'room-brussels',
  start: '2027-02-12', end: '2027-02-15', destination: 'New York', mode: 'swap', status: 'open',
});

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Cache-Control', 'no-store');
}

function sendJSON(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function bodyJSON(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    fail(415, 'Use application/json.');
  }
  if (Number(req.headers['content-length'] || 0) > LIMIT) fail(413, 'Request body is too large.');
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMIT) tooLarge = true;
    if (!tooLarge) chunks.push(chunk);
  }
  if (tooLarge) fail(413, 'Request body is too large.');
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
    return value;
  } catch { fail(400, 'Expected a JSON object.'); }
}

function ensureBrowserSameOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Cross-site writes are disabled.');
  if (req.headers.origin) {
    let origin;
    try { origin = new URL(req.headers.origin); } catch { fail(403, 'Invalid request origin.'); }
    if (!['http:', 'https:'].includes(origin.protocol) || origin.host !== req.headers.host) {
      fail(403, 'Cross-origin writes are disabled.');
    }
  }
}

function isoDate(raw) {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) fail(400, 'Use valid YYYY-MM-DD dates.');
  const date = new Date(raw + 'T00:00:00Z');
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== raw || date.getUTCFullYear() < 2026) {
    fail(400, 'Use valid YYYY-MM-DD dates.');
  }
  return date.valueOf();
}

async function serveStatic(req, res, pathname, publicDir) {
  let safe;
  try { safe = decodeURIComponent(pathname); } catch { fail(400, 'Malformed URL.'); }
  if (safe === '/') safe = '/index.html';
  const base = resolve(publicDir);
  const target = resolve(base, '.' + safe);
  if (!target.startsWith(base + sep) || safe.split('/').some((part) => part.startsWith('.'))) fail(404, 'Not found.');
  const type = contentTypes[extname(target)];
  if (!type) fail(404, 'Not found.');
  let contents;
  try { contents = await readFile(target); }
  catch (error) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) fail(404, 'Not found.');
    throw error;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': contents.length });
  res.end(req.method === 'HEAD' ? undefined : contents);
}

export function buildServer({ publicDir = bundledPublicDir, allowReset = true } = {}) {
  const sessions = new Map();
  let listings;
  let swaps;
  function reset() {
    listings = new Map([['listing-brussels', seededListing()]]);
    swaps = new Map();
  }
  reset();

  function actorFor(req) {
    const key = req.headers.cookie?.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
    const memberId = key && sessions.get(key);
    return memberId ? MEMBERS.get(memberId) : null;
  }

  function stateFor(actor) {
    const memberId = actor?.id;
    const visibleSwaps = memberId ? [...swaps.values()]
      .filter((swap) => isParticipant(swap, memberId))
      .map((swap) => swap.status === 'confirmed' ? { ...swap, checkIn } : { ...swap }) : [];
    return {
      actor, members: MEMBER_DATA, rooms: ROOM_DATA, listings: [...listings.values()],
      canReset: allowReset && memberId === 'brussels',
      swaps: visibleSwaps, credits,
    };
  }

  function conflictingBooking(memberId, listing, excludeId) {
    return [...swaps.values()].some((swap) =>
      swap.id !== excludeId && swap.status === 'confirmed' && isParticipant(swap, memberId) &&
      overlaps(listings.get(swap.listingId), listing));
  }

  async function handle(req, res) {
    securityHeaders(res);
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const method = req.method;
    const actor = actorFor(req);
    if (method === 'GET' && ['/health', '/healthz', '/api/health'].includes(pathname)) {
      return sendJSON(res, 200, { status: 'ok', mode: 'synthetic-demo' });
    }
    if (!pathname.startsWith('/api/')) {
      if (method !== 'GET' && method !== 'HEAD') fail(405, 'Method not allowed.');
      return serveStatic(req, res, pathname, publicDir);
    }
    if (method === 'GET' && pathname === '/api/state') return sendJSON(res, 200, stateFor(actor));
    if (method !== 'POST') fail(405, 'Method not allowed.');
    ensureBrowserSameOrigin(req);

    if (pathname === '/api/session') {
      const { memberId } = await bodyJSON(req);
      const selected = MEMBERS.get(memberId);
      if (!selected) fail(400, 'Choose an available demo member.');
      const sessionKey = randomUUID();
      if (sessions.size >= SESSION_CAP) sessions.delete(sessions.keys().next().value);
      sessions.set(sessionKey, selected.id);
      res.setHeader('Set-Cookie', COOKIE + '=' + sessionKey + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=14400');
      return sendJSON(res, 200, stateFor(selected));
    }
    if (!actor) fail(401, 'Choose a demo member first.');

    if (pathname === '/api/listings') {
      const { start, end, destination, mode } = await bodyJSON(req);
      const nights = (isoDate(end) - isoDate(start)) / DAY;
      if (nights < 1 || nights > 30) fail(400, 'A stay must last 1 to 30 nights.');
      const cities = MEMBER_DATA.map((member) => member.city);
      const city = typeof destination === 'string' && cities.find((candidate) =>
        candidate.toLowerCase() === destination.trim().toLowerCase());
      if (!city || city === actor.city) fail(400, 'Pick another supported city.');
      if (!MODES.has(mode)) fail(400, 'Choose swap, credits or both.');
      const listing = { memberId: actor.id, roomId: actor.roomId, start, end, destination: city, mode };
      const sameListing = [...listings.values()].find((current) =>
        Object.keys(listing).every((key) => current[key] === listing[key]));
      if (sameListing) return sendJSON(res, 200, stateFor(actor));
      if (conflictingBooking(actor.id, listing) || [...listings.values()].some((current) =>
        current.memberId === actor.id && current.status === 'open' && overlaps(current, listing))) {
        fail(409, 'Those dates overlap an existing offer or confirmed swap.');
      }
      if (listings.size >= ITEM_CAP) fail(409, 'Demo listing limit reached.');
      const id = randomUUID();
      listings.set(id, { id, ...listing, status: 'open' });
      return sendJSON(res, 201, stateFor(actor));
    }

    if (pathname === '/api/swaps') {
      const { listingId } = await bodyJSON(req);
      const listing = listings.get(listingId);
      if (!listing) fail(404, 'Offer not found.');
      if (listing.memberId === actor.id) fail(403, 'You cannot request your own room.');
      const prior = [...swaps.values()].find((swap) => swap.listingId === listing.id && swap.proposerId === actor.id);
      if (prior) return sendJSON(res, 200, stateFor(actor));
      if (listing.status !== 'open') fail(409, 'That offer is already booked.');
      if (listing.mode === 'credits') fail(409, 'Credit stays are a mock preview in this prototype.');
      if (listing.destination !== actor.city) fail(400, 'Your room is not in the destination on this offer.');
      if (conflictingBooking(actor.id, listing) || conflictingBooking(listing.memberId, listing)) {
        fail(409, 'Those dates overlap a confirmed swap.');
      }
      if (swaps.size >= ITEM_CAP) fail(409, 'Demo swap limit reached.');
      const id = randomUUID();
      swaps.set(id, {
        id, listingId, proposerId: actor.id, hostId: listing.memberId, status: 'pending',
        acceptedBy: [], checkedInBy: [],
      });
      return sendJSON(res, 201, stateFor(actor));
    }

    const transition = pathname.match(/^\/api\/swaps\/([0-9a-f-]{36})\/(accept|check-in)$/);
    if (transition) {
      const [, id, operation] = transition;
      let swap = swaps.get(id);
      // Conceal the existence of another party's swap.
      if (!swap || !isParticipant(swap, actor.id)) fail(404, 'Swap not found.');
      if (operation === 'accept') {
        const { acknowledgeRules } = await bodyJSON(req);
        if (acknowledgeRules !== true) fail(400, 'Acknowledge the house rules before accepting.');
        // The demo could have reset while the body was being read.
        swap = swaps.get(id);
        if (!swap || !isParticipant(swap, actor.id)) fail(404, 'Swap not found.');
      }
      if (operation === 'check-in') {
        if (swap.status !== 'confirmed') fail(409, 'Both members must accept before check-in.');
        if (!swap.checkedInBy.includes(actor.id)) swap.checkedInBy.push(actor.id);
      } else if (swap.status === 'pending') {
        const listing = listings.get(swap.listingId);
        if (listing.status !== 'open' || conflictingBooking(swap.hostId, listing, id) ||
            conflictingBooking(swap.proposerId, listing, id)) {
          fail(409, 'Those dates are no longer available.');
        }
        // No await inside a transition: requests cannot interleave these writes in this process.
        if (!swap.acceptedBy.includes(actor.id)) swap.acceptedBy.push(actor.id);
        if (swap.acceptedBy.length === 2) {
          swap.status = 'confirmed';
          listing.status = 'booked';
        }
      }
      return sendJSON(res, 200, stateFor(actor));
    }

    if (pathname === '/api/reset') {
      if (!allowReset || actor.id !== 'brussels') fail(403, 'Only the Brussels demo persona can reset the scenario.');
      reset();
      return sendJSON(res, 200, stateFor(actor));
    }
    fail(404, 'Not found.');
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (error instanceof ClientError) return sendJSON(res, error.status, { error: error.message });
      console.error(error);
      sendJSON(res, 500, { error: 'Unexpected demo error.' });
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  const server = buildServer({ allowReset: process.env.DEMO_RESET !== '0' });
  server.listen(port, process.env.HOST ?? '127.0.0.1', () => console.log('Synthetic Cohabs Travel demo listening on ' + port));
  const stop = () => server.close(() => process.exit(0));
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}
