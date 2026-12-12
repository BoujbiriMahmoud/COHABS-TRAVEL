import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, EmptyState, Icon, ListRow, LoadingState, Screen, SectionHeading, theme } from '../../design-system';
import { refreshTravelData, requestKey, TravelApiError, travelApi } from './api';
import { isTakenNight } from './booking-dates';
import { DateCalendar } from './DateCalendar';
import { addDays, formatDate, hasAvailableNight, nightLabel, nightsBetween, validateRange, type MyRoom, type TravelStay } from './model';
import { DraftBanner, TermsAcceptance, useTermsAcceptance } from './terms/TermsAcceptance';
import { HouseCover, RoomDetails } from './TravelStayCard';
import { useTravelQuery } from './useTravelQuery';

type EligibleRoom = Extract<MyRoom, { eligible: true }>;

export function PublishScreen({ onBack, onPublished, onOpenTerms }: {
  onBack: () => void;
  onPublished: (stay: TravelStay) => void;
  onOpenTerms: () => void;
}) {
  const { state, retry } = useTravelQuery('my-room', travelApi.myRoom);
  const room: MyRoom | null = state.status === 'ready' ? state.data : null;

  return (
    <Screen testID="travel-publish-screen">
      <AppHeader title="Going somewhere?" onBack={onBack} backLabel="Back to Travel"
        subtitle="Make your room available to another Cohabs member while you’re away." />
      {state.status === 'error' ? (
        <Card>
          <EmptyState icon="alert-circle-outline" title="Couldn’t load your room" description={state.error.message}
            action={<Button title="Retry" onPress={retry} />} />
        </Card>
      ) : null}
      {state.status === 'loading' ? <LoadingState label="Checking your room" /> : null}
      {room && !room.eligible ? (
        <Card tone="soft">
          <EmptyState icon="home-outline" title="Room unavailable" description={room.reason}
            action={<Button title="Publish availability" onPress={() => undefined} disabled />} />
        </Card>
      ) : null}
      {room?.eligible ? <AvailabilityForm assignment={room} onPublished={onPublished} onOpenTerms={onOpenTerms} /> : null}
    </Screen>
  );
}

function AvailabilityForm({ assignment, onPublished, onOpenTerms }: {
  assignment: EligibleRoom;
  onPublished: (stay: TravelStay) => void;
  onOpenTerms: () => void;
}) {
  const { house, room, limits } = assignment;
  const termsQuery = useTravelQuery('terms', travelApi.terms);
  const terms = termsQuery.state.status === 'ready' ? termsQuery.state.data : null;
  const { accepted, setAccepted } = useTermsAcceptance('publish:' + house.name + '|' + room.label, terms);
  const [startDate, setStartDate] = useState('');
  const [checkoutDate, setCheckoutDate] = useState('');
  const [picker, setPicker] = useState<'check-in' | 'checkout' | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const dates = { startDate, checkoutDate };
  const problem = startDate && checkoutDate ? validateRange(dates, limits) : null;
  const nights = startDate && checkoutDate ? nightsBetween(startDate, checkoutDate) : 0;
  const earliestCheckout = startDate ? addDays(startDate, 1) : '';
  const maxCheckout = startDate ? addDays(startDate, limits.maxNights) : limits.latestCheckout;
  const latestCheckout = maxCheckout < limits.latestCheckout ? maxCheckout : limits.latestCheckout;
  const canChooseDates = hasAvailableNight(limits);

  function chooseStart(value: string) {
    setError('');
    setStartDate(value);
    if (!checkoutDate || validateRange({ startDate: value, checkoutDate }, limits)) {
      const next = addDays(value, 1);
      setCheckoutDate(validateRange({ startDate: value, checkoutDate: next }, limits) ? '' : next);
    }
    setPicker('checkout');
  }

  function chooseCheckout(value: string) {
    setError('');
    setCheckoutDate(value);
    setPicker(null);
  }

  const disabled = !canChooseDates || !startDate || !checkoutDate || !!problem || !confirmed || !terms || !accepted || pending
    || (termsQuery.state.status === 'ready' && termsQuery.state.refreshing);
  async function submit() {
    if (disabled || !terms || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError('');
    const payload = startDate + '/' + checkoutDate;
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: requestKey() };
    try {
      const stay = await travelApi.publish({
        startDate, checkoutDate, hostingConfirmed: true, terms: { accepted: true, version: terms.version, checksum: terms.checksum },
      }, attempt.current.key);
      refreshTravelData();
      onPublished(stay);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Try publishing again.');
      if (failure instanceof TravelApiError && failure.code === 'terms_superseded') {
        // A newer terms version replaced the one accepted here: show it and ask again.
        setAccepted(false);
        termsQuery.retry();
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Card testID="travel-assigned-room">
        <HouseCover house={house} gallery />
        <AppText variant="title">{house.name}</AppText>
        <AppText tone="muted">{house.city} · {house.district}</AppText>
        <AppText variant="subtitle">{room.label}</AppText>
        <RoomDetails room={room} />
      </Card>
      <View style={styles.section}>
        <SectionHeading title="Your dates" subtitle={'Up to ' + limits.maxNights + ' nights · ' + house.city + ' local dates'} />
        <Card>
          <ListRow title="Check-in" subtitle={startDate ? formatDate(startDate, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Select check-in'}
            icon="calendar-outline" expanded={picker === 'check-in'} testID="travel-check-in-field"
            onPress={canChooseDates ? () => setPicker(picker === 'check-in' ? null : 'check-in') : undefined} />
          <ListRow title="Checkout" subtitle={checkoutDate ? formatDate(checkoutDate, { day: 'numeric', month: 'long', year: 'numeric' }) : 'Select checkout'}
            icon="calendar-outline" expanded={picker === 'checkout'} testID="travel-checkout-field"
            onPress={startDate ? () => setPicker(picker === 'checkout' ? null : 'checkout') : undefined} />
          {nights > 0 && !problem ? <AppText variant="subtitle" testID="travel-nights">{nightLabel(nights)}</AppText> : null}
          {problem ? (
            <AppText accessibilityLiveRegion="polite" testID="travel-date-problem">{problem.message}</AppText>
          ) : null}
        </Card>
        {picker === 'check-in' ? (
          <DateCalendar field="check-in" selected={startDate} earliest={limits.earliestCheckIn} latest={addDays(limits.latestCheckout, -1)}
            enabled={(date) => !validateRange({ startDate: date, checkoutDate: addDays(date, 1) }, limits)}
            taken={(date) => isTakenNight(date, limits.conflicts)} onSelect={chooseStart} />
        ) : null}
        {picker === 'checkout' && startDate ? (
          <DateCalendar key={startDate} field="checkout" selected={checkoutDate} earliest={earliestCheckout} latest={latestCheckout}
            enabled={(date) => !validateRange({ startDate, checkoutDate: date }, limits)}
            taken={(date) => isTakenNight(addDays(date, -1), limits.conflicts)} onSelect={chooseCheckout} />
        ) : null}
        {picker && limits.conflicts.length ? (
          <AppText variant="small" tone="muted">Struck-through dates are already published or booked.</AppText>
        ) : null}
        {startDate && !checkoutDate ? <AppText tone="muted">Choose an available check-in with an eligible checkout.</AppText> : null}
        {!canChooseDates ? <AppText tone="muted">There are no available nights within your current lease.</AppText> : null}
      </View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }} testID="travel-hosting-confirmation"
        onPress={() => setConfirmed((value) => !value)} style={styles.consent}>
        <View style={[styles.box, confirmed && styles.checked]}>
          {confirmed ? <Icon name="checkmark" size={theme.icon.sm} /> : null}
        </View>
        <AppText style={styles.flex}>I confirm that my room will be available during these dates.</AppText>
      </Pressable>
      {terms ? <DraftBanner terms={terms} /> : null}
      {termsQuery.state.status === 'loading' ? <LoadingState label="Loading the terms" /> : null}
      {termsQuery.state.status === 'error' ? (
        <Card>
          <AppText accessibilityRole="alert" testID="travel-terms-error">{termsQuery.state.error.message}</AppText>
          <Button title="Retry" variant="secondary" onPress={termsQuery.retry} />
        </Card>
      ) : null}
      {error ? (
        <Card>
          <AppText accessibilityLiveRegion="polite" accessibilityRole="alert" testID="travel-publish-error">{error}</AppText>
        </Card>
      ) : null}
      {pending ? <LoadingState label="Publishing availability" /> : null}
      {terms ? (
        <TermsAcceptance terms={terms} accepted={accepted} onChange={setAccepted} onOpenTerms={onOpenTerms} disabled={pending} />
      ) : null}
      <Button title="Publish availability" onPress={submit} disabled={disabled} testID="travel-submit" />
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  consent: {
    minHeight: theme.layout.touchTarget, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  box: {
    width: 24, height: 24, borderWidth: 1, borderColor: theme.colors.accentStrong, borderRadius: theme.radii.sm,
    alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface,
  },
  checked: { backgroundColor: theme.colors.accent },
  flex: { flex: 1 },
});
