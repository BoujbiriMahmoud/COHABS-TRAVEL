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
import { demoHouse, demoResident } from '../../fixtures/shell';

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
    detail: 'Juniper House has a rotating book swap and a shared board game shelf in the lounge.',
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

const profile = {
  title: 'Profile',
  detail: `${demoResident.name} lives at ${demoHouse.name} in ${demoHouse.city}.`,
};

export function YouScreen() {
  const [section, setSection] = useState<{ title: string; detail: string } | null>(null);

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
          <Avatar label={demoResident.name} initials={demoResident.initials} size="lg" />
          <View style={styles.profileText}>
            <AppText variant="title">{demoResident.name}</AppText>
            <AppText variant="small" tone="muted">{demoHouse.name} · {demoHouse.city}</AppText>
          </View>
        </View>
        <View style={styles.badge}>
          <Status label="Shared Table" tone="accent" />
        </View>
      </Card>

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
