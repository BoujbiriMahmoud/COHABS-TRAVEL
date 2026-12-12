import { createReadStream } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import type { DateRange, PublishAvailability } from '../../src/features/travel/model.ts';
import { TravelError, type TravelStore } from './store.ts';

const api = '/api/travel';

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/i.test(String(request.headers['content-type']))) {
    throw new TravelError(415, 'content_type', 'Send the request as JSON.');
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > 4096) throw new TravelError(413, 'request_size', 'The request is too large.');
    chunks.push(chunk);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Send a fixed error without reflecting user input.
  }
  throw new TravelError(400, 'invalid_json', 'Send a valid JSON object.');
}

function publishInput(body: Record<string, unknown>): PublishAvailability {
  const { startDate, checkoutDate, hostingConfirmed, ...extra } = body;
  const message = 'Send only check-in, checkout and hosting confirmation.';
  if (Object.keys(extra).length) throw new TravelError(400, 'invalid_fields', message);
  if (typeof startDate !== 'string') throw new TravelError(400, 'invalid_fields', message, 'startDate');
  if (typeof checkoutDate !== 'string') throw new TravelError(400, 'invalid_fields', message, 'checkoutDate');
  if (typeof hostingConfirmed !== 'boolean') throw new TravelError(400, 'invalid_fields', message, 'hostingConfirmed');
  return { startDate, checkoutDate, hostingConfirmed };
}

function dateInput(body: Record<string, unknown>): DateRange {
  const { startDate, checkoutDate, ...extra } = body;
  const message = 'Send only check-in and checkout dates.';
  if (Object.keys(extra).length) throw new TravelError(400, 'invalid_fields', message);
  if (typeof startDate !== 'string') throw new TravelError(400, 'invalid_fields', message, 'startDate');
  if (typeof checkoutDate !== 'string') throw new TravelError(400, 'invalid_fields', message, 'checkoutDate');
  return { startDate, checkoutDate };
}

function requestKey(request: IncomingMessage) {
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string' || !/^[a-z0-9_-]{8,120}$/i.test(key)) {
    throw new TravelError(400, 'idempotency_key', 'Retry using a valid request key.', 'Idempotency-Key');
  }
  return key;
}

async function requireEmptyBody(request: IncomingMessage) {
  if (Object.keys(await readJson(request)).length) {
    throw new TravelError(400, 'invalid_fields', 'Send an empty JSON object.');
  }
}

export function createTravelServer(store: TravelStore, origins: Set<string>) {
  const sessionsPerAddress = new Map<string, { started: number; count: number }>();

  return createServer(async (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const origin = request.headers.origin;
    if (origin && !origins.has(origin)) {
      json(response, 403, { code: 'origin', message: 'Open Travel from the approved local app.' });
      return;
    }
    if (origin) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }
    try {
      const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1');
      if (request.method === 'OPTIONS' && origin && pathname.startsWith(api + '/')) {
        response.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key',
        }).end();
        return;
      }
      if (request.method === 'GET' && pathname === '/health') {
        json(response, 200, { status: 'ok', mode: 'synthetic-demo' });
        return;
      }
      if (request.method === 'GET' && pathname.startsWith(api + '/media/')) {
        const file = store.catalogue.mediaFiles.get(pathname.slice((api + '/media/').length));
        if (!file) throw new TravelError(404, 'no_media', 'This photo is unavailable.');
        const stream = createReadStream(file.path);
        stream.once('error', () => response.destroy());
        response.writeHead(200, { 'Content-Type': file.contentType, 'Cache-Control': 'private, max-age=300' });
        stream.pipe(response);
        return;
      }
      if (request.method === 'POST' && pathname === api + '/demo/session') {
        const body = await readJson(request);
        if (Object.keys(body).some((key) => key !== 'persona')) {
          throw new TravelError(400, 'invalid_fields', 'Select only an enabled demo persona.');
        }
        const address = request.socket.remoteAddress ?? 'local';
        const now = Date.now();
        for (const [key, value] of sessionsPerAddress) {
          if (now - value.started >= 60_000) sessionsPerAddress.delete(key);
        }
        const usage = sessionsPerAddress.get(address) ?? { started: now, count: 0 };
        if (usage.count >= 40) throw new TravelError(429, 'rate_limit', 'Wait a moment before starting another demo session.');
        usage.count++;
        sessionsPerAddress.set(address, usage);
        json(response, 201, store.openDemoSession(body.persona));
        return;
      }

      const token = request.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      const memberKey = token && store.resolveSession(token);
      if (!memberKey) throw new TravelError(401, 'unauthenticated', 'Start a valid Travel session to continue.');

      const listing = pathname.match(/^\/api\/travel\/availability\/([a-z0-9-]{1,80})(?:\/(withdraw|bookings))?$/i);
      const booking = pathname.match(/^\/api\/travel\/bookings\/([a-z0-9-]{1,80})(?:\/(cancel))?$/i);
      if (request.method === 'GET' && pathname === api + '/me') {
        json(response, 200, store.myResidence(memberKey));
      } else if (request.method === 'GET' && pathname === api + '/my-room') {
        json(response, 200, store.myRoom(memberKey));
      } else if (request.method === 'GET' && pathname === api + '/availability') {
        json(response, 200, store.marketplace(memberKey));
      } else if (request.method === 'POST' && pathname === api + '/availability') {
        const key = requestKey(request);
        const result = store.publish(memberKey, publishInput(await readJson(request)), key);
        json(response, result.created ? 201 : 200, result.stay);
      } else if (request.method === 'GET' && pathname === api + '/my-availability') {
        json(response, 200, store.myAvailability(memberKey));
      } else if (request.method === 'GET' && listing && !listing[2]) {
        json(response, 200, store.availability(memberKey, listing[1]));
      } else if (request.method === 'POST' && listing?.[2] === 'bookings') {
        const key = requestKey(request);
        const result = store.book(memberKey, listing[1], dateInput(await readJson(request)), key);
        json(response, result.created ? 201 : 200, result.booking);
      } else if (request.method === 'POST' && listing?.[2] === 'withdraw') {
        await requireEmptyBody(request);
        json(response, 200, store.withdraw(memberKey, listing[1]));
      } else if (request.method === 'GET' && pathname === api + '/bookings') {
        json(response, 200, store.myBookings(memberKey));
      } else if (request.method === 'GET' && booking && !booking[2]) {
        json(response, 200, store.myBooking(memberKey, booking[1]));
      } else if (request.method === 'POST' && booking?.[2] === 'cancel') {
        await requireEmptyBody(request);
        json(response, 200, store.cancelBooking(memberKey, booking[1]));
      } else {
        throw new TravelError(404, 'not_found', 'This Travel action is unavailable.');
      }
    } catch (error) {
      if (error instanceof TravelError) {
        json(response, error.status, { code: error.code, message: error.message, field: error.field });
      } else {
        console.error('Travel request failed.');
        json(response, 500, { code: 'server_error', message: 'Travel is temporarily unavailable. Try again.' });
      }
    }
  });
}
