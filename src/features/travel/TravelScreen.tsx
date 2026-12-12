import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppHeader, AppText, Button, Card, EmptyState, Icon, LoadingState, Screen, SectionHeading, theme } from '../../design-system';
import { travelApi } from './api';
import type { Marketplace } from './model';
import { TravelStayCard } from './TravelStayCard';

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Marketplace };

export function TravelScreen({ published, onBack, onPublish }: {
  published?: string;
  onBack: () => void;
  onPublish: () => void;
}) {
  const [selection, setSelection] = useState<{ published?: string; view: 'discover' | 'mine' }>();
  const view = selection && selection.published === published ? selection.view : published ? 'mine' : 'discover';
  const [city, setCity] = useState('');
  const [revision, retry] = useState(0);
  const [result, setResult] = useState<(Exclude<LoadState, { status: 'loading' }> & { key: string }) | null>(null);
  const [plusFocused, setPlusFocused] = useState(false);
  const key = (published ?? '') + ':' + revision;
  const state: LoadState = result?.key === key ? result : { status: 'loading' };

  useFocusEffect(useCallback(() => {
    let active = true;
    travelApi.marketplace().then(
      (data) => { if (active) setResult({ status: 'ready', data, key }); },
      (error: Error) => { if (active) setResult({ status: 'error', message: error.message, key }); },
    );
    return () => { active = false; };
  }, [key]));

  const destinations = state.status === 'ready'
    ? [...new Set(state.data.offers.map((stay) => stay.house.city))].sort()
    : [];
  const stays = state.status === 'ready'
    ? view === 'mine' ? state.data.mine : state.data.offers.filter((stay) => !city || stay.house.city === city)
    : [];

  return (
    <Screen testID="travel-screen">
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
          <Button title="Available stays" selected={view === 'discover'} onPress={() => setSelection({ view: 'discover', published })}
            variant={view === 'discover' ? 'primary' : 'secondary'} />
          <Button title="My availability" selected={view === 'mine'} onPress={() => setSelection({ view: 'mine', published })}
            variant={view === 'mine' ? 'primary' : 'secondary'} />
        </View>
        <AppText variant="small" tone="muted">Synthetic demo residents and stays</AppText>
      </View>
      {state.status === 'loading' ? <LoadingState label="Loading stays" /> : null}
      {state.status === 'error' ? (
        <Card>
          <EmptyState icon="cloud-offline-outline" title="Couldn’t load stays" description={state.message}
            action={<Button title="Retry" onPress={() => retry((value) => value + 1)} />} />
        </Card>
      ) : null}
      {state.status === 'ready' ? (
        <View style={styles.section}>
          {view === 'discover' && destinations.length ? (
            <View style={styles.section}>
              <SectionHeading title="Destinations" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                <Button title="All cities" selected={!city} variant={!city ? 'primary' : 'secondary'} onPress={() => setCity('')} />
                {destinations.map((destination) => (
                  <Button key={destination} title={destination} selected={city === destination}
                    variant={city === destination ? 'primary' : 'secondary'} onPress={() => setCity(destination)} />
                ))}
              </ScrollView>
            </View>
          ) : null}
          <SectionHeading title={view === 'mine' ? 'Published dates' : 'Available stays'} />
          {stays.length ? stays.map((stay) => <TravelStayCard key={stay.id} stay={stay} />) : (
            <Card tone="soft">
              <EmptyState icon="calendar-outline" title={view === 'mine' ? 'No dates published yet' : 'No stays available'}
                description={city && view === 'discover' ? 'Try another destination.' : undefined}
                action={view === 'mine' ? <Button title="Publish availability" onPress={onPublish} /> : undefined} />
            </Card>
          )}
        </View>
      ) : null}
    </Screen>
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
});
