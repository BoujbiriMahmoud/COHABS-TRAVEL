import { StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, Divider, EmptyState, ListRow, LoadingState, Screen, Status, theme } from '../../design-system';
import { isUnsupported, travelApi } from './api';
import type { Booking } from './model';
import { StayOperationsPanel, StayOverview, useStayExtras } from './stay/StayOperationsPanel';
import { CancelBookingPanel, CancellationTerms } from './StayActions';
import { bookingStatusLabel, bookingTone, participantLine } from './travel-format';
import { HouseCover, StayDates } from './TravelStayCard';
import { useTravelQuery } from './useTravelQuery';

export function BookingDetailScreen({ id, created, onBack, onOpenStay }: {
  id: string;
  created: boolean;
  onBack: () => void;
  onOpenStay: (id: string) => void;
}) {
  const { state, retry } = useTravelQuery('booking:' + id, () => travelApi.booking(id), 5000);

  if (state.status !== 'ready') {
    const missing = state.status === 'error' && state.error.code === 'booking_not_found';
    const unsupported = state.status === 'error' && isUnsupported(state.error);
    return (
      <Screen testID="travel-booking-detail-screen" onRefresh={retry}>
        <AppHeader title="Booking" onBack={onBack} backLabel="Back to Travel" />
        {state.status === 'loading' ? <LoadingState label="Loading booking" /> : null}
        {state.status === 'error' ? (
          <Card tone={missing || unsupported ? 'soft' : 'base'}>
            <EmptyState icon={missing || unsupported ? 'calendar-clear-outline' : 'cloud-offline-outline'}
              title={missing ? 'Booking unavailable' : unsupported ? 'Bookings aren’t available yet' : 'Couldn’t load this booking'}
              description={missing ? 'This booking isn’t available to your demo account.'
                : unsupported ? 'This Travel service doesn’t support bookings yet.' : state.error.message}
              action={missing || unsupported ? <Button title="Back to Travel" onPress={onBack} />
                : <Button title="Retry" onPress={retry} />} />
          </Card>
        ) : null}
      </Screen>
    );
  }

  return <BookingContent booking={state.data} created={created} refreshing={state.refreshing} onRefresh={retry}
    onBack={onBack} onOpenStay={onOpenStay} />;
}

function BookingContent({ booking, created, refreshing, onRefresh, onBack, onOpenStay }: {
  booking: Booking;
  created: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onBack: () => void;
  onOpenStay: (id: string) => void;
}) {
  const extras = useStayExtras(booking);
  const { house } = booking;
  const traveler = booking.role === 'traveler';
  return (
    <Screen testID="travel-booking-detail-screen" onRefresh={onRefresh} refreshing={refreshing}>
      <AppHeader title={traveler ? 'Your stay in ' + house.city : 'Guest in your room'} eyebrow={house.city}
        onBack={onBack} backLabel="Back to Travel" />
      <StayOverview booking={booking} created={created} extras={extras} />
      <Card testID="travel-booking-detail">
        <HouseCover house={house} gallery />
        <View style={styles.text}>
          <AppText variant="title">{house.name}</AppText>
          <AppText tone="muted">{house.city} · {house.district}</AppText>
          <AppText variant="small" tone="muted">{participantLine(booking)}</AppText>
        </View>
        <Status label={bookingStatusLabel[booking.status]} tone={bookingTone(booking.status)} />
        <StayDates range={booking} nights={booking.nights} />
        <Divider />
        <CancellationTerms booking={booking} />
        <Divider />
        <CancelBookingPanel booking={booking} refreshing={refreshing} />
      </Card>
      <StayOperationsPanel booking={booking} extras={extras} />
      <Card>
        <ListRow title={traveler ? 'View the published stay' : 'View your availability'} icon="home-outline"
          onPress={() => onOpenStay(booking.availabilityId)} testID="booking-open-stay" />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { gap: theme.spacing.xs },
});
