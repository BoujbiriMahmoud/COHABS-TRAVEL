import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingState, theme } from '../../design-system';
import { refreshTravelData, TravelApiError, travelApi } from './api';
import type { AvailabilityDetail, Booking } from './model';
import { CANCELLATION_CLOSED, formatInstant, formatRange } from './travel-format';

export function failureOf(error: unknown) {
  return error instanceof TravelApiError ? error : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
}

/** Inline confirmation: works the same on web, iOS and Android, unlike native alerts. */
export function ConfirmPanel({ title, description, confirmLabel, keepLabel, pending, pendingLabel, onConfirm, onKeep, testID }: {
  title: string;
  description: string;
  confirmLabel: string;
  keepLabel: string;
  pending: boolean;
  pendingLabel: string;
  onConfirm: () => void;
  onKeep: () => void;
  testID: string;
}) {
  return (
    <Card tone="soft" testID={testID}>
      <AppText variant="subtitle" accessibilityRole="header">{title}</AppText>
      <AppText>{description}</AppText>
      {pending ? <LoadingState label={pendingLabel} /> : null}
      <View style={styles.row}>
        <Button title={keepLabel} variant="secondary" onPress={onKeep} disabled={pending} testID={testID + '-keep'} />
        <Button title={confirmLabel} onPress={onConfirm} disabled={pending} testID={testID + '-confirm'} />
      </View>
    </Card>
  );
}

function Notice({ children, testID, alert = false }: { children: string; testID: string; alert?: boolean }) {
  return (
    <AppText accessibilityLiveRegion="polite" accessibilityRole={alert ? 'alert' : undefined} testID={testID}>{children}</AppText>
  );
}

export function CancellationTerms({ booking }: { booking: Booking }) {
  const deadline = formatInstant(booking.cancellationDeadline, booking.house.timezone);
  return (
    <View style={styles.stack}>
      <AppText variant="small" tone="muted">Check-in</AppText>
      <AppText testID="booking-check-in-at">{formatInstant(booking.checkInAt, booking.house.timezone)}</AppText>
      <AppText variant="small" tone="muted">Cancellation deadline</AppText>
      <AppText testID="booking-deadline">{deadline}</AppText>
      <AppText variant="small" tone="muted">
        Times are local to {booking.house.city}. Cancellation closes 48 hours before check-in.
      </AppText>
    </View>
  );
}

/** Cancel a confirmed booking. The API decides whether cancellation is allowed; this never overrides it. */
export function CancelBookingPanel({ booking, refreshing }: { booking: Booking; refreshing: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const busy = useRef(false);

  async function cancel() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await travelApi.cancelBooking(booking.id);
      if (result.status !== 'cancelled') {
        throw new TravelApiError({ code: 'not_confirmed', message: 'Travel didn’t confirm the cancellation. Refresh and try again.' });
      }
      setCancelled(true);
      setConfirming(false);
      refreshTravelData();
    } catch (failure) {
      const problem = failureOf(failure);
      setError(problem);
      if (problem.code === 'cancellation_blocked' || problem.code === 'booking_not_found') {
        setConfirming(false);
        refreshTravelData();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const success = cancelled ? <Card tone="soft"><Notice testID="cancel-success">Booking cancelled. The dates are available again.</Notice></Card> : null;
  if (booking.status === 'cancelled' || cancelled) {
    return <View style={styles.stack}>{success}<AppText tone="muted" testID="cancel-state">This booking was cancelled.</AppText></View>;
  }
  if (booking.status === 'completed') return <AppText tone="muted" testID="cancel-state">This stay has ended.</AppText>;
  if (!booking.canCancel || error?.code === 'cancellation_blocked') {
    return (
      <View style={styles.stack} testID="cancel-blocked">
        <Button title="Cancel booking" onPress={() => undefined} disabled variant="secondary" testID="cancel-booking" />
        <AppText>{CANCELLATION_CLOSED}</AppText>
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      {confirming ? (
        <ConfirmPanel testID="cancel-confirmation" title="Cancel this booking?"
          description={`${formatRange(booking)} at ${booking.house.name}. The dates become available to other residents again. This can’t be undone.`}
          confirmLabel="Cancel booking" keepLabel="Keep booking" pending={pending} pendingLabel="Cancelling booking"
          onConfirm={cancel} onKeep={() => { setConfirming(false); setError(null); }} />
      ) : (
        <Button title="Cancel booking" variant="secondary" disabled={refreshing} testID="cancel-booking"
          onPress={() => { setConfirming(true); setError(null); }} />
      )}
      {error ? <Notice alert testID="cancel-error">{error.message}</Notice> : null}
    </View>
  );
}

const withdrawalReasons: Record<NonNullable<AvailabilityDetail['withdrawalBlockedReason']>, string> = {
  confirmed_booking: 'This availability has a confirmed booking, so it can’t be withdrawn. Cancel the booking first if your plans change.',
  pending_review: 'A resident is reviewing a booking for these dates, so you can’t withdraw right now. Try again once the hold ends.',
  withdrawn: 'You withdrew this availability. Residents can no longer book it.',
  closed: 'These dates have passed, so there’s nothing to withdraw.',
};

/** Withdraw an owner's unbooked availability, only when the API offers the action. */
export function WithdrawPanel({ detail, refreshing }: { detail: AvailabilityDetail; refreshing: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const [withdrawn, setWithdrawn] = useState(false);
  const busy = useRef(false);

  async function withdraw() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await travelApi.withdraw(detail.stay.id);
      if (result.publicationStatus !== 'withdrawn') {
        throw new TravelApiError({ code: 'not_confirmed', message: 'Travel didn’t confirm the withdrawal. Refresh and try again.' });
      }
      setWithdrawn(true);
      setConfirming(false);
      refreshTravelData();
    } catch (failure) {
      const problem = failureOf(failure);
      setError(problem);
      if (problem.code === 'withdrawal_blocked' || problem.code === 'availability_not_found') {
        setConfirming(false);
        refreshTravelData();
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const success = withdrawn ? <Card tone="soft"><Notice testID="withdraw-success">Availability withdrawn.</Notice></Card> : null;
  if (withdrawn || !detail.actions.includes('withdraw')) {
    return (
      <View style={styles.stack} testID="withdraw-blocked">
        {success}
        {detail.withdrawalBlockedReason ? <AppText tone="muted">{withdrawalReasons[detail.withdrawalBlockedReason]}</AppText> : null}
        {error && !withdrawn ? <Notice alert testID="withdraw-error">{error.message}</Notice> : null}
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      {confirming ? (
        <ConfirmPanel testID="withdraw-confirmation" title="Withdraw this availability?"
          description={`Residents will no longer be able to book ${formatRange(detail.stay)}. Your publication history is kept.`}
          confirmLabel="Withdraw" keepLabel="Keep published" pending={pending} pendingLabel="Withdrawing availability"
          onConfirm={withdraw} onKeep={() => { setConfirming(false); setError(null); }} />
      ) : (
        <Button title="Withdraw availability" variant="secondary" disabled={refreshing} testID="withdraw-availability"
          onPress={() => { setConfirming(true); setError(null); }} />
      )}
      {error ? <Notice alert testID="withdraw-error">{error.message}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
