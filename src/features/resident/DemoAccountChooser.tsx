import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, LoadingState, theme } from '../../design-system';
import { TravelApiError, travelApi, useDemoPersona, useSessionEnded } from '../travel/api';
import type { DemoPersona } from '../travel/model';
import { demoPersonas } from './personas';

/**
 * Explicit demo-account choice. The current session stays active until the Travel service confirms the new one,
 * then every resident-scoped surface reloads from the API.
 */
export function DemoAccountChooser() {
  const current = useDemoPersona();
  const ended = useSessionEnded();
  const [pending, setPending] = useState<DemoPersona | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);

  async function choose(choice: DemoPersona) {
    if (busy.current) return;
    busy.current = true;
    setPending(choice);
    setError('');
    try {
      await travelApi.selectDemoPersona(choice);
    } catch (failure) {
      setError(failure instanceof TravelApiError ? failure.message : 'Couldn’t switch demo residents. Try again.');
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  return (
    <View style={styles.list} testID="demo-account-chooser">
      <View style={styles.options}>
        {demoPersonas.map((persona) => {
          const active = persona.id === current && !ended;
          return (
            <Button key={persona.id} title={active ? persona.label + ' · Current' : persona.label}
              variant={active ? 'primary' : 'secondary'} selected={active} disabled={!!pending || active}
              testID={'demo-account-' + persona.id} onPress={() => choose(persona.id)} />
          );
        })}
      </View>
      {pending ? <LoadingState label="Switching demo account" /> : null}
      {error ? (
        <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" testID="demo-account-error">{error}</AppText>
      ) : null}
      <AppText variant="small" tone="muted">
        Synthetic demo accounts only. The Travel service assigns each account’s house and room.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: theme.spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
