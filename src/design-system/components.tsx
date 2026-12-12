import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { theme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const { colors, spacing, radii, layout } = theme;

export function Icon({ name, size = theme.icon.md, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} accessible={false} aria-hidden />;
}

type AppTextProps = TextProps & {
  variant?: keyof typeof theme.type;
  tone?: 'ink' | 'muted' | 'accent' | 'inverse';
};

export function AppText({ variant = 'body', tone = 'ink', style, ...props }: AppTextProps) {
  const color = tone === 'accent' ? colors.accentStrong : colors[tone];
  return <Text {...props} style={[theme.type[variant], { color }, style]} />;
}

export function Screen({ children, testID, scroll = true, contentStyle, onRefresh, refreshing = false }: {
  children: ReactNode;
  testID?: string;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen} testID={testID}>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, contentStyle]}
          refreshControl={onRefresh && Platform.OS !== 'web'
            ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
          {children}
        </ScrollView>
      ) : <View style={[styles.content, styles.fill, contentStyle]}>{children}</View>}
    </SafeAreaView>
  );
}

export function AppHeader({ title, subtitle, eyebrow, action, onBack, backLabel = 'Back' }: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  action?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
}) {
  const [backFocused, setBackFocused] = useState(false);
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack}
          onFocus={() => setBackFocused(true)} onBlur={() => setBackFocused(false)}
          style={({ pressed }) => [styles.back, backFocused && styles.focused, pressed && styles.pressed]}>
          <Icon name="arrow-back" size={theme.icon.sm} />
        </Pressable>
      ) : null}
      <View style={styles.headerMain}>
        <View style={styles.flexText}>
          {eyebrow ? <AppText variant="label" tone="accent">{eyebrow}</AppText> : null}
          <AppText variant="display" accessibilityRole="header">{title}</AppText>
          {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
        </View>
        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </View>
  );
}

export function SectionHeading({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.flexText}>
        <AppText variant="title" accessibilityRole="header">{title}</AppText>
        {subtitle ? <AppText variant="small" tone="muted">{subtitle}</AppText> : null}
      </View>
      {action}
    </View>
  );
}

export function Card({ children, onPress, label, style, tone = 'base', testID }: {
  children: ReactNode;
  onPress?: () => void;
  label?: string;
  style?: StyleProp<ViewStyle>;
  tone?: 'base' | 'soft' | 'inverse';
  testID?: string;
}) {
  const [focused, setFocused] = useState(false);
  const cardStyle = [styles.card, tone === 'soft' && styles.cardSoft, tone === 'inverse' && styles.cardInverse, style];
  if (!onPress) return <View style={cardStyle} testID={testID}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} testID={testID}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [cardStyle, focused && styles.focused, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

export function Button({ title, onPress, variant = 'primary', icon, disabled = false, selected, testID }: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet';
  icon?: IconName;
  disabled?: boolean;
  selected?: boolean;
  testID?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected: Platform.OS === 'web' ? undefined : selected }}
      aria-pressed={selected} disabled={disabled} onPress={onPress}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} testID={testID}
      style={({ pressed }) => [styles.button, styles[variant], focused && styles.focused,
        (pressed || disabled) && styles.pressed]}>
      {icon ? <Icon name={icon} size={theme.icon.sm} /> : null}
      <AppText variant="label">{title}</AppText>
    </Pressable>
  );
}

export function SearchInput({ label, value, onChangeText, placeholder }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.search, focused && styles.focused]}>
      <Icon name="search-outline" size={theme.icon.sm} color={colors.muted} />
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder ?? label}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholderTextColor={colors.muted}
        returnKeyType="search" autoCapitalize="none" autoCorrect={false} style={styles.searchText} />
    </View>
  );
}

const avatarSizes = { sm: 32, md: 44, lg: 64 } as const;

export function Avatar({ label, initials, size = 'md' }: { label: string; initials?: string; size?: keyof typeof avatarSizes }) {
  const diameter = avatarSizes[size];
  const letters = initials ?? label.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('');
  return (
    <View style={[styles.avatar, { height: diameter, width: diameter }]} accessibilityRole="image" accessibilityLabel={label}>
      <AppText variant={size === 'lg' ? 'subtitle' : 'label'} tone="accent" aria-hidden>{letters.toUpperCase()}</AppText>
    </View>
  );
}

export function ListRow({ title, subtitle, icon, leading, trailing, onPress, expanded, testID }: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  expanded?: boolean;
  testID?: string;
}) {
  const [focused, setFocused] = useState(false);
  const content = (
    <>
      {leading ?? (icon ? <View style={styles.rowIcon}><Icon name={icon} size={theme.icon.sm} /></View> : null)}
      <View style={styles.flexText}>
        <AppText variant="subtitle">{title}</AppText>
        {subtitle ? <AppText variant="small" tone="muted">{subtitle}</AppText> : null}
      </View>
      {trailing ?? (onPress ? <Icon name="chevron-forward" size={theme.icon.sm} color={colors.muted} /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.row} testID={testID}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} testID={testID}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.row, styles.pressableRow, focused && styles.focused, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

export function Status({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'positive' | 'accent' }) {
  const backgroundColor = tone === 'accent' ? colors.accent : tone === 'positive' ? colors.tint : colors.background;
  const color = tone === 'positive' ? colors.positive : colors.accentStrong;
  return <View style={[styles.status, { backgroundColor }]}><AppText variant="label" style={{ color }}>{label}</AppText></View>;
}

export function EmptyState({ icon, title, description, action }: {
  icon: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Icon name={icon} size={theme.icon.lg} color={colors.accentStrong} /></View>
      <AppText variant="title" accessibilityRole="header" style={styles.centeredText}>{title}</AppText>
      {description ? <AppText tone="muted" style={styles.centeredText}>{description}</AppText> : null}
      {action}
    </View>
  );
}

export function Divider() { return <View style={styles.divider} />; }

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
      <ActivityIndicator color={colors.accentStrong} />
      <AppText variant="small" tone="muted">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    alignSelf: 'center', width: '100%', maxWidth: layout.maxWidth, minWidth: 0,
    paddingHorizontal: layout.gutter, paddingTop: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.xl,
  },
  fill: { flex: 1 },
  flexText: { flex: 1, minWidth: 0, gap: spacing.xs },
  header: { gap: spacing.sm },
  headerMain: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  action: { flexShrink: 0 },
  back: {
    alignSelf: 'flex-start', height: layout.touchTarget, width: layout.touchTarget, alignItems: 'center',
    justifyContent: 'center', borderRadius: radii.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  card: { backgroundColor: colors.surface, padding: spacing.lg, borderColor: colors.line, borderWidth: 1, borderRadius: radii.lg, gap: spacing.md, minWidth: 0 },
  cardSoft: { backgroundColor: colors.tint, borderColor: colors.tint },
  cardInverse: { backgroundColor: colors.ink, borderColor: colors.ink },
  button: {
    minHeight: layout.touchTarget, borderRadius: radii.pill, borderWidth: 1, flexDirection: 'row', gap: spacing.sm,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, alignSelf: 'flex-start',
  },
  primary: { backgroundColor: colors.accent, borderColor: colors.accent },
  secondary: { backgroundColor: colors.surface, borderColor: colors.line },
  quiet: { backgroundColor: 'transparent', borderColor: 'transparent' },
  focused: { borderColor: colors.accentStrong },
  pressed: { opacity: 0.65 },
  search: {
    minHeight: layout.touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderRadius: radii.pill, borderWidth: 1, borderColor: colors.line,
    paddingHorizontal: spacing.lg, backgroundColor: colors.surface,
  },
  searchText: { ...theme.type.body, flex: 1, minWidth: 0, color: colors.ink, paddingVertical: spacing.sm },
  avatar: { borderRadius: radii.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  pressableRow: { borderWidth: 1, borderColor: 'transparent', borderRadius: radii.sm },
  rowIcon: {
    width: 36, height: 36, borderRadius: radii.md, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center',
  },
  status: { alignSelf: 'flex-start', borderRadius: radii.pill, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.sm, gap: spacing.md },
  emptyIcon: { width: 58, height: 58, borderRadius: radii.xl, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  centeredText: { textAlign: 'center' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  loading: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
});
