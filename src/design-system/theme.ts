import { Platform } from 'react-native';

const displayFont = Platform.select({
  web: 'Georgia, serif',
  ios: 'Georgia',
  android: 'serif',
});

export const theme = {
  colors: {
    background: '#FAF0E6',
    surface: '#FFFCF8',
    tint: '#E4EEE0',
    accent: '#C3D4FB',
    accentStrong: '#294363',
    ink: '#01030F',
    muted: '#57534F',
    line: '#D8CFC5',
    inverse: '#FFFFFF',
    positive: '#275138',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 },
  radii: { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 },
  layout: { gutter: 20, touchTarget: 44, maxWidth: 620, tabMaxWidth: 660 },
  icon: { xs: 14, sm: 18, md: 22, lg: 28 },
  elevation: { card: { shadowColor: '#01030F', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 3 }, shadowRadius: 9, elevation: 1 } },
  type: {
    display: { fontFamily: displayFont, fontSize: 38, lineHeight: 44, letterSpacing: -1.2, fontWeight: '700' },
    title: { fontFamily: displayFont, fontSize: 25, lineHeight: 31, letterSpacing: -0.5, fontWeight: '700' },
    subtitle: { fontSize: 17, lineHeight: 23, fontWeight: '700' },
    body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
    small: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
    label: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
  },
} as const;
