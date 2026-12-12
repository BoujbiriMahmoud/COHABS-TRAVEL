import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, LoadingState, theme } from '../../design-system';
import { TravelApiError, travelApi, useDemoPersona, useSessionEnded } from '../travel/api';
import type { DemoPersona } from '../travel/model';
import { demoPersonas } from './personas';

/**
 * Explicit demo-account choice. The current session stays active until the Travel service confirms the new one,
 * then every resident-scoped surface reloads from the API.
 */
export function DemoAccountChooser({ compact = false }: { compact?: boolean }) {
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
          const title = active ? persona.label + ' · Current' : persona.label;
          return compact ? (
            // Low-key pills for the demo-only strip in You; still a full 44 px touch target.
            <Pressable key={persona.id} accessibilityRole="button" aria-selected={active} disabled={!!pending || active}
              aria-disabled={!!pending || active} testID={'demo-account-' + persona.id} onPress={() => choose(persona.id)}
              style={[styles.pill, active && styles.pillActive]}>
              <AppText variant="small" style={active ? styles.pillTextActive : undefined}>{title}</AppText>
            </Pressable>
          ) : (
            <Button key={persona.id} title={title}
              variant={active ? 'primary' : 'secondary'} selected={active} disabled={!!pending || active}
              testID={'demo-account-' + persona.id} onPress={() => choose(persona.id)} />
          );
        })}
      </View>
      {pending ? <LoadingState label="Switching demo account" /> : null}
      {error ? (
        <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" testID="demo-account-error">{error}</AppText>
      ) : null}
      {compact ? null : (
        <AppText variant="small" tone="muted">
          Synthetic demo accounts only. The Travel service assigns each account’s house and room.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: theme.spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  pill: {
    minHeight: theme.layout.touchTarget, justifyContent: 'center', paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.pill, borderWidth: 1, borderColor: theme.colors.line,
  },
  pillActive: { backgroundColor: theme.colors.tint, borderColor: theme.colors.tint },
  pillTextActive: { color: theme.colors.positive, fontWeight: '700' },
});
