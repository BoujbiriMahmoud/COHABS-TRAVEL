import { type ComponentRef, useRef, useState } from 'react';
import {
  Image, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View,
} from 'react-native';

import { AppText, Icon, theme } from '../../design-system';

type Props = {
  photos: string[];
  name: string;
  height: number;
  /** One photo, no paging: used on list cards so the card stays a single tap target. */
  single?: boolean;
};

/**
 * One property photograph with a calm placeholder while it loads and an honest fallback if it fails.
 * React Native's image cache (and the browser cache on web) keeps photos after the first load.
 */
function PropertyImage({ uri, label, active, onFailed }: { uri: string; label: string; active: boolean; onFailed: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <View style={styles.fill}>
      {!loaded ? (
        <View style={[styles.fill, styles.placeholder]} testID={active ? 'house-media-loading' : undefined}>
          <Icon name="image-outline" size={theme.icon.lg} color={theme.colors.positive} />
        </View>
      ) : null}
      <Image source={{ uri }} style={[styles.fill, !loaded && styles.hidden]} resizeMode="cover"
        testID={active ? 'house-media-photo' : undefined} accessibilityLabel={label}
        onLoad={() => setLoaded(true)} onError={onFailed} />
    </View>
  );
}

function Unavailable({ testID }: { testID?: string }) {
  return (
    <View style={[styles.fill, styles.placeholder]} testID={testID}>
      <Icon name="home-outline" size={theme.icon.lg} color={theme.colors.positive} />
      <AppText tone="muted" variant="small">House photo unavailable</AppText>
    </View>
  );
}

/** Swipeable property gallery: paging on iOS, Android and touch web, with buttons for mouse, keyboard and screen readers. */
export function PropertyGallery({ photos, name, height, single = false }: Props) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const prefetched = useRef(new Set<string>());

  const markFailed = (uri: string) => setFailed((current) => new Set(current).add(uri));
  const label = (position: number) => `${name} property photograph ${position + 1} of ${photos.length}`;

  function prefetch(position: number) {
    const next = photos[position];
    if (!next || prefetched.current.has(next)) return;
    prefetched.current.add(next);
    Image.prefetch(next).catch(() => undefined);
  }

  function show(position: number) {
    const target = Math.max(0, Math.min(photos.length - 1, position));
    setIndex(target);
    prefetch(target + 1);
    scroller.current?.scrollTo({ x: target * width, animated: true });
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!width) return;
    const position = Math.round(event.nativeEvent.contentOffset.x / width);
    if (position !== index && position >= 0 && position < photos.length) {
      setIndex(position);
      prefetch(position + 1);
    }
  }

  function onLayout(event: LayoutChangeEvent) {
    const measured = Math.round(event.nativeEvent.layout.width);
    if (measured && measured !== width) {
      setWidth(measured);
      prefetch(1);
    }
  }

  if (!photos.length) {
    return <View style={[styles.frame, { height }]}><Unavailable testID="house-media-fallback" /></View>;
  }

  const paged = !single && photos.length > 1;
  return (
    <View style={[styles.frame, { height }]} onLayout={onLayout}>
      {paged && width ? (
        <ScrollView ref={scroller} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll}
          scrollEventThrottle={32} accessibilityLabel={`${name} photos. Swipe for more.`} testID="house-gallery">
          {photos.map((uri, position) => (
            <View key={uri} style={{ width, height }}>
              {failed.has(uri) ? <Unavailable testID={position === index ? 'house-media-fallback' : undefined} />
                : <PropertyImage uri={uri} label={label(position)} active={position === index} onFailed={() => markFailed(uri)} />}
            </View>
          ))}
        </ScrollView>
      ) : failed.has(photos[0]) ? <Unavailable testID="house-media-fallback" /> : (
        <PropertyImage uri={photos[0]} label={label(0)} active onFailed={() => markFailed(photos[0])} />
      )}
      {paged ? (
        <>
          <View style={styles.counter} pointerEvents="none">
            <AppText variant="label" style={styles.counterText} accessibilityLiveRegion="polite">
              {index + 1} / {photos.length}
            </AppText>
          </View>
          {index > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Previous house photo" onPress={() => show(index - 1)}
              style={[styles.arrow, styles.previous]}>
              <Icon name="chevron-back" size={theme.icon.sm} />
            </Pressable>
          ) : null}
          {index < photos.length - 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Next house photo" onPress={() => show(index + 1)}
              style={[styles.arrow, styles.next]}>
              <Icon name="chevron-forward" size={theme.icon.sm} />
            </Pressable>
          ) : null}
          <View style={styles.dots} pointerEvents="none">
            {photos.map((uri, position) => (
              <View key={uri} style={[styles.dot, position === index && styles.dotActive]} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: theme.radii.md, overflow: 'hidden', backgroundColor: theme.colors.tint },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  hidden: { opacity: 0 },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, backgroundColor: theme.colors.tint },
  counter: {
    position: 'absolute', top: theme.spacing.sm, right: theme.spacing.sm, paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2, borderRadius: theme.radii.pill, backgroundColor: 'rgba(1, 3, 15, 0.55)',
  },
  counterText: { color: theme.colors.inverse },
  arrow: {
    position: 'absolute', top: '50%', marginTop: -theme.layout.touchTarget / 2,
    width: theme.layout.touchTarget, height: theme.layout.touchTarget, alignItems: 'center', justifyContent: 'center',
    borderRadius: theme.radii.pill, backgroundColor: theme.colors.surface, ...theme.elevation.card,
  },
  previous: { left: theme.spacing.sm },
  next: { right: theme.spacing.sm },
  dots: {
    position: 'absolute', bottom: theme.spacing.sm, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255, 255, 255, 0.6)' },
  dotActive: { width: 16, backgroundColor: theme.colors.inverse },
});
