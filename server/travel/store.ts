import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import {
  addDays, localDate, MAX_STAY_NIGHTS, MIN_STAY_NIGHTS, nightsBetween, validateRange,
  type AvailabilityDetail, type AvailabilityLimits, type Booking, type Conflict, type DateRange, type DemoPersona,
  type Marketplace, type MyResidence, type MyRoom, type PublishAvailability, type RoomAttributes, type TravelStay,
} from '../../src/features/travel/model.ts';
import { cancellationTimes, cancellationWindowHours, checkInInstant, clippedRanges, DEFAULT_CHECK_IN, remainingRanges } from './booking-policy.ts';
import type { Catalogue, Resident } from './catalogue.ts';
import {
  accessRestriction, arrivalReportHours, checkoutPhotoHours, defaultCheckout, depositAmounts, hostPhotoHours,
  isCurrentAcceptance, lateFeeCentsPerStartedHour, loadTerms, quoteDeposit, reviewHoldMs,
  type DepositAmounts,
} from './scenario2-policy.ts';
import type {
  BookingReview, ConfirmReview, DemoDeposit, DemoSettlement, PromotionalCredits, ReviewConfirmation, StayActionInput,
  TermsAcceptance, TermsDocument, TravelTerms,
} from '../../src/features/travel/scenario2-model.ts';
import { TravelError } from './errors.ts';
import { DemoStayOperations } from './stay-operations.ts';

export { TravelError } from './errors.ts';

type AvailabilityRow = {
  id: string;
  member_key: string;
  lease_id: string;
  house_id: string;
  room_id: string;
  start_date: string;
  checkout_date: string;
  source: TravelStay['source'];
  withdrawn_at?: string | null;
};

type BookingRow = {
  id: string;
  availability_id: string;
  traveler_key: string;
  start_date: string;
  checkout_date: string;
  request_fingerprint: string;
  check_in_at: string;
  cancellation_deadline: string;
  cancelled_at: string | null;
};

type ReviewRow = {
  id: string;
  availability_id: string;
  traveler_key: string;
  room_id: string;
  start_date: string;
  checkout_date: string;
  expires_at: string;
  check_in_at: string;
  checkout_at: string;
  cancellation_deadline: string;
  terms_version: string;
  terms_checksum: string;
  deposit_json: string;
  funding_status: BookingReview['fundingStatus'];
  request_key: string;
  request_fingerprint: string;
};

type HostAcceptance = { id: string; member_key: string; version: string; checksum: string; accepted_at: string };

const defaultPersona: DemoPersona = 'demo-brussels';
const demoPersonas: DemoPersona[] = [defaultPersona, 'demo-paris', 'demo-london'];
const unavailableRoom = 'You need an eligible room on an active lease to publish availability.';

function displayName(member: string) {
  const place = member.slice('demo-'.length).replaceAll('-', ' ');
  return 'Demo resident · ' + (place[0]?.toUpperCase() ?? '') + place.slice(1);
}

function rangeOf(row: { start_date: string; checkout_date: string }): DateRange {
  return { startDate: row.start_date, checkoutDate: row.checkout_date };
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
  readonly checkInTime: string;
  readonly checkoutTime: string;
  readonly terms: TravelTerms;
  readonly amounts: DepositAmounts;
  readonly operations: DemoStayOperations;

  constructor(
    filename: string, catalogue: Catalogue, now = () => new Date(), checkInTime = DEFAULT_CHECK_IN,
    checkoutTime = defaultCheckout, amounts?: Partial<DepositAmounts>,
  ) {
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (!time.test(checkInTime) || !time.test(checkoutTime)) throw new Error('Provide local stay times as HH:mm.');
    this.catalogue = catalogue;
    this.now = now;
    this.checkInTime = checkInTime;
    this.checkoutTime = checkoutTime;
    this.terms = loadTerms();
    this.amounts = depositAmounts(amounts);
    this.db = new DatabaseSync(filename);
    this.operations = new DemoStayOperations(this.db);
    this.db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    this.transaction(() => {
      this.db.exec(readFileSync('server/travel/schema.sql', 'utf8'));
      const migration = this.db.prepare("INSERT OR IGNORE INTO travel_setup VALUES ('sprint2-booking-v1')").run();
      if (migration.changes === 1) this.db.exec(readFileSync('server/travel/sprint2.sql', 'utf8'));
      const scenario = this.db.prepare("INSERT OR IGNORE INTO travel_setup VALUES ('scenario2-v1')").run();
      if (scenario.changes === 1) this.db.exec(readFileSync('server/travel/scenario2.sql', 'utf8'));
      this.db.prepare('INSERT OR IGNORE INTO travel_terms_versions VALUES (?, ?, ?, ?, ?, ?)')
        .run(this.terms.version, this.terms.checksum, this.terms.text, this.terms.source, this.terms.status, this.terms.effectiveDate);
      const saved = this.db.prepare('SELECT checksum, content, source, status, effective_date FROM travel_terms_versions WHERE version=?')
        .get(this.terms.version);
      if (saved?.checksum !== this.terms.checksum || saved.content !== this.terms.text || saved.source !== this.terms.source ||
          saved.status !== this.terms.status || saved.effective_date !== this.terms.effectiveDate) {
        throw new Error('The saved terms version differs from the immutable draft.');
      }
      const marker = this.db.prepare("INSERT OR IGNORE INTO travel_setup VALUES ('demo-seed-v1')").run();
      if (marker.changes !== 1) return;
      let offset = 2;
      for (const resident of this.catalogue.residents.values()) {
        if (resident.memberKey === defaultPersona) continue;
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

  openDemoSession(selection: unknown = defaultPersona) {
    const persona = demoPersonas.find((candidate) => candidate === selection);
    if (!persona) {
      throw new TravelError(400, 'invalid_persona', 'Choose an enabled synthetic demo account.');
    }
    return { ...this.issueSession(persona), persona };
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
      'FROM travel_availability a WHERE room_id=? AND checkout_date>? ' +
      'AND NOT EXISTS (SELECT 1 FROM travel_availability_withdrawals w WHERE w.availability_id=a.id) ' +
      "UNION ALL SELECT start_date, checkout_date, 'booking' FROM confirmed_room_periods WHERE room_id=? AND checkout_date>? " +
      "UNION ALL SELECT start_date, checkout_date, 'booking' FROM travel_bookings WHERE room_id=? AND checkout_date>? AND cancelled_at IS NULL",
    ).all(resident.roomId, today, resident.roomId, today, resident.roomId, today) as Conflict[];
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

  myResidence(memberKey: string): MyResidence {
    return { displayName: displayName(memberKey), assignment: this.myRoom(memberKey) };
  }

  termsDocument(): TermsDocument {
    return {
      ...this.terms,
      demoPolicy: {
        minNights: MIN_STAY_NIGHTS, maxNights: MAX_STAY_NIGHTS,
        cancelMoreThanHoursBeforeCheckIn: cancellationWindowHours, localCheckIn: this.checkInTime, localCheckout: this.checkoutTime,
        hostPhotoHoursBeforeCheckIn: hostPhotoHours, arrivalReportHoursAfterCheckIn: arrivalReportHours,
        checkoutPhotoHoursAfterCheckout: checkoutPhotoHours, lateCheckoutFeeCentsPerStartedHour: lateFeeCentsPerStartedHour,
      },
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
    const viewer = this.eligibility(memberKey);
    const rows = this.db.prepare(
      'SELECT a.* FROM travel_availability a LEFT JOIN travel_availability_withdrawals w ON w.availability_id=a.id ' +
      'WHERE w.availability_id IS NULL ORDER BY a.start_date, a.id',
    ).all() as AvailabilityRow[];
    for (const row of rows) {
      const stay = this.stay(row);
      if (!stay) continue;
      if (row.member_key === memberKey) {
        result.mine.push(stay);
        continue;
      }
      if (!viewer || accessRestriction(memberKey) || accessRestriction(row.member_key)) continue;
      const eligibility = this.eligibility(row.member_key);
      if (eligibility && row.checkout_date > eligibility.today && row.checkout_date <= eligibility.resident.checkoutDate &&
          remainingRanges(stay, [...this.roomBlocks(row.room_id, stay), ...this.heldRanges(row.room_id, stay)], eligibility.today).length) {
        result.offers.push(stay);
      }
    }
    return result;
  }

  private listing(id: string) {
    return this.db.prepare(
      'SELECT a.*, w.withdrawn_at FROM travel_availability a LEFT JOIN travel_availability_withdrawals w ON w.availability_id=a.id WHERE a.id=?',
    ).get(id) as AvailabilityRow | undefined;
  }

  private booking(id: string) {
    return this.db.prepare('SELECT * FROM travel_bookings WHERE id=?').get(id) as BookingRow | undefined;
  }

  private listingBookings(id: string) {
    return this.db.prepare('SELECT * FROM travel_bookings WHERE availability_id=? ORDER BY start_date, id').all(id) as BookingRow[];
  }

  private roomBlocks(room: string, range: DateRange) {
    return this.db.prepare(
      'SELECT start_date AS startDate, checkout_date AS checkoutDate FROM confirmed_room_periods ' +
      'WHERE room_id=? AND start_date<? AND checkout_date>? ' +
      'UNION ALL SELECT start_date, checkout_date FROM travel_bookings ' +
      'WHERE room_id=? AND start_date<? AND checkout_date>? AND cancelled_at IS NULL',
    ).all(room, range.checkoutDate, range.startDate, room, range.checkoutDate, range.startDate) as DateRange[];
  }

  private heldRanges(room: string, range: DateRange, at = this.now().toISOString()) {
    return this.db.prepare(
      'SELECT start_date AS startDate, checkout_date AS checkoutDate FROM travel_booking_reviews ' +
      "WHERE room_id=? AND start_date<? AND checkout_date>? AND funding_status<>'funded' AND expires_at>?",
    ).all(room, range.checkoutDate, range.startDate, at) as DateRange[];
  }

  private bookingView(member: string, booking: BookingRow, listing: AvailabilityRow, now = this.now()): Booking {
    const house = this.catalogue.houses.get(listing.house_id);
    if (!house) throw new TravelError(404, 'booking_not_found', 'This booking is unavailable.');
    const review = this.db.prepare('SELECT 1 FROM travel_booking_reviews WHERE id=?').get(booking.id);
    const inspection = review && this.db.prepare('SELECT inspected_at FROM travel_stay_progress WHERE booking_id=?').get(booking.id);
    const completed = review ? !!inspection?.inspected_at : booking.checkout_date <= localDate(now, house.timezone);
    const status = booking.cancelled_at ? 'cancelled' : completed ? 'completed' : 'confirmed';
    const deadlinePassed = now.getTime() >= Date.parse(booking.cancellation_deadline);
    const role = member === listing.member_key ? 'host' : 'traveler';
    return {
      ...rangeOf(booking), id: booking.id, availabilityId: listing.id, house,
      nights: nightsBetween(booking.start_date, booking.checkout_date), status, role,
      otherParticipant: { displayName: displayName(role === 'host' ? booking.traveler_key : listing.member_key) },
      checkInAt: booking.check_in_at, cancellationDeadline: booking.cancellation_deadline,
      canCancel: status === 'confirmed' && !deadlinePassed,
      cancellationBlockedReason: status !== 'confirmed' ? status : deadlinePassed ? 'deadline_passed' : null,
    };
  }

  availability(member: string, id: string): AvailabilityDetail {
    const row = this.listing(id);
    const stay = row && this.stay(row);
    if (!row || !stay) throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
    const owner = row.member_key === member;
    const now = this.now();
    const today = localDate(now, stay.house.timezone);
    const closed = today >= row.checkout_date;
    const eligibleHost = this.eligibility(row.member_key);
    const bookings = this.listingBookings(id);
    const participant = bookings.some((booking) => booking.traveler_key === member);
    const bookedDates = clippedRanges(stay, this.roomBlocks(row.room_id, stay));
    const hostAcceptance = this.hostAcceptance(row.id);
    const holds = this.heldRanges(row.room_id, stay, now.toISOString());
    const remainingDates = row.withdrawn_at || !eligibleHost || accessRestriction(row.member_key) ||
      row.checkout_date > eligibleHost.resident.checkoutDate ? [] : remainingRanges(stay, [...bookedDates, ...holds], today);
    if (!owner && !participant && (accessRestriction(member) || !this.eligibility(member) || !remainingDates.length)) {
      throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
    }
    const bookingViews = bookings.filter((booking) => owner || booking.traveler_key === member)
      .map((booking) => this.bookingView(member, booking, row));
    const actions: AvailabilityDetail['actions'] = [];
    let withdrawalBlockedReason: AvailabilityDetail['withdrawalBlockedReason'] = null;
    if (owner) {
      if (row.withdrawn_at) withdrawalBlockedReason = 'withdrawn';
      else if (closed) withdrawalBlockedReason = 'closed';
      else if (bookedDates.some((range) => range.checkoutDate > today)) withdrawalBlockedReason = 'confirmed_booking';
      else if (holds.length) withdrawalBlockedReason = 'pending_review';
    }
    if (owner && !withdrawalBlockedReason) actions.push('withdraw');
    if (owner && !row.withdrawn_at && !closed && !hostAcceptance && eligibleHost && !accessRestriction(member)) actions.push('accept_hosting_terms');
    if (!owner && remainingDates.length && hostAcceptance && this.eligibility(member) && !accessRestriction(member)) actions.push('book');
    if (bookingViews.some((booking) => booking.canCancel)) actions.push('cancel_booking');
    return {
      stay, publicationStatus: row.withdrawn_at ? 'withdrawn' : 'published',
      status: row.withdrawn_at ? 'cancelled' : closed ? (bookedDates.length ? 'completed' : 'expired')
        : remainingDates.length || holds.length ? 'available' : bookedDates.length ? 'booked' : 'expired',
      roomLabel: owner ? this.catalogue.residents.get(member)?.roomLabel ?? null : null,
      bookingStatus: !bookedDates.length ? 'unbooked'
        : remainingRanges(stay, bookedDates, stay.startDate).length ? 'partially_booked' : 'fully_booked',
      bookedDates, remainingDates, limits: { minNights: MIN_STAY_NIGHTS, maxNights: MAX_STAY_NIGHTS },
      bookings: bookingViews, actions, withdrawalBlockedReason,
    };
  }

  myAvailability(member: string) {
    const ids = this.db.prepare('SELECT id FROM travel_availability WHERE member_key=? ORDER BY start_date, id')
      .all(member) as { id: string }[];
    return ids.filter(({ id }) => { const row = this.listing(id); return row && this.stay(row); })
      .map(({ id }) => this.availability(member, id));
  }

  withdraw(member: string, id: string) {
    return this.transaction(() => {
      const row = this.listing(id);
      if (row?.member_key !== member) throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
      const detail = this.availability(member, id);
      if (detail.publicationStatus === 'withdrawn') return detail;
      if (!detail.actions.includes('withdraw')) {
        throw new TravelError(409, 'withdrawal_blocked', 'This availability cannot be withdrawn. Check its booking status.');
      }
      this.db.prepare('INSERT INTO travel_availability_withdrawals VALUES (?, ?)').run(id, this.now().toISOString());
      return this.availability(member, id);
    });
  }

  myBooking(member: string, id: string, now = this.now()) {
    const booking = this.booking(id);
    const listing = booking && this.listing(booking.availability_id);
    if (!booking || !listing || (listing.member_key !== member && booking.traveler_key !== member)) {
      throw new TravelError(404, 'booking_not_found', 'This booking is unavailable.');
    }
    return this.bookingView(member, booking, listing, now);
  }

  myBookings(member: string) {
    const rows = this.db.prepare(
      'SELECT b.id FROM travel_bookings b JOIN travel_availability a ON a.id=b.availability_id ' +
      'WHERE b.traveler_key=? OR a.member_key=? ORDER BY b.start_date, b.id',
    ).all(member, member) as { id: string }[];
    return rows.map(({ id }) => this.myBooking(member, id));
  }

  private requireTerms(acceptance?: TermsAcceptance) {
    if (acceptance?.accepted !== true) throw new TravelError(422, 'terms_required', 'Explicitly accept the demo terms to continue.');
    if (!isCurrentAcceptance(acceptance, this.terms)) {
      throw new TravelError(409, 'terms_superseded', 'Reload the applicable terms and accept them again.');
    }
  }

  private requireTravelAccess(member: string) {
    const restriction = accessRestriction(member);
    if (restriction) throw new TravelError(403, restriction, 'This demo account has a simulated Travel access restriction.');
  }

  private hostAcceptance(listing: string) {
    return this.db.prepare(
      "SELECT id, member_key, version, checksum, accepted_at FROM travel_terms_acceptances " +
      "WHERE availability_id=? AND role='host' AND review_id IS NULL AND version=? AND checksum=?",
    ).get(listing, this.terms.version, this.terms.checksum) as HostAcceptance | undefined;
  }

  private saveHostAcceptance(row: AvailabilityRow, at: string) {
    this.db.prepare(
      'INSERT OR IGNORE INTO travel_terms_acceptances VALUES (?, ?, ?, ?, NULL, ?, ?, ?, NULL)',
    ).run(randomUUID(), row.member_key, 'host', row.id, this.terms.version, this.terms.checksum, at);
  }

  acceptHostingTerms(member: string, id: string, terms: TermsAcceptance) {
    return this.transaction(() => {
      const row = this.listing(id);
      if (row?.member_key !== member) throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
      this.requireTravelAccess(member);
      this.requireTerms(terms);
      const host = this.eligibility(member);
      if (!host || row.withdrawn_at || !this.stay(row) || row.checkout_date <= host.today) {
        throw new TravelError(409, 'listing_closed', 'This availability is closed.');
      }
      this.saveHostAcceptance(row, this.now().toISOString());
      return this.availability(member, id);
    });
  }

  private validateBooking(member: string, id: string, range: DateRange, now: Date, currentReview = '') {
    const traveler = this.eligibility(member);
    if (!traveler) throw new TravelError(403, 'ineligible', 'You need an active lease to book a stay.');
    this.requireTravelAccess(member);
    const listing = this.listing(id);
    if (!listing) throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
    if (listing.member_key === member || listing.room_id === traveler.resident.roomId) {
      throw new TravelError(409, 'own_room', 'Choose a room other than your own.');
    }
    const host = this.eligibility(listing.member_key);
    if (!host || accessRestriction(listing.member_key) || listing.withdrawn_at || !this.stay(listing) ||
        listing.checkout_date > host.resident.checkoutDate || listing.checkout_date <= host.today) {
      throw new TravelError(404, 'availability_not_found', 'This availability is unavailable.');
    }
    const policy = { ...this.limits(host.resident, host.today, host.house.timezone), conflicts: [] };
    const problem = validateRange(range, policy);
    if (problem) throw new TravelError(422, problem.code, problem.message, problem.field);
    if (range.startDate < listing.start_date || range.checkoutDate > listing.checkout_date) {
      throw new TravelError(409, 'outside_availability', 'Choose dates within the published availability.');
    }
    if (range.startDate < traveler.resident.startDate || range.checkoutDate > traveler.resident.checkoutDate) {
      throw new TravelError(422, 'traveler_lease_coverage', 'Choose dates within your lease.');
    }
    if (this.roomBlocks(listing.room_id, range).length) {
      throw new TravelError(409, 'room_booking_conflict', 'That room is already booked for some of these dates.');
    }
    const travelerBooking = this.db.prepare(
      'SELECT 1 FROM travel_bookings WHERE traveler_key=? AND cancelled_at IS NULL AND start_date<? AND checkout_date>?',
    ).get(member, range.checkoutDate, range.startDate);
    if (travelerBooking) {
      throw new TravelError(409, 'traveler_booking_conflict', 'You already have a booking during these dates.');
    }
    const hold = this.db.prepare(
      "SELECT room_id FROM travel_booking_reviews WHERE id<>? AND funding_status<>'funded' AND expires_at>? " +
      'AND (room_id=? OR traveler_key=?) AND start_date<? AND checkout_date>?',
    ).get(currentReview, now.toISOString(), listing.room_id, member, range.checkoutDate, range.startDate);
    if (hold) {
      if (hold.room_id === listing.room_id) throw new TravelError(409, 'room_booking_conflict', 'That room is held for a pending review.');
      throw new TravelError(409, 'traveler_booking_conflict', 'You have a pending booking review during these dates.');
    }
    const hostAcceptance = this.hostAcceptance(id);
    if (!hostAcceptance) throw new TravelError(409, 'host_terms_required', 'The host must accept the current demo terms.');
    return { listing, house: host.house, hostAcceptance };
  }

  private reviewView(row: ReviewRow, now: Date): BookingReview {
    const listing = this.listing(row.availability_id);
    const house = listing && this.catalogue.houses.get(listing.house_id);
    if (!house) throw new TravelError(404, 'review_not_found', 'This review is unavailable.');
    return {
      ...rangeOf(row), id: row.id, availabilityId: row.availability_id, house,
      nights: nightsBetween(row.start_date, row.checkout_date),
      status: row.funding_status === 'funded' ? 'confirmed' : row.expires_at <= now.toISOString() ? 'expired' : 'pending_confirmation',
      fundingStatus: row.funding_status, termsVersion: row.terms_version, termsChecksum: row.terms_checksum,
      expiresAt: row.expires_at, checkInAt: row.check_in_at, checkoutAt: row.checkout_at,
      deposit: JSON.parse(row.deposit_json) as DemoDeposit,
    };
  }

  private ownedReview(member: string, id: string) {
    const row = this.db.prepare('SELECT * FROM travel_booking_reviews WHERE id=? AND traveler_key=?').get(id, member) as ReviewRow | undefined;
    if (!row) throw new TravelError(404, 'review_not_found', 'This booking review is unavailable.');
    return row;
  }

  reviewBooking(member: string, id: string) {
    return this.reviewView(this.ownedReview(member, id), this.now());
  }

  startBookingReview(member: string, id: string, range: DateRange, insurance: boolean, key: string) {
    return this.transaction(() => {
      const now = this.now();
      const fingerprint = createHash('sha256').update(JSON.stringify([id, range.startDate, range.checkoutDate, insurance])).digest('hex');
      const previous = this.db.prepare('SELECT * FROM travel_booking_reviews WHERE traveler_key=? AND request_key=?')
        .get(member, key) as ReviewRow | undefined;
      if (previous) {
        if (previous.request_fingerprint !== fingerprint) throw new TravelError(409, 'request_conflict', 'Start a new review after changing the stay, dates or insurance.', 'Idempotency-Key');
        return { review: this.reviewView(previous, now), created: false };
      }
      const { listing, house } = this.validateBooking(member, id, range, now);
      const checkIn = checkInInstant(range.startDate, this.checkInTime, house.timezone);
      const checkout = checkInInstant(range.checkoutDate, this.checkoutTime, house.timezone);
      if (checkIn === null || checkout === null || checkout <= checkIn || checkIn <= now.getTime()) {
        throw new TravelError(422, 'check_in_time_unavailable', 'Choose future dates with a valid local check-in and checkout.');
      }
      const times = cancellationTimes(checkIn);
      const reviewId = randomUUID();
      const expiresAt = new Date(Math.min(checkIn, now.getTime() + reviewHoldMs)).toISOString();
      this.db.prepare(
        'INSERT INTO travel_booking_reviews VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(reviewId, id, member, listing.room_id, range.startDate, range.checkoutDate, now.toISOString(), expiresAt,
        times.checkInAt, new Date(checkout).toISOString(), times.cancellationDeadline, this.terms.version, this.terms.checksum,
        JSON.stringify(quoteDeposit(this.amounts, insurance)), 'unfunded', key, fingerprint);
      return { review: this.reviewView(this.ownedReview(member, reviewId), now), created: true };
    });
  }

  confirmBooking(member: string, id: string, input: ConfirmReview): ReviewConfirmation {
    return this.transaction(() => {
      const now = this.now();
      const held = this.ownedReview(member, id);
      const review = this.reviewView(held, now);
      if (review.status === 'confirmed') {
        if (!input.terms.accepted || input.terms.version !== held.terms_version || input.terms.checksum !== held.terms_checksum ||
            input.simulatedFunding !== 'succeed') {
          throw new TravelError(409, 'request_conflict', 'This booking is already confirmed with different confirmation input.');
        }
        return { review, booking: this.myBooking(member, id, now) };
      }
      if (review.status === 'expired') throw new TravelError(409, 'review_expired', 'The hold expired. Start a new booking review.');
      this.requireTerms(input.terms);
      if (held.terms_version !== this.terms.version || held.terms_checksum !== this.terms.checksum) {
        throw new TravelError(409, 'terms_superseded', 'Start a new booking review for the current terms.');
      }
      const { hostAcceptance } = this.validateBooking(member, held.availability_id, rangeOf(held), now, id);
      if (input.simulatedFunding === 'decline') {
        this.db.prepare('INSERT OR IGNORE INTO travel_demo_funding_events VALUES (?, ?, ?)')
          .run(id, 'declined', now.toISOString());
        this.db.prepare("UPDATE travel_booking_reviews SET funding_status='declined' WHERE id=?").run(id);
        return { review: this.reviewView(this.ownedReview(member, id), now), booking: null };
      }
      if (input.simulatedFunding !== 'succeed') throw new TravelError(422, 'funding_required', 'Choose a simulated funding outcome.');
      const save = this.db.prepare('INSERT INTO travel_terms_acceptances VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      save.run(randomUUID(), member, 'traveler', held.availability_id, id, held.terms_version, held.terms_checksum, now.toISOString(), null);
      save.run(randomUUID(), hostAcceptance.member_key, 'host', held.availability_id, id, held.terms_version, held.terms_checksum,
        hostAcceptance.accepted_at, hostAcceptance.id);
      this.db.prepare("UPDATE travel_booking_reviews SET funding_status='funded' WHERE id=?").run(id);
      this.db.prepare('INSERT INTO travel_demo_funding_events VALUES (?, ?, ?)').run(id, 'funded', now.toISOString());
      this.db.prepare(
        'INSERT INTO travel_bookings (id, availability_id, traveler_key, room_id, start_date, checkout_date, request_key, ' +
        'request_fingerprint, check_in_at, cancellation_deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(id, held.availability_id, member, held.room_id, held.start_date, held.checkout_date, held.request_key,
        held.request_fingerprint, held.check_in_at, held.cancellation_deadline);
      return { review: this.reviewView(this.ownedReview(member, id), now), booking: this.myBooking(member, id, now) };
    });
  }

  private settlement(id: string): DemoSettlement | null {
    const row = this.db.prepare('SELECT status, refund, deduction FROM travel_demo_settlements WHERE booking_id=?').get(id);
    return row ? { status: row.status as DemoSettlement['status'], refund: Number(row.refund),
      deduction: Number(row.deduction), currency: 'EUR', simulated: true } : null;
  }

  bookingSettlement(member: string, id: string) {
    this.myBooking(member, id);
    return this.settlement(id);
  }

  private operationsContext(member: string, id: string, now: Date) {
    const booking = this.myBooking(member, id, now);
    const row = this.db.prepare('SELECT * FROM travel_booking_reviews WHERE id=?').get(id) as ReviewRow | undefined;
    const listing = row && this.listing(row.availability_id);
    if (!row || !listing) throw new TravelError(404, 'scenario2_stay_not_found', 'This stay has no Scenario 2 operations.');
    return { booking, review: this.reviewView(row, now), host: listing.member_key };
  }

  stayOperations(member: string, id: string) {
    const now = this.now();
    const { booking, review } = this.operationsContext(member, id, now);
    return this.operations.view(booking, review, now);
  }

  advanceStay(member: string, id: string, input: StayActionInput) {
    return this.transaction(() => {
      const now = this.now();
      const { booking, review, host } = this.operationsContext(member, id, now);
      return this.operations.advance(booking, review, member, host, input, now);
    });
  }

  credits(member: string): PromotionalCredits {
    const resident = this.catalogue.residents.get(member);
    const house = resident && this.catalogue.houses.get(resident.houseId);
    const active = house && this.eligibility(member) && !accessRestriction(member);
    const rows = this.db.prepare(
      'SELECT booking_id AS bookingId, credits, issued_at AS issuedAt, expires_at AS expiresAt' +
      ' FROM travel_credit_issuance WHERE host_key=? ORDER BY issued_at, booking_id',
    ).all(member) as { bookingId: string; credits: number; issuedAt: string; expiresAt: string }[];
    const now = this.now().toISOString();
    const leaseDate = active ? checkInInstant(resident.checkoutDate, '00:00', house.timezone) : null;
    const awards = rows.map((row) => {
      const expiresAt = leaseDate === null ? row.expiresAt : new Date(Math.min(Date.parse(row.expiresAt), leaseDate)).toISOString();
      return { ...row, expiresAt, available: !!active && expiresAt > now };
    });
    return { unit: 'promotional' as const, balance: awards.reduce((total, award) => total + (award.available ? award.credits : 0), 0), awards };
  }

  cancelBooking(member: string, id: string) {
    return this.transaction(() => {
      const now = this.now();
      const booking = this.myBooking(member, id, now);
      if (booking.status === 'cancelled') return booking;
      if (!booking.canCancel) throw new TravelError(409, 'cancellation_blocked', 'This stay is inside the cancellation window or has ended.');
      this.db.prepare('UPDATE travel_bookings SET cancelled_at=?, cancelled_by=? WHERE id=?')
        .run(now.toISOString(), member, id);
      const review = this.db.prepare('SELECT deposit_json FROM travel_booking_reviews WHERE id=?').get(id);
      if (typeof review?.deposit_json === 'string') {
        const deposit = JSON.parse(review.deposit_json) as DemoDeposit;
        this.db.prepare('INSERT INTO travel_demo_settlements VALUES (?, ?, ?, ?, ?)')
          .run(id, 'refunded', deposit.total, 0, now.toISOString());
      }
      return this.myBooking(member, id, now);
    });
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

  publish(memberKey: string, input: PublishAvailability, requestKey: string, terms?: TermsAcceptance) {
    return this.transaction(() => {
      const eligibility = this.eligibility(memberKey);
      if (!eligibility) throw new TravelError(403, 'ineligible', unavailableRoom);
      this.requireTravelAccess(memberKey);
      this.requireTerms(terms);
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
        if (!this.listing(previous.id)?.withdrawn_at) this.saveHostAcceptance(previous, this.now().toISOString());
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
      this.saveHostAcceptance(row, this.now().toISOString());
      return { stay: this.stay(row)!, created: true };
    });
  }
}
