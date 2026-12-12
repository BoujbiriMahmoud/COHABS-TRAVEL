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
  Status,
  theme,
} from '../../design-system';
import { residentHouse, residentPlace, useResident } from '../resident/ResidentContext';

const agenda = [
  { day: 'MON', title: 'Kitchen reset', time: '18:30 · Shared kitchen' },
  { day: 'WED', title: 'Recycling collection', time: '08:00 · Courtyard' },
  { day: 'FRI', title: 'House supper', time: '19:00 · Dining room' },
] as const;

const notices = [
  {
    id: 'neighbour',
    title: 'A new neighbour at your house',
    summary: 'House update · Today',
    detail: 'Noor has joined the house. You can meet them at the shared table on Friday.',
  },
  {
    id: 'book-swap',
    title: 'Book swap shelf',
    summary: 'House update · Monday',
    detail: 'The book swap has moved next to the lounge window. Bring a book or pick one up.',
  },
] as const;

export function FeedScreen() {
  const [activeNotice, setActiveNotice] = useState<(typeof notices)[number]['id'] | null>(null);
  const { state } = useResident();
  const house = residentHouse(state);
  const titleOf = (notice: (typeof notices)[number]) =>
    notice.id === 'neighbour' && house ? 'A new neighbour at ' + house.name : notice.title;

  return (
    <Screen testID="feed-screen">
      <AppHeader title="Feed" subtitle={residentPlace(state)} />

      <Card tone="inverse">
        <View style={styles.highlight}>
          <AppText variant="label" tone="inverse">FRIDAY · 19:00</AppText>
          <AppText variant="title" tone="inverse">House supper</AppText>
          <AppText tone="inverse">
            Meet Mina and Jules in the dining room. Bring something to share if you can.
          </AppText>
        </View>
      </Card>

      <View style={styles.section}>
        <SectionHeading title="Weekly agenda" />
        <Card>
          {agenda.map((item, index) => (
            <View key={item.day}>
              {index > 0 ? <Divider /> : null}
              <View style={styles.agendaRow}>
                <Status label={item.day} tone="neutral" />
                <View style={styles.agendaText}>
                  <AppText variant="subtitle">{item.title}</AppText>
                  <AppText variant="small" tone="muted">{item.time}</AppText>
                </View>
              </View>
            </View>
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeading title="House notices" />
        <Card>
          {notices.map((notice, index) => (
            <View key={notice.id}>
              {index > 0 ? <Divider /> : null}
              <ListRow
                title={titleOf(notice)}
                subtitle={notice.summary}
                icon="megaphone-outline"
                expanded={activeNotice === notice.id}
                trailing={<Icon name={activeNotice === notice.id ? 'chevron-up' : 'chevron-down'} size={theme.icon.sm} color={theme.colors.muted} />}
                onPress={() => setActiveNotice((current) => current === notice.id ? null : notice.id)}
              />
              {activeNotice === notice.id ? (
                <AppText tone="muted" style={styles.noticeDetail}>{notice.detail}</AppText>
              ) : null}
            </View>
          ))}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  highlight: { gap: theme.spacing.sm, paddingVertical: theme.spacing.lg },
  section: { gap: theme.spacing.md },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    minHeight: theme.layout.touchTarget,
    paddingVertical: theme.spacing.sm,
  },
  agendaText: { flex: 1, gap: theme.spacing.xs },
  noticeDetail: { marginBottom: theme.spacing.md },
});
