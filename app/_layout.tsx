import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';

import { theme } from '../src/design-system/theme';

export default function RootLayout() {
  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />
    </>
  );
}
