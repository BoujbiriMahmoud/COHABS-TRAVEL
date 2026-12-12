import { formatDate, type AvailabilityDetail, type AvailabilityStatus, type Booking, type BookingStatus, type DateRange } from './model';

export const CANCELLATION_CLOSED =
  'This stay can no longer be cancelled because check-in is less than 48 hours away or the cancellation deadline has passed.';

/** An API instant shown in the destination's timezone, for example "Sat 26 Dec 2026, 15:00 CET". */
export function formatInstant(iso: string, timezone: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      hourCycle: 'h23', timeZone: timezone, timeZoneName: 'short',
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  }
}

export function formatRange({ startDate, checkoutDate }: DateRange) {
  return formatDate(startDate, { day: 'numeric', month: 'short' }) + ' – '
    + formatDate(checkoutDate, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const availabilityStatusLabel: Record<AvailabilityStatus, string> = {
  available: 'Open for booking', booked: 'Fully booked', cancelled: 'Withdrawn', completed: 'Completed', expired: 'Expired',
};

export const coverageLabel: Record<AvailabilityDetail['bookingStatus'], string> = {
  unbooked: 'No bookings', partially_booked: 'Partly booked', fully_booked: 'Fully booked',
};

export const bookingStatusLabel: Record<BookingStatus, string> = {
  confirmed: 'Confirmed', cancelled: 'Cancelled', completed: 'Completed',
};

export function bookingTone(status: BookingStatus) {
  return status === 'confirmed' ? 'positive' as const : 'neutral' as const;
}

export function availabilityTone(status: AvailabilityStatus) {
  return status === 'available' ? 'positive' as const : status === 'booked' ? 'accent' as const : 'neutral' as const;
}

export function participantLine(booking: Booking) {
  return booking.role === 'traveler'
    ? 'Hosted by ' + booking.otherParticipant.displayName
    : booking.otherParticipant.displayName + ' is staying in your room';
}
