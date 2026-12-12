export const MIN_STAY_NIGHTS = 1;
export const MAX_STAY_NIGHTS = 14;

export type DateRange = { startDate: string; checkoutDate: string };
export type Conflict = DateRange & { kind: 'availability' | 'booking' };

export type House = {
  houseId: string;
  name: string;
  city: string;
  district: string;
  timezone: string;
};

export type HouseMedia = { houseId: string; coverUrl: string | null; galleryUrls: string[] };
export type TravelHouse = House & { media: HouseMedia };
export type RoomAttributes = {
  category: string;
  surface: number | null;
  bathroom: string | null;
  hasBalcony: boolean;
};

export type AvailabilityLimits = {
  today: string;
  timezone: string;
  earliestCheckIn: string;
  latestCheckout: string;
  minNights: number;
  maxNights: number;
  conflicts: Conflict[];
};

export type MyRoom =
  | { eligible: true; house: TravelHouse; room: RoomAttributes & { label: string }; limits: AvailabilityLimits }
  | { eligible: false; reason: string };

export type TravelStay = DateRange & {
  id: string;
  house: TravelHouse;
  room: RoomAttributes;
  nights: number;
  source: 'demo-seed' | 'demo-resident';
};

export type Marketplace = { offers: TravelStay[]; mine: TravelStay[] };
export type PublishAvailability = DateRange & { hostingConfirmed: boolean };
export type Problem = { code: string; message: string; field?: keyof PublishAvailability | 'Idempotency-Key' };

export const demoDisplayNames = {
  'demo-brussels': 'Paul Publisher',
  'demo-paris': 'Broke Booker',
  'demo-london': 'Alex Allrounder',
} as const;
export type DemoPersona = keyof typeof demoDisplayNames | 'demo-milan-neighbour';
export type DemoSession = { token: string; mode: 'synthetic-demo'; persona: DemoPersona };
export type DemoProfile = { persona: DemoPersona; house: string; city: string };
export type MyResidence = { displayName: string; assignment: MyRoom };
export type BookingStatus = 'confirmed' | 'cancelled' | 'completed';
export type AvailabilityStatus = 'available' | 'booked' | 'cancelled' | 'completed' | 'expired';
export type Booking = DateRange & {
  id: string;
  availabilityId: string;
  house: TravelHouse;
  nights: number;
  status: BookingStatus;
  role: 'host' | 'traveler';
  otherParticipant: { displayName: string };
  checkInAt: string;
  cancellationDeadline: string;
  canCancel: boolean;
  cancellationBlockedReason: 'deadline_passed' | 'cancelled' | 'completed' | null;
};
export type AvailabilityDetail = {
  stay: TravelStay;
  status: AvailabilityStatus;
  publicationStatus: 'published' | 'withdrawn';
  roomLabel: string | null;
  bookingStatus: 'unbooked' | 'partially_booked' | 'fully_booked';
  bookedDates: DateRange[];
  remainingDates: DateRange[];
  limits: { minNights: number; maxNights: number };
  bookings: Booking[];
  actions: ('book' | 'withdraw' | 'cancel_booking' | 'accept_hosting_terms')[];
  withdrawalBlockedReason: 'confirmed_booking' | 'pending_review' | 'withdrawn' | 'closed' | null;
};

const DAY_MS = 86_400_000;
const isoPattern = /^\d{4}-\d{2}-\d{2}$/;

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !isoPattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function nightsBetween(startDate: string, checkoutDate: string) {
  return (Date.parse(`${checkoutDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / DAY_MS;
}

export function localDate(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}

export function overlaps(first: DateRange, second: DateRange) {
  return first.startDate < second.checkoutDate && second.startDate < first.checkoutDate;
}

export function hasAvailableNight(limits: AvailabilityLimits) {
  let date = limits.earliestCheckIn;
  for (const conflict of [...limits.conflicts].sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    if (conflict.startDate > date) break;
    if (conflict.checkoutDate > date) date = conflict.checkoutDate;
  }
  return date < limits.latestCheckout;
}

export function validateRange(range: DateRange, limits: AvailabilityLimits): Problem | null {
  const { startDate, checkoutDate } = range;
  if (!isDateOnly(startDate) || !isDateOnly(checkoutDate)) {
    return {
      code: 'invalid_date', message: 'Select valid check-in and checkout dates.',
      field: isDateOnly(startDate) ? 'checkoutDate' : 'startDate',
    };
  }
  if (checkoutDate <= startDate) {
    return { code: 'date_order', message: 'Checkout must be at least one night after check-in.', field: 'checkoutDate' };
  }
  if (startDate < limits.earliestCheckIn) {
    return { code: 'too_early', message: 'Choose check-in from today or later within your lease.', field: 'startDate' };
  }
  if (checkoutDate > limits.latestCheckout) {
    return { code: 'lease_coverage', message: 'Choose a checkout within your lease dates.', field: 'checkoutDate' };
  }
  if (nightsBetween(startDate, checkoutDate) > limits.maxNights) {
    return { code: 'stay_limit', message: `Choose a stay of ${limits.maxNights} nights or fewer.`, field: 'checkoutDate' };
  }
  const conflict = limits.conflicts.find((item) => overlaps(range, item));
  if (conflict) {
    return conflict.kind === 'booking'
      ? { code: 'booking_conflict', message: 'These dates overlap with a confirmed booking. Choose different dates.' }
      : { code: 'availability_conflict', message: 'You already published overlapping dates. Choose a different range.' };
  }
  return null;
}

export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00.000Z`));
}

export function nightLabel(nights: number) {
  return `${nights} ${nights === 1 ? 'night' : 'nights'}`;
}
