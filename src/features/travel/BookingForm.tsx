import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, LoadingState, SectionHeading, theme } from '../../design-system';
import { refreshTravelData, requestKey, TravelApiError, travelApi } from './api';
import { bookingBounds, bookingProblem, canCheckIn, isTakenNight, rangeContaining, type BookingWindow } from './booking-dates';
import { DateCalendar } from './DateCalendar';
import { addDays, formatDate, nightLabel, nightsBetween, type AvailabilityDetail, type Booking } from './model';

// Responses that mean the listing changed underneath the resident: refresh it and keep the chosen dates.
const refreshCodes = new Set([
  'availability_not_found', 'outside_availability', 'room_booking_conflict', 'traveler_booking_conflict', 'own_room',
]);

const longDate = { day: 'numeric', month: 'long', year: 'numeric' } as const;

export function BookingForm({ detail, window, refreshing, onBooked }: {
  detail: AvailabilityDetail;
  window: BookingWindow;
  refreshing: boolean;
  onBooked: (booking: Booking) => void;
}) {
  const { stay } = detail;
  const [startDate, setStartDate] = useState('');
  const [checkoutDate, setCheckoutDate] = useState('');
  const [picker, setPicker] = useState<'check-in' | 'checkout' | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const submitting = useRef(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  const bounds = bookingBounds(window);
  const range = { startDate, checkoutDate };
  const problem = startDate && checkoutDate ? bookingProblem(range, window) : null;
  const nights = startDate && checkoutDate && !problem ? nightsBetween(startDate, checkoutDate) : 0;
  const period = startDate ? rangeContaining(startDate, window.remaining) : null;
  const longest = startDate ? addDays(startDate, window.maxNights) : '';
  const latestCheckout = period ? (longest < period.checkoutDate ? longest : period.checkoutDate) : '';
  const taken = [...detail.bookedDates, ...window.travelerBookings];

  function chooseStart(value: string) {
    setError(null);
    setStartDate(value);
    if (!checkoutDate || bookingProblem({ startDate: value, checkoutDate }, window)) setCheckoutDate(addDays(value, 1));
    setPicker('checkout');
  }

  function chooseCheckout(value: string) {
    setError(null);
    setCheckoutDate(value);
    setPicker(null);
  }

  const disabled = !startDate || !checkoutDate || !!problem || pending || refreshing;
  async function submit() {
    if (disabled || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    const payload = stay.id + '/' + startDate + '/' + checkoutDate;
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: requestKey() };
    try {
      const booking = await travelApi.book(stay.id, range, attempt.current.key);
      refreshTravelData();
      onBooked(booking);
    } catch (failure) {
      const problemResponse = failure instanceof TravelApiError
        ? failure : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
      if (problemResponse.code === 'request_conflict') attempt.current = null;
      setError(problemResponse);
      if (refreshCodes.has(problemResponse.code)) refreshTravelData();
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (!bounds) return null;
  const dateMessage = error?.message ?? problem?.message;
  return (
    <View style={styles.section} testID="booking-form">
      <SectionHeading title="Book this stay"
        subtitle={`${window.minNights}–${window.maxNights} nights within the available dates · ${stay.house.city} local dates`} />
      <Card>
        <ListRow title="Check-in" subtitle={startDate ? formatDate(startDate, longDate) : 'Select check-in'}
          icon="calendar-outline" expanded={picker === 'check-in'} testID="booking-check-in-field"
          onPress={() => setPicker(picker === 'check-in' ? null : 'check-in')} />
        <ListRow title="Checkout" subtitle={checkoutDate ? formatDate(checkoutDate, longDate) : 'Select checkout'}
          icon="calendar-outline" expanded={picker === 'checkout'} testID="booking-checkout-field"
          onPress={startDate ? () => setPicker(picker === 'checkout' ? null : 'checkout') : undefined} />
        {nights > 0 ? <AppText variant="subtitle" testID="booking-nights">{nightLabel(nights)}</AppText> : null}
        {dateMessage ? (
          <AppText accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined}
            testID={error ? 'booking-error' : 'booking-date-problem'}>{dateMessage}</AppText>
        ) : null}
      </Card>
      {picker === 'check-in' ? (
        <DateCalendar field="check-in" selected={startDate} earliest={bounds.earliest} latest={bounds.latestCheckIn}
          enabled={(date) => canCheckIn(date, window)} taken={(date) => isTakenNight(date, taken)} onSelect={chooseStart} />
      ) : null}
      {picker === 'checkout' && startDate && period ? (
        <DateCalendar key={startDate} field="checkout" selected={checkoutDate} earliest={addDays(startDate, 1)} latest={latestCheckout}
          enabled={(date) => !bookingProblem({ startDate, checkoutDate: date }, window)}
          taken={(date) => isTakenNight(addDays(date, -1), taken)} onSelect={chooseCheckout} />
      ) : null}
      {picker && taken.length ? (
        <AppText variant="small" tone="muted">Struck-through nights are already booked, by another resident or by you.</AppText>
      ) : null}
      <AppText variant="small" tone="muted">
        You can cancel until 48 hours before check-in. A stay that starts within 48 hours can’t be cancelled once booked.
      </AppText>
      {pending ? <LoadingState label="Booking your stay" /> : null}
      {refreshing && !pending ? <LoadingState label="Updating availability" /> : null}
      <Button title="Book stay" onPress={submit} disabled={disabled} testID="booking-submit" />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
});
