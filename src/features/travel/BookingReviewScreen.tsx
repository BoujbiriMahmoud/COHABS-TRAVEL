import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, Divider, EmptyState, LoadingState, Screen, SectionHeading, theme } from '../../design-system';
import { refreshTravelData, TravelApiError, travelApi } from './api';
import type { Booking } from './model';
import type { BookingReview, TermsDocument } from './scenario2-model';
import { DraftBanner, TermsAcceptance, useTermsAcceptance } from './terms/TermsAcceptance';
import { formatInstant, formatLocalTime, formatMoney } from './travel-format';
import { HouseCover, StayDates } from './TravelStayCard';
import { useTravelQuery } from './useTravelQuery';

async function loadReview(id: string) {
  const [review, terms] = await Promise.all([travelApi.review(id), travelApi.terms()]);
  return { review, terms };
}

function Line({ label, value, note, strong = false, testID }: { label: string; value: string; note?: string; strong?: boolean; testID?: string }) {
  return (
    <View style={styles.line} testID={testID}>
      <View style={styles.flex}>
        <AppText variant={strong ? 'subtitle' : 'body'}>{label}</AppText>
        {note ? <AppText variant="small" tone="muted">{note}</AppText> : null}
      </View>
      <AppText variant={strong ? 'subtitle' : 'body'}>{value}</AppText>
    </View>
  );
}

export function BookingReviewScreen({ id, onBack, onOpenTerms, onConfirmed, onOpenBooking }: {
  id: string;
  onBack: () => void;
  onOpenTerms: () => void;
  onConfirmed: (booking: Booking) => void;
  onOpenBooking: (id: string) => void;
}) {
  const { state, retry } = useTravelQuery('review:' + id, () => loadReview(id));

  if (state.status !== 'ready') {
    const missing = state.status === 'error' && state.error.code === 'review_not_found';
    return (
      <Screen testID="booking-review-screen">
        <AppHeader title="Review booking" onBack={onBack} backLabel="Back to stay" />
        {state.status === 'loading' ? <LoadingState label="Loading your booking review" /> : null}
        {state.status === 'error' ? (
          <Card>
            <EmptyState icon={missing ? 'calendar-clear-outline' : 'cloud-offline-outline'}
              title={missing ? 'This review is unavailable' : 'Couldn’t load the review'}
              description={missing ? 'Start again from the stay.' : state.error.message}
              action={missing ? <Button title="Back to stay" onPress={onBack} /> : <Button title="Retry" onPress={retry} />} />
          </Card>
        ) : null}
      </Screen>
    );
  }

  return (
    <ReviewContent review={state.data.review} terms={state.data.terms} refreshing={state.refreshing} reload={retry}
      onBack={onBack} onOpenTerms={onOpenTerms} onConfirmed={onConfirmed} onOpenBooking={onOpenBooking} />
  );
}

function ReviewContent({ review, terms, refreshing, reload, onBack, onOpenTerms, onConfirmed, onOpenBooking }: {
  review: BookingReview;
  terms: TermsDocument;
  refreshing: boolean;
  reload: () => void;
  onBack: () => void;
  onOpenTerms: () => void;
  onConfirmed: (booking: Booking) => void;
  onOpenBooking: (id: string) => void;
}) {
  const { house, deposit } = review;
  const { accepted, setAccepted } = useTermsAcceptance('review:' + review.id, terms);
  const [funding, setFunding] = useState<'succeed' | 'decline'>('succeed');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const [declined, setDeclined] = useState(false);
  const busy = useRef(false);

  const termsChanged = review.termsVersion !== terms.version || review.termsChecksum !== terms.checksum;
  const open = review.status === 'pending_confirmation';
  const datesTaken = error?.code === 'room_booking_conflict' || error?.code === 'traveler_booking_conflict';
  const canConfirm = open && accepted && !termsChanged && !datesTaken && !pending && !refreshing;
  const cutoffHours = terms.demoPolicy.cancelMoreThanHoursBeforeCheckIn;
  const deadline = new Date(Date.parse(review.checkInAt) - cutoffHours * 3_600_000).toISOString();

  async function confirm() {
    if (!canConfirm || busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setDeclined(false);
    try {
      const result = await travelApi.confirmReview(review.id, {
        terms: { accepted: true, version: terms.version, checksum: terms.checksum }, simulatedFunding: funding,
      });
      if (result.booking && result.booking.status === 'confirmed') {
        refreshTravelData();
        onConfirmed(result.booking);
        return;
      }
      setDeclined(true);
      reload();
    } catch (failure) {
      const problem = failure instanceof TravelApiError
        ? failure : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
      setError(problem);
      if (problem.code === 'terms_superseded') setAccepted(false);
      if (['room_booking_conflict', 'traveler_booking_conflict'].includes(problem.code)) refreshTravelData();
      if (['terms_superseded', 'review_expired', 'host_terms_required'].includes(problem.code)) {
        reload();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Screen testID="booking-review-screen">
      <AppHeader title="Review booking" eyebrow={house.city} onBack={onBack} backLabel="Back to stay" />
      <Card testID="booking-review">
        <HouseCover house={house} gallery />
        <View style={styles.text}>
          <AppText variant="label" tone="accent">Destination · {house.city}</AppText>
          <AppText variant="title">{house.name}</AppText>
          <AppText tone="muted">{house.district}</AppText>
        </View>
        <StayDates range={review} nights={review.nights} />
        <Divider />
        <Line label="Check-in" value={'From ' + formatLocalTime(review.checkInAt, house.timezone)}
          note={formatInstant(review.checkInAt, house.timezone)} testID="review-check-in" />
        <Line label="Checkout" value={'By ' + formatLocalTime(review.checkoutAt, house.timezone)}
          note={formatInstant(review.checkoutAt, house.timezone)} testID="review-checkout" />
        <AppText variant="small" tone="muted">Host details and access instructions are shared only after confirmation.</AppText>
      </Card>

      <View style={styles.section}>
        <SectionHeading title="Deposit" subtitle="Simulated amounts from the Travel service · no real payment" />
        <Card testID="review-deposit">
          <Line label="Security hold" value={formatMoney(deposit.securityHold)} note="Refundable after inspection" testID="review-security-hold" />
          <Line label="Booking fee" value={formatMoney(deposit.bookingFee)} note="Cohabs Travel booking fee" />
          <Line label="Cleaning fee" value={formatMoney(deposit.cleaningFee)} note="Turnover cleaning" />
          <Line label="Optional insurance" value={deposit.insuranceFee ? formatMoney(deposit.insuranceFee) : 'Not added'}
            note={deposit.insuranceFee ? 'Simulated stay protection' : 'Chosen before this review'} testID="review-insurance" />
          <Divider />
          <Line label="Total deposit" value={formatMoney(deposit.total)} strong testID="review-total" />
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeading title="Cancellation policy" />
        <Card>
          <AppText testID="review-cancellation">
            Cancel before {formatInstant(deadline, house.timezone)} ({cutoffHours} hours before check-in) for a full refund of the
            simulated deposit.
          </AppText>
          <AppText variant="small" tone="muted">
            Late checkout costs {formatMoney(terms.demoPolicy.lateCheckoutFeeCentsPerStartedHour)} per started hour, deducted from the security hold.
          </AppText>
        </Card>
      </View>

      {review.status === 'expired' ? (
        <Card tone="soft" testID="review-expired">
          <AppText variant="subtitle">This review expired</AppText>
          <AppText tone="muted">Nothing was booked or charged. Choose your dates again to start a new review.</AppText>
          <Button title="Back to stay" onPress={onBack} />
        </Card>
      ) : null}
      {review.status === 'confirmed' ? (
        <Card tone="soft">
          <AppText variant="subtitle">This booking is already confirmed.</AppText>
          <Button title="View booking" onPress={() => onOpenBooking(review.id)} />
        </Card>
      ) : null}

      {open ? (
        <>
          <Card testID="review-hold">
            <AppText>
              Review by {formatInstant(review.expiresAt, house.timezone)}. The first resident to confirm with an approved simulated
              deposit secures the dates.
            </AppText>
          </Card>
          <View style={styles.demo} testID="funding-choice">
            <AppText variant="label" tone="muted">Demo only · simulated deposit result</AppText>
            <View style={styles.row}>
              {([['succeed', 'Deposit approved'], ['decline', 'Deposit declined']] as const).map(([value, title]) => (
                <Pressable key={value} accessibilityRole="button" aria-selected={funding === value} disabled={pending}
                  aria-disabled={pending} onPress={() => setFunding(value)} testID={'funding-' + value}
                  style={[styles.pill, funding === value && styles.pillActive]}>
                  <AppText variant="small" style={funding === value ? styles.pillTextActive : undefined}>{title}</AppText>
                </Pressable>
              ))}
            </View>
          </View>
          <DraftBanner terms={terms} />
          {termsChanged ? (
            <Card tone="soft" testID="review-terms-changed">
              <AppText>The terms changed after this review started. Start a new review to accept the current version.</AppText>
              <Button title="Back to stay" onPress={onBack} />
            </Card>
          ) : null}
          {declined ? (
            <Card testID="review-declined">
              <AppText accessibilityRole="alert" accessibilityLiveRegion="polite">
                The simulated deposit was declined. Your booking isn’t confirmed and nothing was charged. You can try again until
                the review expires.
              </AppText>
            </Card>
          ) : null}
          {error ? (
            <Card>
              <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" testID="review-error">{error.message}</AppText>
              {datesTaken ? <Button title="Choose other dates" onPress={onBack} /> : null}
            </Card>
          ) : null}
          {pending ? <LoadingState label="Confirming your booking" /> : null}
          <View style={styles.decision}>
            <Line label="Total deposit" value={formatMoney(deposit.total)} note={review.nights + (review.nights === 1 ? ' night · ' : ' nights · ') + house.name} strong />
          </View>
          <TermsAcceptance terms={terms} accepted={accepted} onChange={setAccepted} onOpenTerms={onOpenTerms}
            disabled={termsChanged || pending} />
          <Button title="Confirm booking" onPress={confirm} disabled={!canConfirm} testID="review-confirm" />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  text: { gap: theme.spacing.xs },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  demo: { gap: theme.spacing.sm },
  pill: {
    minHeight: theme.layout.touchTarget, justifyContent: 'center', paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.pill, borderWidth: 1, borderColor: theme.colors.line,
  },
  pillActive: { backgroundColor: theme.colors.tint, borderColor: theme.colors.tint },
  pillTextActive: { color: theme.colors.positive, fontWeight: '700' },
  decision: {
    paddingTop: theme.spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.line,
  },
});
