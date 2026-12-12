import { StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, Divider, EmptyState, ListRow, LoadingState, Screen, SectionHeading, Status, theme } from '../../design-system';
import { useResident } from '../resident/ResidentContext';
import { isUnsupported, travelApi } from './api';
import type { BookingWindow } from './booking-dates';
import { BookingForm } from './BookingForm';
import { nightLabel, nightsBetween, type AvailabilityDetail, type Booking, type DateRange } from './model';
import type { BookingReview } from './scenario2-model';
import { CancelBookingPanel, CancellationTerms, WithdrawPanel } from './StayActions';
import { HostTermsPanel } from './terms/HostTermsPanel';
import {
  availabilityStatusLabel, availabilityTone, bookingStatusLabel, bookingTone, coverageLabel, formatRange, participantLine,
} from './travel-format';
import { HouseCover, RoomDetails, StayDates } from './TravelStayCard';
import { useTravelQuery } from './useTravelQuery';

async function loadStay(id: string) {
  const detail = await travelApi.availability(id);
  let travelerBookings: Booking[] = [];
  if (detail.actions.includes('book')) {
    // The traveler's own confirmed stays block overlapping dates in any destination.
    try {
      travelerBookings = (await travelApi.bookings()).filter((booking) => booking.role === 'traveler' && booking.status === 'confirmed');
    } catch (error) {
      if (!isUnsupported(error)) throw error;
    }
  }
  return { detail, travelerBookings };
}

const isOwner = (detail: AvailabilityDetail) =>
  detail.roomLabel !== null || detail.withdrawalBlockedReason !== null || detail.actions.includes('withdraw')
  || detail.bookings.some((booking) => booking.role === 'host');

export function AvailabilityDetailScreen({ id, onBack, onReviewed, onOpenBooking, onOpenTerms }: {
  id: string;
  onBack: () => void;
  onReviewed: (review: BookingReview) => void;
  onOpenBooking: (id: string) => void;
  onOpenTerms: () => void;
}) {
  const { state, retry } = useTravelQuery('availability:' + id, () => loadStay(id), 5000);
  const resident = useResident().state;

  if (state.status !== 'ready') {
    const missing = state.status === 'error' && state.error.code === 'availability_not_found';
    const unsupported = state.status === 'error' && isUnsupported(state.error);
    return (
      <Screen testID="travel-stay-detail-screen" onRefresh={retry}>
        <AppHeader title="Stay details" onBack={onBack} backLabel="Back to Travel" />
        {state.status === 'loading' ? <LoadingState label="Loading stay" /> : null}
        {state.status === 'error' ? (
          <Card tone={missing || unsupported ? 'soft' : 'base'}>
            <EmptyState icon={missing ? 'calendar-clear-outline' : unsupported ? 'construct-outline' : 'cloud-offline-outline'}
              title={missing ? 'This stay is no longer available' : unsupported ? 'Stay details aren’t available yet' : 'Couldn’t load this stay'}
              description={missing ? 'It may have been booked or withdrawn. Choose another stay.'
                : unsupported ? 'This Travel service doesn’t support stay details or booking yet.' : state.error.message}
              action={missing || unsupported ? <Button title="Back to Travel" onPress={onBack} />
                : <Button title="Retry" onPress={retry} />} />
          </Card>
        ) : null}
      </Screen>
    );
  }

  const { detail, travelerBookings } = state.data;
  const { stay } = detail;
  const owner = isOwner(detail);
  const assignment = resident.status === 'ready' ? resident.residence.assignment : null;
  const window: BookingWindow = {
    remaining: detail.remainingDates, minNights: detail.limits.minNights, maxNights: detail.limits.maxNights,
    travelerEarliest: assignment?.eligible ? assignment.limits.earliestCheckIn : null,
    travelerLatestCheckout: assignment?.eligible ? assignment.limits.latestCheckout : null,
    travelerBookings,
  };
  const myStays = detail.bookings.filter((booking) => booking.role === 'traveler');

  return (
    <Screen testID="travel-stay-detail-screen" onRefresh={retry} refreshing={state.refreshing}>
      <AppHeader title={stay.house.name} eyebrow={stay.house.city} subtitle={stay.house.district}
        onBack={onBack} backLabel="Back to Travel" />
      <Card testID="travel-stay-detail">
        <HouseCover house={stay.house} gallery />
        <View style={styles.statuses}>
          <Status label={detail.withdrawalBlockedReason === 'pending_review' ? 'Review in progress' : availabilityStatusLabel[detail.status]}
            tone={availabilityTone(detail.status)} />
          {detail.status !== 'booked' || detail.bookingStatus !== 'fully_booked' ? <Status label={coverageLabel[detail.bookingStatus]} /> : null}
          {owner ? <Status label={detail.publicationStatus === 'published' ? 'Published' : 'Withdrawn'} /> : null}
        </View>
        <AppText variant="small" tone="muted">Published dates</AppText>
        <StayDates range={stay} nights={stay.nights} />
        <Divider />
        <AppText variant="subtitle">{owner && detail.roomLabel ? 'Your room · ' + detail.roomLabel : 'Room'}</AppText>
        <RoomDetails room={stay.room} />
        {stay.source === 'demo-seed' ? <AppText tone="muted" variant="small">Demo availability</AppText> : null}
      </Card>

      {detail.bookingStatus !== 'unbooked' ? (
        <View style={styles.section}>
          <SectionHeading title="Dates" />
          <Card>
            <RangeList title="Still available" ranges={detail.remainingDates} testID="stay-remaining-dates" />
            <RangeList title="Booked" ranges={detail.bookedDates} testID="stay-booked-dates" />
          </Card>
        </View>
      ) : null}

      {owner ? (
        <View style={styles.section}>
          {detail.actions.includes('accept_hosting_terms') ? <HostTermsPanel detail={detail} onOpenTerms={onOpenTerms} /> : null}
          <SectionHeading title="Bookings" subtitle="Residents staying in your room" />
          {detail.bookings.length ? detail.bookings.map((booking) => (
            <BookingSummary key={booking.id} booking={booking} refreshing={state.refreshing} onOpen={() => onOpenBooking(booking.id)} />
          )) : (
            <Card tone="soft"><AppText tone="muted" testID="stay-no-bookings">No one has booked these dates yet.</AppText></Card>
          )}
          <SectionHeading title="Manage availability" />
          <Card>
            <WithdrawPanel detail={detail} refreshing={state.refreshing} />
          </Card>
        </View>
      ) : null}

      {!owner && myStays.length ? (
        <View style={styles.section}>
          <SectionHeading title="Your booking" />
          {myStays.map((booking) => (
            <BookingSummary key={booking.id} booking={booking} refreshing={state.refreshing} onOpen={() => onOpenBooking(booking.id)} />
          ))}
        </View>
      ) : null}

      {!owner && detail.actions.includes('book') ? (
        <BookingForm key={stay.id} detail={detail} window={window} refreshing={state.refreshing} onReviewed={onReviewed} />
      ) : null}
      {!owner && !detail.actions.includes('book') ? (
        <Card tone="soft" testID="stay-eligibility">
          <AppText variant="subtitle">Booking unavailable</AppText>
          <AppText tone="muted">{ineligibleReason(detail, assignment?.eligible === false ? assignment.reason : null)}</AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

function ineligibleReason(detail: AvailabilityDetail, leaseReason: string | null) {
  if (leaseReason) return leaseReason;
  if (detail.publicationStatus === 'withdrawn') return 'The host withdrew this availability.';
  if (detail.status === 'completed' || detail.status === 'expired') return 'These dates have passed.';
  if (!detail.remainingDates.length) return 'All dates for this stay are booked.';
  return 'This stay isn’t open for booking right now. The host may still need to accept the current Terms & Conditions.';
}

function RangeList({ title, ranges, testID }: { title: string; ranges: DateRange[]; testID: string }) {
  if (!ranges.length) return null;
  return (
    <View style={styles.stack} testID={testID}>
      <AppText variant="small" tone="muted">{title}</AppText>
      {ranges.map((range) => (
        <AppText key={range.startDate}>{formatRange(range)} · {nightLabel(nightsBetween(range.startDate, range.checkoutDate))}</AppText>
      ))}
    </View>
  );
}

function BookingSummary({ booking, refreshing, onOpen }: { booking: Booking; refreshing: boolean; onOpen: () => void }) {
  return (
    <Card testID="stay-booking">
      <ListRow title={formatRange(booking) + ' · ' + nightLabel(booking.nights)} subtitle={participantLine(booking)}
        icon="person-outline" onPress={onOpen} />
      <Status label={bookingStatusLabel[booking.status]} tone={bookingTone(booking.status)} />
      {booking.status === 'confirmed' ? <CancellationTerms booking={booking} /> : null}
      <CancelBookingPanel booking={booking} refreshing={refreshing} />
    </Card>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  stack: { gap: theme.spacing.xs },
  statuses: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
});
