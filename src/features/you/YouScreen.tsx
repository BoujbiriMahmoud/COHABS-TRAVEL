import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppHeader,
  AppText,
  Avatar,
  Card,
  Divider,
  ListRow,
  Screen,
  SectionHeading,
  Status,
  theme,
} from '../../design-system';
import { travelApi } from '../travel/api';
import type { DemoPersona } from '../travel/model';
import { useMyResidence } from '../travel/use-my-residence';

const accountItems = [
  {
    title: 'Badges',
    subtitle: 'House milestones',
    icon: 'ribbon-outline',
    detail: 'You earned the Shared Table badge by joining your first house supper.',
  },
  {
    title: 'Perks',
    subtitle: 'Benefits for your house',
    icon: 'gift-outline',
    detail: 'House perks are shared by your community team.',
  },
  {
    title: 'Settings',
    subtitle: 'Language and notifications',
    icon: 'settings-outline',
    detail: 'Language is set to English. House update notifications are on.',
  },
  {
    title: 'Feedback',
    subtitle: 'Your house experience',
    icon: 'chatbubble-ellipses-outline',
    detail: 'Recent feedback from your house introduction will appear here.',
  },
] as const;

const personas: { value: DemoPersona; label: string }[] = [
  { value: 'demo-brussels', label: 'Brussels demo resident' },
  { value: 'demo-paris', label: 'Paris demo resident' },
  { value: 'demo-london', label: 'London demo resident' },
];

export function YouScreen() {
  const [section, setSection] = useState<{ title: string; detail: string } | null>(null);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState('');
  const { residence, error, reload } = useMyResidence();
  const assignment = residence?.assignment;
  const title = residence?.displayName ?? 'Demo profile';
  const description = assignment?.eligible
    ? assignment.house.name + ' · ' + assignment.house.city + ' · ' + assignment.room.label
    : error ?? (assignment ? 'You have no eligible active room.' : 'Loading your profile…');

  async function switchResident(persona: DemoPersona) {
    if (switching) return;
    setSwitching(true);
    setSwitchError('');
    try {
      await travelApi.selectDemoPersona(persona);
      reload();
    } catch (reason) {
      setSwitchError(reason instanceof Error ? reason.message : 'Could not switch demo residents.');
    } finally { setSwitching(false); }
  }

  if (section) {
    return (
      <Screen testID="you-detail-screen">
        <AppHeader title={section.title} onBack={() => setSection(null)} backLabel="Back to You" />
        <Card><AppText>{section.detail}</AppText></Card>
      </Screen>
    );
  }

  return (
    <Screen testID="you-screen">
      <AppHeader title="You" />

      <Card tone="soft" label="View profile" onPress={() => setSection({ title: 'Profile', detail: description })}>
        <View style={styles.profile}>
          <Avatar label={title} size="lg" />
          <View style={styles.profileText} testID="you-residence">
            <AppText variant="title">{title}</AppText>
            <AppText variant="small" tone="muted">{description}</AppText>
          </View>
        </View>
        <View style={styles.badge}>
          <Status label="Shared Table" tone="accent" />
        </View>
      </Card>

      <View style={styles.section}>
        <SectionHeading title="Switch demo resident" />
        <Card>
          {personas.map(({ value, label }, index) => (
            <View key={value}>
              {index > 0 ? <Divider /> : null}
              <ListRow title={label} onPress={switching ? undefined : () => { void switchResident(value); }} />
            </View>
          ))}
          {switchError ? <AppText>{switchError}</AppText> : null}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeading title="Your account" />
        <Card>
          {accountItems.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <Divider /> : null}
              <ListRow
                title={item.title}
                subtitle={item.subtitle}
                icon={item.icon}
                onPress={() => setSection(item)}
              />
            </View>
          ))}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  profile: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  profileText: { flex: 1, gap: theme.spacing.xs },
  badge: { alignSelf: 'flex-start', marginTop: theme.spacing.md },
});
