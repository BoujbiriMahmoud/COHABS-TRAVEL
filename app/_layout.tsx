import { Stack } from 'expo-router';
import { StatusBar } from 'react-native';

import { theme } from '../src/design-system/theme';
import { ResidentProvider } from '../src/features/resident/ResidentContext';

export default function RootLayout() {
  return (
    <ResidentProvider>
      <StatusBar barStyle="dark-content" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />
    </ResidentProvider>
  );
}
