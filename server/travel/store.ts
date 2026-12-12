import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import {
  addDays, localDate, MAX_STAY_NIGHTS, MIN_STAY_NIGHTS, nightsBetween, validateRange,
  type AvailabilityLimits, type Conflict, type Marketplace, type MyRoom, type PublishAvailability,
  type Problem, type RoomAttributes, type TravelStay,
} from '../../src/features/travel/model.ts';
import type { Catalogue, Resident } from './catalogue.ts';

type AvailabilityRow = {
  id: string;
  member_key: string;
  lease_id: string;
  house_id: string;
  room_id: string;
  start_date: string;
  checkout_date: string;
  source: TravelStay['source'];
};

const demoMembers = ['demo-brussels', 'demo-paris'] as const;
const unavailableRoom = 'You need an eligible room on an active lease to publish availability.';

export class TravelError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: Problem['field'];

  constructor(status: number, code: string, message: string, field?: Problem['field']) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function publicationFingerprint(input: PublishAvailability) {
  return createHash('sha256')
    .update(JSON.stringify([input.startDate, input.checkoutDate, input.hostingConfirmed]))
    .digest('hex');
}

function publicRoom(resident: Resident): RoomAttributes {
  return {
    category: resident.category,
    surface: resident.surface,
    bathroom: resident.bathroom,
    hasBalcony: resident.hasBalcony === 1,
  };
}

export class TravelStore {
  readonly db: DatabaseSync;
  readonly catalogue: Catalogue;
  readonly now: () => Date;

  constructor(filename: string, catalogue: Catalogue, now = () => new Date()) {
    this.catalogue = catalogue;
    this.now = now;
    this.db = new DatabaseSync(filename);
    this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    this.transaction(() => {
      this.db.exec(readFileSync('server/travel/schema.sql', 'utf8'));
      const marker = this.db.prepare("INSERT OR IGNORE INTO travel_setup VALUES ('demo-seed-v1')").run();
      if (marker.changes !== 1) return;
      let offset = 2;
      for (const resident of this.catalogue.residents.values()) {
        if (resident.memberKey === demoMembers[0]) continue;
        const eligibility = this.eligibility(resident.memberKey);
        if (!eligibility) continue;
        const start = addDays(eligibility.today, offset++);
        const checkout = addDays(start, 3);
        if (checkout <= resident.checkoutDate) this.insert(resident, start, checkout, 'seed', 'demo-seed');
      }
    });
  }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private eligibility(memberKey: string) {
    const resident = this.catalogue.residents.get(memberKey);
    if (!resident) return null;
    const house = this.catalogue.houses.get(resident.houseId);
    if (!house) return null;
    const today = localDate(this.now(), house.timezone);
    return resident.startDate <= today && today < resident.checkoutDate ? { resident, house, today } : null;
  }

  issueSession(memberKey: string) {
    if (!this.catalogue.residents.has(memberKey) && memberKey !== 'demo-ineligible') {
      throw new TravelError(403, 'unknown_member', 'This account has no demo membership.');
    }
    const token = randomBytes(32).toString('hex');
    const expiry = this.now().getTime() + 12 * 60 * 60 * 1000;
    this.db.prepare('INSERT INTO travel_sessions VALUES (?, ?, ?)').run(hashToken(token), memberKey, expiry);
    return { token, mode: 'synthetic-demo' as const };
  }

  openDemoSession() {
    return this.transaction(() => {
      const row = this.db.prepare('SELECT COUNT(*) AS count FROM travel_sessions').get();
      return this.issueSession(demoMembers[Number(row?.count) % demoMembers.length]);
    });
  }

  resolveSession(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const row = this.db.prepare('SELECT member_key FROM travel_sessions WHERE token_hash=? AND expires_at>?')
      .get(hashToken(token), this.now().getTime());
    const key = row?.member_key;
    return typeof key === 'string' && (this.catalogue.residents.has(key) || key === 'demo-ineligible') ? key : null;
  }

  private limits(resident: Resident, today: string, timezone: string): AvailabilityLimits {
    const availability = this.db.prepare(
      "SELECT start_date AS startDate, checkout_date AS checkoutDate, 'availability' AS kind " +
      'FROM travel_availability WHERE room_id=? AND checkout_date>? ' +
      "UNION ALL SELECT start_date, checkout_date, 'booking' FROM confirmed_room_periods WHERE room_id=? AND checkout_date>?",
    ).all(resident.roomId, today, resident.roomId, today) as Conflict[];
    return {
      today, timezone, earliestCheckIn: today, latestCheckout: resident.checkoutDate,
      minNights: MIN_STAY_NIGHTS, maxNights: MAX_STAY_NIGHTS, conflicts: availability,
    };
  }

  myRoom(memberKey: string): MyRoom {
    const eligibility = this.eligibility(memberKey);
    if (!eligibility) return { eligible: false, reason: unavailableRoom };
    const { resident, house, today } = eligibility;
    return {
      eligible: true, house, room: { ...publicRoom(resident), label: resident.roomLabel },
      limits: this.limits(resident, today, house.timezone),
    };
  }

  private stay(row: AvailabilityRow): TravelStay | null {
    const resident = this.catalogue.residents.get(row.member_key);
    const house = this.catalogue.houses.get(row.house_id);
    if (!resident || !house || resident.roomId !== row.room_id || resident.houseId !== row.house_id ||
        resident.leaseId !== row.lease_id) return null;
    return {
      id: row.id, house, room: publicRoom(resident),
      startDate: row.start_date, checkoutDate: row.checkout_date,
      nights: nightsBetween(row.start_date, row.checkout_date), source: row.source,
    };
  }

  marketplace(memberKey: string): Marketplace {
    const result: Marketplace = { offers: [], mine: [] };
    const rows = this.db.prepare('SELECT * FROM travel_availability ORDER BY start_date, id').all() as AvailabilityRow[];
    for (const row of rows) {
      const stay = this.stay(row);
      if (!stay) continue;
      if (row.member_key === memberKey) {
        result.mine.push(stay);
        continue;
      }
      const eligibility = this.eligibility(row.member_key);
      if (eligibility && row.start_date >= eligibility.today && row.checkout_date <= eligibility.resident.checkoutDate) {
        result.offers.push(stay);
      }
    }
    return result;
  }

  private insert(resident: Resident, startDate: string, checkoutDate: string, requestKey: string, source: TravelStay['source']) {
    const row: AvailabilityRow = {
      id: randomUUID(), member_key: resident.memberKey, lease_id: resident.leaseId, room_id: resident.roomId,
      house_id: resident.houseId, start_date: startDate, checkout_date: checkoutDate, source,
    };
    this.db.prepare('INSERT INTO travel_availability VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(row.id, row.member_key, row.lease_id, row.house_id, row.room_id, startDate, checkoutDate, requestKey, source);
    return row;
  }

  publish(memberKey: string, input: PublishAvailability, requestKey: string) {
    return this.transaction(() => {
      const eligibility = this.eligibility(memberKey);
      if (!eligibility) throw new TravelError(403, 'ineligible', unavailableRoom);
      const { resident, house, today } = eligibility;
      const fingerprint = publicationFingerprint(input);
      const previous = this.db.prepare(
        'SELECT a.*, f.fingerprint FROM travel_availability a ' +
        'LEFT JOIN travel_publication_fingerprints f ON f.availability_id=a.id WHERE a.member_key=? AND a.request_key=?',
      ).get(memberKey, requestKey) as (AvailabilityRow & { fingerprint: string | null }) | undefined;
      if (previous) {
        const savedFingerprint = previous.fingerprint ?? publicationFingerprint({
          startDate: previous.start_date, checkoutDate: previous.checkout_date, hostingConfirmed: true,
        });
        if (savedFingerprint !== fingerprint) {
          throw new TravelError(409, 'request_conflict', 'Start a new publication after changing the request.', 'Idempotency-Key');
        }
        const stay = this.stay(previous);
        if (!stay) throw new TravelError(409, 'assignment_changed', 'Your room assignment changed. Reopen publishing and try again.');
        return { stay, created: false };
      }
      if (input.hostingConfirmed !== true) {
        throw new TravelError(422, 'consent', 'Confirm that your room will be available.', 'hostingConfirmed');
      }
      const problem = validateRange(input, this.limits(resident, today, house.timezone));
      if (problem) {
        throw new TravelError(problem.code.endsWith('_conflict') ? 409 : 422, problem.code, problem.message, problem.field);
      }
      const row = this.insert(resident, input.startDate, input.checkoutDate, requestKey, 'demo-resident');
      this.db.prepare('INSERT INTO travel_publication_fingerprints VALUES (?, ?)').run(row.id, fingerprint);
      return { stay: this.stay(row)!, created: true };
    });
  }
}
