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
import { DemoAccountChooser } from '../resident/DemoAccountChooser';
import { CreditsCard } from '../travel/CreditsCard';
import { useDemoPersona } from '../travel/api';
import { residentHouse, residentName, residentPlace, useResident } from '../resident/ResidentContext';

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
    detail: 'Your house has a rotating book swap and a shared board game shelf in the lounge.',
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

export function YouScreen() {
  return <ResidentYouScreen key={useDemoPersona() ?? 'initial-resident'} />;
}

function ResidentYouScreen() {
  const [section, setSection] = useState<{ title: string; detail: string } | null>(null);
  const { state } = useResident();
  const name = residentName(state);
  const house = residentHouse(state);
  const profile = {
    title: 'Profile',
    detail: house ? `${name} lives at ${house.name} in ${house.city}.` : `${name} · ${residentPlace(state)}.`,
  };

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

      <Card tone="soft" label="View profile" onPress={() => setSection(profile)}>
        <View style={styles.profile}>
          <Avatar label={name} size="lg" />
          <View style={styles.profileText} testID="you-residence">
            <AppText variant="title" testID="you-resident-name">{name}</AppText>
            <AppText variant="small" tone="muted" testID="you-resident-house">{residentPlace(state)}</AppText>
          </View>
        </View>
        <View style={styles.badge}>
          <Status label="Shared Table" tone="accent" />
        </View>
      </Card>

      <CreditsCard />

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

      <View style={styles.demo} testID="demo-tools">
        <AppText variant="label" tone="muted">Demo only · Travel resident on this device</AppText>
        <DemoAccountChooser compact />
        <AppText variant="small" tone="muted">
          Each phone keeps its own synthetic resident. This switch exists only for the demo.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.spacing.md },
  profile: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  profileText: { flex: 1, gap: theme.spacing.xs },
  badge: { alignSelf: 'flex-start', marginTop: theme.spacing.md },
  demo: {
    gap: theme.spacing.sm, marginTop: theme.spacing.lg, paddingTop: theme.spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.line,
  },
});
