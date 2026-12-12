import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, Icon, theme } from '../../../design-system';
import type { TravelTerms } from '../scenario2-model';

/**
 * Acceptance applies only to one scope (a booking review or a publication) and one exact terms version and
 * checksum. Any change to either makes the stored acceptance stale, so the checkbox returns to unchecked.
 */
export function useTermsAcceptance(scope: string, terms: Pick<TravelTerms, 'version' | 'checksum'> | null) {
  const key = terms ? scope + '|' + terms.version + '|' + terms.checksum : '';
  const [acceptedKey, setAcceptedKey] = useState('');
  return {
    accepted: !!key && acceptedKey === key,
    setAccepted: (value: boolean) => setAcceptedKey(value ? key : ''),
  };
}

export function DraftBanner({ terms }: { terms: TravelTerms }) {
  return (
    <Card tone="soft" testID="terms-draft-banner">
      <AppText variant="subtitle">Hackathon draft · legal approval pending</AppText>
      <AppText tone="muted" variant="small">
        Demo only. This draft has no effective date and isn’t legally binding. Version {terms.version}.
      </AppText>
    </Card>
  );
}

/** A 44 px checkbox target. The visible sentence beside it is rendered by the caller. */
export function Checkbox({ checked, onChange, label, testID, disabled = false }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  testID: string;
  disabled?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    // ARIA props: React Native Web drops accessibilityState for checkboxes, which hid the checked state on the web.
    <Pressable role="checkbox" aria-checked={checked} aria-disabled={disabled} disabled={disabled}
      accessibilityLabel={label} testID={testID}
      onPress={() => onChange(!checked)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={[styles.target, disabled && styles.disabled]}>
      <View style={[styles.box, checked && styles.checked, focused && styles.focused]}>
        {checked ? <Icon name="checkmark" size={theme.icon.sm} /> : null}
      </View>
    </Pressable>
  );
}

export function TermsAcceptance({ terms, accepted, onChange, onOpenTerms, disabled = false }: {
  terms: TravelTerms;
  accepted: boolean;
  onChange: (accepted: boolean) => void;
  onOpenTerms: () => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Checkbox checked={accepted} onChange={onChange} disabled={disabled} testID="terms-acceptance"
          label="I have read and agree to the Cohabs Travel Terms & Conditions" />
        <AppText style={styles.label}>
          I have read and agree to the Cohabs Travel{' '}
          <AppText accessibilityRole="link" onPress={onOpenTerms} style={[styles.label, styles.link]} testID="terms-link">
            Terms &amp; Conditions
          </AppText>
          .
        </AppText>
      </View>
      <AppText variant="small" tone="muted" style={styles.version}>
        Hackathon draft {terms.version} · not legally approved
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: theme.spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  target: { width: theme.layout.touchTarget, height: theme.layout.touchTarget, alignItems: 'center', justifyContent: 'center' },
  box: {
    width: 24, height: 24, borderWidth: 1, borderColor: theme.colors.accentStrong, borderRadius: theme.radii.sm,
    alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface,
  },
  checked: { backgroundColor: theme.colors.accent },
  focused: { borderWidth: 2 },
  disabled: { opacity: 0.5 },
  label: { flex: 1, minWidth: 0 },
  link: { color: theme.colors.accentStrong, textDecorationLine: 'underline', fontWeight: '700' },
  version: { paddingLeft: theme.layout.touchTarget + theme.spacing.sm },
});
