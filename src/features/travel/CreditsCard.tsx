import { StyleSheet, View } from 'react-native';

import { AppText, Card, theme } from '../../design-system';
import { isUnsupported, travelApi } from './api';
import { formatInstant } from './travel-format';
import { useTravelQuery } from './useTravelQuery';

async function loadCredits() {
  try {
    return await travelApi.credits();
  } catch (error) {
    if (isUnsupported(error)) return null;
    throw error;
  }
}

/**
 * Travel Credits are a promotional loyalty benefit for hosts, never money or free nights. The balance and expiry
 * dates come from the server.
 */
export function CreditsCard() {
  const { state } = useTravelQuery('credits', loadCredits);
  if (state.status !== 'ready' || !state.data) return null;
  const { balance, awards } = state.data;
  const next = awards.filter((award) => award.available).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))[0];
  return (
    <Card testID="travel-credits">
      <View style={styles.row}>
        <AppText variant="subtitle" style={styles.flex}>Travel Credits</AppText>
        <AppText variant="title" testID="travel-credits-balance">{balance}</AppText>
      </View>
      <AppText tone="muted">
        A promotional loyalty benefit for hosting: early access to new stays and discounts on booking fees. Credits have
        no cash value and can’t be exchanged for money or free nights.
      </AppText>
      {next ? (
        <AppText variant="small" tone="muted">Earliest expiry: {formatInstant(next.expiresAt, 'UTC')}</AppText>
      ) : (
        <AppText variant="small" tone="muted">You earn credits for each night a resident completes in your room.</AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  flex: { flex: 1, minWidth: 0 },
});
