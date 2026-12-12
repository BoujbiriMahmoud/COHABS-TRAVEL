import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, LoadingState, theme } from '../../design-system';
import { TravelApiError, travelApi, useDemoPersona, useSessionEnded } from '../travel/api';
import type { DemoPersona } from '../travel/model';
import { useTravelQuery } from '../travel/useTravelQuery';
import { demoPersonas } from './personas';

/**
 * Explicit demo-account choice. The current session stays active until the Travel service confirms the new one,
 * then every resident-scoped surface reloads from the API.
 */
export function DemoAccountChooser({ compact = false }: { compact?: boolean }) {
  const current = useDemoPersona();
  const ended = useSessionEnded();
  const { state: profiles } = useTravelQuery('demo-profiles', travelApi.demoProfiles);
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
          const assignment = profiles.status === 'ready' ? profiles.data.find((item) => item.persona === persona.id) : null;
          return (
            <Pressable key={persona.id} accessibilityRole="button" aria-selected={active}
              disabled={!!pending || active} aria-disabled={!!pending || active}
              testID={'demo-account-' + persona.id} onPress={() => choose(persona.id)}
              style={[styles.option, active && styles.optionActive]}>
              <AppText variant="label">{persona.label}{active ? ' · Current' : ''}</AppText>
              <AppText variant="small" tone="muted">{persona.role}</AppText>
              {assignment ? <AppText variant="small" tone="muted">{assignment.house} · {assignment.city}</AppText> : null}
            </Pressable>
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
  options: { gap: theme.spacing.sm },
  option: {
    minHeight: theme.layout.touchTarget, justifyContent: 'center', padding: theme.spacing.sm,
    borderRadius: theme.radii.md, borderWidth: 1, borderColor: theme.colors.line,
  },
  optionActive: { backgroundColor: theme.colors.tint, borderColor: theme.colors.tint },
});
