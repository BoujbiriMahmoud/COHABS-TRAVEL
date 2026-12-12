import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, Divider, Icon, LoadingState, SectionHeading, Status, theme } from '../../../design-system';
import { authorizedImage, isUnsupported, refreshTravelData, TravelApiError, travelApi } from '../api';
import type { Booking } from '../model';
import type { BookingReview, DemoSettlement, StayAction, StayOperations, TermsDocument } from '../scenario2-model';
import { ConfirmPanel, failureOf } from '../StayActions';
import { formatDuration, formatInstant, formatMoney } from '../travel-format';
import { useTravelQuery } from '../useTravelQuery';

export type StayExtras = {
  operations: StayOperations | null;
  settlement: DemoSettlement | null;
  review: BookingReview | null;
  terms: TermsDocument | null;
  receivedAt: number;
};

const absent = (error: unknown) =>
  isUnsupported(error) || (error instanceof TravelApiError && ['scenario2_stay_not_found', 'review_not_found'].includes(error.code));

async function optional<T>(load: () => Promise<T>) {
  try {
    return await load();
  } catch (error) {
    if (absent(error)) return null;
    throw error;
  }
}

async function loadExtras(booking: Booking): Promise<StayExtras> {
  const [operations, settlement, review, terms] = await Promise.all([
    optional(() => travelApi.operations(booking.id)),
    optional(() => travelApi.settlement(booking.id)),
    // Only the traveler can read the authorized review; the host sees the stay without the deposit.
    booking.role === 'traveler' ? optional(() => travelApi.review(booking.id)) : Promise.resolve(null),
    optional(() => travelApi.terms()),
  ]);
  return { operations, settlement, review, terms, receivedAt: Date.now() };
}

const stateLabel: Record<StayOperations['state'], string> = {
  confirmed: 'Confirmed · upcoming', in_stay: 'In stay', inspection_pending: 'Checked out · inspection pending',
  completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show recorded',
};

const housekeepingLabel: Record<StayOperations['housekeeping'], string> = {
  not_requested: 'Not started', inspection_pending: 'Inspection pending', inspected: 'Inspected',
};

const evidenceLabel: Record<StayOperations['evidence'][number]['kind'], string> = {
  host_pre: 'Host pre-stay photos', arrival_damage: 'Arrival damage report', traveler_post: 'Checkout photos',
};

const actionCopy: Record<StayAction, { title: string; pending: string; done: string; confirm?: { title: string; description: string } }> = {
  host_photo: { title: 'Add pre-stay photos', pending: 'Recording photos', done: 'Pre-stay photos recorded.' },
  check_in: { title: 'Check in', pending: 'Checking in', done: 'You’re checked in.' },
  report_arrival_damage: { title: 'Report damage on arrival', pending: 'Recording the report', done: 'Arrival damage reported.' },
  checkout_photo: { title: 'Add checkout photos', pending: 'Recording photos', done: 'Checkout photos recorded.' },
  check_out: {
    title: 'Check out', pending: 'Checking out', done: 'You’re checked out. The host will inspect the room.',
    confirm: { title: 'Check out now?', description: 'Your simulated access ends and the host starts the inspection.' },
  },
  simulate_inspection: { title: 'Complete inspection', pending: 'Completing the inspection', done: 'Inspection complete. The deposit is settled.' },
  record_no_show: {
    title: 'Record no-show', pending: 'Recording the no-show', done: 'No-show recorded.',
    confirm: { title: 'Record a no-show?', description: 'Use this only if the resident never arrived. This can’t be undone in the demo.' },
  },
};

/** Ticks a server-provided number of seconds down locally; the server stays the source of the start value. */
function useRemaining(seconds: number, receivedAt: number, onElapsed: () => void) {
  const [now, setNow] = useState(receivedAt);
  const elapsed = useRef(onElapsed);
  useEffect(() => { elapsed.current = onElapsed; });
  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current - receivedAt >= seconds * 1000) {
        clearInterval(timer);
        elapsed.current();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, receivedAt]);
  return Math.max(0, seconds - Math.floor((Math.max(now, receivedAt) - receivedAt) / 1000));
}

function Countdown({ operations, receivedAt, timezone, onElapsed }: {
  operations: StayOperations;
  receivedAt: number;
  timezone: string;
  onElapsed: () => void;
}) {
  const before = operations.state === 'confirmed';
  const seconds = before ? operations.secondsUntilCheckIn : operations.secondsUntilCheckout;
  const remaining = useRemaining(seconds, receivedAt, onElapsed);
  if (operations.state !== 'confirmed' && operations.state !== 'in_stay') return null;
  const label = before ? (remaining ? 'Check-in in' : 'Check-in is open') : (remaining ? 'Checkout in' : 'Checkout time has passed');
  return (
    <View style={styles.countdown} testID="stay-countdown">
      <AppText variant="label" tone="muted">{label}</AppText>
      {remaining ? <AppText variant="display" accessibilityLiveRegion="none">{formatDuration(remaining)}</AppText> : null}
      <AppText variant="small" tone="muted">
        {before ? 'From ' + formatInstant(operations.checkInAt, timezone) : 'By ' + formatInstant(operations.checkoutAt, timezone)}
      </AppText>
    </View>
  );
}

function EvidencePhoto({ path }: { path: string }) {
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    authorizedImage(path).then((value) => { if (active) setUri(value); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [path]);
  if (failed) return <AppText variant="small" tone="muted">The sample photo is unavailable.</AppText>;
  if (!uri) return <LoadingState label="Loading sample photo" />;
  return <Image source={{ uri }} style={styles.photo} accessibilityLabel="Synthetic condition sample photo" />;
}

function Preparation({ booking, operations, terms }: { booking: Booking; operations: StayOperations; terms: TermsDocument | null }) {
  const policy = terms?.demoPolicy;
  const items = booking.role === 'host' ? [
    `Add pre-stay photos of the room${policy ? ` in the ${policy.hostPhotoHoursBeforeCheckIn} hours before check-in` : ' before check-in'}. The resident can’t check in without them.`,
    'Have the room clean and ready by check-in.',
    'After checkout, inspect the room to settle the security hold.',
  ] : [
    'Your host adds pre-stay photos before you arrive. Check-in opens once they’re recorded.',
    `Report any damage you find on arrival${policy ? ` within ${policy.arrivalReportHoursAfterCheckIn} hours of check-in` : ''}.`,
    `Add checkout photos and check out by ${formatInstant(operations.checkoutAt, booking.house.timezone)}.`
      + (policy ? ` Late checkout costs ${formatMoney(policy.lateCheckoutFeeCentsPerStartedHour)} per started hour.` : ''),
  ];
  return (
    <View style={styles.stack} testID="stay-preparation">
      {items.map((item) => <AppText key={item}>• {item}</AppText>)}
    </View>
  );
}

function Actions({ booking, operations, refreshing }: { booking: Booking; operations: StayOperations; refreshing: boolean }) {
  const [confirming, setConfirming] = useState<StayAction | null>(null);
  const [pending, setPending] = useState<StayAction | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<TravelApiError | null>(null);
  const busy = useRef(false);

  async function run(action: StayAction) {
    if (busy.current) return;
    busy.current = true;
    setPending(action);
    setError(null);
    setDone(null);
    try {
      await travelApi.advanceStay(booking.id, { action });
      setConfirming(null);
      setDone(actionCopy[action].done);
      refreshTravelData();
    } catch (failure) {
      const problem = failureOf(failure);
      setError(problem);
      setConfirming(null);
      if (problem.code === 'stay_action_blocked' || problem.code === 'stay_action_forbidden') refreshTravelData();
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  const confirm = confirming ? actionCopy[confirming].confirm : undefined;
  return (
    <View style={styles.stack} testID="stay-actions">
      {done ? <AppText accessibilityLiveRegion="polite" testID="stay-action-done">{done}</AppText> : null}
      {error ? <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" testID="stay-action-error">{error.message}</AppText> : null}
      {confirming && confirm ? (
        <ConfirmPanel testID="stay-action-confirmation" title={confirm.title} description={confirm.description}
          confirmLabel={actionCopy[confirming].title} keepLabel="Not now" pending={pending === confirming}
          pendingLabel={actionCopy[confirming].pending} onConfirm={() => run(confirming)} onKeep={() => setConfirming(null)} />
      ) : null}
      {pending && !confirm ? <LoadingState label={actionCopy[pending].pending} /> : null}
      {!confirming ? operations.actions.map((action) => (
        <Button key={action} title={actionCopy[action].title} variant={action === 'check_in' || action === 'check_out' ? 'primary' : 'secondary'}
          disabled={!!pending || refreshing} testID={'stay-action-' + action}
          onPress={() => (actionCopy[action].confirm ? setConfirming(action) : run(action))} />
      )) : null}
      {!operations.actions.length && !done ? (
        <AppText tone="muted" testID="stay-no-actions">
          {operations.state === 'confirmed' ? 'Nothing to do yet. Actions open as the stay gets closer.' : 'There’s nothing for you to do right now.'}
        </AppText>
      ) : null}
      <AppText variant="small" tone="muted">Photos are synthetic samples recorded by the demo. No camera is used.</AppText>
    </View>
  );
}

function SettlementLines({ settlement }: { settlement: DemoSettlement }) {
  return (
    <View style={styles.stack} testID="stay-settlement">
      <AppText variant="subtitle">{settlement.status === 'refunded' ? 'Deposit refunded' : 'Security hold settled'}</AppText>
      <AppText>Returned to the traveller: {formatMoney(settlement.refund)}</AppText>
      {settlement.deduction ? <AppText>Deducted: {formatMoney(settlement.deduction)}</AppText> : null}
      <AppText variant="small" tone="muted">Simulated amounts. No real money moves in this demo.</AppText>
    </View>
  );
}

/** Loads the stay lifecycle once per screen; it refreshes every 10 s so each phone sees the other resident's actions. */
export function useStayExtras(booking: Booking) {
  return useTravelQuery('stay:' + booking.id, () => loadExtras(booking), 10_000);
}

type ExtrasQuery = ReturnType<typeof useStayExtras>;

/** The first thing a resident sees on a booking: confirmation, state and the countdown, straight from the server. */
export function StayOverview({ booking, created, extras }: { booking: Booking; created: boolean; extras: ExtrasQuery }) {
  const { state, retry } = extras;
  const operations = state.status === 'ready' ? state.data.operations : null;
  const confirmedNow = created && booking.status === 'confirmed';
  const counting = operations?.state === 'confirmed' || operations?.state === 'in_stay';
  if (!confirmedNow && !counting) return null;
  return (
    <Card tone={confirmedNow ? 'soft' : 'base'} testID="stay-overview">
      {confirmedNow ? (
        <View style={styles.confirmed}>
          <View style={styles.confirmedIcon}><Icon name="checkmark" size={theme.icon.md} color={theme.colors.inverse} /></View>
          <View style={styles.flex}>
            <AppText variant="subtitle" accessibilityRole="header" accessibilityLiveRegion="polite" testID="booking-confirmed">
              Booking confirmed
            </AppText>
            <AppText tone="muted" variant="small">
              The simulated deposit is authorized and your host can now see your booking. It’s under My bookings.
            </AppText>
          </View>
        </View>
      ) : null}
      {operations && counting && state.status === 'ready' ? (
        <>
          {confirmedNow ? <Divider /> : null}
          <Countdown key={state.data.receivedAt} operations={operations} receivedAt={state.data.receivedAt}
            timezone={booking.house.timezone} onElapsed={retry} />
        </>
      ) : null}
      {state.status === 'loading' ? <LoadingState label="Loading your stay" /> : null}
    </Card>
  );
}

/** Scenario 2 stay lifecycle for a confirmed booking. Every state and permitted action comes from the server. */
export function StayOperationsPanel({ booking, extras }: { booking: Booking; extras: ExtrasQuery }) {
  const { state, retry } = extras;
  if (state.status === 'loading') return null;
  if (state.status === 'error') {
    return (
      <Card>
        <AppText accessibilityRole="alert">{state.error.message}</AppText>
        <Button title="Retry" variant="secondary" onPress={retry} />
      </Card>
    );
  }
  const { operations, settlement, review, terms } = state.data;
  const zone = booking.house.timezone;
  const traveler = booking.role === 'traveler';

  return (
    <>
      {review ? (
        <View style={styles.section}>
          <SectionHeading title="Authorized deposit" subtitle="Simulated · no real payment" />
          <Card testID="stay-deposit">
            <Line label="Security hold" value={formatMoney(review.deposit.securityHold)} />
            <Line label="Booking fee" value={formatMoney(review.deposit.bookingFee)} />
            <Line label="Cleaning fee" value={formatMoney(review.deposit.cleaningFee)} />
            {review.deposit.insuranceFee ? <Line label="Optional insurance" value={formatMoney(review.deposit.insuranceFee)} /> : null}
            <Divider />
            <Line label="Total deposit" value={formatMoney(review.deposit.total)} />
            <AppText variant="small" tone="muted">Terms accepted: hackathon draft {review.termsVersion}</AppText>
          </Card>
        </View>
      ) : null}

      {operations ? (
        <View style={styles.section}>
          <SectionHeading title="Your stay" subtitle={traveler ? 'Check-in, checkout and condition reports' : 'Hosting tasks for this stay'} />
          <Card testID="stay-operations">
            <View style={styles.statuses}>
              <View testID="stay-state">
                <Status label={stateLabel[operations.state]}
                  tone={operations.state === 'in_stay' || operations.state === 'confirmed' ? 'positive' : 'neutral'} />
              </View>
              {traveler && operations.simulatedAccessActive ? (
                <View testID="stay-access"><Status label="Simulated access active" tone="accent" /></View>
              ) : null}
            </View>
            <Actions booking={booking} operations={operations} refreshing={state.refreshing} />
          </Card>
          {operations.state === 'confirmed' ? (
            <Card>
              <AppText variant="subtitle">Before your stay</AppText>
              <Preparation booking={booking} operations={operations} terms={terms} />
            </Card>
          ) : null}
          <Card testID="stay-evidence">
            <AppText variant="subtitle">Condition reports</AppText>
            {operations.evidence.length ? operations.evidence.map((item) => (
              <View key={item.kind} style={styles.stack}>
                <AppText>{evidenceLabel[item.kind]}</AppText>
                <AppText variant="small" tone="muted">Captured {formatInstant(item.capturedAt, zone)} · synthetic sample</AppText>
              </View>
            )) : <AppText tone="muted">No condition photos yet.</AppText>}
            {operations.evidence.length ? <EvidencePhoto path={operations.evidence[0].sampleUrl} /> : null}
            <Divider />
            <AppText variant="small" tone="muted">Housekeeping and inspection</AppText>
            <AppText testID="stay-housekeeping">{housekeepingLabel[operations.housekeeping]}</AppText>
            {settlement ? <><Divider /><SettlementLines settlement={settlement} /></> : null}
          </Card>
        </View>
      ) : (
        <Card tone="soft" testID="stay-operations-unavailable">
          {settlement ? <SettlementLines settlement={settlement} />
            : <AppText tone="muted">Check-in, checkout and condition reports aren’t available for this booking.</AppText>}
        </Card>
      )}
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <AppText style={styles.flex}>{label}</AppText>
      <AppText>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  stack: { gap: theme.spacing.xs },
  statuses: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  countdown: { gap: theme.spacing.xs },
  confirmed: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  confirmedIcon: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.positive,
  },
  line: { flexDirection: 'row', gap: theme.spacing.md },
  flex: { flex: 1, minWidth: 0 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: theme.radii.md, backgroundColor: theme.colors.surface },
});
