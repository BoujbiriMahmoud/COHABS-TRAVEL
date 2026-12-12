import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppHeader,
  AppText,
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  Icon,
  ListRow,
  Screen,
  SearchInput,
  SectionHeading,
  theme,
} from '../../design-system';
import { residentHouse, useResident } from '../resident/ResidentContext';
import { categories, communityFor, type Category, type CommunityEntry } from './communityFixtures';

type Selection = { category: Category; entry: CommunityEntry };

export function CommunityScreen({ onOpenTravel }: { onOpenTravel: () => void }) {
  const [category, setCategory] = useState<Category | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [query, setQuery] = useState('');
  const community = communityFor(residentHouse(useResident().state));

  function showDirectory(nextCategory: Category) {
    setQuery('');
    setCategory(nextCategory);
  }

  if (selection) {
    const { entry, category: entryCategory } = selection;
    const group = community[entryCategory];

    return (
      <Screen testID="community-detail-screen">
        <AppHeader title={entry.title} subtitle={entry.subtitle} onBack={() => setSelection(null)}
          backLabel={category ? `Back to ${group.title}` : 'Back to Community'} />
        <Card>
          {entryCategory === 'people' ? <Avatar label={entry.title} size="lg" /> : <Icon name={group.icon} />}
          <AppText>{entry.description}</AppText>
        </Card>
      </Screen>
    );
  }

  if (category) {
    const group = community[category];
    const searchTerm = query.trim().toLowerCase();
    const visibleEntries = group.entries.filter(({ title, subtitle }) => (
      title.toLowerCase().includes(searchTerm) || subtitle.toLowerCase().includes(searchTerm)
    ));

    return (
      <Screen testID={`community-${category}-screen`}>
        <AppHeader title={group.title} backLabel="Back to Community" onBack={() => setCategory(null)} />
        <SearchInput label={`Search ${group.title.toLowerCase()}`} value={query} onChangeText={setQuery} />
        {visibleEntries.length ? (
          <Card>
            {visibleEntries.map((entry, index) => (
              <View key={entry.title}>
                {index > 0 && <Divider />}
                <ListRow title={entry.title} subtitle={entry.subtitle} icon={group.icon}
                  leading={category === 'people' ? <Avatar label={entry.title} /> : undefined}
                  onPress={() => setSelection({ category, entry })} />
              </View>
            ))}
          </Card>
        ) : (
          <EmptyState icon="search-outline" title="No results"
            description={`Try a different search in ${group.title.toLowerCase()}.`}
            action={<Button title="Clear search" onPress={() => setQuery('')} variant="secondary" />} />
        )}
      </Screen>
    );
  }

  const recommendedClub = community.clubs.entries[0];
  const nextEvent = community.events.entries[0];

  return (
    <Screen testID="community-screen">
      <AppHeader title="Your community" />
      <View style={styles.grid}>
        {categories.map((key) => {
          const group = community[key];
          return (
            <Card key={key} label={group.title} onPress={() => showDirectory(key)} style={styles.tile}>
              <View style={styles.tileIcon}><Icon name={group.icon} size={theme.icon.sm} /></View>
              <AppText variant="subtitle">{group.title}</AppText>
            </Card>
          );
        })}
      </View>
      <Card label="Travel" onPress={onOpenTravel} testID="community-travel-link" tone="soft" style={styles.travel}>
        <View style={styles.travelIcon}><Icon name="airplane-outline" /></View>
        <View style={styles.travelCopy}>
          <AppText variant="title">Travel</AppText>
          <AppText variant="small" tone="muted">Explore the Cohabs community beyond your house.</AppText>
        </View>
        <Icon name="chevron-forward" size={theme.icon.sm} />
      </Card>
      <View style={styles.preview}>
        <SectionHeading title="Recommended club" />
        <Card>
          <ListRow title={recommendedClub.title} subtitle={recommendedClub.subtitle} icon={community.clubs.icon}
            onPress={() => setSelection({ category: 'clubs', entry: recommendedClub })} />
        </Card>
      </View>
      <View style={styles.preview}>
        <SectionHeading title="Upcoming event" />
        <Card>
          <ListRow title={nextEvent.title} subtitle={nextEvent.subtitle} icon={community.events.icon}
            onPress={() => setSelection({ category: 'events', entry: nextEvent })} />
        </Card>
      </View>
    </Screen>
  );
}

const { colors, radii, spacing } = theme;

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tileIcon: {
    width: 32, height: 32, borderRadius: radii.sm, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  travel: { flexDirection: 'row', alignItems: 'center' },
  travelIcon: {
    width: 48, height: 48, borderRadius: radii.md, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  travelCopy: { flex: 1, minWidth: 0, gap: spacing.xs },
  preview: { gap: spacing.sm },
});
