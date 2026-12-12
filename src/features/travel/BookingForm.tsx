import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, LoadingState, SectionHeading, theme } from '../../design-system';
import { refreshTravelData, requestKey, TravelApiError, travelApi } from './api';
import { bookingBounds, bookingProblem, canCheckIn, isTakenNight, rangeContaining, type BookingWindow } from './booking-dates';
import { DateCalendar } from './DateCalendar';
import { addDays, formatDate, nightLabel, nightsBetween, type AvailabilityDetail } from './model';
import type { BookingReview } from './scenario2-model';
import { Checkbox } from './terms/TermsAcceptance';
import { formatInstant } from './travel-format';

// Responses that mean the listing changed underneath the resident: refresh it and keep the chosen dates.
const refreshCodes = new Set([
  'availability_not_found', 'outside_availability', 'room_booking_conflict', 'traveler_booking_conflict', 'own_room',
  'host_terms_required', 'listing_closed',
]);

const longDate = { day: 'numeric', month: 'long', year: 'numeric' } as const;

export function BookingForm({ detail, window, refreshing, onReviewed }: {
  detail: AvailabilityDetail;
  window: BookingWindow;
  refreshing: boolean;
  onReviewed: (review: BookingReview) => void;
}) {
  const { stay } = detail;
  const [startDate, setStartDate] = useState('');
  const [checkoutDate, setCheckoutDate] = useState('');
  const [picker, setPicker] = useState<'check-in' | 'checkout' | null>(null);
  const [pending, setPending] = useState(false);
  const [insurance, setInsurance] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const submitting = useRef(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  // The review this form last opened. The server counts its hold as taken nights, so the same request resumes it.
  const [held, setHeld] = useState<{ payload: string; review: BookingReview } | null>(null);

  const bounds = bookingBounds(window);
  const range = { startDate, checkoutDate };
  const payload = stay.id + '/' + startDate + '/' + checkoutDate + '/' + insurance;
  const resuming = held?.payload === payload;
  const problem = startDate && checkoutDate && !resuming ? bookingProblem(range, window) : null;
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
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: requestKey() };
    try {
      // Creates a short review hold, not a booking. Confirmation happens on the review screen.
      let review = await travelApi.book(stay.id, { ...range, insurance }, attempt.current.key);
      if (review.status === 'expired') {
        // The earlier hold for this request ran out: the resident asked again, so start a new review.
        attempt.current = { payload, key: requestKey() };
        review = await travelApi.book(stay.id, { ...range, insurance }, attempt.current.key);
      }
      setHeld({ payload, review });
      refreshTravelData();
      onReviewed(review);
    } catch (failure) {
      const problemResponse = failure instanceof TravelApiError
        ? failure : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
      if (problemResponse.code === 'request_conflict') attempt.current = null;
      if (resuming) setHeld(null);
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
      <Card>
        <View style={styles.option}>
          <Checkbox checked={insurance} onChange={(value) => { setError(null); setInsurance(value); }}
            disabled={pending} label="Add optional stay insurance" testID="booking-insurance" />
          <View style={styles.optionText}>
            <AppText variant="subtitle">Add optional stay insurance</AppText>
            <AppText variant="small" tone="muted">
              Simulated for the demo. Cohabs sets the amount, and you’ll see it in your deposit before you confirm.
            </AppText>
          </View>
        </View>
      </Card>
      <AppText variant="small" tone="muted">
        Next you’ll review the deposit, the cancellation policy and the Terms & Conditions. Nothing is booked until you
        confirm. You can cancel until 48 hours before check-in.
      </AppText>
      {pending ? <LoadingState label="Preparing your booking review" /> : null}
      {refreshing && !pending ? <LoadingState label="Updating availability" /> : null}
      {resuming && held ? (
        <AppText variant="small" tone="muted" testID="booking-held">
          These dates are held for your booking review until {formatInstant(held.review.expiresAt, stay.house.timezone)}.
        </AppText>
      ) : null}
      <Button title={resuming ? 'Continue review' : 'Review booking'} onPress={submit} disabled={disabled} testID="booking-submit" />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  optionText: { flex: 1, minWidth: 0, gap: theme.spacing.xs },
});
