import { addDays, isDateOnly, nightsBetween, overlaps, type DateRange } from './model';

/**
 * Client-side guidance for choosing booking dates. It only disables dates the API would reject; the API remains the
 * authority and its response is always shown when it disagrees.
 */
export type BookingWindow = {
  remaining: DateRange[];
  minNights: number;
  maxNights: number;
  travelerEarliest: string | null;
  travelerLatestCheckout: string | null;
  travelerBookings: DateRange[];
};

export type DateProblem = { code: string; message: string };

export function rangeContaining(date: string, remaining: DateRange[]) {
  return remaining.find((range) => range.startDate <= date && date < range.checkoutDate) ?? null;
}

export function bookingProblem(range: DateRange, window: BookingWindow): DateProblem | null {
  const { startDate, checkoutDate } = range;
  if (!isDateOnly(startDate) || !isDateOnly(checkoutDate)) return { code: 'invalid_date', message: 'Select valid check-in and checkout dates.' };
  if (checkoutDate <= startDate) return { code: 'date_order', message: 'Checkout must be at least one night after check-in.' };
  const available = rangeContaining(startDate, window.remaining);
  if (!available) return { code: 'unavailable', message: 'These dates are no longer available. Choose different dates.' };
  if (checkoutDate > available.checkoutDate) {
    return { code: 'outside_availability', message: 'Choose dates within one available period.' };
  }
  const nights = nightsBetween(startDate, checkoutDate);
  if (nights > window.maxNights) return { code: 'stay_limit', message: `Choose a stay of ${window.maxNights} nights or fewer.` };
  if (nights < window.minNights) return { code: 'stay_limit', message: `Choose a stay of at least ${window.minNights} night.` };
  if (window.travelerEarliest && startDate < window.travelerEarliest) {
    return { code: 'too_early', message: 'Choose a check-in from today or later within your lease.' };
  }
  if (window.travelerLatestCheckout && checkoutDate > window.travelerLatestCheckout) {
    return { code: 'traveler_lease_coverage', message: 'Choose a checkout within your lease.' };
  }
  if (window.travelerBookings.some((booking) => overlaps(range, booking))) {
    return { code: 'traveler_booking_conflict', message: 'You already have a booking during these dates.' };
  }
  return null;
}

export function canCheckIn(date: string, window: BookingWindow) {
  return !bookingProblem({ startDate: date, checkoutDate: addDays(date, 1) }, window);
}

/** A night that is already taken, either by this room's bookings or by the traveler's own stays. */
export function isTakenNight(date: string, taken: DateRange[]) {
  return taken.some((range) => range.startDate <= date && date < range.checkoutDate);
}

export function bookingBounds(window: BookingWindow) {
  if (!window.remaining.length) return null;
  const starts = window.remaining.map((range) => range.startDate).sort();
  const ends = window.remaining.map((range) => range.checkoutDate).sort();
  return { earliest: starts[0], latestCheckIn: addDays(ends[ends.length - 1], -1) };
}
