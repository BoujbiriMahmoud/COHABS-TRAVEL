import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon, theme } from '../../design-system';
import { addDays, formatDate, nightsBetween } from './model';

const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthStart = (date: string) => date.slice(0, 7) + '-01';

function nextMonth(date: string, offset: number) {
  const value = new Date(date + 'T00:00:00.000Z');
  value.setUTCMonth(value.getUTCMonth() + offset);
  return value.toISOString().slice(0, 10);
}

export function DateCalendar({ field, selected, earliest, latest, enabled, taken, onSelect }: {
  field: 'check-in' | 'checkout';
  selected: string;
  earliest: string;
  latest: string;
  enabled: (date: string) => boolean;
  /** Nights that conflict with existing bookings or publications: shown struck through and announced. */
  taken?: (date: string) => boolean;
  onSelect: (date: string) => void;
}) {
  const [month, setMonth] = useState(monthStart(selected || earliest));
  const previous = nextMonth(month, -1);
  const next = nextMonth(month, 1);
  const firstDay = new Date(month + 'T00:00:00.000Z').getUTCDay();
  const offset = (firstDay + 6) % 7;
  const firstCell = addDays(month, -offset);
  const weeks = Math.ceil((offset + nightsBetween(month, next)) / 7);
  const canGoBack = previous >= monthStart(earliest);
  const canGoForward = next <= monthStart(latest);
  return (
    <View style={styles.calendar} accessibilityLabel={field + ' calendar'}>
      <View style={styles.toolbar}>
        <Pressable onPress={() => setMonth(previous)} disabled={!canGoBack} accessibilityRole="button"
          accessibilityLabel="Previous month" accessibilityState={{ disabled: !canGoBack }} style={styles.arrow}>
          <Icon name="chevron-back" size={theme.icon.sm} color={canGoBack ? theme.colors.ink : theme.colors.line} />
        </Pressable>
        <AppText variant="subtitle" accessibilityLiveRegion="polite">
          {formatDate(month, { month: 'long', year: 'numeric' })}
        </AppText>
        <Pressable onPress={() => setMonth(next)} disabled={!canGoForward} accessibilityRole="button"
          accessibilityLabel="Next month" accessibilityState={{ disabled: !canGoForward }} style={styles.arrow}>
          <Icon name="chevron-forward" size={theme.icon.sm} color={canGoForward ? theme.colors.ink : theme.colors.line} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        <View style={styles.week}>
          {weekDays.map((day) => <AppText key={day} variant="label" tone="muted" style={styles.weekDay}>{day}</AppText>)}
        </View>
        {Array.from({ length: weeks }, (_, week) => (
          <View key={week} style={styles.week}>
            {weekDays.map((_, day) => {
              const date = addDays(firstCell, week * 7 + day);
              const inMonth = monthStart(date) === month;
              const available = inMonth && date >= earliest && date <= latest && enabled(date);
              const conflict = inMonth && !!taken?.(date);
              const label = formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
              return (
                <Pressable key={date} testID={field + '-' + date} accessibilityRole="button"
                  accessibilityLabel={conflict ? label + ', already booked' : label}
                  accessibilityState={{ disabled: !available, selected: date === selected }} disabled={!available}
                  onPress={() => onSelect(date)} style={[styles.day, date === selected && styles.selected]}>
                  <AppText variant="small" style={[!available && styles.disabled, conflict && styles.taken]}>
                    {Number(date.slice(8))}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { gap: theme.spacing.sm },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: theme.layout.touchTarget, height: theme.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  grid: { marginHorizontal: -theme.spacing.lg },
  week: { flexDirection: 'row', width: '100%' },
  weekDay: { flex: 1, textAlign: 'center' },
  day: {
    flex: 1, minWidth: 0, minHeight: theme.layout.touchTarget, alignItems: 'center', justifyContent: 'center',
    borderRadius: theme.radii.pill,
  },
  selected: { backgroundColor: theme.colors.accent },
  disabled: { color: theme.colors.muted, opacity: 0.55 },
  taken: { textDecorationLine: 'line-through' },
});
