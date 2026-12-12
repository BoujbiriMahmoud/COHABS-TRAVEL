import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, LoadingState, theme } from '../../../design-system';
import { refreshTravelData, TravelApiError, travelApi } from '../api';
import type { AvailabilityDetail } from '../model';
import { useTravelQuery } from '../useTravelQuery';
import { DraftBanner, TermsAcceptance, useTermsAcceptance } from './TermsAcceptance';

/**
 * Shown to the host only while the API offers `accept_hosting_terms`: residents can't book the stay until the host
 * accepts the current terms version. The server records the acceptance and returns the updated listing.
 */
export function HostTermsPanel({ detail, onOpenTerms }: { detail: AvailabilityDetail; onOpenTerms: () => void }) {
  const { state, retry } = useTravelQuery('terms', travelApi.terms);
  const terms = state.status === 'ready' ? state.data : null;
  const { accepted, setAccepted } = useTermsAcceptance('host:' + detail.stay.id, terms);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<TravelApiError | null>(null);
  const busy = useRef(false);

  async function accept() {
    if (!terms || !accepted || busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await travelApi.acceptHostingTerms(detail.stay.id, { accepted: true, version: terms.version, checksum: terms.checksum });
      refreshTravelData();
    } catch (failure) {
      const problem = failure instanceof TravelApiError
        ? failure : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
      setError(problem);
      if (problem.code === 'terms_superseded') {
        setAccepted(false);
        retry();
      }
      if (problem.code === 'listing_closed' || problem.code === 'availability_not_found') refreshTravelData();
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <Card testID="host-terms">
      <AppText variant="subtitle">Accept the hosting conditions</AppText>
      <AppText tone="muted">
        Residents can book these dates only after you accept the current Cohabs Travel Terms & Conditions as host.
      </AppText>
      {state.status === 'loading' ? <LoadingState label="Loading the terms" /> : null}
      {state.status === 'error' ? (
        <View style={styles.stack}>
          <AppText accessibilityRole="alert">{state.error.message}</AppText>
          <Button title="Retry" variant="secondary" onPress={retry} />
        </View>
      ) : null}
      {terms ? (
        <View style={styles.stack}>
          <DraftBanner terms={terms} />
          {error ? (
            <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" testID="host-terms-error">{error.message}</AppText>
          ) : null}
          {pending ? <LoadingState label="Recording your acceptance" /> : null}
          <TermsAcceptance terms={terms} accepted={accepted} onChange={setAccepted} onOpenTerms={onOpenTerms} disabled={pending} />
          <Button title="Accept and open for booking" onPress={accept} disabled={!accepted || pending || (state.status === 'ready' && state.refreshing)}
            testID="host-terms-submit" />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.spacing.md },
});
