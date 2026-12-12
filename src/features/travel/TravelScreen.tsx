import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, EmptyState, Icon, LoadingState, Screen, SectionHeading, Status, theme } from '../../design-system';
import { isUnsupported, travelApi } from './api';
import type { AvailabilityDetail, Booking, Marketplace, TravelStay } from './model';
import { availabilityStatusLabel, availabilityTone, coverageLabel, formatRange } from './travel-format';
import { BookingCard, TravelStayCard } from './TravelStayCard';
import { CreditsCard } from './CreditsCard';
import { useTravelQuery } from './useTravelQuery';

export type TravelView = 'discover' | 'mine' | 'bookings';

type ViewData =
  | { view: 'discover'; marketplace: Marketplace }
  | { view: 'mine'; details: AvailabilityDetail[] | null; legacy: TravelStay[] }
  | { view: 'bookings'; bookings: Booking[] | null };

async function loadView(view: TravelView): Promise<ViewData> {
  if (view === 'discover') return { view, marketplace: await travelApi.marketplace() };
  if (view === 'mine') {
    try {
      return { view, details: await travelApi.myAvailability(), legacy: [] };
    } catch (error) {
      // Older Travel services list publications without lifecycle details.
      if (!isUnsupported(error)) throw error;
      return { view, details: null, legacy: (await travelApi.marketplace()).mine };
    }
  }
  try {
    return { view, bookings: await travelApi.bookings() };
  } catch (error) {
    if (!isUnsupported(error)) throw error;
    return { view, bookings: null };
  }
}

const views: { id: TravelView; title: string }[] = [
  { id: 'discover', title: 'Available stays' },
  { id: 'mine', title: 'My availability' },
  { id: 'bookings', title: 'My bookings' },
];

const isCurrent = (detail: AvailabilityDetail) =>
  detail.publicationStatus === 'published' && (detail.status === 'available' || detail.status === 'booked');

export function TravelScreen({ published, initialView, onBack, onPublish, onOpenStay, onOpenBooking }: {
  published?: string;
  initialView?: TravelView;
  onBack: () => void;
  onPublish: () => void;
  onOpenStay: (id: string) => void;
  onOpenBooking: (id: string) => void;
}) {
  const fallback: TravelView = published ? 'mine' : initialView ?? 'discover';
  const [selection, setSelection] = useState<{ published?: string; view: TravelView }>();
  const view = selection && selection.published === published ? selection.view : fallback;
  const [city, setCity] = useState('');
  const [plusFocused, setPlusFocused] = useState(false);
  const { state, retry } = useTravelQuery('travel:' + view + ':' + (published ?? ''), () => loadView(view), 5000);
  const data = state.status === 'ready' && state.data.view === view ? state.data : null;

  return (
    <Screen testID="travel-screen" onRefresh={retry} refreshing={state.status === 'ready' && state.refreshing}>
      <AppHeader title="Travel" onBack={onBack} backLabel="Back to Community" action={
        <Pressable accessibilityRole="button" accessibilityLabel="Publish availability" testID="travel-publish-action"
          onPress={onPublish} onFocus={() => setPlusFocused(true)} onBlur={() => setPlusFocused(false)}
          style={({ pressed }) => [styles.plus, plusFocused && styles.focused, pressed && styles.pressed]}>
          <Icon name="add" size={theme.icon.lg} />
        </Pressable>
      } />
      {published && view === 'mine' ? (
        <Card tone="soft">
          <AppText accessibilityLiveRegion="polite" variant="subtitle" testID="travel-published">Availability published.</AppText>
          <AppText tone="muted">Other eligible demo residents can now discover your stay.</AppText>
        </Card>
      ) : null}
      <View style={styles.section}>
        <View style={styles.switcher}>
          {views.map((item) => (
            <Button key={item.id} title={item.title} selected={view === item.id} testID={'travel-view-' + item.id}
              onPress={() => setSelection({ view: item.id, published })} variant={view === item.id ? 'primary' : 'secondary'} />
          ))}
        </View>
        <AppText variant="small" tone="muted">Synthetic demo residents and stays</AppText>
      </View>
      {state.status === 'loading' || (state.status === 'ready' && !data) ? <LoadingState label="Loading stays" /> : null}
      {state.status === 'error' ? (
        <Card>
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load Travel" description={state.error.message}
            action={<Button title="Retry" onPress={retry} />} />
        </Card>
      ) : null}
      {data?.view === 'discover' ? (
        <Discover marketplace={data.marketplace} city={city} onCity={setCity} onOpenStay={onOpenStay} />
      ) : null}
      {data?.view === 'mine' ? (
        <MyAvailability details={data.details} legacy={data.legacy} onPublish={onPublish} onOpenStay={onOpenStay} />
      ) : null}
      {data?.view === 'bookings' ? (
        <MyBookings bookings={data.bookings} onOpenBooking={onOpenBooking} onBrowse={() => setSelection({ view: 'discover', published })} />
      ) : null}
    </Screen>
  );
}

function Discover({ marketplace, city, onCity, onOpenStay }: {
  marketplace: Marketplace;
  city: string;
  onCity: (city: string) => void;
  onOpenStay: (id: string) => void;
}) {
  const destinations = [...new Set(marketplace.offers.map((stay) => stay.house.city))].sort();
  const stays = marketplace.offers.filter((stay) => !city || stay.house.city === city);
  return (
    <View style={styles.section}>
      {destinations.length ? (
        <View style={styles.section}>
          <SectionHeading title="Destinations" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Button title="All cities" selected={!city} variant={!city ? 'primary' : 'secondary'} onPress={() => onCity('')} />
            {destinations.map((destination) => (
              <Button key={destination} title={destination} selected={city === destination}
                variant={city === destination ? 'primary' : 'secondary'} onPress={() => onCity(destination)} />
            ))}
          </ScrollView>
        </View>
      ) : null}
      <SectionHeading title="Available stays" />
      {stays.length ? stays.map((stay) => (
        <TravelStayCard key={stay.id} stay={stay} onPress={() => onOpenStay(stay.id)} />
      )) : (
        <Card tone="soft">
          <EmptyState icon="calendar-outline" title="No stays available"
            description={city ? 'Try another destination.' : 'Check back when other residents publish their rooms.'} />
        </Card>
      )}
    </View>
  );
}

/** Incoming bookings on a published stay: who is coming and when, from the host's authorized view. */
function GuestSummary({ detail }: { detail: AvailabilityDetail }) {
  const guests = detail.bookings.filter((booking) => booking.role === 'host' && booking.status === 'confirmed');
  if (!guests.length) return null;
  return (
    <View style={styles.guests} testID="travel-stay-guests">
      {guests.map((booking) => (
        <View key={booking.id} style={styles.guest}>
          <Icon name="person-outline" size={theme.icon.sm} />
          <AppText variant="small" style={styles.guestText}>
            {booking.otherParticipant.displayName} · {formatRange(booking)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function MyAvailability({ details, legacy, onPublish, onOpenStay }: {
  details: AvailabilityDetail[] | null;
  legacy: TravelStay[];
  onPublish: () => void;
  onOpenStay: (id: string) => void;
}) {
  const empty = (
    <Card tone="soft">
      <EmptyState icon="calendar-outline" title={details?.length ? 'No upcoming availability' : 'No dates published yet'}
        action={<Button title="Publish availability" onPress={onPublish} />} />
    </Card>
  );
  if (!details) {
    return (
      <View style={styles.section}>
        <SectionHeading title="Published dates" subtitle="Details and management aren’t available on this Travel service yet." />
        {legacy.length ? legacy.map((stay) => <TravelStayCard key={stay.id} stay={stay} />) : empty}
      </View>
    );
  }
  const current = details.filter(isCurrent);
  const history = details.filter((detail) => !isCurrent(detail));
  const card = (detail: AvailabilityDetail) => (
    <TravelStayCard key={detail.stay.id} stay={detail.stay} onPress={() => onOpenStay(detail.stay.id)}>
      <View style={styles.statuses}>
        <Status label={detail.withdrawalBlockedReason === 'pending_review' ? 'Review in progress' : availabilityStatusLabel[detail.status]}
          tone={availabilityTone(detail.status)} />
        {detail.status !== 'booked' || detail.bookingStatus !== 'fully_booked' ? <Status label={coverageLabel[detail.bookingStatus]} /> : null}
      </View>
      <GuestSummary detail={detail} />
    </TravelStayCard>
  );
  return (
    <View style={styles.section}>
      <SectionHeading title="Published dates" />
      {current.length ? current.map(card) : empty}
      {history.length ? (
        <View style={styles.section}>
          <SectionHeading title="Past and withdrawn" />
          {history.map(card)}
        </View>
      ) : null}
    </View>
  );
}

function BookingGroup({ bookings, onOpenBooking, pastTitle }: {
  bookings: Booking[];
  onOpenBooking: (id: string) => void;
  pastTitle: string;
}) {
  const upcoming = bookings.filter((booking) => booking.status === 'confirmed');
  const past = bookings.filter((booking) => booking.status !== 'confirmed');
  return (
    <>
      {upcoming.map((booking) => <BookingCard key={booking.id} booking={booking} onPress={() => onOpenBooking(booking.id)} />)}
      {past.length ? (
        <>
          <AppText variant="label" tone="muted">{pastTitle}</AppText>
          {past.map((booking) => <BookingCard key={booking.id} booking={booking} onPress={() => onOpenBooking(booking.id)} />)}
        </>
      ) : null}
    </>
  );
}

const upcomingCount = (bookings: Booking[]) => bookings.filter((booking) => booking.status === 'confirmed').length;

/** Outgoing trips and incoming guests stay separate, so a resident who both hosts and travels never mixes them up. */
function MyBookings({ bookings, onOpenBooking, onBrowse }: {
  bookings: Booking[] | null;
  onOpenBooking: (id: string) => void;
  onBrowse: () => void;
}) {
  if (!bookings) {
    return (
      <Card tone="soft">
        <EmptyState icon="construct-outline" title="Bookings aren’t available yet"
          description="This Travel service doesn’t support bookings yet. Nothing has been booked." />
      </Card>
    );
  }
  const trips = bookings.filter((booking) => booking.role === 'traveler');
  const guests = bookings.filter((booking) => booking.role === 'host');
  const count = (items: Booking[], noun: string) => {
    const upcoming = upcomingCount(items);
    return upcoming ? upcoming + ' upcoming ' + noun + (upcoming === 1 ? '' : 's') : 'Nothing upcoming';
  };
  return (
    <View style={styles.section}>
      <View style={styles.section} testID="travel-trips">
        <SectionHeading title="Your trips" subtitle={count(trips, 'stay')} />
        {trips.length ? <BookingGroup bookings={trips} onOpenBooking={onOpenBooking} pastTitle="Past and cancelled trips" /> : (
          <Card tone="soft">
            <EmptyState icon="airplane-outline" title="No trips booked yet"
              description="Stays you book in other Cohabs houses appear here."
              action={<Button title="Browse available stays" variant="secondary" onPress={onBrowse} />} />
          </Card>
        )}
      </View>
      <View style={styles.section} testID="travel-guests">
        <SectionHeading title="Guests in your room" subtitle={count(guests, 'guest')} />
        {guests.length ? <BookingGroup bookings={guests} onOpenBooking={onOpenBooking} pastTitle="Past and cancelled guests" /> : (
          <Card tone="soft">
            <EmptyState icon="bed-outline" title="No guests yet"
              description="When a resident books dates you published, they appear here." />
          </Card>
        )}
      </View>
      <CreditsCard />
    </View>
  );
}

const styles = StyleSheet.create({
  plus: {
    width: theme.layout.touchTarget, height: theme.layout.touchTarget, borderRadius: theme.radii.pill,
    borderWidth: 1, borderColor: theme.colors.line, backgroundColor: theme.colors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  focused: { borderColor: theme.colors.accentStrong },
  pressed: { opacity: 0.65 },
  section: { gap: theme.spacing.md },
  switcher: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  chips: { gap: theme.spacing.sm },
  statuses: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  guests: { gap: theme.spacing.xs },
  guest: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  guestText: { flexShrink: 1 },
});
