import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName, theme } from '../../src/design-system';

const destinations = [
  { route: 'feed', title: 'Feed', icon: 'grid-outline', activeIcon: 'grid' },
  { route: 'house', title: 'House', icon: 'home-outline', activeIcon: 'home' },
  { route: 'community', title: 'Community', icon: 'people-outline', activeIcon: 'people' },
  { route: 'messages', title: 'Messages', icon: 'chatbubbles-outline', activeIcon: 'chatbubbles' },
  { route: 'you', title: 'You', icon: 'person-outline', activeIcon: 'person' },
] as const satisfies readonly { route: string; title: string; icon: IconName; activeIcon: IconName }[];

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, theme.spacing.sm);

  return (
    <Tabs backBehavior="history" screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: theme.colors.background },
      tabBarActiveTintColor: theme.colors.ink,
      tabBarInactiveTintColor: theme.colors.muted,
      tabBarLabelPosition: 'below-icon',
      tabBarLabelStyle: styles.label,
      tabBarStyle: [styles.tabBar, { height: 64 + bottom, paddingBottom: bottom }],
    }}>
      {destinations.map(({ route, title, icon, activeIcon }) => (
        <Tabs.Screen key={route} name={route} options={{
          title,
          tabBarAccessibilityLabel: title,
          tabBarButtonTestID: `tab-${route}`,
          tabBarIcon: ({ focused }) => (
            <View style={[styles.icon, focused && styles.activeIcon]}>
              <Icon name={focused ? activeIcon : icon}
                color={focused ? theme.colors.ink : theme.colors.muted} size={theme.icon.sm} />
            </View>
          ),
        }} />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    alignSelf: 'center', width: '100%', maxWidth: theme.layout.tabMaxWidth,
    paddingTop: theme.spacing.sm, backgroundColor: theme.colors.surface, borderTopColor: theme.colors.line,
  },
  icon: {
    width: 40, height: 28, borderRadius: theme.radii.pill, alignItems: 'center', justifyContent: 'center',
  },
  activeIcon: { backgroundColor: theme.colors.accent },
  label: { fontSize: 10, lineHeight: 14, fontWeight: '700' },
});
