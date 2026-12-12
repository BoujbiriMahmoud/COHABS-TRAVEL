import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AppHeader,
  AppText,
  Avatar,
  Button,
  Card,
  Divider,
  Icon,
  ListRow,
  LoadingState,
  Screen,
  SectionHeading,
  theme,
} from '../../design-system';
import { sampleHousemates, sharedRooms } from '../../fixtures/shell';
import { useResident } from '../resident/ResidentContext';
import { HouseCover, RoomDetails } from '../travel/TravelStayCard';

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
  const { state, retry } = useResident();
  const assignment = state.status === 'ready' ? state.residence.assignment : null;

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

      <Card tone="soft" testID="house-identity">
        {state.status === 'loading' ? <LoadingState label="Loading your house" /> : null}
        {state.status === 'error' ? (
          <View style={styles.section}>
            <AppText variant="subtitle">Your house is unavailable right now</AppText>
            <AppText tone="muted">{state.error.message}</AppText>
            <Button title="Retry" onPress={retry} />
          </View>
        ) : null}
        {assignment && !assignment.eligible ? (
          <View style={styles.section}>
            <AppText variant="subtitle">No active room assignment</AppText>
            <AppText tone="muted">{assignment.reason}</AppText>
          </View>
        ) : null}
        {assignment?.eligible ? (
          <>
            <HouseCover key={assignment.house.houseId} house={assignment.house} gallery />
            <View style={styles.identity}>
              <View style={styles.houseMark}>
                <Icon name="home-outline" size={32} color={theme.colors.ink} />
              </View>
              <View style={styles.identityText} testID="house-residence">
                <AppText variant="title">{assignment.house.name}</AppText>
                <AppText tone="muted">{assignment.house.city} · {assignment.house.district}</AppText>
                <AppText variant="subtitle">{assignment.room.label}</AppText>
              </View>
            </View>
            <RoomDetails room={assignment.room} />
            <Divider />
            <View style={styles.stats}>
              <View style={styles.stat}>
                <AppText variant="title">{sampleHousemates.length}</AppText>
                <AppText variant="small" tone="muted">Housemates</AppText>
              </View>
              <View style={styles.stat}>
                <AppText variant="title">{sharedRooms}</AppText>
                <AppText variant="small" tone="muted">Shared rooms</AppText>
              </View>
            </View>
          </>
        ) : null}
      </Card>

      <View style={styles.section}>
        <SectionHeading title="Your housemates" subtitle="Sample community profiles" />
        <View style={styles.housemates}>
          {sampleHousemates.map((resident) => (
            <View key={resident} style={styles.housemate}>
              <Avatar label={resident} />
              <AppText variant="small" style={styles.name}>{resident.split(' ')[0]}</AppText>
            </View>
          ))}
        </View>
      </View>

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
  stats: { flexDirection: 'row', gap: theme.spacing.lg, paddingTop: theme.spacing.md },
  stat: { flex: 1, gap: theme.spacing.xs },
  housemates: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  housemate: { alignItems: 'center', flexGrow: 1, minWidth: 56, gap: theme.spacing.xs },
  name: { textAlign: 'center' },
});
