import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Icon, Status, theme } from '../../design-system';
import { mediaUrl } from './api';
import { formatDate, nightLabel, type RoomAttributes, type TravelHouse, type TravelStay } from './model';

export function HouseCover({ house, gallery = false }: { house: TravelHouse; gallery?: boolean }) {
  const media = house.media;
  const primary = media.coverUrl ? [media.coverUrl] : [];
  const photos = media.houseId === house.houseId ? [...new Set([...primary, ...(gallery ? media.galleryUrls : [])])] : [];
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState('');
  const photo = photos[index] ?? photos[0];
  return (
    <View style={styles.cover}>
      {photo && failed !== photo ? (
        <Image source={{ uri: mediaUrl(photo) }} style={styles.image} resizeMode="cover"
          accessibilityLabel={house.name + ' house photo'} onError={() => setFailed(photo)} />
      ) : (
        <View style={styles.fallback} testID="house-media-fallback">
          <Icon name="home-outline" size={theme.icon.lg} color={theme.colors.positive} />
          <AppText tone="muted" variant="small">House photo unavailable</AppText>
        </View>
      )}
      {photos.length > 1 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Next house photo"
          onPress={() => setIndex((current) => (current + 1) % photos.length)} style={styles.nextPhoto}>
          <Icon name="chevron-forward" size={theme.icon.sm} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function RoomDetails({ room }: { room: RoomAttributes }) {
  const category = room.category.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ');
  const label = category.charAt(0).toUpperCase() + category.slice(1);
  const bathroom = { shared: 'Shared bathroom', private: 'Private bathroom', 'private-shower': 'Private shower' }[room.bathroom ?? ''];
  return (
    <View style={styles.attributes}>
      <Status label={label} />
      {room.surface ? <Status label={room.surface + ' m²'} /> : null}
      {bathroom ? <Status label={bathroom} /> : null}
      {room.hasBalcony ? <Status label="Balcony" /> : null}
    </View>
  );
}

export function TravelStayCard({ stay }: { stay: TravelStay }) {
  const { house } = stay;
  return (
    <Card testID="travel-stay">
      <HouseCover house={house} />
      <View style={styles.cardText}>
        <AppText variant="label" tone="accent">{house.city}</AppText>
        <AppText variant="title">{house.name}</AppText>
        <AppText variant="small" tone="muted">{house.district}</AppText>
      </View>
      <View style={styles.dates}>
        <Icon name="calendar-outline" size={theme.icon.sm} />
        <AppText style={styles.dateText}>
          {formatDate(stay.startDate, { day: 'numeric', month: 'short' })} – {formatDate(stay.checkoutDate, { day: 'numeric', month: 'short', year: 'numeric' })}
        </AppText>
        <Status label={nightLabel(stay.nights)} tone="accent" />
      </View>
      <RoomDetails room={stay.room} />
      {stay.source === 'demo-seed' ? <AppText tone="muted" variant="small">Demo availability</AppText> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  cover: { minHeight: 116, height: 116, borderRadius: theme.radii.md, overflow: 'hidden', backgroundColor: theme.colors.tint },
  image: { width: '100%', height: '100%' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
  nextPhoto: {
    position: 'absolute', right: theme.spacing.sm, bottom: theme.spacing.sm,
    minHeight: theme.layout.touchTarget, minWidth: theme.layout.touchTarget, alignItems: 'center', justifyContent: 'center',
    borderRadius: theme.radii.pill, backgroundColor: theme.colors.surface,
  },
  attributes: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  cardText: { gap: theme.spacing.xs },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, alignItems: 'center' },
  dateText: { flexShrink: 1 },
});
