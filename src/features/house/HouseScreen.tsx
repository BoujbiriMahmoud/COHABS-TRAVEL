import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppHeader,
  AppText,
  Card,
  Divider,
  Icon,
  ListRow,
  Screen,
  SectionHeading,
  theme,
} from '../../design-system';
import { useMyResidence } from '../travel/use-my-residence';

const resources = [
  {
    title: 'House guide',
    subtitle: 'House routines and common areas',
    icon: 'book-outline',
    detail: 'The shared kitchen, dining room and lounge are open to every housemate. Keep the table clear after meals and save the quieter end of the lounge for reading or working.',
  },
  {
    title: 'Shared spaces',
    subtitle: 'Kitchen, dining room and lounge',
    icon: 'home-outline',
    detail: 'The kitchen has a shared shelf for staples. There’s a large table in the dining room and a book swap in the lounge.',
  },
  {
    title: 'House calendar',
    subtitle: 'What’s happening this week',
    icon: 'calendar-outline',
    detail: 'The kitchen reset is on Monday at 18:30. House supper is on Friday at 19:00 in the dining room.',
  },
] as const;

type Resource = (typeof resources)[number];

export function HouseScreen() {
  const [resource, setResource] = useState<Resource | null>(null);
  const { residence, error } = useMyResidence();
  const assignment = residence?.assignment;

  if (resource) {
    return (
      <Screen testID="house-detail-screen">
        <AppHeader title={resource.title} onBack={() => setResource(null)} backLabel="Back to House" />
        <Card><AppText>{resource.detail}</AppText></Card>
      </Screen>
    );
  }

  return (
    <Screen testID="house-screen">
      <AppHeader title="House" />

      <Card tone="soft">
        <View style={styles.identity}>
          <View style={styles.houseMark}>
            <Icon name="home-outline" size={32} color={theme.colors.ink} />
          </View>
          <View style={styles.identityText} testID="house-residence">
            {assignment?.eligible ? (
              <>
                <AppText variant="title">{assignment.house.name}</AppText>
                <AppText tone="muted">{assignment.house.city} · {assignment.room.label}</AppText>
              </>
            ) : <AppText tone="muted">{error ?? (assignment ? 'You have no eligible active room.' : 'Loading your house…')}</AppText>}
          </View>
        </View>
      </Card>

      <View style={styles.section}>
        <SectionHeading title="House resources" />
        <Card>
          {resources.map((item, index) => (
            <View key={item.title}>
              {index > 0 ? <Divider /> : null}
              <ListRow
                title={item.title}
                subtitle={item.subtitle}
                icon={item.icon}
                onPress={() => setResource(item)}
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
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  identityText: { flex: 1, gap: theme.spacing.xs },
  houseMark: {
    width: 64,
    height: 64,
    borderRadius: theme.radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.accent,
  },
});
